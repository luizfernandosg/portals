// A note its library marks unreviewed (public_use: source-linked-unreviewed) is never shown as reviewed. The fixture was
// written by kms's own publish with publish.unreviewed: marked.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { readLibraries } from '../../index/src/libraries.mjs';
import { snapshotFiles } from '../../index/src/snapshot.mjs';

const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library-marked.json', import.meta.url), 'utf8'));
const MARK = 'source-linked-unreviewed';
const DID = 'did:plc:commonsaaaaaaaaaaaaaaaaaa';
const READ = '2026-11-28T22:30:00.000Z';
const NOW = new Date(READ);
const lib = (did = null) => ({ name: 'example', title: 'Example', home: 'https://library.example', did });
const read = (files = SAMPLE, did = null) => readLibraries({ libraries: [lib(did)], now: () => NOW, fetchImpl: async (u) => { const f = files[new URL(u).pathname]; return new Response(f ? JSON.stringify(f) : 'no', { status: f ? 200 : 404 }); } });
function db(records = []) {
  const d = openDb();
  replaceAll(d, { members: [{ name: 'Commons', did: DID }], records, indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return d;
}
const snap = (libraries, records) => snapshotFiles(db(records), { now: NOW, libraries }).get('libraries/example.json');
const edit = (over) => { const f = structuredClone(SAMPLE); f['/api/resource.json'].items = f['/api/resource.json'].items.map((i) => ({ ...i, ...over })); return f; };

test('the fixture is what it should be: kms let through the marked notes, and not the unmarked draft', () => {
  const items = [...SAMPLE['/api/resource.json'].items, ...SAMPLE['/api/encyclopedia-entry.json'].items];
  assert.equal(items.filter((i) => i.public_use === MARK).length, 4);
  assert.ok(items.some((i) => i.public_use === MARK && i.last_reviewed), 'one carries a review date');
  assert.ok(items.some((i) => i.public_use === MARK && i.maturity === 'reviewed'), 'one says reviewed');
  assert.equal(items.some((i) => i.title === 'A draft with no mark'), false);
});

test('public_use is carried through as written, on every note', async () => {
  const notes = snap(await read()).notes;
  const written = new Map([...SAMPLE['/api/resource.json'].items, ...SAMPLE['/api/encyclopedia-entry.json'].items].map((i) => [i.id, i.public_use]));
  assert.equal(notes.length, written.size);
  for (const n of notes) assert.equal(n.publicUse, written.get(n.id));
});

test('a marked note is unreviewed whatever else it says: its maturity, its review date, or a person’s draft', async () => {
  const marked = snap(await read()).notes.filter((n) => n.publicUse === MARK);
  assert.equal(marked.length, 4);
  for (const n of marked) assert.equal(n.review, 'unreviewed', n.asPublished.title);
  for (const maturity of ['reviewed', 'field-informed', 'pattern-generating', 'raw', undefined]) {
    for (const ai_assisted of [true, false, undefined]) {
      for (const n of snap(await read(edit({ public_use: MARK, maturity, ai_assisted, reviewed_by: 'x', last_reviewed: '2026-11-21' }))).notes) assert.equal(n.review, 'unreviewed');
    }
  }
});

test('its date never says reviewed: only a reviewed note’s review date is a review date', async () => {
  for (const n of snap(await read()).notes) {
    if (n.review === 'reviewed') continue;
    assert.deepEqual([n.short.date, n.short.dateKind], [READ, 'firstSeen'], n.asPublished.title);
  }
  const one = snap(await read()).notes.find((n) => n.review === 'reviewed');
  assert.deepEqual([one.asPublished.title, one.short.date, one.short.dateKind], ['Reviewed by a person', '2026-11-20', 'reviewed']);
  const unclear = snap(await read(edit({ public_use: 'ok-with-caveat', maturity: 'reviewed', ai_assisted: true, last_reviewed: '2026-11-21' }))).notes.filter((n) => n.type === 'resource');
  for (const n of unclear) assert.deepEqual([n.review, n.short.dateKind], ['unclear', 'firstSeen']);
});

test('the mark goes with a note the snapshot already holds from the account, whose own record has no place for it here', async () => {
  const uri = `at://${DID}/org.x.kb.resource/r1`;
  const got = snap(await read(edit({ atUri: uri }), DID), [{ uri, did: DID, collection: 'org.x.kb.resource', rkey: 'r1', cid: 'c', value: { title: 'T' } }]);
  assert.ok(got.alsoHeld.length > 0);
  for (const h of got.alsoHeld) assert.deepEqual(Object.keys(h).sort(), ['link', 'publicUse', 'review', 'uri']);
  assert.ok(got.alsoHeld.some((h) => h.publicUse === MARK));
  for (const h of got.alsoHeld) if (h.publicUse === MARK) assert.equal(h.review, 'unreviewed');
});

test('the edge: a reading that calls a note more reviewed than it is, or lost its public use, is refused, not written', async () => {
  for (const spoil of [(n) => ({ ...n, review: 'reviewed' }), (n) => ({ ...n, review: 'unclear' }), (n) => ({ ...n, review: undefined }), (n) => ({ ...n, publicUse: undefined }), (n) => ({ ...n, publicUse: 'ok' }), (n) => ({ ...n, short: { ...n.short, dateKind: 'reviewed', date: '2026-11-21' } })]) {
    // Each marked note spoiled alone, so no other note's fault is what refuses it.
    for (const { id } of (await read()).libraries[0].notes.filter((n) => n.publicUse === MARK)) {
      const r = await read();
      r.libraries[0].notes = r.libraries[0].notes.filter((n) => n.id === id).map(spoil);
      assert.throws(() => snap(r), /library example: .*review/, `${id} ${spoil}`);
    }
  }
});

test('nothing in the file calls a marked note reviewed anywhere but in its own words and maturity', async () => {
  for (const n of snap(await read()).notes.filter((x) => x.publicUse === MARK)) {
    const { asPublished, maturity, review, publicUse, ...rest } = n;
    assert.doesNotMatch(JSON.stringify(rest), /reviewed/);
  }
});

test('a library’s file says what unclear means, in the words of the decision, and the value itself stays as walls know it', async () => {
  const f = snap(await read(edit({ public_use: 'ok-with-caveat', maturity: 'reviewed', ai_assisted: true })));
  assert.match(f.note, /`review` is `unclear` where its record says reviewed and drafted with AI/);
  assert.ok(f.notes.some((n) => n.review === 'unclear'));
});

// The rule of 29 Nov 2026: the day is asked only of a note with the AI mark. The name is private and is the library's to check.
const REVIEWS = ['reviewed', 'field-informed', 'pattern-generating'];
const DAYS = ['2026-11-21', '2026-11-28', '2024-02-29'];
const NO_DAYS = [undefined, null, '', 'yes', '2026-11', '2026-11-31', '2025-02-29', '+012026-11', '-000001-01', '2026-13-01', '2026-11-29', '2027-01-01', ' 2026-11-21', '2026-11-21 ', '2026-11-21T10:00:00Z', 20261121, true, ['2026-11-21'], { d: '2026-11-21' }];
const of = async (over) => snap(await read(edit({ public_use: 'ok-with-caveat', ...over }))).notes.filter((n) => n.type === 'resource');

test('drafted with AI: each of the three reviews needs its day, a real one and not after the reading, to be called what its record says', async () => {
  for (const maturity of REVIEWS) {
    for (const last_reviewed of DAYS) { const got = await of({ maturity, ai_assisted: true, last_reviewed }); assert.ok(got.length > 0); for (const n of got) assert.deepEqual([n.review, n.reviewDay, n.short.dateKind], ['unclear', last_reviewed, 'firstSeen'], `${maturity} ${last_reviewed}`); }
    for (const last_reviewed of NO_DAYS) for (const n of await of({ maturity, ai_assisted: true, last_reviewed })) assert.deepEqual([n.review, n.reviewDay, n.short.dateKind], ['unreviewed', null, 'firstSeen'], `${maturity} ${JSON.stringify(last_reviewed)}`);
  }
});

test('not drafted with AI: its maturity says it, with a day or without, as before', async () => {
  for (const maturity of REVIEWS) for (const ai_assisted of [false, undefined]) for (const last_reviewed of [undefined, '2026-11-21', 'yes']) {
    const got = await of({ maturity, ai_assisted, last_reviewed }); assert.ok(got.length > 0);
    for (const n of got) assert.deepEqual([n.review, n.reviewDay], ['reviewed', null], `${maturity} ${last_reviewed}`);
  }
});

test('a day makes nothing reviewed: not a draft, nor a note marked unreviewed, whoever wrote it', async () => {
  for (const ai_assisted of [true, false]) {
    for (const maturity of ['draft', 'raw', 'source-linked', undefined]) for (const n of await of({ maturity, ai_assisted, last_reviewed: '2026-11-21' })) assert.deepEqual([n.review, n.reviewDay], ['unreviewed', null]);
    for (const n of await of({ maturity: 'reviewed', public_use: MARK, ai_assisted, last_reviewed: '2026-11-21' })) assert.deepEqual([n.review, n.reviewDay], ['unreviewed', null]);
  }
});

test('the edge asks for the day too: a reading that says both with no day, or one after it, is refused and not written', async () => {
  const both = () => read(edit({ public_use: 'ok-with-caveat', maturity: 'reviewed', ai_assisted: true, last_reviewed: '2026-11-21' }));
  for (const spoil of [(n) => ({ ...n, reviewDay: null }), (n) => ({ ...n, reviewDay: '2026-11-31' }), (n) => ({ ...n, reviewDay: '2026-11-29' }), ({ reviewDay, ...n }) => n, (n) => ({ ...n, review: 'reviewed' }), (n) => ({ ...n, review: 'unreviewed' })]) {
    const r = await both(); r.libraries[0].notes = r.libraries[0].notes.filter((n) => n.review === 'unclear').slice(0, 1).map(spoil);
    assert.equal(r.libraries[0].notes.length, 1);
    assert.throws(() => snap(r), /library example: .*review/, String(spoil));
  }
  const plain = await read(); const one = plain.libraries[0].notes.find((n) => n.review === 'reviewed');
  plain.libraries[0].notes = [{ ...one, reviewDay: '2026-11-20' }];
  assert.throws(() => snap(plain), /library example: .*review/, 'a day beside a note that is not both');
});
