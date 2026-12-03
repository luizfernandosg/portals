// No email or phone leaves with a snapshot (index/docs/READS.md §2.4, and the commons round): scrubbed by value where records
// come in, and refused again where files go out.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readCertified, LABELER } from '../../index/src/certified.mjs';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { holdsContact, scrub } from '../../index/src/scrub.mjs';
import { readPrevious, snapshotFiles, writeSnapshot } from '../../index/src/snapshot.mjs';

const A = 'did:plc:commonsaaaaaaaaaaaaaaaaaa';
const READ = '2026-11-28T21:00:00.000Z';
const NOW = new Date('2026-11-28T21:10:00.000Z');
const KB = 'xyz.regencoordination.kb';
function db(values, members = [{ name: 'Commons', did: A }]) {
  const d = openDb();
  replaceAll(d, { members, records: values.map((value, i) => ({ uri: `at://${A}/${KB}.claimEvidence/r${i}`, did: A, collection: `${KB}.claimEvidence`, rkey: `r${i}`, cid: `c${i}`, value })), indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return d;
}
const inTmp = (fn) => { const t = realpathSync(mkdtempSync(path.join(tmpdir(), 'scrub-'))); try { return fn(t); } finally { rmSync(t, { recursive: true, force: true }); } };

test('what is an email or a phone, also when it is encoded or dressed up', () => {
  for (const s of ['x@y.example', 'Write to ana.b+c@grupo.org.br!', '<x@y.example>', 'mailto:x@y.example', 'x%40y.example', 'x&#64;y.example', 'x&#x40;y.example', 'x&commat;y.example', 'x＠y.example', 'josé@água.org', 'https://u:p@host.example/', '@ana@social.example', '+55 11 91234-5678', '(11) 91234-5678']) assert.equal(holdsContact(s), true, s);
  for (const s of ['https://medium.com/@name.of/a-post-1234', 'https://x.example/@ana', 'lib@1.2.3', '@handle.example', 'a @ b', 'Planted 4,200 trees on 2026-11-27', 'at://did:plc:abc/x.y.z/3k', '10 000 000 trees', '', '100%']) assert.equal(holdsContact(s), false, s);
});

test('scrub: the whole value goes, at any depth, in lists and as a key; the rest is untouched, and the input is not changed', () => {
  const input = { claim: 'ask x@y.example', title: 'T', deep: { a: ['ok', 'x@y.example', { b: 'x@y.example', c: 1 }], 'x@y.example': 1 }, none: null };
  const before = structuredClone(input);
  assert.deepEqual(scrub(input), { value: { title: 'T', deep: { a: ['ok', { c: 1 }] }, none: null }, fields: ['claim', 'deep'] });
  assert.deepEqual(input, before);
  assert.deepEqual(scrub({ title: 'T' }), { value: { title: 'T' }, fields: [] });
});

test('a record in a snapshot: the field is gone from every file, and the record says which field was withheld, as it no longer matches its CID', () => {
  const files = snapshotFiles(db([{ title: 'Kept', claim: 'ask x@y.example', summary: 'x@y.example' }, { claim: 'Only a claim: x@y.example' }, { title: 'Clean' }]), { now: NOW, shelves: [{ name: 's', libraries: [{ did: A, domains: ['d'] }] }] });
  assert.doesNotMatch(JSON.stringify([...files.values()]), /x@y/);
  const recs = files.get(`records/${KB}.claimEvidence.json`).records;
  assert.deepEqual(recs.map((r) => [r.value, r.withheld]), [[{ title: 'Kept' }, ['claim', 'summary']], [{}, ['claim']], [{ title: 'Clean' }, undefined]]);
  assert.deepEqual(files.get('search.json').rows.map((r) => r.asPublished.title), ['Kept', null, 'Clean']);
});

test('the edge: writeSnapshot refuses a file that holds one, names the file, never the value, and leaves the last snapshot as it was', () => inTmp((t) => {
  const out = path.join(t, 'snap');
  writeSnapshot(snapshotFiles(db([{ title: 'One' }]), { now: NOW }), out);
  const before = readFileSync(path.join(out, 'snapshot.json'), 'utf8');
  for (const [file, body] of [['search.json', { rows: [{ title: 'x@y.example' }] }], ['certified/groups.json', { groups: [{ about: '+55 11 91234-5678' }] }], ['snapshot.json', { accounts: [{ name: 'x@y.example' }] }], ['records/a.json', { 'x@y.example': 1 }]]) {
    const files = snapshotFiles(db([{ title: 'One' }]), { now: NOW });
    files.set(file, body);
    assert.throws(() => writeSnapshot(files, out), (e) => e.message.includes(file) && !/x@y|91234/.test(e.message), file);
  }
  assert.equal(readFileSync(path.join(out, 'snapshot.json'), 'utf8'), before);
}));

test('the edge also holds on a first write: nothing is left behind', () => inTmp((t) => {
  const files = snapshotFiles(db([{ title: 'One' }], [{ name: 'x@y.example', did: A }]), { now: NOW });
  assert.throws(() => writeSnapshot(files, path.join(t, 'snap')), (e) => /refusing to write a snapshot: \S+\.json holds/.test(e.message) && !/x@y/.test(e.message));
  assert.equal(existsSync(path.join(t, 'snap')), false);
}));

test('writing the same reading again is still a first reading: "published lately" has no order until a second one', () => inTmp((t) => {
  const out = path.join(t, 'snap');
  writeSnapshot(snapshotFiles(db([{ title: 'One' }]), { now: NOW }), out);
  const again = snapshotFiles(db([{ title: 'One' }]), { now: NOW, previous: readPrevious(out) });
  assert.equal(again.get('snapshot.json').firstReading, true);
  assert.equal(again.get('lately.json').firstReading, true);
}));

test('Certified’s reading uses the same rule: a medium address is a site, a dressed-up email is not words', async () => {
  const D = 'did:plc:riveraaaaaaaaaaaaaaaaaaa';
  const view = { did: D, profile: { record: { displayName: 'River' } }, organization: { did: D, record: { longDescription: 'x%40y.example', urls: [{ url: 'https://medium.com/@river.keepers/post' }] } } };
  const fetchImpl = async (u) => new Response(JSON.stringify(String(u).includes('queryLabels') ? { labels: [{ src: LABELER.did, uri: 'did:plc:o', val: 'standard', cts: READ }] }
    : String(u).includes('getOrganizations') ? { organizations: [{ actor: D, organization: view }] }
      : { attachments: [{ uri: `at://${D}/org.hypercerts.context.attachment/u`, did: D, record: { contentType: 'update', title: 'T' } }] }));
  const got = await readCertified({ fetchImpl, now: () => NOW });
  assert.deepEqual([got.groups[0].site, got.groups[0].about], ['https://medium.com/@river.keepers/post', null]);
});
