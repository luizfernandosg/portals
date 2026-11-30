// A library note's title may be in its short form: only from a library its group publishes itself (the keeper says so), only a
// note marked for public use, never one published on another group's behalf (decided 28 Nov 2026). Nothing else has one.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { loadLibraries, readLibraries } from '../../index/src/libraries.mjs';
import { snapshotFiles, writeSnapshot } from '../../index/src/snapshot.mjs';

const fixture = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url), 'utf8')).files;
const [SAMPLE, MARKED] = [fixture('library'), fixture('library-marked')];
const READ = '2026-11-28T22:30:00.222Z';
const NOW = new Date(READ);
const DID = 'did:plc:commonsaaaaaaaaaaaaaaaaaa';
const LIB = { name: 'example', title: 'Example', home: 'https://library.example', did: null, own: true };
const read = (files = SAMPLE, over = {}) => readLibraries({ libraries: [{ ...LIB, ...over }], now: () => NOW, fetchImpl: async (u) => { const f = files[new URL(u).pathname]; return new Response(f ? JSON.stringify(f) : 'no', { status: f ? 200 : 404 }); } });
function files(libraries, opts = {}) {
  const db = openDb();
  replaceAll(db, { members: [{ name: 'Commons', did: DID, pds: 'https://pds.example' }], records: [{ uri: `at://${DID}/xyz.regencoordination.kb.resource/r`, did: DID, collection: 'xyz.regencoordination.kb.resource', rkey: 'r', cid: 'c', value: { title: 'Account note', domain: 'd' } }], indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return snapshotFiles(db, { now: NOW, libraries, shelves: [{ name: 's', libraries: [{ did: DID, domains: ['d'] }] }], certified: { readAt: READ, scope: 'posting', groups: [{ did: DID, name: 'G', about: null, types: [], site: null, place: null}], updates: [{ uri: `at://${DID}/org.hypercerts.context.attachment/u`, did: DID, date: READ, title: 'Update title', text: null, on: [] }], left: {} }, ...opts });
}
const notes = async (f, over) => files(await read(f, over)).get('libraries/example.json').notes;
const edit = (over) => { const f = structuredClone(SAMPLE); f['/api/resource.json'].items = f['/api/resource.json'].items.map((i) => ({ ...i, ...over })); return f; };
const inTmp = (fn) => { const t = realpathSync(mkdtempSync(path.join(tmpdir(), 'title-'))); try { return fn(t); } finally { rmSync(t, { recursive: true, force: true }); } };

test('a note of a group’s own library has its title in the short form, and still under asPublished', async () => {
  const all = await notes();
  assert.equal(all.length, 4);
  for (const n of all) {
    assert.deepEqual(Object.keys(n.short).sort(), ['date', 'dateKind', 'group', 'link', 'title']);
    assert.ok(n.short.title);
    assert.equal(n.short.title, n.asPublished.title);
  }
});

test('a note marked unreviewed shows its title with its mark beside it', async () => {
  const all = await notes(MARKED);
  const marked = all.filter((n) => n.publicUse === 'source-linked-unreviewed');
  assert.equal(marked.length, 4);
  for (const n of marked) assert.deepEqual([n.short.title, n.review], [n.asPublished.title, 'unreviewed']);
});

test('closed unless the keeper says the library is the group’s own: no title without own: true, and no other word will do', async () => {
  for (const over of [{ own: undefined }, { own: false }]) for (const n of await notes(SAMPLE, over)) assert.equal(n.short.title, null);
  for (const own of ['true', 1, 'yes', null, {}]) assert.throws(() => loadLibraries([{ ...LIB, own }]), /own/, JSON.stringify(own));
  assert.equal(loadLibraries([{ ...LIB, own: undefined }])[0].own, false);
});

test('a note published on another group’s behalf (a claim, by any of its marks) has no title in its short form', async () => {
  for (const mark of ['claim_for', 'claim_status', 'claim_node_did', 'claim_checked_on', 'publisher', 'superseded_by']) {
    for (const value of ['x', '', null, false]) {
      const got = (await notes(edit({ [mark]: value }))).filter((n) => n.type === 'resource');
      assert.equal(got.length, 2);
      for (const n of got) assert.deepEqual([n.onBehalf, n.short.title], [true, null], `${mark} ${value}`);
    }
  }
  for (const n of await notes()) assert.equal(n.onBehalf, false);
});

test('a title shaped like an address is not in the short form; the note stays', async () => {
  const got = (await notes(edit({ title: '00 Example Street, Exampleville, ZZ 00000' }))).filter((n) => n.type === 'resource');
  assert.equal(got.length, 2);
  for (const n of got) assert.equal(n.short.title, null);
});

test('a library’s file says whether it is the group’s own, as the keeper said', async () => {
  for (const [own, want] of [[true, true], [false, false], [undefined, false]]) assert.equal(files(await read(SAMPLE, { own })).get('libraries/example.json').own, want);
});

test('nothing else has a title in its short form: records, lately, search, collections, accounts and updates', async () => {
  for (const [name, f] of files(await read())) {
    if (name.startsWith('libraries/')) continue;
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v.short) assert.equal('title' in v.short, false, name); Object.values(v).forEach(walk); } };
    walk(f);
  }
});

test('written, with its titles; and the file says a page must check them against its group’s own people file', async () => {
  const f = files(await read());
  assert.match(f.get('libraries/example.json').note, /people file/);
  inTmp((t) => writeSnapshot(f, path.join(t, 's')));
});

test('the way out refuses a title anywhere it may not be, whatever made the file', async () => {
  const lib = 'libraries/example.json';
  const spoils = {
    'a library not the group’s own': (f) => { f.get(lib).own = false; },
    'own by another word': (f) => { f.get(lib).own = 'true'; },
    'own lost': (f) => { delete f.get(lib).own; },
    'on another’s behalf': (f) => { f.get(lib).notes[0].onBehalf = true; },
    'on whose behalf is not said': (f) => { delete f.get(lib).notes[0].onBehalf; },
    'not for public use': (f) => { f.get(lib).notes[0].publicUse = 'not-public-yet'; },
    'public use lost': (f) => { delete f.get(lib).notes[0].publicUse; },
    'an address': (f) => { f.get(lib).notes[0].short.title = '00 Example Street, Exampleville, ZZ 00000'; },
    'not words': (f) => { f.get(lib).notes[0].short.title = { a: 1 }; },
    'another note’s words': (f) => { f.get(lib).notes[0].short.title = 'Something else'; },
    'in an update': (f) => { f.get('certified/updates.json').updates[0].short.title = 'Update title'; },
    'in an account': (f) => { f.get('certified/groups.json').groups[0].short.title = 'G'; },
    'in a record': (f) => { f.get('records/xyz.regencoordination.kb.resource.json').records[0].short.title = 'Account note'; },
    'a link that is not one': (f) => { f.get(lib).notes[0].short.link = '00 Example Street'; },
    'a group that is an address': (f) => { f.get(lib).notes[0].short.group = '2222+222 Exampletown'; },
    'a field nobody named': (f) => { f.get(lib).notes[0].short.place = 'Kenya'; },
    'no short form': (f) => { delete f.get(lib).notes[0].short; },
    'deeper in a library': (f) => { f.get(lib).alsoHeld = [{ short: { title: 'x', group: 'G', date: null, dateKind: null, link: null } }]; },
    'a file that only looks like a library': (f) => { f.set('libraries/x/y.json', f.get(lib)); },
  };
  for (const [what, spoil] of Object.entries(spoils)) {
    const f = files(await read());
    spoil(f);
    inTmp((t) => { assert.throws(() => writeSnapshot(f, path.join(t, 's')), /refusing to write a snapshot: \S+\.json/, what); assert.equal(existsSync(path.join(t, 's')), false); });
  }
  // null is always allowed there
  const f = files(await read()); for (const n of f.get(lib).notes) n.short.title = null;
  inTmp((t) => writeSnapshot(f, path.join(t, 's')));
});
