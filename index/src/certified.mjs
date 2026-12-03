// Certified's public records, as a portal may show them (index/docs/READS.md §2 and §4). Reads api.hypercerts.dev and
// Certified's organisation labeler by GET, with no sign-in. Organisations only; what their own labels call a test is
// dropped; every field is copied by name, so an address, a legal name or a field added later never comes through.
// If any part cannot be read, the whole reading fails: half a reading would show test data, or drop groups, silently.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDEX_DIR } from './config.mjs';
import { countryOf, countryOfCode, looksLikeAddress } from './country.mjs';
import { notLeftOff } from './leave-off.mjs';
import { cutPoint, holdsPosition, onGrid } from './position.mjs';
import { holdsContact } from './scrub.mjs';

export const API = 'https://api.hypercerts.dev';
/** Certified's organisation labeler. Only labels from its own DID count. The endpoint is trusted; signatures are not checked. */
export const LABELER = { base: 'https://orglabeler-production.up.railway.app', did: 'did:plc:pswneepkd5lesumj7ejmkbal' };
/** Certified's activity labeler: asked only for groups the organisation labeler says nothing about. */
export const ACTIVITY_LABELER = { base: 'https://activitylabeler.hypercerts.dev', did: 'did:plc:antf7bsm6f4ohkqfdckefyt7' };
/** The one host a point's blob is asked of. A host an account names is never asked. */
export const BLOB_HOST = 'https://certified.one';
/** The organisation labeler's words for a real group. Its word wins over the activity labeler's guess about one record. */
const REAL = ['standard', 'high-quality'];
const BLOB_MAX = 64;
/** More unread points than this share fails the reading: a globe must not empty silently. */
const UNREAD_SHARE = 0.2;
const USER_AGENT = 'org-os-network-index (read-only)';
const SCOPES = ['posting', 'all'];
const TEXT_MAX = 300;
const MAX_PAGES = 500;
const ACTIVITY = 'org.hypercerts.claim.activity';
const POINTERS = new Set([ACTIVITY, 'org.hypercerts.collection']);
const ATTACHMENT = 'org.hypercerts.context.attachment';
const LOCATION = 'app.certified.location';

const str = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

async function get(fetchImpl, base, op, params) {
  const url = new URL(`/xrpc/${op}`, base);
  for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : [v]) url.searchParams.append(k, String(x));
  let res;
  try {
    res = await fetchImpl(url.href, { method: 'GET', redirect: 'error', credentials: 'omit', headers: { accept: 'application/json', 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  } catch (err) { throw new Error(`${op} could not be reached (${err?.name ?? 'network error'})`); }
  if (!res.ok) throw new Error(`${op} answered HTTP ${res.status}`);
  try { return await res.json(); } catch { throw new Error(`${op} answered something that is not JSON`); }
}

async function listAll(fetchImpl, base, op, params, key, { emptyEnds = false } = {}) {
  const out = [];
  const seen = new Set();
  let cursor;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await get(fetchImpl, base, op, { ...params, ...(cursor ? { cursor } : {}) });
    if (!Array.isArray(body?.[key])) throw new Error(`${op} answered without a list of ${key}`);
    for (const x of body[key]) out.push(x);
    if (!body.cursor || (emptyEnds && body[key].length === 0)) return out;
    if (seen.has(body.cursor)) throw new Error(`${op} repeated a cursor; stopping`);
    seen.add(body.cursor);
    cursor = body.cursor;
  }
  throw new Error(`${op} did not finish in ${MAX_PAGES} pages`);
}

/** What the organisation labeler says now: the DIDs it marks `likely-test`, and those it marks as real. */
export async function readLabels(fetchImpl, now) {
  const all = await listAll(fetchImpl, LABELER.base, 'com.atproto.label.queryLabels', { uriPatterns: '*', limit: 250 }, 'labels', { emptyEnds: true });
  if (!all.some((l) => isObject(l) && l.src === LABELER.did)) throw new Error('the labeler gave no labels of its own: not read as "nothing is a test"');
  return { tests: labelled(all, LABELER.did, ['likely-test'], now), real: labelled(all, LABELER.did, REAL, now) };
}

/** The addresses one labeler gives any of these words now: its latest, when neither withdrawn nor expired. */
function labelled(labels, src, vals, now) {
  const latest = new Map();
  for (const l of labels) {
    if (!isObject(l) || l.src !== src || typeof l.uri !== 'string' || !vals.includes(l.val)) continue;
    const key = `${l.val} ${l.uri}`;
    const before = latest.get(key);
    if (!before || String(l.cts ?? '') >= String(before.cts ?? '')) latest.set(key, l);
  }
  const expired = (l) => typeof l.exp === 'string' && Date.parse(l.exp) <= now.getTime();
  return new Set([...latest.values()].filter((l) => l.neg !== true && !expired(l)).map((l) => l.uri));
}

/** Which of these activities the activity labeler marks as tests: asked by exact address, 25 at a time. */
async function readTestActivities(fetchImpl, uris, now) {
  const tests = new Set();
  const list = [...new Set(uris)].filter((u) => !u.includes('*')).sort();
  for (let i = 0; i < list.length; i += 25) {
    const labels = await listAll(fetchImpl, ACTIVITY_LABELER.base, 'com.atproto.label.queryLabels', { uriPatterns: list.slice(i, i + 25), limit: 250 }, 'labels', { emptyEnds: true });
    for (const u of labelled(labels, ACTIVITY_LABELER.did, ['likely-test'], now)) tests.add(u);
  }
  return tests;
}

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
/** The address a raw blob has: CIDv1, raw, sha-256, base32. */
export function blobCid(bytes) {
  const all = [1, 0x55, 0x12, 32, ...createHash('sha256').update(bytes).digest()];
  let out = 'b', acc = 0, bits = 0;
  for (const b of all) {
    acc = (acc << 8) | b; bits += 8;
    while (bits >= 5) { bits -= 5; out += B32[(acc >> bits) & 31]; acc &= (1 << bits) - 1; }
  }
  return bits > 0 ? out + B32[(acc << (5 - bits)) & 31] : out;
}

/** The blob's text, checked against its own address, or null when it can't be read whole and true. */
async function readPoint(fetchImpl, { did, cid }) {
  const url = new URL('/xrpc/com.atproto.sync.getBlob', BLOB_HOST);
  url.searchParams.set('did', did);
  url.searchParams.set('cid', cid);
  try {
    const res = await fetchImpl(url.href, { method: 'GET', redirect: 'error', credentials: 'omit', headers: { accept: 'text/plain', 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return null;
    const chunks = [];
    let n = 0;
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        n += value.length;
        if (n > BLOB_MAX) { await reader.cancel(); return null; }
        chunks.push(value);
      }
    }
    const bytes = Buffer.concat(chunks);
    return blobCid(bytes) === cid ? bytes.toString('utf8') : null;
  } catch { return null; }
}

/** A name for comparing: letter forms, case and spaces aside. The same name does not make two accounts the same group. */
export const nameKey = (name) => name.normalize('NFKC').toUpperCase().toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();

function countPlaces(groups) {
  const points = groups.filter((g) => g.place?.lat != null).length;
  const none = groups.filter((g) => !g.place).length;
  return { points, countryOnly: groups.length - points - none, none };
}

/** The text, or null when it holds something shaped like an email, a phone number or a position: left out whole, never edited. */
const clean = (s) => (s === null || holdsContact(s) || holdsPosition(s) ? null : s);
const cut = (s) => (s !== null && s.length > TEXT_MAX ? `${s.slice(0, TEXT_MAX - 1)}…` : s);
const text = (v) => cut(clean(str(v)));
const proseOf = (v) => str(v) ?? (isObject(v) ? str(v.value) : null);

/** An update's words: its paragraphs, headings and list items, or a plain string. */
function bodyOf(v) {
  if (!isObject(v) || !Array.isArray(v.blocks)) return proseOf(v);
  const out = [];
  for (const b of v.blocks) {
    const own = str(b?.block?.plaintext);
    if (own) out.push(own);
    for (const c of Array.isArray(b?.block?.children) ? b.block.children : []) { const t = str(c?.content?.plaintext); if (t) out.push(t); }
  }
  return out.length ? out.join('\n\n') : null;
}

const parts = (uri) => { const m = /^at:\/\/([^/\s]+)\/([^/\s]+)\/([^/\s]+)$/.exec(typeof uri === 'string' ? uri : ''); return m ? { did: m[1], collection: m[2] } : null; };
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
/** "lat,lon" as plain decimals in range, cut to the grid, or null. 0,0 is the empty form of a map, not a place. */
function pointIn(text) {
  const m = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text ?? '');
  return m ? asPoint(Number(m[1]), Number(m[2])) : null;
}
const asPoint = (lat, lon) => (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? cutPoint(lat, lon) : null);

/** A published place: its country, from a fixed list, and a point to one decimal degree; with no country, nothing. Only from the
 *  group's own repository, and no outline. `words` is the place as published, often an address: it goes in no reading.
 *  `blob` is where its point is kept when the record holds it in a small text blob: read later, for groups that stay. */
function placeOf(view, did) {
  const p = parts(view?.uri);
  if (!p || p.did !== did || p.collection !== LOCATION || !isObject(view.record)) return { place: null, words: null, blob: null };
  const { locationType, location } = view.record;
  const words = str(view.record.name);
  const s = isObject(location) ? str(location.string) : null;
  const country = countryOf(str(view.record.name)) ?? (locationType === 'country-code' ? countryOfCode(s) : null);
  if (!country) return { place: null, words, blob: null };
  let point = null;
  let blob = null;
  if (locationType === 'coordinate-decimal') {
    point = pointIn(s);
    const b = isObject(location) && isObject(location.blob) ? location.blob : null;
    const cid = b?.ref?.$link;
    if (b && b.mimeType === 'text/plain' && Number.isInteger(b.size) && b.size <= BLOB_MAX && /^bafkrei[a-z2-7]{52}$/.test(cid ?? '')) blob = { did, cid };
  }
  if (s && locationType === 'geojson-point') {
    try { const g = JSON.parse(s); if (g?.type === 'Point' && Array.isArray(g.coordinates)) point = asPoint(num(g.coordinates[1]), num(g.coordinates[0])); } catch { /* not a point */ }
  }
  return { place: { name: country, lat: point?.lat ?? null, lon: point?.lon ?? null }, words, blob };
}

function siteOf(urls) {
  for (const u of Array.isArray(urls) ? urls : []) {
    try {
      const url = new URL(str(u?.url) ?? '');
      if (url.protocol === 'https:' && !url.username && !url.password && clean(url.href)) return url.href;
    } catch { /* not an address */ }
  }
  return null;
}

/**
 * Read Certified's public records: { readAt, scope, groups, updates, left }.
 *   scope     'posting': groups that posted an update; 'all': every organisation in the directory
 *   leaveOff  DIDs that asked to be left off: not returned, only counted
 *   pause     milliseconds between two blob reads
 *   onPlace   called with each place's words while reading; they are in nothing that is returned
 * `left` says how many were dropped and why, never which.
 */
export async function readCertified({ fetchImpl = globalThis.fetch, now = () => new Date(), leaveOff = [], scope = 'posting', pause = 50, onPlace = () => {} } = {}) {
  if (!SCOPES.includes(scope)) throw new Error(`scope is one of ${SCOPES.join(', ')}`);
  const at = now();
  const off = new Set(leaveOff);
  const { tests, real: vouched } = await readLabels(fetchImpl, at);
  const updates = (await listAll(fetchImpl, API, 'org.hypercerts.context.listAttachments', { contentTypes: 'update', limit: 100 }, 'attachments'))
    .filter((u) => { const p = parts(u?.uri); return p && p.did === u.did && p.collection === ATTACHMENT && isObject(u.record) && u.record.contentType === 'update'; });

  const views = new Map();
  if (scope === 'all') {
    for (const a of await listAll(fetchImpl, API, 'app.certified.actor.listOrganizations', { limit: 100 }, 'actors')) if (str(a?.did)) views.set(a.did, a);
  }
  const missing = [...new Set(updates.map((u) => u.did))].filter((d) => !views.has(d)).sort();
  for (let i = 0; i < missing.length; i += 100) {
    const batch = missing.slice(i, i + 100);
    const body = await get(fetchImpl, API, 'app.certified.actor.getOrganizations', { actors: batch });
    if (!Array.isArray(body?.organizations)) throw new Error('app.certified.actor.getOrganizations answered without a list of organizations');
    const found = new Map(body.organizations.filter((o) => isObject(o?.organization)).map((o) => [o.actor, o.organization]));
    for (const d of batch) views.set(d, found.get(d) ?? null);
  }

  const left = { leftOff: 0, noOrganisation: 0, notPublic: 0, likelyTest: 0, unnamed: 0, testUpdates: 0, onlyTestUpdates: 0 };
  const blobs = new Map();
  const groups = new Map();
  for (const [did, view] of views) {
    const record = view?.organization?.record;
    if (off.has(did)) { left.leftOff++; continue; }
    if (!isObject(record) || view.did !== did) { left.noOrganisation++; continue; }
    if (record.visibility !== undefined && record.visibility !== 'public') { left.notPublic++; continue; }
    if (tests.has(did)) { left.likelyTest++; continue; }
    const profile = isObject(view.profile?.record) ? view.profile.record : {};
    const name = text(profile.displayName);
    if (!name || looksLikeAddress(name)) { left.unnamed++; continue; }
    const { place, words, blob } = placeOf(view.location, did);
    if (words) onPlace(words);
    if (blob) blobs.set(did, blob);
    groups.set(did, {
      did, name,
      about: text(proseOf(record.longDescription) ?? proseOf(profile.description)),
      types: (Array.isArray(record.organizationType) ? record.organizationType : []).filter((t) => typeof t === 'string' && /^[a-z][a-z-]{0,39}$/.test(t)),
      site: siteOf(record.urls),
      place,
    });
  }

  const kept = updates.filter((u) => groups.has(u.did)).map(({ uri, did, record: r }) => ({
    uri, did,
    date: str(r.createdAt) && !Number.isNaN(Date.parse(r.createdAt)) ? new Date(r.createdAt).toISOString() : null,
    title: text(r.title),
    text: text(bodyOf(r.description)),
    on: (Array.isArray(r.subjects) ? r.subjects : []).map((s) => s?.uri).filter((x) => { const p = parts(x); return p && p.did === did && POINTERS.has(p.collection); }),
  }));
  const testActivities = await readTestActivities(fetchImpl, kept.filter((u) => !vouched.has(u.did)).flatMap((u) => u.on).filter((u) => parts(u).collection === ACTIVITY), at);
  const real = kept.filter((u) => !u.on.some((x) => testActivities.has(x)));
  left.testUpdates = kept.length - real.length;
  if (scope === 'posting') {
    const posting = new Set(real.map((u) => u.did));
    for (const did of new Set(kept.map((u) => u.did))) if (!posting.has(did)) { groups.delete(did); left.onlyTestUpdates++; }
  }

  let asked = 0;
  let unread = 0;
  for (const [did, blob] of blobs) {
    const g = groups.get(did);
    if (!g) continue;
    if (asked++ > 0 && pause) await new Promise((done) => setTimeout(done, pause));
    const words = await readPoint(fetchImpl, blob);
    if (words === null) unread++;
    const point = pointIn(words);
    if (point) Object.assign(g.place, point);
  }
  if (unread > asked * UNREAD_SHARE) throw new Error(`${unread} of ${asked} places could not be read: not written, so a globe does not empty silently`);

  real.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (a.uri < b.uri ? -1 : 1));
  const sorted = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'en') || (a.did < b.did ? -1 : 1));
  const places = { ...countPlaces(sorted), unread };
  return { readAt: at.toISOString(), scope, groups: sorted, updates: real, places, left };
}

// ---- The keeper's list, the reading kept on disk, and the command ---------------------------------------------------

const DID = /^did:(plc|web):[a-zA-Z0-9._:%-]+$/;
/** The keeper's leave-off file: { dids, sites, checked } (index/docs/LEAVE-OFF.md). Anything else is refused, and no message repeats what it holds. */
export function readLeaveOff(file) {
  let body;
  try { body = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error('the leave-off file could not be read as JSON'); }
  const https = (s) => { try { return new URL(s).protocol === 'https:'; } catch { return false; } };
  const ok = isObject(body) && Array.isArray(body.dids) && Object.keys(body).every((k) => ['dids', 'sites', 'checked', 'note'].includes(k))
    && body.dids.every((d) => typeof d === 'string' && DID.test(d))
    && ['sites', 'checked'].every((k) => body[k] === undefined || (Array.isArray(body[k]) && body[k].every((s) => typeof s === 'string' && https(s))));
  if (!ok) throw new Error('the leave-off file must be { "dids": [DIDs], "sites": [https addresses], "checked": [https addresses] }');
  return { dids: body.dids, sites: body.sites ?? [], checked: body.checked ?? [] };
}

const DAY = 24 * 60 * 60 * 1000;
/** Whether a reading holds no point finer than the grid and no place's words. One made before 29 Nov 2026 holds both. */
export const isCut = (reading) => !reading.groups.some((g) => (isObject(g) && Object.hasOwn(g, 'placeWords')) || (isObject(g?.place) && [g.place.lat, g.place.lon].some((n) => typeof n === 'number' && onGrid(n) !== n)));

/** Refuse a reading that is not one, or not of the last day: a group withdrawn since must not linger in a new snapshot. */
export function checkReading(reading, now) {
  const at = isObject(reading) ? Date.parse(reading.readAt) : NaN;
  if (Number.isNaN(at) || !Array.isArray(reading.groups) || !Array.isArray(reading.updates)) throw new Error('not a reading of Certified: run npm run index:certified');
  if (at - now.getTime() > 5 * 60 * 1000) throw new Error('the Certified reading is from the future');
  if (now.getTime() - at > DAY) throw new Error('the Certified reading is too old (over a day): run npm run index:certified again');
  if (!isCut(reading)) throw new Error('the Certified reading was made before its points were cut to about 10 km and the words of places left out: run npm run index:certified again');
  return reading;
}

/** The reading without anyone who asked to be left off, or whose own profile says not to connect. Counted, never named. */
export function withoutLeftOff(reading, off = {}) {
  const groups = notLeftOff(reading.groups, off, (g) => ({ site: g.site, dids: [g.did] }));
  const shown = new Set(groups.map((g) => g.did));
  return { ...reading, groups, ...(reading.places ? { places: { ...reading.places, ...countPlaces(groups) } } : {}), updates: reading.updates.filter((u) => shown.has(u.did)), left: { ...reading.left, leftOff: (reading.left?.leftOff ?? 0) + reading.groups.length - groups.length } };
}

const VALUED = { '--out': 'out', '--leave-off': 'leaveOff', '--scope': 'scope' };
export function parseCertifiedArgs(argv) {
  const got = { out: null, leaveOff: null, scope: 'posting' };
  for (let i = 0; i < argv.length; i += 2) {
    const [a, v] = [argv[i], argv[i + 1]];
    if (!Object.hasOwn(VALUED, a)) throw new Error(`unknown argument: ${a}`);
    if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
    got[VALUED[a]] = v;
  }
  if (!SCOPES.includes(got.scope)) throw new Error(`--scope is one of ${SCOPES.join(', ')}`);
  return got;
}

async function main(argv) {
  const args = parseCertifiedArgs(argv);
  const { gitWouldKeep } = await import('./snapshot.mjs');
  const out = path.resolve(args.out ?? path.join(INDEX_DIR, 'data', 'certified.json'));
  if (gitWouldKeep(out)) throw new Error(`refusing to write ${out}: git would keep it there (inside a repository and not ignored)`);
  const off = args.leaveOff ? readLeaveOff(args.leaveOff) : { dids: [], sites: [], checked: [] };
  const reading = withoutLeftOff(await readCertified({ leaveOff: off.dids, scope: args.scope }), off);
  mkdirSync(path.dirname(out), { recursive: true });
  const next = `${out}.writing-${process.pid}`;
  writeFileSync(next, `${JSON.stringify(reading, null, 2)}\n`);
  renameSync(next, out);
  console.log(`certified: ${out} (${reading.groups.length} accounts holding ${new Set(reading.groups.map((g) => nameKey(g.name))).size} names, ${reading.groups.filter((g) => g.place?.lat != null).length} with a point, ${reading.updates.length} updates, read ${reading.readAt}; left off or out: ${JSON.stringify(reading.left)})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => { console.error(err.message); process.exitCode = 1; });
}
