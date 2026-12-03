// The index's first public form: a snapshot (index/docs/SNAPSHOT.md, decided as F2). Plain JSON files, derived from the
// index's database after a rebuild, that portals and the member's window read. This module turns a reading into the
// files; writing them to disk is writeSnapshot, further down.
//
// What a published snapshot may show (SNAPSHOT.md §1): only the listed accounts' own records, in followed collections;
// organisations, not people (no collection about persons; nothing pulled out of a record's text); withdrawn records,
// records of an organisation the keeper was asked to leave out, and records of one whose profile says
// "connecting: nobody" are in no file. Each file says it is a copy and when it was read.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkReading, nameKey, readLeaveOff, withoutLeftOff } from './certified.mjs';
import { INDEX_DIR, loadConfig } from './config.mjs';
import { leaveOffAnswer, notLeftOff } from './leave-off.mjs';
import { checkLibraries, checkNote, librariesShown } from './libraries.mjs';
import { getMeta, openDb } from './db.mjs';
import { edgeProblem, titleShown } from './edge.mjs';
import { anyContact, scrub } from './scrub.mjs';
import { HIERARCHY, OS_PROFILE, asRead, hierarchyPairs } from './open-social.mjs';
import { LINK, networkLinks } from './link-state.mjs';

/** Collections about persons. A reading that holds any of them is refused: the snapshot shows organisations only. */
export const PERSON_COLLECTIONS = ['app.bsky.', 'chat.bsky.', 'app.certified.actor.profile', 'community.opensocial.membership', 'community.opensocial.admins'];
/** The network's bookkeeping and organisation profiles: listed and searchable, never "published lately" or on a shelf. */
const BOOKKEEPING = new Set(['org.orgosnetwork.profile', 'org.orgosnetwork.link', 'app.certified.actor.organization', HIERARCHY, OS_PROFILE]);
const PROFILE = 'org.orgosnetwork.profile';
const NOTE = 'A copy of records the organisations named in snapshot.json published from their own atproto accounts, read by the org-os network index. Their repositories are the source; a withdrawn record leaves at the next reading. Read again rather than keep.';
const CERTIFIED_NOTE = 'A copy of public records organisations published through Certified, read without sign-in: what this reads, never who belongs to anything. Their own accounts are the source; a withdrawn record, or a group that asks to be left off, leaves at the next reading.';
const LIBRARY_NOTE = 'A copy of notes a group published as plain files at its own address, which is the source. `short` says whose it is, when, and where it was published; `asPublished` holds the words as published by the group. `review` is `unclear` where its record says reviewed and drafted with AI. A title is in `short` only where a public page may show it, and a page must first check it against the names in its group’s own people file. A withdrawn note leaves at the next reading.';
/** An organisation's Certified record is copied by these fields only: it can also hold a public email and a legal name. */
const ORGANISATION = 'app.certified.actor.organization';
const ORGANISATION_FIELDS = ['$type', 'createdAt', 'displayName', 'name', 'shortDescription', 'description', 'longDescription', 'organizationType', 'urls', 'location', 'langs'];
const LINK_STATE_NOTE = 'Links between the organisations named in snapshot.json, each with its state, computed from both sides’ own org.orgosnetwork.link records: mutual when both published it, claimed when one has, unknown when the other could not be read, withdrawn when a side deleted its record since the previous reading (said once). A link to anyone not named there is not here.';
const OPEN_SOCIAL_NOTE = 'Parent-and-child links between communities on Open Social that both sides approved, read from the two communities’ own repositories. Both sides were written by one server, Open Social’s, logged in as each community in turn; the org-os network reads them and writes none. A request still pending is not here, nor who asked.';
const REBUILD = 'npm run index:rebuild && npm run index:snapshot';
const SUMMARY_MAX = 300;
// A collection is one subject read across libraries; names in this file that still say shelf mean one (decided 28 Nov 2026).
const SHELF_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

const isPlace = (p) => p !== null && typeof p === 'object';
const str = (v) => (typeof v === 'string' && v.trim() !== '' ? v : null);
const byUri = (a, b) => (a.uri < b.uri ? -1 : a.uri > b.uri ? 1 : 0);

const B32 = '234567abcdefghijklmnopqrstuvwxyz';
/** The time inside a TID record key (13 base32-sortable characters: 53 bits of microseconds, 10 of clock id), or null. */
export function tidTime(rkey) {
  if (typeof rkey !== 'string' || !/^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/.test(rkey)) return null;
  let v = 0n;
  for (const c of rkey) v = (v << 5n) | BigInt(B32.indexOf(c));
  const ms = Number((v >> 10n) / 1000n);
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const titleOf = (v) => str(v.title) ?? str(v.name) ?? str(v.displayName) ?? str(v.claim);
function summaryOf(v) {
  const s = str(v.summary) ?? str(v.description) ?? str(v.text);
  if (!s) return null;
  return s.length > SUMMARY_MAX ? `${s.slice(0, SUMMARY_MAX - 1)}…` : s;
}
/** The date a record gives itself (createdAt, then the time in a TID key), else when the index first saw it. */
function dateOf(r) {
  const created = str(r.value.createdAt);
  if (created && !Number.isNaN(Date.parse(created))) return { date: new Date(created).toISOString(), dateKind: 'created' };
  const key = tidTime(r.rkey);
  if (key) return { date: key, dateKind: 'key' };
  return { date: r.firstSeen, dateKind: 'firstSeen' };
}
const sources = (v) => [str(v.provenance?.origin), str(v.source_lineage)].filter(Boolean);

/** Where a record can be read at its publisher's own host, or null when the host is not known. */
function recordLink(pds, { did, collection, rkey }) {
  if (typeof pds !== 'string' || !pds.startsWith('https://')) return null;
  return `${pds.replace(/\/+$/, '')}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=${encodeURIComponent(collection)}&rkey=${encodeURIComponent(rkey)}`;
}
/** Certified's own public pages. Written as links, never fetched. */
const CERTIFIED_PAGE = 'https://certified.app';
const ACTIVITY = '/org.hypercerts.claim.activity/';
function updateLink(u) {
  const a = u.on.find((x) => x.startsWith(`at://${u.did}${ACTIVITY}`));
  return a ? `${CERTIFIED_PAGE}/${u.did}/activity/${encodeURIComponent(a.split(ACTIVITY)[1])}` : `${CERTIFIED_PAGE}/${u.did}`;
}

/** Every at:// pointer in a record's top-level fields, with the field it sits in. */
function pointers(value) {
  const out = [];
  for (const [field, v] of Object.entries(value)) {
    for (const x of Array.isArray(v) ? v : [v]) if (typeof x === 'string' && x.startsWith('at://')) out.push({ field, to: x });
  }
  return out;
}

/** Whether a record's subject is one of these accounts, or something in its repository. */
function pointsAt(subject, dids) {
  const s = typeof subject === 'string' ? subject : subject?.uri;
  const did = typeof s === 'string' ? /^(?:at:\/\/)?(did:[^/]+)/.exec(s)?.[1] : undefined;
  return did !== undefined && dids.has(did);
}

/** Each account the index reads, with the addresses it publishes of itself: its profile's site and instance, and the urls of its
 *  Certified organisation record. Read as published, whatever else of the record is shown: a request may name any of them. */
export function accountsIn(db) {
  const sites = new Map();
  for (const r of db.prepare('SELECT did, record_json FROM records WHERE collection IN (?, ?)').all(PROFILE, ORGANISATION)) {
    try {
      const v = JSON.parse(r.record_json);
      const urls = Array.isArray(v?.urls) ? v.urls.map((u) => u?.url) : [];
      sites.set(r.did, [...(sites.get(r.did) ?? []), ...[v?.homepage, v?.instance, ...urls].filter((s) => typeof s === 'string')]);
    } catch { /* not a record */ }
  }
  return db.prepare('SELECT name, did FROM members ORDER BY name').all().map((m) => ({ name: m.name, did: m.did, sites: sites.get(m.did) ?? [] }));
}
/** Accounts and Certified's groups as one thing for each DID, with all its addresses: one request, one group, every file. */
export function byAccount(accounts, groups) {
  const of = new Map();
  for (const { did, sites } of [...accounts, ...groups.map((g) => ({ did: g.did, sites: [g.site] }))]) if (did) of.set(did, [...(of.get(did) ?? []), ...sites]);
  return [...of].map(([did, sites]) => ({ dids: [did], sites }));
}

/**
 * The snapshot's files, as a Map of path → JSON value.
 *   now       when the snapshot is written (a Date); the reading time is the rebuild's (`meta.rebuilt_at`), else now
 *   previous  the previous snapshot: { readAt, lastWithdrawal, firstSeen: Map<uri, iso> }, or null for a first reading
 *   leaveOut  DIDs the keeper was asked to leave out: not listed, nothing read
 *   shelves   [{ name, title, libraries: [{ did, domains: [..] }] }]
 *   cites     write the "cites" lines on shelves (SHELVES.md item 3; waits for its own word, so off by default)
 *   certified a reading of Certified's public records (certified.mjs), or null: written to certified/
 *   libraries a reading of libraries' plain files (libraries.mjs), or null: written to libraries/
 *   leaveOff  who asked to be left off: { dids, sites, checked } (leave-off.mjs). One that can't be told stops the writing
 *   lately    how many records "published lately" holds
 */
export function snapshotFiles(db, { now = new Date(), previous = null, leaveOut = [], shelves = [], cites = false, lately = 50, certified = null, libraries = null, leaveOff = {} } = {}) {
  const writtenAt = now.toISOString();
  const readAt = getMeta(db, 'rebuilt_at') ?? writtenAt;
  const left = new Set([...leaveOut, ...(leaveOff.dids ?? [])]);
  const rows = db.prepare('SELECT uri, did, collection, rkey, cid, record_json, indexed_at FROM records ORDER BY uri').all();
  for (const r of rows) {
    const person = PERSON_COLLECTIONS.find((p) => r.collection.startsWith(p));
    if (person) throw new Error(`refusing to write a snapshot: ${r.collection} is a record type about persons (the snapshot shows organisations only)`);
  }
  const parsed = rows.flatMap((r) => {
    try {
      const value = JSON.parse(r.record_json);
      if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
      const taken = (v) => { const { value: clean, fields } = scrub(v); return [{ ...r, value: clean, withheld: fields }]; };
      if (r.collection === HIERARCHY || r.collection === OS_PROFILE) {
        // Kept by open-social.mjs's rule here too, whatever an older index stored.
        const read = asRead(r.collection, value);
        return read === null ? [] : taken(read);
      }
      if (r.collection !== ORGANISATION) return taken(value);
      if (value.visibility !== undefined && value.visibility !== 'public') return [];
      return taken(Object.fromEntries(ORGANISATION_FIELDS.filter((k) => Object.hasOwn(value, k)).map((k) => [k, value[k]])));
    } catch { return []; }
  });

  const nobody = new Set(parsed.filter((r) => r.collection === PROFILE && r.rkey === 'self' && r.value.connecting === 'nobody').map((r) => r.did));
  const asked = { ...leaveOff, dids: [...left, ...nobody] };
  const everyone = byAccount(accountsIn(db), certified?.groups ?? []);
  notLeftOff(everyone, asked, (t) => t);
  for (const t of everyone) if (!nobody.has(t.dids[0]) && leaveOffAnswer(t, asked) === 'off') left.add(t.dids[0]);
  const members = db.prepare('SELECT name, did, handle, source, pds FROM members ORDER BY name').all().filter((m) => !(m.did && left.has(m.did)));
  const listed = new Set(members.map((m) => m.did).filter(Boolean));
  const pdsOf = new Map(members.map((m) => [m.did, m.pds]));
  const nameOf = new Map(members.filter((m) => m.did).map((m) => [m.did, m.name]));
  const seenBefore = previous?.firstSeen ?? new Map();

  const quiet = new Set([...left, ...nobody]);
  const kept = parsed
    .filter((r) => listed.has(r.did) && !nobody.has(r.did) && !pointsAt(r.value.subject, quiet) && !pointsAt(r.value.counterpartyDid, quiet))
    // New to the index: when it stored the record (the rebuild, or the moment index:follow saw it arrive).
    .map((r) => ({ ...r, firstSeen: seenBefore.get(r.uri) ?? r.indexed_at ?? readAt }))
    .sort(byUri);
  const keptUris = new Set(kept.map((r) => r.uri));
  const off = { ...leaveOff, dids: [...left, ...nobody] };
  const cert = certified ? withoutLeftOff(certified, off) : null;
  const libs = librariesShown(libraries?.libraries ?? [], off).map((l) => {
    const own = (n) => l.did !== null && n.atUri !== null && n.atUri.startsWith(`at://${l.did}/`) && keptUris.has(n.atUri);
    for (const n of l.notes) checkNote(l, n, libraries.readAt);
    return {
      ...l,
      alsoHeld: l.notes.filter(own).map((n) => ({ uri: n.atUri, link: n.short.link, publicUse: n.publicUse, review: n.review })),
      notes: l.notes.filter((n) => !own(n)).map((n) => {
        const firstSeen = previous?.libraries?.get(n.short.link) ?? libraries.readAt;
        const { group, link, date, dateKind } = n.short;
        return { ...n, short: { title: titleShown(l, n), group, link, ...(date ? { date, dateKind } : { date: firstSeen, dateKind: 'firstSeen' }) }, firstSeen };
      }),
    };
  });
  const libNow = new Set(libs.flatMap((l) => [...l.notes.map((n) => n.short.link), ...l.alsoHeld.map((h) => h.link)]));
  // Only the accounts shown: one left off is in nobody's list. Accounts are never merged by name.
  const sharing = new Map();
  for (const g of cert?.groups ?? []) sharing.set(nameKey(g.name), [...(sharing.get(nameKey(g.name)) ?? []), g.did].sort());
  const certNow = new Set(cert ? [...cert.groups.map((g) => g.did), ...cert.updates.map((u) => u.uri)] : []);
  const withdrawn = [...seenBefore.keys()].some((uri) => !keptUris.has(uri)) || [...(previous?.certified ?? [])].some((x) => !certNow.has(x)) || [...(previous?.libraries?.keys() ?? [])].some((x) => !libNow.has(x));
  const lastWithdrawal = withdrawn ? readAt : previous?.lastWithdrawal ?? null;

  // Writing the same reading again adds no order: it is a first reading until a second one.
  const firstReading = previous === null || (previous.firstReading === true && previous.readAt === readAt);

  /** The short form every record has (decided 28 Nov 2026): whose, when, and where it was published. Not its title, which is the
   *  group's own words and can name people: that is under `asPublished` with the rest. */
  const shortOf = (r) => ({ ...dateOf(r), group: nameOf.get(r.did) ?? null, link: recordLink(pdsOf.get(r.did), r) });

  const files = new Map();
  const byCollection = new Map();
  for (const r of kept) {
    if (!byCollection.has(r.collection)) byCollection.set(r.collection, []);
    byCollection.get(r.collection).push({ uri: r.uri, did: r.did, cid: r.cid ?? null, firstSeen: r.firstSeen, short: shortOf(r), value: r.value, ...(r.withheld.length ? { withheld: r.withheld } : {}) });
  }
  for (const [collection, records] of [...byCollection].sort(([a], [b]) => (a < b ? -1 : 1))) {
    files.set(`records/${collection}.json`, { note: NOTE, asPublished: ['records[].value'], readAt, collection, records });
  }

  const count = new Map();
  for (const r of kept) count.set(r.did, (count.get(r.did) ?? 0) + 1);
  let collections = [];
  try { collections = JSON.parse(getMeta(db, 'patterns') ?? '[]'); } catch { collections = []; }
  if (collections.includes(HIERARCHY)) {
    files.set('links/open-social.json', { note: OPEN_SOCIAL_NOTE, readAt, pairs: hierarchyPairs(kept) });
  }
  if (collections.some((p) => p === LINK || (p.endsWith('*') && LINK.startsWith(p.slice(0, -1))))) {
    // Each listed account's records as kept above (the core reads only its own link records among them); an account
    // the index could not read (no PDS) has no reading.
    const readings = new Map(members.filter((m) => m.did && !nobody.has(m.did)).map((m) => [m.did, m.pds
      ? { records: kept.filter((r) => r.did === m.did).map((r) => ({ uri: r.uri, value: r.value })), readAt }
      : null]));
    files.set('links/state.json', { note: LINK_STATE_NOTE, readAt, links: networkLinks(readings, { previous: previous?.links ?? [] }) });
  }
  files.set('snapshot.json', {
    note: NOTE,
    readAt,
    writtenAt,
    firstReading,
    lastWithdrawal,
    collections,
    accounts: members.map((m) => ({
      name: m.name, did: m.did ?? null, handle: m.handle ?? null, pds: m.pds ?? null, source: m.source ?? null,
      records: m.did ? count.get(m.did) ?? 0 : 0,
      ...(m.did && nobody.has(m.did) ? { connecting: 'nobody' } : {}),
    })),
    ...(cert ? { certified: { readAt: cert.readAt, scope: cert.scope, accounts: cert.groups.length, distinctNames: sharing.size, accountsSharingAName: cert.groups.filter((g) => sharing.get(nameKey(g.name)).length > 1).length, updates: cert.updates.length, ...(cert.places ? { places: cert.places } : {}), left: cert.left } } : {}),
    ...(libraries ? { libraries: libs.map((l) => ({ name: l.name, title: l.title, home: l.home, status: l.status, readAt: libraries.readAt, notes: l.notes.length })) } : {}),
    rebuild: REBUILD,
  });

  for (const l of libs) {
    files.set(`libraries/${l.name}.json`, { note: LIBRARY_NOTE, asPublished: ['notes[].asPublished'], readAt: libraries.readAt, name: l.name, title: l.title, home: l.home, own: l.own === true, status: l.status, notes: l.notes, alsoHeld: l.alsoHeld });
  }
  if (cert) {
    files.set('certified/groups.json', {
      note: `${CERTIFIED_NOTE} Each entry is an account. \`sameName\` lists the other accounts with the same name, which may or may not be the same group.`, asPublished: ['groups[].asPublished'], readAt: cert.readAt,
      groups: cert.groups.map((g) => ({ did: g.did, name: g.name, types: g.types, site: g.site, place: isPlace(g.place) ? { name: g.place.name, lat: g.place.lat, lon: g.place.lon } : null, sameName: sharing.get(nameKey(g.name)).filter((d) => d !== g.did), short: { date: null, dateKind: null, group: g.name, link: `${CERTIFIED_PAGE}/${g.did}` }, asPublished: { about: g.about } })),
    });
    const groupName = new Map(cert.groups.map((g) => [g.did, g.name]));
    files.set('certified/updates.json', {
      note: CERTIFIED_NOTE, asPublished: ['updates[].asPublished'], readAt: cert.readAt,
      updates: cert.updates.map(({ uri, did, on, title, text, date }) => ({ uri, did, on, short: { date, dateKind: date ? 'created' : null, group: groupName.get(did), link: updateLink({ did, on }) }, asPublished: { title, text } })),
    });
  }

  const row = (r) => ({ uri: r.uri, did: r.did, account: nameOf.get(r.did) ?? null, collection: r.collection, short: shortOf(r), asPublished: { title: titleOf(r.value), summary: summaryOf(r.value) } });
  const notes = kept.filter((r) => !BOOKKEEPING.has(r.collection));
  const dated = notes.map((r) => ({ ...row(r), ...dateOf(r) }))
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : byUri(a, b)))
    .slice(0, lately);
  files.set('lately.json', { note: NOTE, asPublished: ['records[].asPublished'], readAt, firstReading, records: dated });
  files.set('search.json', { note: NOTE, asPublished: ['rows[].asPublished'], readAt, rows: kept.map((r) => ({ ...row(r), subject: str(r.value.domain) })) });

  for (const shelf of shelves) {
    if (!SHELF_NAME.test(shelf.name ?? '')) throw new Error(`a collection’s name is lowercase letters, digits and '-': ${JSON.stringify(shelf.name)}`);
    for (const lib of shelf.libraries ?? []) {
      if (!listed.has(lib.did)) throw new Error(`collection ${shelf.name}: ${lib.did} is not an account the index reads`);
    }
    const libraries = (shelf.libraries ?? []).filter((lib) => !nobody.has(lib.did)).map((lib) => {
      const domains = new Set(lib.domains ?? []);
      const records = notes.filter((r) => r.did === lib.did && domains.has(str(r.value.domain)));
      return { did: lib.did, account: nameOf.get(lib.did), records };
    });
    const on = libraries.flatMap((l) => l.records);
    const onUris = new Set(on.map((r) => r.uri));
    const sameSource = [];
    for (let i = 0; i < on.length; i++) {
      for (let j = i + 1; j < on.length; j++) {
        const [a, b] = [on[i], on[j]].sort(byUri);
        const shared = sources(a.value).find((s) => sources(b.value).includes(s));
        if (shared) sameSource.push({ a: a.uri, b: b.uri, source: shared });
      }
    }
    const out = {
      note: NOTE, asPublished: ['libraries[].records[].asPublished'], readAt, name: shelf.name, title: shelf.title ?? shelf.name,
      libraries: libraries.map((l) => ({ did: l.did, account: l.account, records: l.records.map((r) => ({ ...row(r), subject: str(r.value.domain), ...dateOf(r) })) })),
      sameSource: sameSource.sort((x, y) => byUri({ uri: x.a + x.b }, { uri: y.a + y.b })),
    };
    if (cites) {
      out.cites = on.flatMap((r) => pointers(r.value).filter((p) => p.to !== r.uri && onUris.has(p.to)).map((p) => ({ from: r.uri, to: p.to, field: p.field })))
        .sort((x, y) => byUri({ uri: x.from + x.to }, { uri: y.from + y.to }));
    }
    files.set(`shelves/${shelf.name}.json`, out);
  }
  return files;
}

// ---- On disk ----------------------------------------------------------------------------------------------------------

/** The previous snapshot in a folder, as snapshotFiles takes it, or null when the folder holds none. */
export function readPrevious(dir) {
  let s;
  try { s = JSON.parse(readFileSync(path.join(dir, 'snapshot.json'), 'utf8')); } catch { return null; }
  if (!s || typeof s !== 'object' || typeof s.readAt !== 'string') return null;
  const firstSeen = new Map();
  let files = [];
  try { files = readdirSync(path.join(dir, 'records')).filter((f) => f.endsWith('.json')).sort(); } catch { files = []; }
  for (const f of files) {
    let body;
    try { body = JSON.parse(readFileSync(path.join(dir, 'records', f), 'utf8')); } catch { continue; }
    for (const r of Array.isArray(body?.records) ? body.records : []) {
      if (typeof r?.uri === 'string' && typeof r.firstSeen === 'string') firstSeen.set(r.uri, r.firstSeen);
    }
  }
  const certified = new Set();
  for (const [f, key, id] of [['groups', 'groups', 'did'], ['updates', 'updates', 'uri']]) {
    try { for (const x of JSON.parse(readFileSync(path.join(dir, 'certified', `${f}.json`), 'utf8'))[key]) certified.add(x[id]); } catch { /* none */ }
  }
  const libraries = new Map();
  let libFiles = [];
  try { libFiles = readdirSync(path.join(dir, 'libraries')).filter((f) => f.endsWith('.json')); } catch { libFiles = []; }
  for (const f of libFiles) {
    try { for (const n of JSON.parse(readFileSync(path.join(dir, 'libraries', f), 'utf8')).notes) libraries.set(n.short.link, n.firstSeen); } catch { /* none */ }
  }
  let links = [];
  try { const l = JSON.parse(readFileSync(path.join(dir, 'links', 'state.json'), 'utf8')).links; if (Array.isArray(l)) links = l; } catch { /* none */ }
  return { readAt: s.readAt, lastWithdrawal: typeof s.lastWithdrawal === 'string' ? s.lastWithdrawal : null, firstReading: s.firstReading === true, firstSeen, certified, libraries, links };
}

/** Whether git would keep a file at this path: inside a working tree and not ignored. Outside any repository: no. */
export function gitWouldKeep(probe) {
  let dir = path.dirname(probe);
  while (!existsSync(dir)) dir = path.dirname(dir);
  try {
    execFileSync('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], { stdio: 'pipe' });
  } catch { return false; }
  try {
    execFileSync('git', ['-C', dir, 'check-ignore', '-q', probe], { stdio: 'pipe' });
    return false;
  } catch (err) {
    if (err.status === 1) return true;
    throw new Error(`refusing to write a snapshot: git check-ignore failed for ${probe} (${err.message})`);
  }
}

/**
 * Write the files into `out`, replacing whatever snapshot was there: the new set is written beside it, then swapped in,
 * and the old set removed, so a file the new reading has no use for does not survive. snapshot.json gains `files`, a
 * SHA-256 of each other file. Refused: a path that holds anything but a snapshot, and a path git would keep (a
 * snapshot is never committed: git's history would keep a withdrawn record).
 */
export function writeSnapshot(files, out) {
  const dir = path.resolve(out);
  if (existsSync(dir)) {
    const isDir = statSync(dir).isDirectory();
    const entries = isDir ? readdirSync(dir) : null;
    if (!isDir || (entries.length > 0 && !entries.includes('snapshot.json'))) {
      throw new Error(`refusing to write a snapshot into ${dir}: it is not a snapshot folder`);
    }
  }
  if (gitWouldKeep(path.join(dir, 'snapshot.json'))) {
    throw new Error(`refusing to write a snapshot into ${dir}: git would keep it there (inside a repository and not ignored)`);
  }
  for (const [rel, value] of files) {
    if (anyContact(value)) throw new Error(`refusing to write a snapshot: ${rel} holds something shaped like an email or a phone number`);
    const problem = edgeProblem(rel, value);
    if (problem) throw new Error(`refusing to write a snapshot: ${rel} ${problem}`);
  }
  const stamp = `${process.pid}-${Date.now()}`;
  const next = `${dir}.writing-${stamp}`;
  const old = `${dir}.old-${stamp}`;
  const sums = {};
  try {
    for (const [rel, value] of files) {
      if (rel === 'snapshot.json') continue;
      const file = path.join(next, rel);
      mkdirSync(path.dirname(file), { recursive: true });
      const text = `${JSON.stringify(value, null, 2)}\n`;
      writeFileSync(file, text);
      sums[rel] = createHash('sha256').update(text).digest('hex');
    }
    const head = files.get('snapshot.json');
    if (!head) throw new Error('refusing to write a snapshot without snapshot.json');
    mkdirSync(next, { recursive: true });
    const sorted = Object.fromEntries(Object.entries(sums).sort(([a], [b]) => (a < b ? -1 : 1)));
    writeFileSync(path.join(next, 'snapshot.json'), `${JSON.stringify({ ...head, files: sorted }, null, 2)}\n`);
    if (existsSync(dir)) renameSync(dir, old);
    renameSync(next, dir);
  } catch (err) {
    rmSync(next, { recursive: true, force: true });
    if (existsSync(old) && !existsSync(dir)) renameSync(old, dir);
    throw err;
  }
  rmSync(old, { recursive: true, force: true });
  return { out: dir, files: Object.keys(sums).length + 1 };
}

// ---- The command: npm run index:snapshot -- [--db <file>] [--out <dir>] [--leave-off <file>] [--certified <file>] [--libraries <file>] [--shelves <file>] [--cites]

const VALUED = { '--db': 'db', '--out': 'out', '--leave-out': 'leaveOut', '--leave-off': 'leaveOut', '--certified': 'certified', '--libraries': 'libraries', '--shelves': 'shelves' };
export function parseSnapshotArgs(argv) {
  const got = { db: null, out: null, leaveOut: null, shelves: null, cites: false, certified: null, libraries: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cites') { got.cites = true; continue; }
    if (!(a in VALUED)) throw new Error(`unknown argument: ${a}`);
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
    if (got[VALUED[a]] !== null) throw new Error(`${a}: give one only`);
    got[VALUED[a]] = v;
    i++;
  }
  return got;
}

const readJsonFile = (file, key) => {
  const body = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(body?.[key])) throw new Error(`${file}: expected { "${key}": [...] }`);
  return body[key];
};

async function main(argv) {
  const args = parseSnapshotArgs(argv);
  const config = loadConfig();
  const dbFile = path.resolve(args.db ?? config.dbPath);
  const out = path.resolve(args.out ?? path.join(INDEX_DIR, 'data', 'snapshot'));
  if (!existsSync(dbFile)) throw new Error(`no index at ${dbFile}: run npm run index:rebuild first`);
  const db = openDb(dbFile, { readOnly: true });
  try {
    const now = new Date();
    const off = args.leaveOut ? readLeaveOff(args.leaveOut) : { dids: [], sites: [], checked: [] };
    const files = snapshotFiles(db, {
      now,
      previous: readPrevious(out),
      leaveOff: off,
      libraries: args.libraries ? checkLibraries(JSON.parse(readFileSync(args.libraries, 'utf8')), now) : null,
      certified: args.certified ? checkReading(JSON.parse(readFileSync(args.certified, 'utf8')), now) : null,
      shelves: args.shelves ? readJsonFile(args.shelves, 'shelves') : [],
      cites: args.cites,
    });
    const res = writeSnapshot(files, out);
    const s = files.get('snapshot.json');
    console.log(`snapshot: ${res.out} (${res.files} files, ${s.accounts.reduce((n, a) => n + a.records, 0)} records, read ${s.readAt}${s.lastWithdrawal === s.readAt ? ', a withdrawal applied' : ''})`);
  } finally { db.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => { console.error(err.message); process.exitCode = 1; });
}
