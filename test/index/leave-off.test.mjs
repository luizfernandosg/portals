// Leaving off by account or by whole address, never by host; and asking when it can't be told (index/docs/LEAVE-OFF.md §1). No network.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { readLeaveOff, withoutLeftOff } from '../../index/src/certified.mjs';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { keeper } from '../../index/src/keep.mjs';
import { leaveOffAnswer } from '../../index/src/leave-off.mjs';
import { readLibraries } from '../../index/src/libraries.mjs';
import { snapshotFiles } from '../../index/src/snapshot.mjs';

const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library.json', import.meta.url), 'utf8'));
const HOST = 'https://commons.example';
const NOW = new Date('2026-11-29T13:00:00.000Z');
const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const at = (home) => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(SAMPLE).replaceAll('https://library.example', home))).map(([p, v]) => [`${home}${p}`, v]));
const lib = (name, home, over = {}) => ({ name, title: name, home, did: null, own: false, ...over });
let calls, web, tmp;
beforeEach(() => { calls = []; web = {}; tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'off-'))); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });
const fetchImpl = async (u) => { calls.push(String(u)); return web[String(u)] === undefined ? new Response('no', { status: 404 }) : new Response(JSON.stringify(web[String(u)])); };
const off = (over) => ({ dids: [], sites: [], checked: [], ...over });
const answer = (site, sites, checked = []) => leaveOffAnswer({ site, dids: [] }, off({ sites, checked }));
const read = (libraries, leaveOff) => { for (const l of libraries) Object.assign(web, at(l.home)); return readLibraries({ libraries, fetchImpl, now: () => NOW, leaveOff }); };
function db() { const d = openDb(); replaceAll(d, { members: [], records: [], indexedAt: NOW.toISOString(), meta: { rebuilt_at: NOW.toISOString(), patterns: '[]' } }); return d; }
const SECRET = (e) => !/commons\.example|group\.example|River|SECRET|did:plc/.test(e.message);

// ---- The rule ----

test('the same address, however it is written, is left off', () => {
  for (const s of ['https://group.example/kb', 'https://group.example/kb/', 'https://GROUP.example/KB', 'https://www.group.example/kb', 'https://group.example/kb/index.html', 'https://group.example/kb#top', 'https://group.example:443/kb', 'https://group.example/kb/.well-known/knowledge.json', 'https://group.example/kb/api/index.json', 'https://group.example/k%62']) {
    assert.equal(answer('https://group.example/kb', [s]), 'off', s);
  }
  assert.equal(answer('http://www.group.example/', ['https://group.example']), 'off');
});

test('another host, or an address beside it on the same host, is not', () => {
  for (const s of ['https://other.example/kb', 'https://group.example.org/kb', 'https://notgroup.example/kb', 'https://group.example/kb-two', 'https://group.example/k', 'https://group.example/other', 'https://group.example/other/kb']) {
    assert.equal(answer('https://group.example/kb', [s]), 'no', s);
  }
});

test('one inside the other, or the same with another query: it asks', () => {
  for (const s of ['https://group.example', 'https://group.example/', 'https://www.group.example', 'https://group.example/kb/notes', 'https://group.example/kb/about.html', 'https://group.example/kb?id=1']) {
    assert.equal(answer('https://group.example/kb', [s]), 'ask', s);
  }
  assert.equal(answer('https://group.example/?id=2', ['https://group.example/?id=1']), 'ask');
});

test('a subdomain, either way round, is one inside the other: it asks; two subdomains beside each other are not', () => {
  for (const [thing, s] of [['https://kb.group.example', 'https://group.example'], ['https://group.example/kb', 'https://kb.group.example/kb'], ['https://a.b.group.example/x', 'https://group.example/y']]) assert.equal(answer(thing, [s]), 'ask', `${thing} ${s}`);
  assert.equal(answer('https://a.pages.example', ['https://b.pages.example']), 'no');
  assert.equal(answer('https://kb.group.example', ['https://group.example'], ['https://kb.group.example']), 'no');
});

test('checked: the keeper looked, and this address is not the one meant', () => {
  const s = ['https://group.example'];
  assert.equal(answer('https://group.example/kb', s, ['https://group.example/kb/']), 'no');
  assert.equal(answer('https://group.example/other', s, ['https://group.example/kb']), 'ask');
  assert.equal(answer('https://group.example', s, ['https://group.example']), 'off', 'it never undoes a request for that very address');
  assert.equal(answer('https://group.example/kb', [...s, 'https://group.example/kb'], ['https://group.example/kb']), 'off');
});

test('an exact request beside an unclear one is an exact request; its own address is not a reason to stop', () => {
  assert.equal(answer('https://group.example/kb', ['https://group.example', 'https://group.example/kb']), 'off');
});

test('by account: any of the thing’s accounts; with no site, or one that is not an address, the account still counts', () => {
  assert.equal(leaveOffAnswer({ site: 'https://group.example', dids: [did('x'), did('river')] }, off({ dids: [did('river')] })), 'off');
  for (const site of [null, undefined, '', 'not an address']) {
    assert.equal(leaveOffAnswer({ site, dids: [did('river')] }, off({ dids: [did('river')] })), 'off');
    assert.equal(leaveOffAnswer({ site, dids: [null] }, off({ sites: ['https://group.example'] })), 'no');
  }
});

// ---- Where libraries are read ----

test('two libraries on one host: the one that asked is off, the other is read, and the first is never asked', async () => {
  const got = await read([lib('a', `${HOST}/a`), lib('b', `${HOST}/b`)], off({ sites: [`${HOST}/a`] }));
  assert.deepEqual(got.libraries.map((l) => [l.name, l.notes.length]), [['b', 4]]);
  assert.ok(calls.every((c) => c.startsWith(`${HOST}/b/`)));
});

test('a request for the host stops the run before anything is asked, and says neither name nor address', async () => {
  const run = read([lib('a', `${HOST}/a`), lib('b', `${HOST}/b`)], off({ sites: ['https://other.example', HOST] }));
  await assert.rejects(run, (e) => /leave-off/.test(e.message) && /entry 2\b/.test(e.message) && /\b2 /.test(e.message) && SECRET(e));
  assert.deepEqual(calls, []);
  const got = await read([lib('a', `${HOST}/a`), lib('b', `${HOST}/b`)], off({ sites: [HOST, `${HOST}/a`], checked: [`${HOST}/b`] }));
  assert.deepEqual(got.libraries.map((l) => l.name), ['b']);
});

test('a library whose own files name an account that asked is left off, whatever the list says of it', async () => {
  const homes = [`${HOST}/a`, `${HOST}/b`];
  Object.assign(web, at(homes[0]), at(homes[1]));
  web[`${homes[0]}/.well-known/knowledge.json`].did = did('river');
  const list = [lib('a', homes[0]), lib('b', homes[1])];
  const got = await readLibraries({ libraries: list, fetchImpl, now: () => NOW, leaveOff: off({ dids: [did('river')] }) });
  assert.deepEqual(got.libraries.map((l) => l.name), ['b']);
});

test('also when the request came after the reading: the snapshot leaves it off, and holds that account nowhere', async () => {
  const home = `${HOST}/a`; Object.assign(web, at(home)); web[`${home}/.well-known/knowledge.json`].did = did('river');
  const reading = await readLibraries({ libraries: [lib('a', home)], fetchImpl, now: () => NOW });
  const shown = snapshotFiles(db(), { now: NOW, libraries: reading });
  assert.equal(shown.has('libraries/a.json'), true);
  assert.doesNotMatch(JSON.stringify([...shown.values()]), /did:plc:river/);
  const left = snapshotFiles(db(), { now: NOW, libraries: reading, leaveOut: [did('river')] });
  assert.equal(left.has('libraries/a.json'), false);
  assert.deepEqual(left.get('snapshot.json').libraries, []);
});

// ---- Where groups are read, and where the snapshot is written ----

const group = (n, site) => ({ did: did(n), name: `River ${n}`, about: null, types: [], site, place: null });
const certified = (groups) => ({ readAt: NOW.toISOString(), scope: 'posting', groups, updates: groups.map((g) => ({ uri: `at://${g.did}/org.hypercerts.context.attachment/1`, did: g.did, date: null, title: 't', text: null, on: [] })), left: {} });

test('two groups whose site is a page of the same service: only the one that asked is left off', () => {
  const r = withoutLeftOff(certified([group('a', 'https://pages.example/a'), group('b', 'https://pages.example/b'), group('c', null)]), off({ sites: ['https://pages.example/a'] }));
  assert.deepEqual(r.groups.map((g) => g.did), [did('b'), did('c')]);
  assert.deepEqual(r.updates.map((u) => u.did), [did('b'), did('c')]);
  assert.equal(r.left.leftOff, 1);
});

test('a group’s request that can’t be told stops the reading and the snapshot, counted and never named', () => {
  const c = certified([group('a', 'https://group.example/en'), group('b', 'https://group.example/pt'), group('c', 'https://else.example')]);
  const unclear = (e) => /leave-off/.test(e.message) && /entry 1\b/.test(e.message) && /\b2 /.test(e.message) && SECRET(e);
  assert.throws(() => withoutLeftOff(c, off({ sites: ['https://group.example'] })), unclear);
  assert.throws(() => snapshotFiles(db(), { now: NOW, certified: c, leaveOff: off({ sites: ['https://group.example'] }) }), unclear);
  assert.equal(withoutLeftOff(c, off({ sites: ['https://group.example'], checked: ['https://group.example/en', 'https://group.example/pt'] })).groups.length, 3);
});

test('an account left off by its DID is no reason to ask about its site', () => {
  const c = certified([group('a', 'https://group.example/en')]);
  assert.equal(withoutLeftOff(c, off({ dids: [did('a')], sites: ['https://group.example'] })).groups.length, 0);
});

test('a library left off when the snapshot is written, by its address and not by its host', async () => {
  const reading = await read([lib('a', `${HOST}/a`), lib('b', `${HOST}/b`)]);
  const files = snapshotFiles(db(), { now: NOW, libraries: reading, leaveOff: off({ sites: [`${HOST}/a/`] }) });
  assert.deepEqual([...files.keys()].filter((f) => f.startsWith('libraries/')), ['libraries/b.json']);
  assert.throws(() => snapshotFiles(db(), { now: NOW, libraries: reading, leaveOff: off({ sites: [HOST] }) }), (e) => /entry 1\b/.test(e.message) && SECRET(e));
});

// ---- The file, and the keeper's page ----

test('the file takes a third list, `checked`; anything else in it is still refused, without repeating it', () => {
  const file = path.join(tmp, 'off.json');
  const w = (v) => { writeFileSync(file, JSON.stringify(v)); return file; };
  assert.deepEqual(readLeaveOff(w({ dids: [], sites: ['https://a.example/x'], checked: ['https://a.example/y'] })), { dids: [], sites: ['https://a.example/x'], checked: ['https://a.example/y'] });
  assert.deepEqual(readLeaveOff(w({ dids: [] })), { dids: [], sites: [], checked: [] });
  for (const bad of [{ dids: [], checked: 'https://a.example' }, { dids: [], checked: ['SECRET'] }, { dids: [], checked: [7] }, { dids: [], chekced: [] }]) assert.throws(() => readLeaveOff(w(bad)), (e) => /leave-off/.test(e.message) && !/SECRET/.test(e.message), JSON.stringify(bad));
});

const folder = () => path.join(tmp, 'keep');
const keep = () => keeper({ folder: folder(), dbPath: path.join(tmp, 'none.sqlite'), fetchImpl, now: () => NOW });
const put = (v) => writeFileSync(path.join(folder(), 'leave-off.json'), JSON.stringify(v));

test('the keeper’s page: one library of a host asked, the other can be added; an unclear request is said and nothing is read', async () => {
  Object.assign(web, at(`${HOST}/a`), at(`${HOST}/b`), at(`${HOST}/c`));
  await keep().add({ address: `${HOST}/a` });
  put({ dids: [], sites: [`${HOST}/c`] });
  assert.equal((await keep().add({ address: `${HOST}/b` })).notes, 4);
  await assert.rejects(keep().look(`${HOST}/c`), (e) => e.refusal === true && /left off/.test(e.message));
  put({ dids: [], sites: [HOST] }); calls = [];
  await assert.rejects(keep().look(`${HOST}/d`), (e) => e.refusal === true && /leave-off/.test(e.message) && SECRET(e));
  assert.deepEqual(calls, []);
});

test('the keeper’s page: taking a library off works while a request is unclear, when it is the one in doubt', async () => {
  Object.assign(web, at(`${HOST}/a`));
  await keep().add({ address: `${HOST}/a` });
  put({ dids: [], sites: [HOST] });
  await keep().remove('commons-example');
  assert.deepEqual(keep().list(), []);
});
