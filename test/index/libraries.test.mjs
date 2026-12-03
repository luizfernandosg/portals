// A library read from the plain files org-os-kms writes (index/docs/READS.md §3). The fixture was written by its own writer.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { checkLibraries, loadLibraries, parseLibrariesArgs, readLibraries } from '../../index/src/libraries.mjs';
import { parseSnapshotArgs, readPrevious, snapshotFiles, writeSnapshot } from '../../index/src/snapshot.mjs';

const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library.json', import.meta.url), 'utf8'));
const HOME = 'https://library.example';
const LIB = { name: 'example', title: 'Example Library', home: HOME, did: null, own: false };
const NOW = new Date('2026-11-28T22:30:00.000Z');
const READ = NOW.toISOString();
const DID = 'did:plc:commonsaaaaaaaaaaaaaaaaaa';
const ids = { entry: '11111111-1111-4111-8111-111111111111', resource: '22222222-2222-4222-8222-222222222222', both: '55555555-5555-4555-8555-555555555555' };
const copy = (over = {}) => ({ ...structuredClone(SAMPLE), ...over });
function net(files, { origin = HOME, status = {} } = {}) {
  const calls = [];
  return { calls, fetchImpl: async (u, init = {}) => {
    const url = new URL(u); calls.push({ url, init });
    if (status[url.pathname]) return new Response('no', { status: status[url.pathname] });
    const f = url.origin === origin ? files[url.pathname] : undefined;
    return f === undefined ? new Response('no', { status: 404 }) : f instanceof Response ? f : new Response(typeof f === 'string' ? f : JSON.stringify(f));
  } };
}
const read = async (files = copy(), opts = {}) => readLibraries({ libraries: [LIB], fetchImpl: net(files, opts).fetchImpl, now: () => NOW, ...opts });
const notes = async (files) => (await read(files)).libraries[0].notes;
/** The sample with one resource in place of its own. */
const withItem = (over) => { const f = copy(); f['/api/resource.json'].items = [{ ...f['/api/resource.json'].items[0], ...over }]; return f; };
const onlyItem = async (over) => (await notes(withItem(over))).find((n) => n.type === 'resource');

test('the notes the writer wrote: named fields only, with a short form, and the words marked as published by the group', async () => {
  const got = await read();
  assert.equal(got.readAt, READ);
  const [lib] = got.libraries;
  assert.deepEqual([lib.name, lib.title, lib.home, lib.status], ['example', 'Example Library', HOME, 'read']);
  assert.deepEqual(lib.notes.map((n) => [n.type, n.asPublished.title]), [['claim-evidence', 'Recurring beats one-off'], ['encyclopedia-entry', 'Matching funds'], ['resource', 'A funding calendar'], ['resource', 'Also on AT Protocol']]);
  assert.deepEqual(lib.notes[1], {
    id: ids.entry, type: 'encyclopedia-entry',
    short: { date: '2026-11-20', dateKind: 'reviewed', group: 'Example Library', link: `${HOME}/api/encyclopedia-entry/${ids.entry}.json` },
    asPublished: { title: 'Matching funds', summary: 'A pool matches what people give.' },
    subject: 'funding-public-goods', publicUse: 'ok-with-caveat', maturity: 'reviewed', aiAssisted: false, onBehalf: false, review: 'reviewed', reviewDay: null, origin: 'https://source.example/matching', atUri: null,
  });
});

test('types about people and wiring are never asked for, nor returned; a person named in the files is nowhere', async () => {
  const n = net(copy());
  const got = await readLibraries({ libraries: [LIB], fetchImpl: n.fetchImpl, now: () => NOW });
  assert.doesNotMatch(JSON.stringify(got), /Person|steward|contributor|predicate/);
  assert.equal(n.calls.some((c) => /contribution|relationship|source-system|\{/.test(decodeURIComponent(c.url.pathname))), false);
});

test('review is what the note can stand behind: reviewed, unreviewed, or unclear when it says both reviewed and drafted with AI', async () => {
  for (const [maturity, ai, want] of [['reviewed', undefined, 'reviewed'], ['reviewed', false, 'reviewed'], ['field-informed', false, 'reviewed'], ['pattern-generating', false, 'reviewed'], ['reviewed', true, 'unclear'], ['raw', false, 'unreviewed'], ['draft', true, 'unreviewed'], ['source-linked', false, 'unreviewed'], ['a new word', false, 'unreviewed'], [undefined, undefined, 'unreviewed']]) {
    assert.equal((await onlyItem({ maturity, ai_assisted: ai, last_reviewed: '2026-11-20' })).review, want, `${maturity} ${ai}`);
  }
  assert.equal((await onlyItem({ maturity: 'reviewed', ai_assisted: false, public_use: 'source-linked-unreviewed' })).review, 'unreviewed');
});

test('the gate again on this side: the framework’s four public words only, never a held, deprecated or archived note', async () => {
  for (const public_use of ['ok-with-caveat', 'source-linked-unreviewed', 'reviewed-for-explanation', 'reviewed-for-guidance']) assert.ok(await onlyItem({ public_use }), public_use);
  for (const public_use of ['ok', 'internal-only', 'raw-lead', 'requires-community-consent', 'requires-domain-review', 'not-public-yet', 'deprecated', undefined, ['ok-with-caveat']]) assert.equal(await onlyItem({ public_use }), undefined, String(public_use));
  for (const maturity of ['held', 'deprecated', 'archived']) assert.equal(await onlyItem({ maturity }), undefined, maturity);
});

test('a note needs a title and a plain id; an item listed under a type it is not is dropped', async () => {
  for (const over of [{ title: ' ' }, { title: undefined }, { id: '../../x' }, { id: undefined }, { id: 'a/b' }, { type: 'organization' }, { title: 'x@y.example' }]) assert.equal(await onlyItem(over), undefined, JSON.stringify(over));
  const f = copy(); f['/api/resource.json'].items = [null, 'x', [], ...f['/api/resource.json'].items, f['/api/resource.json'].items[0]];
  assert.equal((await notes(f)).filter((n) => n.type === 'resource').length, 2);
});

test('an email or a phone in a note’s words: the words are withheld, the note stays; origin is an https address or nothing', async () => {
  const n = await onlyItem({ summary: 'ask ana@example.org', provenance: { origin: 'javascript:alert(1)' }, source_lineage: undefined });
  assert.deepEqual([n.asPublished, n.origin], [{ title: 'A funding calendar', summary: null }, null]);
  assert.equal((await onlyItem({ provenance: { origin: 'https://a:b@x.example/' }, source_lineage: undefined })).origin, null);
});

test('only under its own home: an endpoint elsewhere, above it, or with a trick in it is refused, and nothing is asked of it', async () => {
  for (const bad of ['https://evil.example/api/resource.json', 'http://library.example/api/resource.json', 'https://library.example:8443/api/resource.json', 'https://library.example/api/../resource.json', 'https://library.example/api/resource.json?x=1', 'https://u@library.example/api/resource.json', '//evil.example/api/resource.json', 'file:///api/resource.json', 7]) {
    const f = copy(); f['/api/index.json'].endpoints = [{ path: bad }];
    const n = net(f);
    await assert.rejects(readLibraries({ libraries: [LIB], fetchImpl: n.fetchImpl, now: () => NOW }), /example: its files say they are at/, String(bad));
    assert.deepEqual(n.calls.map((c) => c.url.href), [`${HOME}/.well-known/knowledge.json`, `${HOME}/api/index.json`], String(bad));
  }
});

test('a library that lives in a folder is read inside that folder', async () => {
  const base = 'https://group.example/library';
  const f = Object.fromEntries(Object.entries(copy()).map(([p, b]) => [`/library${p}`, JSON.parse(JSON.stringify(b).replaceAll(HOME, base))]));
  const got = await readLibraries({ libraries: [{ ...LIB, home: `${base}/` }], fetchImpl: net(f, { origin: 'https://group.example' }).fetchImpl, now: () => NOW });
  assert.equal(got.libraries[0].notes.length, 4);
  assert.ok(got.libraries[0].notes.every((n) => n.short.link.startsWith(`${base}/api/`)));
});

test('GET only, no cookie or credential, no redirect; three or four files for this library', async () => {
  const n = net(copy());
  await readLibraries({ libraries: [LIB], fetchImpl: n.fetchImpl, now: () => NOW });
  for (const { init } of n.calls) assert.deepEqual([init.method, init.redirect, init.credentials, Object.keys(init.headers).sort().join()], ['GET', 'error', 'omit', 'accept,user-agent']);
  assert.equal(n.calls.length, 5);
});

test('a gated or withdrawn library is said to be so and read no further; it is not an error', async () => {
  for (const [code, want] of [[401, 'gated'], [403, 'gated'], [404, 'gone'], [410, 'gone']]) {
    const n = net(copy(), { status: { '/.well-known/knowledge.json': code } });
    const got = await readLibraries({ libraries: [LIB], fetchImpl: n.fetchImpl, now: () => NOW });
    assert.deepEqual([got.libraries[0].status, got.libraries[0].notes, n.calls.length], [want, [], 1]);
  }
});

test('anything else that goes wrong fails the reading, naming the library and not repeating what its server said', async () => {
  for (const [p, body] of [['/api/resource.json', 'SECRET not json'], ['/api/index.json', '[]'], ['/.well-known/knowledge.json', '"x"'], ['/api/resource.json', { items: 'SECRET' }]]) {
    await assert.rejects(read(copy({ [p]: body })), (e) => /example/.test(e.message) && !/SECRET/.test(e.message), p);
  }
  for (const p of ['/api/resource.json', '/api/index.json', '/.well-known/knowledge.json']) await assert.rejects(read(copy(), { status: { [p]: 503 } }), /example/);
  // a listed type that is gated or gone half way is not "no notes": it fails too
  for (const code of [401, 404]) await assert.rejects(read(copy(), { status: { '/api/resource.json': code } }), /example/);
  const got = await read(copy(), { status: { '/api/resource.json': 503 }, partial: true });
  assert.deepEqual([got.libraries[0].status, got.libraries[0].notes], ['unread', []]);
});

test('a file over 8 MB is cut off, not read whole', async () => {
  let pulled = 0;
  const big = new Response(new ReadableStream({ pull(c) { pulled++; if (pulled > 40) throw new Error('too far'); c.enqueue(new Uint8Array(1024 * 1024).fill(32)); } }));
  await assert.rejects(read(copy({ '/api/resource.json': big })), /too large/);
  assert.ok(pulled < 14, String(pulled));
});

test('the keeper’s list: names, https homes with no port, sign-in, query or bare address; a DID or nothing; the shipped one loads', () => {
  assert.deepEqual(loadLibraries([LIB]), [LIB]);
  for (const over of [{ name: 'A b' }, { name: '../x' }, { title: '' }, { home: 'http://x.example' }, { home: 'https://x.example:8443' }, { home: 'https://u@x.example' }, { home: 'https://x.example/?a=1' }, { home: 'https://x.example/#a' }, { home: 'https://127.0.0.1' }, { home: 'https://[::1]' }, { home: 'https://2130706433' }, { home: 'https://localhost' }, { home: 'https://nas.local' }, { home: 'https://a.internal' }, { did: 'River' }]) {
    assert.throws(() => loadLibraries([{ ...LIB, ...over }]), undefined, JSON.stringify(over));
  }
  assert.throws(() => loadLibraries([LIB, LIB]), /twice/);
  assert.deepEqual(loadLibraries(), []);
});

// ---- In the snapshot ----

function db(records = []) {
  const d = openDb();
  replaceAll(d, { members: [{ name: 'Commons', did: DID }], records, indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return d;
}
const held = { uri: `at://${DID}/org.example.kb.resource/${ids.both}`, did: DID, collection: 'org.example.kb.resource', rkey: ids.both, cid: 'c', value: { title: 'Also on AT Protocol' } };
const later = (h) => new Date(NOW.getTime() + h * 3600e3);
const inTmp = async (fn) => { const t = realpathSync(mkdtempSync(path.join(tmpdir(), 'lib-'))); try { return await fn(t); } finally { rmSync(t, { recursive: true, force: true }); } };

test('in the snapshot: one file per library, saying it is a copy and that the words are the group’s; firstSeen carried; a note gone is a withdrawal', async () => inTmp(async (t) => {
  const out = path.join(t, 'snap');
  const first = snapshotFiles(db(), { now: NOW, libraries: await read() });
  const f = first.get('libraries/example.json');
  assert.match(f.note, /copy/);
  assert.deepEqual(f.asPublished, ['notes[].asPublished']);
  assert.ok(f.notes.every((n) => n.firstSeen === READ));
  assert.deepEqual(first.get('snapshot.json').libraries, [{ name: 'example', title: 'Example Library', home: HOME, status: 'read', readAt: READ, notes: 4 }]);
  writeSnapshot(first, out);
  const prev = readPrevious(out);
  const two = withItem({ id: '77777777-7777-4777-8777-777777777777', title: 'New' });
  const next = snapshotFiles(db(), { now: later(24), previous: prev, libraries: { ...(await read(two)), readAt: later(24).toISOString() } });
  assert.deepEqual(next.get('libraries/example.json').notes.map((n) => [n.asPublished.title, n.firstSeen]), [['Recurring beats one-off', READ], ['Matching funds', READ], ['New', later(24).toISOString()]]);
  assert.equal(next.get('snapshot.json').lastWithdrawal, READ);
  assert.equal(snapshotFiles(db(), { now: NOW, previous: prev, libraries: await read() }).get('snapshot.json').lastWithdrawal, null);
  assert.equal(snapshotFiles(db(), { now: NOW, previous: prev }).get('snapshot.json').lastWithdrawal, READ);
}));

test('a note with no date of its own is dated by when the index first read it, and says so', async () => {
  const n = snapshotFiles(db(), { now: NOW, libraries: await read() }).get('libraries/example.json').notes.find((x) => x.id === ids.resource);
  assert.deepEqual([n.short.date, n.short.dateKind], [READ, 'firstSeen']);
});

test('one note, one place: a note already held from the same group’s account is not listed twice; another group’s address hides nothing', async () => {
  const of = async (did) => snapshotFiles(db([held]), { now: NOW, libraries: { ...(await read()), libraries: (await read()).libraries.map((l) => ({ ...l, did })) } }).get('libraries/example.json');
  const own = await of(DID);
  assert.equal(own.notes.some((n) => n.id === ids.both), false);
  assert.deepEqual(own.alsoHeld, [{ uri: held.uri, link: `${HOME}/api/resource/${ids.both}.json`, publicUse: 'ok-with-caveat', review: 'reviewed' }]);
  const other = await of('did:plc:otheraaaaaaaaaaaaaaaaaaa');
  assert.equal(other.notes.some((n) => n.id === ids.both), true);
  assert.deepEqual(other.alsoHeld, []);
  assert.equal((await of(null)).notes.length, 4);
});

test('left off by its site or its DID, or saying "connecting: nobody": no file, no entry, no name', async () => {
  const libs = await read();
  const withDid = { ...libs, libraries: libs.libraries.map((l) => ({ ...l, did: DID })) };
  const nobody = { uri: `at://${DID}/org.orgosnetwork.profile/self`, did: DID, collection: 'org.orgosnetwork.profile', rkey: 'self', cid: 'c', value: { connecting: 'nobody' } };
  for (const files of [snapshotFiles(db(), { now: NOW, libraries: libs, leaveOff: { dids: [], sites: ['https://library.example/'], checked: [] } }), snapshotFiles(db(), { now: NOW, libraries: withDid, leaveOut: [DID] }), snapshotFiles(db([nobody]), { now: NOW, libraries: withDid })]) {
    assert.doesNotMatch(JSON.stringify([...files.values()]), /library\.example|Example Library/);
    assert.equal(files.has('libraries/example.json'), false);
  }
});

test('left off, its site is not even asked', async () => {
  const n = net(copy());
  const got = await readLibraries({ libraries: [LIB], fetchImpl: n.fetchImpl, now: () => NOW, leaveOff: { dids: [], sites: ['https://library.example'] } });
  assert.deepEqual([got.libraries, n.calls.length], [[], 0]);
});

test('an old reading is refused; the commands take what they name; the shipped list is empty', async () => inTmp(async (t) => {
  const libs = await read();
  assert.doesNotThrow(() => checkLibraries(libs, NOW));
  assert.throws(() => checkLibraries(libs, later(25)), /old/);
  for (const bad of [null, {}, { ...libs, libraries: 1 }, { ...libs, libraries: [{ name: '../x', notes: [] }] }]) assert.throws(() => checkLibraries(bad, NOW), /not a reading/);
  assert.deepEqual(parseLibrariesArgs(['--out', 'o', '--leave-off', 'l', '--list', 'x', '--partial']), { out: 'o', leaveOff: 'l', list: 'x', partial: true });
  for (const bad of [['--apply'], ['--out'], ['--list', '--partial'], ['x']]) assert.throws(() => parseLibrariesArgs(bad));
  assert.equal(parseSnapshotArgs(['--libraries', 'l.json']).libraries, 'l.json');
  writeFileSync(path.join(t, 'x'), '');
}));
