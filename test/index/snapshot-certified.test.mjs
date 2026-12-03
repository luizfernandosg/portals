// Certified's reading inside the snapshot, and the leave-off list applied when writing (index/docs/READS.md §2, §4).
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { checkReading, parseCertifiedArgs, readLeaveOff } from '../../index/src/certified.mjs';
import { parseSnapshotArgs, readPrevious, snapshotFiles, writeSnapshot } from '../../index/src/snapshot.mjs';

const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const L = did('listed'), A = did('river'), B = did('forest');
const READ = '2026-11-28T21:00:00.000Z';
const NOW = new Date('2026-11-28T21:10:00.000Z');
const ORG = 'app.certified.actor.organization';
const att = (d, k) => `at://${d}/org.hypercerts.context.attachment/${k}`;
const group = (d, name) => ({ did: d, name, about: null, types: [], site: null, place: null });
const update = (d, k) => ({ uri: att(d, k), did: d, date: READ, title: k, text: null, on: [] });
const certified = (over = {}) => ({ readAt: READ, scope: 'posting', groups: [group(B, 'Forest'), group(A, 'River')], updates: [update(A, 'u1'), update(B, 'u2')], left: { leftOff: 0, noOrganisation: 1, notPublic: 0, likelyTest: 2, unnamed: 0 }, ...over });
function db(records = [], members = [{ name: 'Listed', did: L }]) {
  const d = openDb();
  replaceAll(d, { members, records: records.map(([o, c, k, value]) => ({ uri: `at://${o}/${c}/${k}`, did: o, collection: c, rkey: k, cid: 'c', value })), indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return d;
}
let tmp;
beforeEach(() => { tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'snapshot-certified-'))); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

test('two files, each saying it is a copy of Certified’s records and when it was read; no snapshot file says "member"', () => {
  const files = snapshotFiles(db(), { now: NOW, certified: certified() });
  assert.deepEqual(files.get('certified/groups.json').groups.map((g) => g.name), ['Forest', 'River']);
  assert.deepEqual(files.get('certified/updates.json').updates.map((u) => u.asPublished.title), ['u1', 'u2']);
  for (const f of ['certified/groups.json', 'certified/updates.json']) {
    assert.equal(files.get(f).readAt, READ);
    assert.match(files.get(f).note, /copy/);
    assert.doesNotMatch(JSON.stringify(files.get(f)), /member/i);
  }
  assert.deepEqual(files.get('snapshot.json').certified, { readAt: READ, scope: 'posting', accounts: 2, distinctNames: 2, accountsSharingAName: 0, updates: 2, left: { leftOff: 0, noOrganisation: 1, notPublic: 0, likelyTest: 2, unnamed: 0 } });
});

test('without a Certified reading the snapshot has neither file nor the entry, as before', () => {
  const files = snapshotFiles(db(), { now: NOW });
  assert.equal([...files.keys()].some((k) => k.startsWith('certified/')), false);
  assert.equal('certified' in files.get('snapshot.json'), false);
});

test('left off since the reading: gone from both files and from the accounts, counted, and nowhere named', () => {
  const files = snapshotFiles(db([[B, 'org.x.kb.resource', 'r', { title: 'Forest note' }]], [{ name: 'Listed', did: L }, { name: 'Forest', did: B }]), { now: NOW, certified: certified(), leaveOut: [B] });
  assert.doesNotMatch(JSON.stringify([...files.values()]), new RegExp(`${B}|Forest`));
  assert.equal(files.get('snapshot.json').certified.left.leftOff, 1);
  assert.equal(files.get('snapshot.json').certified.accounts, 1);
});

test('an account whose own profile says "connecting: nobody" is not shown from Certified either', () => {
  const files = snapshotFiles(db([[B, 'org.orgosnetwork.profile', 'self', { connecting: 'nobody' }]], [{ name: 'Forest', did: B }]), { now: NOW, certified: certified() });
  assert.deepEqual(files.get('certified/groups.json').groups.map((g) => g.did), [A]);
  assert.deepEqual(files.get('certified/updates.json').updates.map((u) => u.did), [A]);
});

test('a group or an update gone since the last snapshot is a withdrawal; a new one is not', () => {
  const out = path.join(tmp, 'snap');
  writeSnapshot(snapshotFiles(db(), { now: NOW, certified: certified() }), out);
  const again = (c) => snapshotFiles(db(), { now: NOW, previous: readPrevious(out), certified: c }).get('snapshot.json').lastWithdrawal;
  assert.equal(again(certified()), null);
  assert.equal(again(certified({ groups: [...certified().groups, group(did('new'), 'New')] })), null);
  assert.equal(again(certified({ updates: [update(A, 'u1')] })), READ);
  assert.equal(again(certified({ groups: [group(A, 'River')], updates: [update(A, 'u1')] })), READ);
  assert.equal(again(undefined), READ);
});

test('a reading older than a day, from the future, or not a reading is refused: a withdrawn group must not linger', () => {
  assert.doesNotThrow(() => checkReading(certified(), NOW));
  assert.throws(() => checkReading(certified({ readAt: '2026-11-27T20:00:00.000Z' }), NOW), /old/);
  assert.throws(() => checkReading(certified({ readAt: '2026-11-29T00:00:00.000Z' }), NOW), /future/);
  for (const bad of [null, {}, certified({ groups: undefined }), certified({ readAt: 'soon' })]) assert.throws(() => checkReading(bad, NOW), /not a reading/);
});

test('a listed organisation’s own Certified record is copied by named fields: no email, no legal name, nothing added later', () => {
  const files = snapshotFiles(db([[L, ORG, 'self', { $type: ORG, displayName: 'Listed', publicEmail: 'x@y.example', legalName: 'A Person', surprise: 1, urls: [{ url: 'https://l.example' }], createdAt: READ }]]), { now: NOW });
  assert.deepEqual(files.get(`records/${ORG}.json`).records[0].value, { $type: ORG, displayName: 'Listed', urls: [{ url: 'https://l.example' }], createdAt: READ });
  assert.doesNotMatch(JSON.stringify([...files.values()]), /x@y|A Person|surprise/);
});

test('a listed organisation whose record says unlisted: the record is not in the snapshot', () => {
  const files = snapshotFiles(db([[L, ORG, 'self', { displayName: 'Listed', visibility: 'unlisted' }]]), { now: NOW });
  assert.equal(files.has(`records/${ORG}.json`), false);
  assert.deepEqual(files.get('search.json').rows, []);
});

test('the leave-off file: { dids, sites }; anything else is refused rather than read as "nobody asked"', () => {
  const file = path.join(tmp, 'off.json');
  const w = (v) => { writeFileSync(file, typeof v === 'string' ? v : JSON.stringify(v)); return file; };
  assert.deepEqual(readLeaveOff(w({ dids: [A], sites: ['https://river.example/'] })), { dids: [A], sites: ['https://river.example/'], checked: [] });
  assert.deepEqual(readLeaveOff(w({ dids: [A] })), { dids: [A], sites: [], checked: [] });
  for (const bad of ['not json', '[]', {}, { dids: 'x' }, { dids: ['River'] }, { dids: [A], sites: ['river'] }, { dids: [], did: [A] }]) {
    assert.throws(() => readLeaveOff(w(bad)), (e) => /leave-off/.test(e.message) && !e.message.includes(A), JSON.stringify(bad));
  }
  assert.throws(() => readLeaveOff(path.join(tmp, 'missing.json')), /leave-off/);
});

test('a group is left off by its site as well as by its DID', () => {
  const files = snapshotFiles(db(), { now: NOW, certified: certified({ groups: [{ ...group(B, 'Forest'), site: 'https://forest.example/about' }, group(A, 'River')] }), leaveOff: { dids: [], sites: ['https://forest.example/about/'], checked: [] } });
  assert.deepEqual(files.get('certified/groups.json').groups.map((g) => g.did), [A]);
  assert.deepEqual(files.get('certified/updates.json').updates.map((u) => u.did), [A]);
});

test('the commands take what they name and refuse the rest', () => {
  assert.deepEqual(parseCertifiedArgs(['--out', 'c.json', '--leave-off', 'l.json', '--scope', 'all']), { out: 'c.json', leaveOff: 'l.json', scope: 'all' });
  assert.deepEqual(parseCertifiedArgs([]), { out: null, leaveOff: null, scope: 'posting' });
  for (const bad of [['--apply'], ['--out'], ['--out', '--scope'], ['--scope', 'some']]) assert.throws(() => parseCertifiedArgs(bad));
  const s = parseSnapshotArgs(['--certified', 'c.json', '--leave-off', 'l.json']);
  assert.equal(s.certified, 'c.json');
  assert.equal(s.leaveOut, 'l.json');
  assert.equal(parseSnapshotArgs(['--leave-out', 'l.json']).leaveOut, 'l.json');
  assert.throws(() => parseSnapshotArgs(['--leave-out', 'a.json', '--leave-off', 'b.json']), /one/);
});

test('the place counts are those of the groups shown, after the leave-off list', () => {
  const placed = (d, n, place) => ({ ...group(d, n), place });
  const c = certified({ groups: [placed(B, 'Forest', { name: 'Peru', lat: 1, lon: 2 }), placed(A, 'River', { name: 'Peru', lat: null, lon: null })], places: { points: 1, countryOnly: 1, none: 0, unread: 3 } });
  const places = (leaveOut) => snapshotFiles(db(), { now: NOW, certified: c, leaveOut }).get('snapshot.json').certified.places;
  assert.deepEqual(places([]), { points: 1, countryOnly: 1, none: 0, unread: 3 });
  assert.deepEqual(places([B]), { points: 0, countryOnly: 1, none: 0, unread: 3 });
});

test('written to disk, the two files carry their sums and stay out of records/', () => {
  const out = path.join(tmp, 'snap');
  writeSnapshot(snapshotFiles(db(), { now: NOW, certified: certified() }), out);
  const s = JSON.parse(readFileSync(path.join(out, 'snapshot.json'), 'utf8'));
  assert.ok(s.files['certified/groups.json'] && s.files['certified/updates.json']);
  assert.equal(Object.keys(s.files).some((f) => f.startsWith('records/')), false);
});
