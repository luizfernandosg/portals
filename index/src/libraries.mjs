// A library read from the plain files org-os-kms writes (index/docs/READS.md §3): .well-known/knowledge.json and api/. A group
// need not use AT Protocol. Only addresses the keeper lists, only what is under them, only by GET with no sign-in. A
// library behind a sign-in is not public and is not read. Every field is copied by name; what the group wrote itself is
// kept apart, under `asPublished`, from the short form.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLeaveOff } from './certified.mjs';
import { INDEX_DIR } from './config.mjs';
import { notLeftOff } from './leave-off.mjs';
import { holdsContact } from './scrub.mjs';

const USER_AGENT = 'org-os-network-index (read-only)';
const FILE_MAX = 8 * 1024 * 1024;
const NOTES_MAX = 5000;
const DAY = 24 * 60 * 60 * 1000;
/** Types about knowledge. Those that name people or wiring, and any type nobody listed here, are never asked for. */
export const TYPES = ['claim-evidence', 'concept-lineage', 'encyclopedia-entry', 'option-entry', 'resource', 'signal'];
/** The framework's own floor (toolkit-framework publishable.mjs), read again on this side. */
export const PUBLIC_USE = ['ok-with-caveat', 'source-linked-unreviewed', 'reviewed-for-explanation', 'reviewed-for-guidance'];
const NOT_SHOWN = ['held', 'deprecated', 'archived'];
const REVIEWED = ['reviewed', 'field-informed', 'pattern-generating'];
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const DID = /^did:(plc|web):[a-zA-Z0-9._:%-]+$/;

/** What kms puts on a note published on another group's behalf. Any of them, with any value, makes it one. */
const CLAIM_MARKS = ['claim_for', 'claim_status', 'claim_node_did', 'claim_checked_on', 'publisher', 'superseded_by'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const clean = (v) => { const s = str(v); return s === null || holdsContact(s) ? null : s; };
const cut = (s) => (s !== null && s.length > 300 ? `${s.slice(0, 299)}…` : s);
const https = (v) => { try { const u = new URL(str(v) ?? ''); return u.protocol === 'https:' && !u.username && !u.password && !holdsContact(u.href) ? u.href : null; } catch { return null; } };
const bare = (home) => home.replace(/\/+$/, '');

export function homeProblem(home) {
  let u;
  if (typeof home !== 'string' || home !== home.trim() || /[?#]/.test(home)) return 'must be a plain address';
  try { u = new URL(home); } catch { return 'is not an address'; }
  if (u.protocol !== 'https:') return 'must be https';
  if (u.port || u.username || u.password || u.search || u.hash) return 'must be a plain address';
  // A public name: not a bare address, not a name that only means something on the keeper's own network.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(u.hostname) || /\.(local|localhost|internal|lan|home|test|arpa)$/.test(u.hostname)) return 'must be a public name';
  return null;
}

/** The keeper's list of libraries, checked; with no argument, the one shipped with the index. */
export function loadLibraries(list = JSON.parse(readFileSync(path.join(INDEX_DIR, 'libraries.json'), 'utf8')).libraries) {
  if (!Array.isArray(list)) throw new Error('the list of libraries is not a list');
  const seen = new Set();
  return list.map((l) => {
    if (!isObject(l) || !NAME.test(l.name ?? '')) throw new Error('a library name is lowercase letters, digits and "-"');
    if (seen.has(l.name)) throw new Error(`library ${l.name} is listed twice`);
    seen.add(l.name);
    if (!str(l.title)) throw new Error(`library ${l.name} has no title`);
    const problem = typeof l.home === 'string' ? homeProblem(l.home) : 'is missing';
    if (problem) throw new Error(`library ${l.name}: its home ${problem}`);
    if (l.did != null && !DID.test(l.did)) throw new Error(`library ${l.name}: did must be a DID or null`);
    if (l.own !== undefined && typeof l.own !== 'boolean') throw new Error(`library ${l.name}: own must be true or false`);
    return { name: l.name, title: l.title.trim(), home: l.home, did: l.did ?? null, own: l.own === true };
  });
}

/** One JSON file: { status, body }. Throws, naming the library and never repeating its server, when it can't be read. */
async function getJson(fetchImpl, lib, file) {
  const bad = (why) => new Error(`library ${lib.name}: ${file} ${why}`);
  let res;
  try {
    res = await fetchImpl(`${bare(lib.home)}/${file}`, { method: 'GET', redirect: 'error', credentials: 'omit', headers: { accept: 'application/json', 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  } catch (err) { throw bad(`could not be reached (${err?.name ?? 'network error'})`); }
  if (!res.ok) { await res.body?.cancel(); return { status: res.status, body: null }; }
  const chunks = [];
  let n = 0;
  const reader = res.body?.getReader();
  for (;;) {
    const { done, value } = reader ? await reader.read() : { done: true };
    if (done) break;
    n += value.length;
    if (n > FILE_MAX) { await reader.cancel(); throw bad('is too large'); }
    chunks.push(value);
  }
  try { return { status: res.status, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }; } catch { throw bad('is not JSON'); }
}

/** An address as two people can write it: the same scheme, host and path, or null when it is not one. */
const sameForm = (v) => { try { const u = new URL(v); return u.search || u.hash || u.username || u.password ? null : u.href; } catch { return null; } };
/** The home the files give for themselves, from an endpoint that is not under the home asked: named only if it could be one. */
function homeGiven(endpoint) {
  const home = /^(.+)\/api\/[a-z0-9-]+(?:\/\{id\})?\.json$/.exec(typeof endpoint === 'string' ? endpoint : '')?.[1];
  return home !== undefined && homeProblem(home) === null && !holdsContact(home) ? bare(new URL(home).href) : null;
}
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Why a reading shows no note, for the keeper. Never a word of the library's own. */
function whyEmpty(kinds, read, left) {
  if (read === 0 && kinds > 0) return `it lists ${count(kinds, 'kind')} of entry, none of them notes this reads`;
  const all = left.notForPublic + left.held + left.noTitleOrId;
  if (all === 0) return 'its files list no notes';
  const parts = [[left.notForPublic, 'not marked for public use'], [left.held, 'held back'], [left.noTitleOrId, 'without a title or an id']];
  return `it holds ${count(all, 'note')}, none shown: ${parts.filter(([n]) => n > 0).map(([n, words]) => `${n} ${words}`).join(', ')}`;
}

/** A real day, written YYYY-MM-DD, and not after the day of the reading. */
const isDay = (d, readAt) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d && d <= readAt.slice(0, 10);

/** What the note can stand behind. The value is `unclear` where its record says reviewed and drafted with AI, which is what a person
 *  reads; for that it must give the review's day too. Who reviewed it is private, and the library's own to check (READS.md §3). */
function reviewOf(v, readAt) {
  if (!REVIEWED.includes(v.maturity) || v.public_use === 'source-linked-unreviewed') return 'unreviewed';
  if (v.ai_assisted !== true) return 'reviewed';
  return isDay(v.last_reviewed, readAt) ? 'unclear' : 'unreviewed';
}

/** Refuse a note that a reading calls more than it says of itself: no page may show an unreviewed note as reviewed. */
export function checkNote(lib, n, readAt) {
  const ok = PUBLIC_USE.includes(n?.publicUse) && n.review === reviewOf({ maturity: n.maturity, public_use: n.publicUse, ai_assisted: n.aiAssisted, last_reviewed: n.reviewDay }, readAt)
    && (n.review === 'unclear' || (n.reviewDay ?? null) === null)
    && (n.short?.dateKind !== 'reviewed' || n.review === 'reviewed');
  if (!ok) throw new Error(`library ${lib.name}: a note's review does not follow from its public use, maturity, AI mark and day; not written`);
}

/** The note, or which of the keeper's counts it is left out under. */
function noteOf(lib, type, v, readAt) {
  if (!isObject(v) || v.type !== type || typeof v.id !== 'string' || !ID.test(v.id)) return 'noTitleOrId';
  if (NOT_SHOWN.includes(v.maturity)) return 'held';
  if (!PUBLIC_USE.includes(v.public_use)) return 'notForPublic';
  const title = cut(clean(v.title));
  if (!title) return 'noTitleOrId';
  const day = str(v.last_reviewed);
  const review = reviewOf(v, readAt);
  // A review date is one only on a note that is reviewed: beside any other it would show it as reviewed.
  const date = review === 'reviewed' && day && /^\d{4}-\d{2}-\d{2}/.test(day) && !Number.isNaN(Date.parse(day)) ? day.slice(0, 10) : null;
  return {
    id: v.id,
    type,
    short: { date, dateKind: date ? 'reviewed' : null, group: lib.title, link: `${bare(lib.home)}/api/${type}/${v.id}.json` },
    asPublished: { title, summary: cut(clean(v.summary)) },
    subject: clean(v.domain),
    publicUse: v.public_use,
    maturity: clean(v.maturity),
    aiAssisted: v.ai_assisted === true,
    onBehalf: CLAIM_MARKS.some((k) => Object.hasOwn(v, k)),
    review,
    reviewDay: review === 'unclear' ? v.last_reviewed : null,
    origin: https(v.provenance?.origin) ?? https(v.source_lineage),
    atUri: typeof v.atUri === 'string' && /^at:\/\/did:[a-z]+:[\w.:%-]+\/[\w.-]+\/[\w.:~-]+$/.test(v.atUri) ? v.atUri : null,
  };
}

async function readOne(fetchImpl, lib, readAt) {
  const bad = (why) => new Error(`library ${lib.name}: ${why}`);
  const manifest = await getJson(fetchImpl, lib, '.well-known/knowledge.json');
  const left = { notForPublic: 0, held: 0, noTitleOrId: 0 };
  const says = { name: null, did: null };
  if (manifest.status === 401 || manifest.status === 403) return { status: 'gated', notes: [], why: 'it asks for a sign-in, so it isn’t public', left, says };
  if (manifest.status === 404 || manifest.status === 410) return { status: 'gone', notes: [], why: 'there are no library files at this address', left, says };
  if (manifest.status !== 200) throw bad(`knowledge.json answered HTTP ${manifest.status}`);
  if (!isObject(manifest.body)) throw bad('knowledge.json is not a manifest');
  const index = await getJson(fetchImpl, lib, 'api/index.json');
  if (index.status !== 200) throw bad(`api/index.json answered HTTP ${index.status}`);
  if (!isObject(index.body) || !Array.isArray(index.body.endpoints)) throw bad('api/index.json has no list of endpoints');
  if (DID.test(str(manifest.body.did) ?? '')) says.did = manifest.body.did.trim();
  says.name = clean(str(index.body.name)?.replace(/\s*knowledge API$/, ''));
  const under = `${sameForm(`${bare(lib.home)}/api/`)}`;
  const paths = index.body.endpoints.map((e) => e?.path);
  const here = new Set(paths.map((p) => sameForm(p)).filter((p) => p?.startsWith(under)));
  if (paths.length > 0 && here.size === 0) {
    const elsewhere = paths.map(homeGiven).find((h) => h !== null) ?? null;
    throw Object.assign(bad(`its files say they are at ${elsewhere ?? 'an address this can’t read'}, and not at ${bare(lib.home)}, where they were asked for. Nothing was read`), { elsewhere });
  }
  const kinds = new Set([...here].map((p) => p.slice(under.length).replace(/(\/|\.).*$/, ''))).size;
  let readTypes = 0;
  const notes = [];
  const seen = new Set();
  for (const type of TYPES) {
    // Asked for only by the one address this type has under this home, and only if the library lists exactly that.
    if (!here.has(`${under}${type}.json`)) continue;
    readTypes++;
    const got = await getJson(fetchImpl, lib, `api/${type}.json`);
    if (got.status !== 200) throw bad(`api/${type}.json answered HTTP ${got.status}`);
    if (!isObject(got.body) || !Array.isArray(got.body.items)) throw bad(`api/${type}.json has no list of items`);
    for (const v of got.body.items) {
      const n = noteOf(lib, type, v, readAt);
      if (typeof n === 'string') { left[n]++; continue; }
      if (seen.has(n.short.link)) continue;
      seen.add(n.short.link);
      notes.push(n);
      if (notes.length > NOTES_MAX) throw bad(`holds more than ${NOTES_MAX} notes`);
    }
  }
  notes.sort((a, b) => (a.short.link < b.short.link ? -1 : 1));
  return { status: 'read', notes, why: notes.length > 0 ? null : whyEmpty(kinds, readTypes, left), left, says };
}

/** The libraries nobody asked to leave off: by whole address, by the account the keeper listed, or by the one their own files name. */
export const librariesShown = (libs, off) => notLeftOff(libs, off, (l) => ({ site: l.home, dids: [l.did, l.namesDid] }));

/** One address, read and not kept: what `readLibraries` gives for it, and what the files say of themselves ({ name, did }). */
export async function lookAtLibrary({ home, fetchImpl = globalThis.fetch, now = () => new Date() }) {
  const [lib] = loadLibraries([{ name: 'this-library', title: 'This library', home }]);
  return readOne(fetchImpl, lib, now().toISOString());
}

/** Each library, what came of it, and why it shows nothing: the command's line. */
export const summary = ({ libraries }) => libraries.map((l) => `${l.name}: ${l.status}, ${l.notes.length} notes${l.why ? ` (${l.why})` : ''}`).join('; ') || 'none listed';

/** Read every listed library: { readAt, libraries: [{ name, title, home, did, status, notes, why, left }] }. One that can't be
 *  read fails the whole reading, unless `partial`: then it is there, unread, with no notes. Gated or gone is not a failure; files
 *  that give another address are one, because an empty library withdraws its notes and these say nothing of what the group wants. */
export async function readLibraries({ libraries, fetchImpl = globalThis.fetch, now = () => new Date(), leaveOff = { dids: [], sites: [], checked: [] }, partial = false }) {
  const out = [];
  const readAt = now().toISOString();
  for (const lib of librariesShown(loadLibraries(libraries), leaveOff)) {
    try { const { says, ...found } = await readOne(fetchImpl, lib, readAt); out.push(...librariesShown([{ ...lib, ...found, namesDid: says.did }], leaveOff)); } catch (err) {
      if (!partial) throw err;
      out.push({ ...lib, status: 'unread', notes: [], why: err.message, left: null });
    }
  }
  return { readAt, libraries: out };
}

/** Refuse a reading that is not one, or not of the last day: a withdrawn note must not linger in a new snapshot. */
export function checkLibraries(reading, now) {
  const at = isObject(reading) ? Date.parse(reading.readAt) : NaN;
  if (Number.isNaN(at) || !Array.isArray(reading.libraries) || !reading.libraries.every((l) => isObject(l) && NAME.test(l.name ?? '') && Array.isArray(l.notes) && typeof l.home === 'string')) throw new Error('not a reading of libraries: run npm run index:libraries');
  if (at - now.getTime() > 5 * 60 * 1000) throw new Error('the libraries reading is from the future');
  if (now.getTime() - at > DAY) throw new Error('the libraries reading is too old (over a day): run npm run index:libraries again');
  return reading;
}

const VALUED = { '--out': 'out', '--leave-off': 'leaveOff', '--list': 'list' };
export function parseLibrariesArgs(argv) {
  const got = { out: null, leaveOff: null, list: null, partial: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--partial') { got.partial = true; continue; }
    if (!Object.hasOwn(VALUED, a)) throw new Error(`unknown argument: ${a}`);
    const v = argv[++i];
    if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
    got[VALUED[a]] = v;
  }
  return got;
}

async function main(argv) {
  const args = parseLibrariesArgs(argv);
  const { gitWouldKeep } = await import('./snapshot.mjs');
  const out = path.resolve(args.out ?? path.join(INDEX_DIR, 'data', 'libraries.json'));
  if (gitWouldKeep(out)) throw new Error(`refusing to write ${out}: git would keep it there (inside a repository and not ignored)`);
  const reading = await readLibraries({
    libraries: args.list ? JSON.parse(readFileSync(args.list, 'utf8')).libraries : undefined,
    leaveOff: args.leaveOff ? readLeaveOff(args.leaveOff) : undefined,
    partial: args.partial,
  });
  mkdirSync(path.dirname(out), { recursive: true });
  const next = `${out}.writing-${process.pid}`;
  writeFileSync(next, `${JSON.stringify(reading, null, 2)}\n`);
  renameSync(next, out);
  console.log(`libraries: ${out} (${summary(reading)}; read ${reading.readAt})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => { console.error(err.message); process.exitCode = 1; });
}
