// A library's reading that ends empty says why (index/docs/KEEP.md §2). No network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { readLibraries, summary } from '../../index/src/libraries.mjs';
import { snapshotFiles } from '../../index/src/snapshot.mjs';

const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library.json', import.meta.url), 'utf8'));
const HOME = 'https://library.example';
const LIB = { name: 'example', title: 'Example Library', home: HOME, did: null, own: false };
const NOW = new Date('2026-11-29T13:00:00.000Z');
const copy = (over = {}) => ({ ...structuredClone(SAMPLE), ...over });
/** Serves files at `at`, with whatever addresses they carry. */
function net(files, at = HOME, status = {}) {
  const calls = [];
  return { calls, fetchImpl: async (u) => {
    const url = new URL(u); calls.push(url.href);
    if (status[url.pathname]) return new Response('no', { status: status[url.pathname] });
    const p = url.href.startsWith(`${at}/`) ? url.href.slice(at.length) : null;
    return p !== null && files[p] !== undefined ? new Response(JSON.stringify(files[p])) : new Response('no', { status: 404 });
  } };
}
const read = async (files = copy(), { at = HOME, status, partial = false, lib = LIB } = {}) => (await readLibraries({ libraries: [lib], fetchImpl: net(files, at, status).fetchImpl, now: () => NOW, partial })).libraries[0];
const rewritten = (to) => JSON.parse(JSON.stringify(SAMPLE).replaceAll(HOME, to));
const items = (list) => { const f = copy(); f['/api/index.json'].endpoints = [{ path: `${HOME}/api/resource.json` }]; f['/api/resource.json'].items = list; return f; };
const ITEM = SAMPLE['/api/resource.json'].items[0];

test('notes were read: no reason, and what was left out is counted', async () => {
  const l = await read();
  assert.equal(l.notes.length, 4);
  assert.equal(l.why, null);
  assert.deepEqual(l.left, { notForPublic: 0, held: 0, noTitleOrId: 0 });
  const f = copy(); f['/api/resource.json'].items.push({ ...ITEM, id: 'x', public_use: 'internal-only' }, { ...ITEM, id: 'y', maturity: 'held' }, { ...ITEM, id: 'z', title: ' ' });
  const m = await read(f);
  assert.equal(m.notes.length, 4); assert.equal(m.why, null);
  assert.deepEqual(m.left, { notForPublic: 1, held: 1, noTitleOrId: 1 });
});

test('behind a sign-in, or nothing there: it says which', async () => {
  for (const code of [401, 403]) assert.match((await read(copy(), { status: { '/.well-known/knowledge.json': code } })).why, /asks for a sign-in/);
  for (const code of [404, 410]) assert.match((await read(copy(), { status: { '/.well-known/knowledge.json': code } })).why, /no library files at this address/);
});

test('its files list nothing', async () => {
  const f = copy(); f['/api/index.json'].endpoints = [];
  const l = await read(f);
  assert.equal(l.status, 'read'); assert.deepEqual(l.notes, []);
  assert.equal(l.why, 'its files list no notes');
});

test('only types that are not read here: how many, and never their names', async () => {
  const f = copy();
  f['/api/index.json'].endpoints = ['contribution-record', 'relationship-record', 'SECRET-type'].flatMap((t) => [{ path: `${HOME}/api/${t}.json` }, { path: `${HOME}/api/${t}/{id}.json` }]);
  const l = await read(f);
  assert.equal(l.why, 'it lists 3 kinds of entry, none of them notes this reads');
  assert.doesNotMatch(JSON.stringify(l), /SECRET/);
  f['/api/index.json'].endpoints = [{ path: `${HOME}/api/person.json` }];
  assert.equal((await read(f)).why, 'it lists 1 kind of entry, none of them notes this reads');
});

test('a type with no items in it', async () => assert.equal((await read(items([]))).why, 'its files list no notes'));

test('notes, all left out: how many and for what, in words', async () => {
  const l = await read(items([{ ...ITEM, id: 'a', public_use: 'internal-only' }, { ...ITEM, id: 'b', public_use: undefined }, { ...ITEM, id: 'c', maturity: 'archived' }, { ...ITEM, id: 'd', title: '' }, null]));
  assert.deepEqual(l.notes, []);
  assert.deepEqual(l.left, { notForPublic: 2, held: 1, noTitleOrId: 2 });
  assert.equal(l.why, 'it holds 5 notes, none shown: 2 not marked for public use, 1 held back, 2 without a title or an id');
  assert.equal((await read(items([{ ...ITEM, maturity: 'held' }]))).why, 'it holds 1 note, none shown: 1 held back');
});

test('every address in its files is another one: the reading fails and says both; never an empty library', async () => {
  await assert.rejects(read(rewritten('https://other.example/kb')), (e) => /example/.test(e.message) && e.message.includes('https://other.example/kb') && e.message.includes(HOME) && !/the list/.test(e.message) && e.elsewhere === 'https://other.example/kb');
});

test('the same address written another way is not another address', async () => {
  for (const to of ['https://LIBRARY.example', 'HTTPS://library.example', 'https://library.example:443']) {
    const l = await read(rewritten(to));
    assert.equal(l.notes.length, 4, to);
    assert.ok(l.notes.every((n) => n.short.link.startsWith(`${HOME}/api/`)));
  }
});

test('an address this can’t read, not public or with a password or a trick in it, is never repeated', async () => {
  for (const to of ['http://127.0.0.1:4799', 'https://127.0.0.1', 'https://nas.local', 'http://library.example', 'https://user:SECRET@x.example', 'https://x.example:8443', 'javascript:SECRET', 'https://x.example/?SECRET']) {
    await assert.rejects(read(rewritten(to)), (e) => /an address this can’t read/.test(e.message) && !e.message.includes('SECRET') && !e.message.includes('127.0.0.1') && !e.message.includes('nas.local') && e.elsewhere === null, to);
  }
});

test('nothing is asked of the other address, nor of any file beyond the two', async () => {
  const n = net(rewritten('https://other.example'));
  await assert.rejects(readLibraries({ libraries: [LIB], fetchImpl: n.fetchImpl, now: () => NOW }));
  assert.deepEqual(n.calls, [`${HOME}/.well-known/knowledge.json`, `${HOME}/api/index.json`]);
});

test('some addresses elsewhere and some here: those here are read', async () => {
  const f = copy(); f['/api/index.json'].endpoints.unshift({ path: 'https://other.example/api/signal.json' });
  assert.equal((await read(f)).notes.length, 4);
});

test('a reading keeps these fields of a library and no other', async () => {
  assert.deepEqual(Object.keys(await read()).sort(), ['did', 'home', 'left', 'name', 'namesDid', 'notes', 'own', 'status', 'title', 'why']);
});

test('read as partial, the reason is kept with it', async () => {
  const l = await read(rewritten('https://other.example'), { partial: true });
  assert.deepEqual([l.status, l.notes], ['unread', []]);
  assert.match(l.why, /other\.example/);
  assert.match((await read(copy(), { partial: true, status: { '/api/resource.json': 503 } })).why, /HTTP 503/);
});

test('the command’s line says it: each library, what came of it, and the reason', async () => {
  const l = await read(); const none = await read(items([]));
  assert.equal(summary({ libraries: [l, { ...none, name: 'empty' }] }), 'example: read, 4 notes; empty: read, 0 notes (its files list no notes)');
  assert.equal(summary({ libraries: [] }), 'none listed');
});

test('the reason and the counts are for the keeper: in no file of a snapshot', async () => {
  const db = openDb(); replaceAll(db, { members: [], records: [], indexedAt: NOW.toISOString(), meta: { rebuilt_at: NOW.toISOString(), patterns: '[]' } });
  const l = await read(items([{ ...ITEM, public_use: 'internal-only' }]));
  const files = snapshotFiles(db, { now: NOW, libraries: { readAt: NOW.toISOString(), libraries: [l] } });
  assert.doesNotMatch(JSON.stringify([...files.values()]), /"why"|"left"|notForPublic|not marked/);
});
