// The keeper's one action (index/docs/KEEP.md §3): a library by its address, listed, read and in the snapshot, or none of the three.
// Everything is in the keeper's folder, on this machine, never where git would keep it. It asks only what a reading asks.
//   npm run index:keep                          the page, on 127.0.0.1
//   npm run index:keep -- add <address> [--title <name>] [--own] [--account]
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkReading, isCut, readCertified as readCertifiedNow, readLeaveOff, withoutLeftOff } from './certified.mjs';
import { INDEX_DIR, loadConfig } from './config.mjs';
import { looksLikeAddress } from './country.mjs';
import { openDb } from './db.mjs';
import { createKeepServer } from './keep-page.mjs';
import { leaveOffAnswer, leaveOffQuestion } from './leave-off.mjs';
import { homeProblem, loadLibraries, lookAtLibrary, readLibraries } from './libraries.mjs';
import { holdsContact } from './scrub.mjs';
import { accountsIn, byAccount, gitWouldKeep, readPrevious, snapshotFiles, writeSnapshot } from './snapshot.mjs';

const PORT = 4691;
const TITLE_MAX = 120;
const DAY = 24 * 60 * 60 * 1000;
const NO_HOME = 'That isn’t an address a library can be read at. It is an https address of a public site, such as https://library.example, with nothing after a ? or a #.';
const UNCLEAR = 'A request on the leave-off list could mean this library, and it can’t be told. Answer it below. Nothing was read.';
const OPEN = 'A request on the leave-off list can’t be told yet. Answer it below first. Nothing was changed.';
const LEFT_OFF = 'This group asked to be left off, so it isn’t read.';

/** A sentence for the keeper, as against a defect. */
const refusal = (message, more = {}) => Object.assign(new Error(message), { refusal: true, ...more });
/** Run one step: what it throws is a refusal in its own words, and says which step it was. */
const step = async (name, fn) => { try { return await fn(); } catch (err) { throw err.refusal || !(err instanceof Error) || err.constructor !== Error ? err : refusal(`${name}: ${err.message.replace('library this-library: ', '')}`, 'elsewhere' in err ? { elsewhere: err.elsewhere } : {}); } };

/** The library's home from what a person would paste: the site, its folder, or one of the files. { home } or { problem }. */
export function homeFrom(given) {
  const text = typeof given === 'string' ? given.trim() : '';
  if (/^http:/i.test(text)) return { problem: 'Its address must start with https://.' };
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`); } catch { return { problem: NO_HOME }; }
  if (text === '' || /\s/.test(text) || homeProblem(u.href)) return { problem: NO_HOME };
  return { home: u.href.replace(/\/(\.well-known\/knowledge\.json|api\/[^?]*\.json|index\.html)$/, '').replace(/\/+$/, '') };
}

function titleFrom(given) {
  if (typeof given !== 'string') return null;
  const t = given.replace(/[\p{C}\p{Z}]+/gu, ' ').trim();
  return t === '' || t.length > TITLE_MAX || holdsContact(t) || looksLikeAddress(t) ? null : t;
}

/** A keeper's folder and what can be done with it. Every act that changes something changes all of it, or nothing. */
export function keeper({ folder = path.join(INDEX_DIR, 'data', 'keep'), dbPath = loadConfig().dbPath, fetchImpl = globalThis.fetch, now = () => new Date(), readCertified = readCertifiedNow } = {}) {
  const at = (...p) => path.join(path.resolve(folder), ...p);
  if (gitWouldKeep(at('libraries.json'))) throw refusal('This folder is inside a repository and git would keep what is in it. Choose another for the keeper’s files.');
  const json = (file) => { try { return JSON.parse(readFileSync(at(file), 'utf8')); } catch (err) { if (err.code === 'ENOENT') return null; throw refusal(`${file} in the keeper’s folder can’t be read, so nothing was changed.`); } };
  const listed = () => { const body = json('libraries.json'); try { return loadLibraries(body === null ? [] : body.libraries); } catch (err) { throw refusal(`libraries.json in the keeper’s folder: ${err.message}. Nothing was changed.`); } };
  const leaveOff = () => { try { return existsSync(at('leave-off.json')) ? readLeaveOff(at('leave-off.json')) : { dids: [], sites: [], checked: [] }; } catch (err) { throw refusal(err.message); } };

  async function look(address) {
    const { home, problem } = homeFrom(address);
    if (problem) throw refusal(problem);
    const off = leaveOff();
    const asked = (dids) => { const a = leaveOffAnswer({ site: home, dids }, off); if (a === 'off') throw refusal(LEFT_OFF); if (a === 'ask') throw refusal(UNCLEAR, { question: { asked: leaveOffQuestion({ site: home, dids }, off), address: home } }); };
    asked([]);
    if (listed().some((l) => homeFrom(l.home).home === home)) throw refusal('This library is already on the list.');
    const found = await step('It could not be read', () => lookAtLibrary({ home, fetchImpl, now }));
    asked([found.says.did]);
    if (found.notes.length === 0) throw refusal(`There is nothing to add: ${found.why}.`);
    const notes = { reviewed: 0, unreviewed: 0, unclear: 0 };
    for (const n of found.notes) notes[n.review]++;
    return { home, title: titleFrom(found.says.name) ?? new URL(home).host, did: found.says.did, notes, left: found.left };
  }

  /** What the libraries hold now. Taking one off must always work, so the others then keep a reading of the last day, or are read
   *  with what can't be reached left unread. Adding reads them all. */
  async function readAll(list, adding, kept, off) {
    const fresh = kept !== null && now().getTime() - Date.parse(kept.readAt) <= DAY;
    if (adding === null && fresh) return { ...kept, libraries: kept.libraries.filter((l) => list.some((x) => x.name === l.name)) };
    return step('The libraries could not be read', () => readLibraries({ libraries: list, fetchImpl, now, leaveOff: off, partial: adding === null }));
  }

  /** Write the snapshot, the reading and the list, for the libraries on `list`. `adding` is the new one's name. */
  async function write(list, { adding = null } = {}) {
    const off = leaveOff();
    const previous = readPrevious(at('snapshot'));
    const kept = json('libraries-reading.json');
    const reading = await readAll(list, adding, kept, off);
    const had = (l) => (kept?.libraries ?? []).some((b) => b.name === l.name && b.notes.length > 0);
    const emptied = adding === null ? undefined : reading.libraries.find((l) => l.name !== adding && l.notes.length === 0 && had(l));
    if (emptied) throw refusal(`Nothing was added, because adding writes every library again and ${emptied.name} shows no note now: ${emptied.why}. Stop reading it first, or try later.`);
    const added = adding === null ? undefined : reading.libraries.find((l) => l.name === adding);
    if (adding !== null && !added?.notes.length) throw refusal(`There is nothing to add: ${added?.why ?? 'it was left off'}.`);

    const holds = previous === null ? { files: {} } : json('snapshot/snapshot.json');
    let cert = json('certified.json');
    if (holds.certified && cert === null) throw refusal('The snapshot holds Certified’s groups and their reading is no longer in the keeper’s folder, so nothing was changed: run npm run index:certified with --out to that folder.');
    let newCert = null;
    if (cert !== null && (now().getTime() - Date.parse(cert.readAt) > DAY || !isCut(cert))) cert = newCert = await step('Certified', async () => withoutLeftOff(await readCertified({ fetchImpl, now, leaveOff: off.dids }), off));
    const shelves = json('shelves.json')?.shelves ?? [];
    const missing = Object.keys(holds.files ?? {}).find((f) => f.startsWith('shelves/') && !shelves.some((s) => `shelves/${s.name}.json` === f));
    if (missing) throw refusal('The snapshot holds a collection that is not in the keeper’s folder (shelves.json), so nothing was changed.');
    const hasDb = existsSync(dbPath);
    if (!hasDb && (holds.accounts ?? []).length > 0) throw refusal('The snapshot holds accounts’ records and the index’s database is not there, so nothing was changed: run npm run index:rebuild.');

    return step('The snapshot could not be written', async () => {
      const db = openDb(hasDb ? dbPath : ':memory:', { readOnly: hasDb });
      const next = [];
      try {
        const files = snapshotFiles(db, { now: now(), previous, leaveOff: off, libraries: reading, certified: cert === null ? null : checkReading(cert, now()), shelves });
        mkdirSync(at(), { recursive: true });
        const put = (file, value) => { const tmp = at(`${file}.writing-${process.pid}`); next.push([tmp, at(file)]); writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`); };
        put('libraries.json', { note: 'The libraries this keeper reads. Written by npm run index:keep.', libraries: list });
        put('libraries-reading.json', reading);
        if (newCert) put('certified.json', newCert);
        writeSnapshot(files, at('snapshot'));
        for (const [tmp, file] of next) renameSync(tmp, file);
        return { files, reading };
      } finally {
        for (const [tmp] of next) rmSync(tmp, { force: true });
        db.close();
      }
    });
  }

  async function add({ address, title, own, account } = {}) {
    const given = title === undefined || title === null || title === '' ? null : titleFrom(title);
    if (given === null && title !== undefined && title !== null && title !== '') throw refusal(`Its name must be one line of at most ${TITLE_MAX} characters, with no address, email or phone in it.`);
    if (requests().questions.length > 0) throw refusal(OPEN);
    const found = await look(address);
    const list = listed();
    const base = new URL(found.home).host.replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
    let name = base;
    for (let i = 2; list.some((l) => l.name === name); i++) name = `${base}-${i}`;
    const entry = { name, title: given ?? found.title, home: found.home, did: account === true ? found.did : null, own: own === true };
    const { files } = await write([...list, entry], { adding: name });
    const { notes, alsoHeld } = files.get(`libraries/${name}.json`);
    return { name, title: entry.title, notes: notes.length + alsoHeld.length, titles: notes.filter((n) => n.short.title !== null).length };
  }

  async function remove(name) {
    const list = listed();
    if (!list.some((l) => l.name === name)) throw refusal('That library is not on the list.');
    await write(list.filter((l) => l.name !== name));
  }

  function list() {
    const reading = json('libraries-reading.json');
    const off = leaveOff();
    return listed().map((l) => {
      const r = reading?.libraries?.find((x) => x.name === l.name);
      if (leaveOffAnswer({ site: l.home, dids: [l.did, r?.namesDid] }, off) === 'off') return { name: l.name, title: l.title, home: l.home, own: l.own, status: 'left off', notes: 0, why: null, readAt: null };
      return { name: l.name, title: l.title, home: l.home, own: l.own, status: r?.status ?? null, notes: r?.notes.length ?? 0, why: r?.why ?? null, readAt: r ? reading.readAt : null };
    });
  }

  // ---- Requests to be left off

  /** Everything a request could mean: the libraries on the list, the accounts the index reads, and the groups read from Certified. */
  function things() {
    const reading = json('libraries-reading.json');
    const libs = listed().map((l) => ({ kind: 'library', name: l.title, address: l.home, sites: [l.home], dids: [l.did, reading?.libraries?.find((x) => x.name === l.name)?.namesDid] }));
    const groups = json('certified.json')?.groups ?? [];
    let accounts = [];
    if (existsSync(dbPath)) { const db = openDb(dbPath, { readOnly: true }); try { accounts = accountsIn(db); } finally { db.close(); } }
    const sitesOf = new Map(byAccount(accounts, groups).map((t) => [t.dids[0], t.sites]));
    const of = (kind, name, did, address) => ({ kind, name, address, sites: sitesOf.get(did) ?? [address], dids: [did] });
    return [...libs, ...accounts.flatMap((a) => (a.sites.length > 0 ? a.sites : [null]).map((s) => of('account', a.name, a.did, s))), ...groups.map((g) => of('group', g.name, g.did, g.site))];
  }
  const asThing = ({ sites, dids }) => ({ sites, dids });

  function requests() {
    const off = leaveOff();
    const questions = new Map();
    for (const t of things()) {
      const asked = leaveOffAnswer(asThing(t), off) === 'ask' ? leaveOffQuestion({ site: t.address }, off) : null;
      if (asked !== null) questions.set(asked, [...(questions.get(asked) ?? []), { kind: t.kind, name: t.name, address: t.address }]);
    }
    return { count: off.dids.length + off.sites.length, questions: [...questions].map(([asked, list]) => ({ asked, things: list })) };
  }

  /** Keep something more on the leave-off list, then write the snapshot without what it names, unless a question is open. */
  async function keepRequest(more) {
    const off = leaveOff();
    const next = { ...json('leave-off.json'), ...Object.fromEntries(['dids', 'sites', 'checked'].map((k) => [k, [...new Set([...off[k], ...(more[k] ?? [])])]])) };
    mkdirSync(at(), { recursive: true });
    const tmp = at(`leave-off.json.writing-${process.pid}`);
    writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`);
    renameSync(tmp, at('leave-off.json'));
    const left = requests().questions.reduce((n, q) => n + q.things.length, 0);
    const list = listed();
    if (left > 0 || (list.length === 0 && !existsSync(at('snapshot', 'snapshot.json')))) return { left, written: false };
    try { await write(list); } catch (err) { throw refusal(`What you said is kept. The snapshot is still the one before it: ${err.message}`); }
    return { left, written: true };
  }

  /** The keeper's answer to what can't be told: this address is the one that asked, or it is not. */
  async function settle({ address, meant } = {}) {
    if (typeof address !== 'string' || typeof meant !== 'boolean' || leaveOffAnswer({ site: address }, leaveOff()) !== 'ask') throw refusal('There is nothing to answer about that address. Nothing was changed.');
    const https = address.replace(/^http:/i, 'https:');
    return keepRequest(meant ? { sites: [https] } : { checked: [https] });
  }

  /** A new request: an address or an account. */
  async function leaveOffNow({ who } = {}) {
    const text = typeof who === 'string' ? who.trim() : '';
    const isDid = /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+\.[a-z0-9.:%-]+)$/.test(text);
    const site = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
    if (!isDid) {
      let u = null;
      try { u = new URL(site); } catch { /* not an address */ }
      if (text === '' || /\s/.test(text) || u === null || u.username || u.password || homeProblem(u.origin)) throw refusal('That is neither an address (https://…) nor an account (did:…). Nothing was kept.');
    }
    const before = leaveOff();
    const taken = things().filter((t) => leaveOffAnswer(asThing(t), before) !== 'off');
    const done = await keepRequest(isDid ? { dids: [text] } : { sites: [site] });
    const after = leaveOff();
    return { ...done, taken: new Set(taken.filter((t) => leaveOffAnswer(asThing(t), after) === 'off').map((t) => `${t.kind} ${t.name} ${t.dids[0]}`)).size };
  }

  let busy = false;
  const alone = (fn) => async (...args) => {
    if (busy) throw refusal('It is still working on the last thing asked. Wait for it to finish.');
    busy = true;
    try { return await fn(...args); } finally { busy = false; }
  };
  return { list, requests, look: alone(look), add: alone(add), remove: alone(remove), settle: alone(settle), leaveOff: alone(leaveOffNow) };
}

// ---- The command

const VALUED = { '--title': 'title', '--folder': 'folder', '--db': 'db', '--port': 'port' };
const FLAGS = { '--own': 'own', '--account': 'account' };
export function parseKeepArgs(argv) {
  const got = { act: 'serve', address: null, title: null, own: false, account: false, folder: null, db: null, port: null };
  const plain = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (Object.hasOwn(FLAGS, a)) { got[FLAGS[a]] = true; continue; }
    if (Object.hasOwn(VALUED, a)) {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      got[VALUED[a]] = v;
      continue;
    }
    plain.push(a);
  }
  if (plain.length > 0) {
    if (plain[0] !== 'add' || plain.length !== 2) throw new Error('usage: npm run index:keep -- add <address> [--title <name>] [--own] [--account]');
    [got.act, got.address] = plain;
  } else if (got.title !== null || got.own || got.account) throw new Error('--title, --own and --account go with add <address>');
  if (got.port !== null && !/^\d{1,5}$/.test(got.port)) throw new Error('--port is a number');
  return got;
}

async function main(argv) {
  const args = parseKeepArgs(argv);
  const k = keeper({ ...(args.folder ? { folder: args.folder } : {}), ...(args.db ? { dbPath: path.resolve(args.db) } : {}) });
  if (args.act === 'add') {
    const got = await k.add({ address: args.address, title: args.title, own: args.own, account: args.account });
    console.log(`added: ${got.title} (${got.name}), ${got.notes} notes, ${got.titles} with a title a page may show`);
    return;
  }
  const port = Number(args.port ?? PORT);
  const server = createKeepServer(k);
  server.on('error', (err) => { console.error(err.code === 'EADDRINUSE' ? `the page is already open at http://127.0.0.1:${port}/` : err.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`the keeper’s page: http://127.0.0.1:${port}/ (Ctrl-C closes it)`));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => { console.error(err.message); process.exitCode = 1; });
}
