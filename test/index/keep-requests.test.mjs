// Requests to be left off, from the keeper's page (index/docs/KEEP.md §4): entered, and settled where it can't be told, with no file edited.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { keeper } from '../../index/src/keep.mjs';

const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library.json', import.meta.url), 'utf8'));
const HOST = 'https://commons.example', A = `${HOST}/a`, B = `${HOST}/b`, C = 'https://library.example';
const DID = 'did:plc:riveraaaaaaaaaaaaaaaaaaa';
const NOW = new Date('2026-11-29T17:00:00.000Z');
const at = (home) => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(SAMPLE).replaceAll(C, home))).map(([p, v]) => [`${home}${p}`, v]));
let tmp, folder, web, calls;
beforeEach(() => { tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'requests-'))); folder = path.join(tmp, 'keep'); web = { ...at(A), ...at(B), ...at(C) }; calls = []; });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });
const fetchImpl = async (u) => { calls.push(String(u)); const v = web[String(u)]; return v === undefined ? new Response('no', { status: 404 }) : new Response(JSON.stringify(v)); };
const keep = (over = {}) => keeper({ folder, dbPath: path.join(tmp, 'none.sqlite'), fetchImpl, now: () => NOW, ...over });
const put = (f, v) => { mkdirSync(folder, { recursive: true }); writeFileSync(path.join(folder, f), JSON.stringify(v)); };
const off = () => JSON.parse(readFileSync(path.join(folder, 'leave-off.json'), 'utf8'));
const shown = () => (existsSync(path.join(folder, 'snapshot', 'libraries')) ? readdirSync(path.join(folder, 'snapshot', 'libraries')).sort() : []);
const groups = () => JSON.parse(readFileSync(path.join(folder, 'snapshot', 'certified', 'groups.json'), 'utf8')).groups.map((g) => g.name);
const snapshot = () => readdirSync(path.join(folder, 'snapshot'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(path.join(e.parentPath, e.name), 'utf8')).join('\n');
const two = async () => { const k = keep(); await k.add({ address: A, title: 'River' }); await k.add({ address: B, title: 'Forest' }); calls = []; return k; };
const certified = (...sites) => ({ readAt: NOW.toISOString(), scope: 'posting', groups: sites.map((site, i) => ({ did: `did:plc:g${'bcd'[i].repeat(23)}`, name: `Group ${i}`, about: null, types: [], site, place: null })), updates: [], left: {} });

// ---- What there is to settle ----

test('with no request there is nothing to settle; a clear one is counted and asks nothing', async () => {
  const k = await two();
  assert.deepEqual(k.requests(), { count: 0, questions: [] });
  put('leave-off.json', { dids: [DID], sites: ['https://else.example'] });
  assert.deepEqual(k.requests(), { count: 2, questions: [] });
  assert.deepEqual(calls, []);
});

test('an unclear request: the keeper is shown what was asked for, and everything it could mean, by name and address', async () => {
  const k = await two();
  put('leave-off.json', { dids: [], sites: ['https://else.example', HOST] });
  assert.deepEqual(k.requests().questions, [{ asked: HOST, things: [{ kind: 'library', name: 'River', address: A }, { kind: 'library', name: 'Forest', address: B }] }]);
});

test('also the groups read from Certified', async () => {
  put('certified.json', certified('https://group.example/en', 'https://other.example', null));
  const k = await two();
  put('leave-off.json', { dids: [], sites: ['https://group.example'] });
  assert.deepEqual(k.requests().questions, [{ asked: 'https://group.example', things: [{ kind: 'group', name: 'Group 0', address: 'https://group.example/en' }] }]);
});

test('a look that can’t be told says what was asked for, to the keeper’s page and nowhere else', async () => {
  const k = await two();
  put('leave-off.json', { dids: [], sites: ['https://library.example/notes'] });
  await assert.rejects(k.look(C), (e) => e.refusal === true && e.question?.asked === 'https://library.example/notes' && e.question.address === C && !/library\.example/.test(e.message));
  assert.deepEqual(calls, []);
});

// ---- Settling ----

test('this is the one that asked: it is left off and out of the snapshot at once; the other stays; no file was edited by hand', async () => {
  const k = await two();
  put('leave-off.json', { note: 'kept', dids: [DID], sites: [HOST], checked: [] });
  assert.deepEqual(await k.settle({ address: A, meant: true }), { left: 1, written: false });
  assert.deepEqual(off(), { note: 'kept', dids: [DID], sites: [HOST, A], checked: [] });
  assert.deepEqual(await k.settle({ address: B, meant: false }), { left: 0, written: true });
  assert.deepEqual(off().checked, [B]);
  assert.deepEqual(shown(), ['commons-example-2.json']);
  assert.doesNotMatch(snapshot(), /commons\.example\/a/);
  assert.deepEqual(k.requests().questions, []);
});

test('while one question is left the snapshot is not written; nothing that was shown is added to, and what asked is not in a new one', async () => {
  const k = await two(); const before = snapshot();
  put('leave-off.json', { dids: [], sites: [HOST] });
  await k.settle({ address: A, meant: false });
  assert.equal(snapshot(), before);
  calls = [];
  await assert.rejects(k.add({ address: C }), (e) => e.refusal === true && e.message === 'A request on the leave-off list can’t be told yet. Answer it below first. Nothing was changed.');
  assert.deepEqual(calls, [], 'and nothing was asked of anyone');
  assert.equal(snapshot(), before);
});

test('none of them asked: all stay, and it is not asked again', async () => {
  const k = await two();
  put('leave-off.json', { dids: [], sites: [HOST] });
  await k.settle({ address: A, meant: false }); await k.settle({ address: B, meant: false });
  assert.deepEqual(shown(), ['commons-example-2.json', 'commons-example.json']);
  assert.deepEqual(off().sites, [HOST]);
  assert.equal((await k.add({ address: C })).notes, 4);
});

test('a group read from Certified is settled the same', async () => {
  put('certified.json', certified('https://group.example/en', 'https://group.example/pt'));
  const k = await two(); assert.deepEqual(groups(), ['Group 0', 'Group 1']);
  put('leave-off.json', { dids: [], sites: ['https://group.example'] });
  await k.settle({ address: 'https://group.example/en', meant: true }); await k.settle({ address: 'https://group.example/pt', meant: false });
  assert.deepEqual(groups(), ['Group 1']);
});

test('two things with the same address are one answer', async () => {
  put('certified.json', certified('https://group.example/en', 'http://www.group.example/en/'));
  const k = await two();
  put('leave-off.json', { dids: [], sites: ['https://group.example'] });
  assert.deepEqual(await k.settle({ address: 'https://group.example/en', meant: true }), { left: 0, written: true });
  assert.deepEqual(groups(), []);
});

test('a thing that gives its address as http: the answer is kept as https, so the list stays one that can be read', async () => {
  put('certified.json', certified('http://group.example/en'));
  const k = await two();
  put('leave-off.json', { dids: [], sites: ['https://group.example'] });
  assert.deepEqual(await k.settle({ address: 'http://group.example/en', meant: true }), { left: 0, written: true });
  assert.deepEqual(off().sites, ['https://group.example', 'https://group.example/en']);
  assert.deepEqual(groups(), []); assert.equal(k.requests().count, 2);
});

test('with no library left, a request still goes out of the snapshot there is', async () => {
  put('certified.json', { ...certified('https://group.example'), groups: [{ ...certified('https://group.example').groups[0], did: DID }] });
  const k = await two(); await k.remove('commons-example'); await k.remove('commons-example-2');
  assert.deepEqual(groups(), ['Group 0']);
  assert.deepEqual(await k.leaveOff({ who: DID }), { left: 0, written: true, taken: 1 });
  assert.deepEqual(groups(), []);
});

test('what was already off is not said to be taken out again', async () => {
  const k = await two();
  assert.equal((await k.leaveOff({ who: A })).taken, 1);
  assert.equal((await k.leaveOff({ who: B })).taken, 1);
});

test('a library off by the account its own files name says so in the list', async () => {
  web[`${A}/.well-known/knowledge.json`].did = DID;
  const k = await two(); await k.leaveOff({ who: DID });
  assert.deepEqual(k.list().map((l) => [l.title, l.status]), [['River', 'left off'], ['Forest', 'read']]);
});

test('an address the keeper only looked at: settled, it can be read, or never is', async () => {
  const k = await two();
  put('leave-off.json', { dids: [], sites: ['https://library.example/notes'] });
  await assert.rejects(k.look(C));
  await k.settle({ address: C, meant: false });
  assert.equal((await k.look(C)).home, C);
  rmSync(path.join(folder, 'leave-off.json')); put('leave-off.json', { dids: [], sites: ['https://library.example/notes'] });
  await k.settle({ address: C, meant: true });
  await assert.rejects(k.look(C), /left off/);
});

test('only what is unclear now can be settled, and only yes or no: anything else changes nothing', async () => {
  const k = await two();
  put('leave-off.json', { dids: [], sites: [HOST, 'https://else.example'] }); const was = off();
  for (const bad of [{ address: 'https://else.example', meant: true }, { address: 'https://nobody.example', meant: false }, { address: 'x', meant: true }, { address: undefined, meant: true }, { address: A }, { address: A, meant: 'yes' }, { address: A, meant: 1 }, {}]) {
    await assert.rejects(k.settle(bad), (e) => e.refusal === true, JSON.stringify(bad));
    assert.deepEqual(off(), was);
  }
});

test('an answer is kept even when the snapshot can’t be written then, and it says so', async () => {
  const k = await two();
  put('leave-off.json', { dids: [], sites: [`${A}/notes`] });
  rmSync(path.join(folder, 'snapshot'), { recursive: true }); mkdirSync(path.join(folder, 'snapshot')); writeFileSync(path.join(folder, 'snapshot', 'mine.txt'), 'x');
  await assert.rejects(k.settle({ address: A, meant: true }), (e) => e.refusal === true && /is kept/.test(e.message) && /not a snapshot folder/.test(e.message));
  assert.deepEqual(off().sites, [`${A}/notes`, A]);
});

// ---- A new request ----

test('a request by address: kept, and what is shown at that address goes at once; what is beside it stays', async () => {
  const k = await two();
  assert.deepEqual(await k.leaveOff({ who: `${A}/.well-known/knowledge.json` }), { left: 0, written: true, taken: 1 });
  assert.deepEqual(off(), { dids: [], sites: [`${A}/.well-known/knowledge.json`], checked: [] });
  assert.deepEqual(shown(), ['commons-example-2.json']);
});

test('a request by account: a group, and a library whose own files name it', async () => {
  web[`${A}/.well-known/knowledge.json`].did = DID;
  put('certified.json', { ...certified('https://group.example'), groups: [{ ...certified('https://group.example').groups[0], did: DID }] });
  const k = await two(); assert.deepEqual(groups(), ['Group 0']);
  assert.deepEqual(await k.leaveOff({ who: ` ${DID} ` }), { left: 0, written: true, taken: 2 });
  assert.deepEqual(off().dids, [DID]); assert.deepEqual(groups(), []); assert.deepEqual(shown(), ['commons-example-2.json']);
});

test('a request that names nobody shown is kept all the same; one that can’t be told is kept and asked about', async () => {
  const k = await two(); const before = shown();
  assert.deepEqual(await k.leaveOff({ who: 'https://new.example' }), { left: 0, written: true, taken: 0 });
  assert.deepEqual(await k.leaveOff({ who: HOST }), { left: 2, written: false, taken: 0 });
  assert.deepEqual(off().sites, ['https://new.example', HOST]); assert.deepEqual(shown(), before);
});

test('with no library and no snapshot a request is only kept', async () => {
  assert.deepEqual(await keep().leaveOff({ who: 'group.example' }), { left: 0, written: false, taken: 0 });
  assert.deepEqual(off().sites, ['https://group.example']); assert.equal(existsSync(path.join(folder, 'snapshot')), false); assert.deepEqual(calls, []);
});

test('the same request twice is one; what is neither an address nor an account is refused and not repeated; an unreadable list is never started again', async () => {
  const k = keep();
  await k.leaveOff({ who: 'https://group.example' }); await k.leaveOff({ who: 'https://group.example' });
  assert.deepEqual(off().sites, ['https://group.example']);
  for (const who of ['', '  ', 'River SECRET', 'http://x.example', 'ana@SECRET.example', 'did:plc:', 'did:SECRET', undefined, 7, {}, ['https://group.example'], 'https://u:SECRET@x.example', 'ftp://x.example', 'https://localhost', 'https://nas.local', 'https://127.0.0.1', 'https://x.example/a b']) await assert.rejects(k.leaveOff({ who }), (e) => e.refusal === true && !/SECRET/.test(e.message), String(who));
  writeFileSync(path.join(folder, 'leave-off.json'), '{"dids": ['); const broken = readFileSync(path.join(folder, 'leave-off.json'), 'utf8');
  await assert.rejects(k.leaveOff({ who: 'https://other.example' }), (e) => e.refusal === true);
  assert.equal(readFileSync(path.join(folder, 'leave-off.json'), 'utf8'), broken);
});

test('a library left off says so in the list, and is not called unread', async () => {
  const k = await two(); await k.leaveOff({ who: A });
  assert.deepEqual(k.list().map((l) => [l.title, l.status, l.notes]), [['River', 'left off', 0], ['Forest', 'read', 4]]);
});
