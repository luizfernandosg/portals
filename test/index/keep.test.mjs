// The keeper's page and the one action behind it (index/docs/KEEP.md §3). A folder in a temp directory; no network, no git.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { homeFrom, keeper, parseKeepArgs } from '../../index/src/keep.mjs';

const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library.json', import.meta.url), 'utf8'));
const A = 'https://library.example', B = 'https://orchard.example/kb';
const DID = 'did:plc:orchardaaaaaaaaaaaaaaaaaa';
const NOW = new Date('2026-11-29T13:00:00.000Z');
const at = (home) => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(SAMPLE).replaceAll(A, home))).map(([p, v]) => [`${home}${p}`, v]));
let tmp, folder, web, calls, now;
beforeEach(() => { tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'keep-'))); folder = path.join(tmp, 'keep'); web = { ...at(A), ...at(B) }; calls = []; now = NOW; });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });
const fetchImpl = async (u) => { calls.push(String(u)); const v = web[String(u)]; return v === undefined ? new Response('no', { status: 404 }) : v instanceof Error ? Promise.reject(v) : new Response(JSON.stringify(v)); };
const keep = (over = {}) => keeper({ folder, dbPath: path.join(tmp, 'index.sqlite'), fetchImpl, now: () => now, ...over });
const json = (...p) => JSON.parse(readFileSync(path.join(folder, ...p), 'utf8'));
const put = (rel, v) => { const f = path.join(folder, rel); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(v)); };
/** Every file under the folder and what it holds. */
const state = (dir = folder) => (existsSync(dir) ? Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => { const p = path.join(e.parentPath, e.name); return [path.relative(dir, p), readFileSync(p, 'utf8')]; })) : {});
const unchanged = async (fn, why) => { const before = state(); await assert.rejects(fn, why); assert.deepEqual(state(), before); };

// ---- The address ----

test('an address as a group would give it: the site, the folder, or the file itself', () => {
  for (const [given, home] of [['library.example', A], [' https://library.example/ ', A], ['https://LIBRARY.example', A], [`${A}/.well-known/knowledge.json`, A], [`${A}/api/index.json`, A], [`${A}/api/resource.json`, A], [`${A}/api/resource/1.json`, A], [`${A}/index.html`, A], ['orchard.example/kb/', B], [`${B}/.well-known/knowledge.json`, B]]) {
    assert.deepEqual(homeFrom(given), { home }, given);
  }
});

test('not an address, not https, or not a public name: a sentence, and the address is not repeated', () => {
  for (const bad of ['', '   ', undefined, 7, 'http://library.example', 'ftp://x.example', 'javascript:alert(1)', 'https://user:SECRET@x.example', 'https://x.example/?SECRET=1', 'https://x.example/#SECRET', 'https://x.example:8443', 'localhost:4799', 'https://127.0.0.1', 'https://nas.local', 'two words', 'a@SECRET.example']) {
    const r = homeFrom(bad);
    assert.equal(typeof r.problem, 'string', String(bad)); assert.equal(r.home, undefined);
    assert.doesNotMatch(r.problem, /SECRET/);
    if (/^http:/.test(bad)) assert.equal(r.problem, 'Its address must start with https://.');
  }
});

// ---- Look ----

test('look: what the library says of itself and what would be read; it writes nothing', async () => {
  web[`${A}/.well-known/knowledge.json`].did = DID;
  const l = await keep().look('library.example');
  assert.deepEqual(l, { home: A, title: 'example-library', did: DID, notes: { reviewed: 3, unreviewed: 1, unclear: 0 }, left: { notForPublic: 0, held: 0, noTitleOrId: 0 } });
  assert.equal(existsSync(folder), false);
});

test('look: a name that is missing, holds a contact or is shaped like an address is the host’s instead; a DID that is not one is none', async () => {
  for (const name of [undefined, '', 7, 'ana@x.example knowledge API', 'Rua Inventada 12 knowledge API', ' knowledge API']) {
    web[`${A}/api/index.json`].name = name; web[`${A}/.well-known/knowledge.json`].did = 'River';
    const l = await keep().look(A);
    assert.equal(l.title, 'library.example', String(name)); assert.equal(l.did, null);
  }
});

test('look: nothing to read, unreachable or elsewhere is refused in the reading’s own words', async () => {
  await assert.rejects(keep().look('https://nothing.example'), /no library files at this address/);
  web[`${A}/api/index.json`].endpoints = [];
  await assert.rejects(keep().look(A), /its files list no notes/);
  web[`${A}/.well-known/knowledge.json`] = new Error('SECRET');
  await assert.rejects(keep().look(A), (e) => /could not be reached/.test(e.message) && !/SECRET/.test(e.message));
  Object.assign(web, Object.fromEntries(Object.entries(SAMPLE).map(([p, v]) => [`${B}${p}`, v])));
  await assert.rejects(keep().look(B), (e) => e.elsewhere === A);
});

test('look: an address already listed, or asked to be left off, is refused and not read', async () => {
  await keep().add({ address: A }); calls = [];
  await assert.rejects(keep().look(`${A}/`), /already/);
  put('leave-off.json', { dids: [], sites: ['https://orchard.example/kb'] });
  await assert.rejects(keep().look(B), /left off/);
  assert.deepEqual(calls, []);
});

test('look: left off by the account its files name', async () => {
  put('leave-off.json', { dids: [DID] });
  web[`${A}/.well-known/knowledge.json`].did = DID;
  await assert.rejects(keep().look(A), /left off/);
  await unchanged(() => keep().add({ address: A }), /left off/);
});

// ---- Add ----

test('add: one action lists it, reads it and writes the snapshot', async () => {
  const got = await keep().add({ address: 'library.example', title: 'Example Library', own: true });
  assert.deepEqual(json('libraries.json').libraries, [{ name: 'library-example', title: 'Example Library', home: A, did: null, own: true }]);
  assert.equal(json('snapshot', 'libraries', 'library-example.json').notes.length, 4);
  assert.deepEqual(json('snapshot', 'snapshot.json').libraries.map((l) => [l.name, l.notes]), [['library-example', 4]]);
  assert.equal(json('libraries-reading.json').libraries.length, 1);
  assert.deepEqual(got, { name: 'library-example', title: 'Example Library', notes: 4, titles: 4 });
});

test('add: nothing is asserted that the keeper did not: no title shown and no account, unless each box is ticked', async () => {
  web[`${A}/.well-known/knowledge.json`].did = DID;
  assert.equal((await keep().add({ address: A })).titles, 0);
  assert.deepEqual(json('libraries.json').libraries[0], { name: 'library-example', title: 'example-library', home: A, did: null, own: false });
  await keep().remove('library-example');
  await keep().add({ address: A, account: true, own: 'yes' });
  assert.deepEqual([json('libraries.json').libraries[0].did, json('libraries.json').libraries[0].own], [DID, false]);
});

test('add: a second library keeps the first; a name already used gets another', async () => {
  await keep().add({ address: A }); await keep().add({ address: B });
  assert.deepEqual(json('libraries.json').libraries.map((l) => l.name), ['library-example', 'orchard-example']);
  Object.assign(web, at('https://library.example/two'));
  await keep().add({ address: 'https://library.example/two' });
  assert.deepEqual(json('libraries.json').libraries.map((l) => l.name), ['library-example', 'orchard-example', 'library-example-2']);
  assert.equal(json('snapshot', 'snapshot.json').libraries.length, 3);
});

test('add: a title the keeper corrects is one plain line; one shaped like an address or holding a contact is refused', async () => {
  for (const title of ['Rua Inventada 12', 'ana@x.example', 'x'.repeat(121), 7]) await unchanged(() => keep().add({ address: A, title }), /name/);
  await keep().add({ address: A, title: '  Example   Library ' });
  assert.equal(json('libraries.json').libraries[0].title, 'Example Library');
});

test('add: a library that shows nothing is not added, and nothing changes', async () => {
  await keep().add({ address: A });
  web[`${B}/api/index.json`].endpoints = [];
  await unchanged(() => keep().add({ address: B }), /its files list no notes/);
  await unchanged(() => keep().add({ address: A }), /already/);
  await unchanged(() => keep().add({ address: 'http://x.example' }), /https/);
});

test('add: another listed library that cannot be read stops it, by its name, and nothing changes', async () => {
  await keep().add({ address: A, title: 'Example Library' });
  web[`${A}/api/resource.json`] = new Error('SECRET');
  await unchanged(() => keep().add({ address: B }), (e) => /^The libraries could not be read: library library-example/.test(e.message) && !/SECRET/.test(e.message));
});

test('add: when another listed library comes back with none of the notes it had, it stops too: an add withdraws nobody’s notes', async () => {
  await keep().add({ address: A });
  const was = web[`${A}/.well-known/knowledge.json`];
  delete web[`${A}/.well-known/knowledge.json`];
  await unchanged(() => keep().add({ address: B }), /library-example.*no library files/);
  web[`${A}/.well-known/knowledge.json`] = was;
  assert.equal((await keep().add({ address: B })).notes, 4);
});

test('add: a snapshot that cannot be written leaves the list and the reading as they were', async () => {
  await keep().add({ address: A });
  rmSync(path.join(folder, 'snapshot'), { recursive: true }); put('snapshot/mine.txt', 'x');
  await unchanged(() => keep().add({ address: B }), /not a snapshot folder/);
});

test('add: the index’s records stay in the snapshot; without the database that held them it is refused', async () => {
  const dbPath = path.join(tmp, 'index.sqlite');
  const db = openDb(dbPath);
  replaceAll(db, { members: [{ name: 'Commons', did: DID }], records: [{ uri: `at://${DID}/org.example.kb.resource/r1`, did: DID, collection: 'org.example.kb.resource', rkey: 'r1', cid: 'c', value: { title: 'R' } }], indexedAt: NOW.toISOString(), meta: { rebuilt_at: NOW.toISOString(), patterns: '[]' } });
  db.close();
  await keep().add({ address: A });
  assert.equal(json('snapshot', 'records', 'org.example.kb.resource.json').records.length, 1);
  rmSync(dbPath);
  await unchanged(() => keep().add({ address: B }), /index:rebuild/);
});

const certified = (readAt) => ({ readAt, scope: 'posting', groups: [{ did: DID, name: 'Orchard', about: null, types: [], site: null, place: null }], updates: [], left: {} });
test('look: a day of review has come or has not by the keeper’s own clock', async () => {
  web[`${A}/api/resource.json`].items = web[`${A}/api/resource.json`].items.map((i) => ({ ...i, maturity: 'reviewed', ai_assisted: true, last_reviewed: '2020-01-02' }));
  const n = web[`${A}/api/resource.json`].items.length;
  now = new Date('2020-01-02T00:00:00.000Z');
  assert.equal((await keep().look(A)).notes.unclear, n);
  now = new Date('2020-01-01T23:59:59.000Z');
  assert.equal((await keep().look(A)).notes.unclear, 0);
});

test('add: Certified’s groups stay in the snapshot: from the folder’s reading under a day old, else read again', async () => {
  put('certified.json', certified(NOW.toISOString()));
  let asked = 0;
  const k = keep({ readCertified: async () => { asked++; return certified(now.toISOString()); } });
  await k.add({ address: A });
  assert.equal(asked, 0); assert.equal(json('snapshot', 'certified', 'groups.json').groups.length, 1);
  now = new Date(NOW.getTime() + 25 * 3600e3);
  await k.add({ address: B });
  assert.equal(asked, 1); assert.equal(json('certified.json').readAt, now.toISOString());
  assert.equal(json('snapshot', 'certified', 'groups.json').readAt, now.toISOString());
});

test('add: when Certified cannot be read again, or its reading is gone, nothing changes', async () => {
  put('certified.json', certified(NOW.toISOString()));
  const k = keep({ readCertified: async () => { throw new Error('Certified could not be read'); } });
  await k.add({ address: A });
  now = new Date(NOW.getTime() + 25 * 3600e3);
  await unchanged(() => k.add({ address: B }), /Certified could not be read/);
  now = NOW; rmSync(path.join(folder, 'certified.json'));
  await unchanged(() => k.add({ address: B }), /Certified/);
});

test('add: collections stay too, from the folder’s file; without it, refused', async () => {
  const db = openDb(path.join(tmp, 'index.sqlite'));
  replaceAll(db, { members: [{ name: 'Commons', did: DID }], records: [], indexedAt: NOW.toISOString(), meta: { rebuilt_at: NOW.toISOString(), patterns: '[]' } });
  db.close();
  put('shelves.json', { shelves: [{ name: 'funding', title: 'Funding', libraries: [{ did: DID, domains: ['x'] }] }] });
  await keep().add({ address: A });
  assert.equal(json('snapshot', 'shelves', 'funding.json').title, 'Funding');
  rmSync(path.join(folder, 'shelves.json'));
  await unchanged(() => keep().add({ address: B }), /collection/);
});

test('add: who is left off stays off, in every file', async () => {
  await keep().add({ address: A }); await keep().add({ address: B });
  put('leave-off.json', { dids: [], sites: ['https://orchard.example/kb'] });
  Object.assign(web, at('https://third.example'));
  await keep().add({ address: 'third.example' });
  assert.doesNotMatch(JSON.stringify(state(path.join(folder, 'snapshot'))), /orchard/);
});

test('a defect is not told to the keeper as if it were a reason: it is not a refusal', async () => {
  put('certified.json', certified(new Date(NOW.getTime() - 25 * 3600e3).toISOString()));
  await unchanged(() => keep({ readCertified: async () => { throw new TypeError('a defect'); } }).add({ address: A }), (e) => e instanceof TypeError && e.refusal !== true);
  await unchanged(() => keep({ readCertified: async () => { throw new Error('a reason'); } }).add({ address: A }), (e) => e.refusal === true && /a reason/.test(e.message));
});

test('one at a time: a second action while one runs is refused', async () => {
  const k = keep(); const one = k.add({ address: A });
  await assert.rejects(k.add({ address: B }), /still working/);
  await one; await k.add({ address: B });
  assert.equal(json('libraries.json').libraries.length, 2);
});

test('refused in a folder git would keep: the list of who is read, and who is left off, is the keeper’s own', () => {
  assert.throws(() => keeper({ folder: path.join(process.cwd(), 'docs', 'keep'), fetchImpl }), /git would keep/);
});

// ---- List and remove ----

test('list: each library with what its last reading found, and no reading is made', async () => {
  assert.deepEqual(keep().list(), []);
  await keep().add({ address: A, title: 'Example Library', own: true }); calls = [];
  assert.deepEqual(keep().list(), [{ name: 'library-example', title: 'Example Library', home: A, own: true, status: 'read', notes: 4, why: null, readAt: NOW.toISOString() }]);
  assert.deepEqual(calls, []);
});

test('a list that cannot be read stops the action instead of being started again', async () => {
  await keep().add({ address: A });
  writeFileSync(path.join(folder, 'libraries.json'), '{"libraries": [');
  await unchanged(() => keep().add({ address: B }), /libraries\.json/);
});

test('remove: off the list and out of the snapshot, the others read again; an unknown name is refused', async () => {
  await keep().add({ address: A }); await keep().add({ address: B });
  await unchanged(() => keep().remove('nobody'), /not on the list/);
  await keep().remove('library-example');
  assert.deepEqual(json('libraries.json').libraries.map((l) => l.name), ['orchard-example']);
  assert.equal(existsSync(path.join(folder, 'snapshot', 'libraries', 'library-example.json')), false);
  assert.equal(json('snapshot', 'libraries', 'orchard-example.json').notes.length, 4);
  assert.equal(json('snapshot', 'snapshot.json').lastWithdrawal, NOW.toISOString());
  await keep().remove('orchard-example');
  assert.deepEqual(json('snapshot', 'snapshot.json').libraries, []);
});

test('remove: a library that cannot be read can still be taken off', async () => {
  await keep().add({ address: A });
  web[`${A}/.well-known/knowledge.json`] = new Error('down');
  await keep().remove('library-example');
  assert.deepEqual(keep().list(), []);
});

test('remove: the others keep a reading of the last day, whatever their sites answer; an older one is read again, and what is down is left unread', async () => {
  await keep().add({ address: A }); await keep().add({ address: B });
  Object.assign(web, at('https://third.example')); await keep().add({ address: 'third.example' });
  web[`${B}/.well-known/knowledge.json`] = new Error('down'); calls = [];
  await keep().remove('library-example');
  assert.deepEqual(calls, []); assert.equal(json('snapshot', 'libraries', 'orchard-example.json').notes.length, 4);
  now = new Date(NOW.getTime() + 25 * 3600e3);
  await keep().remove('third-example');
  assert.deepEqual(keep().list().map((l) => [l.name, l.status, l.notes]), [['orchard-example', 'unread', 0]]);
});

// ---- The command ----

test('the command: known arguments only', () => {
  assert.deepEqual(parseKeepArgs([]), { act: 'serve', address: null, title: null, own: false, account: false, folder: null, db: null, port: null });
  assert.deepEqual(parseKeepArgs(['add', 'x.example', '--title', 'X', '--own']), { act: 'add', address: 'x.example', title: 'X', own: true, account: false, folder: null, db: null, port: null });
  for (const bad of [['add'], ['add', '--own'], ['add', 'x', 'y'], ['remove', 'x'], ['--title', 'X'], ['--own'], ['--nope'], ['--folder'], ['--port', 'x'], ['add', 'x', '--title']]) assert.throws(() => parseKeepArgs(bad), undefined, bad.join(' '));
});
