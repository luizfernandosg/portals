// The snapshot's links/state.json: every link between two listed accounts, with its state computed from both sides'
// records (index/src/link-state.mjs). Every DID here is invented; no network.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { LINK } from '../../index/src/link-state.mjs';
import { readPrevious, snapshotFiles } from '../../index/src/snapshot.mjs';

const A = 'did:plc:alderaaaaaaaaaaaaaaaaaaa';
const B = 'did:plc:birchbbbbbbbbbbbbbbbbbbb';
const U = 'did:plc:unreaduuuuuuuuuuuuuuuuuu';
const X = 'did:plc:xleftoffxxxxxxxxxxxxxxxx';
const O = 'did:plc:outsideooooooooooooooooo';
const AT = '2026-11-22T10:00:00.000Z';
const READ = '2026-12-03T06:00:00.000Z';
const PDS = 'https://pds.example';

const link = (did, rkey, subject, relation) => ({ uri: `at://${did}/${LINK}/${rkey}`, did, collection: LINK, rkey, cid: `c-${rkey}`, value: { $type: LINK, subject, relation, createdAt: AT } });
const ALL = [
  link(A, 'a1', B, 'memberOf'), link(B, 'b1', A, 'hasMember'),
  link(A, 'a2', U, 'peerOf'),
  link(A, 'a3', X, 'peerOf'), link(X, 'x1', A, 'peerOf'),
  link(A, 'a4', O, 'peerOf'),
];

function reading(records = ALL, patterns = [LINK]) {
  const db = openDb();
  replaceAll(db, {
    members: [{ name: 'Alder', did: A, pds: PDS }, { name: 'Birch', did: B, pds: PDS }, { name: 'Unread', did: U, pds: null }, { name: 'Left', did: X, pds: PDS }],
    records, indexedAt: READ, meta: { rebuilt_at: READ, patterns: JSON.stringify(patterns) },
  });
  return db;
}
const rows = (file) => file.links.map((l) => [l.a, l.b, l.relation, l.state]);

test('both sides published: mutual; said of an account the index could not read: unknown; nothing with one left out or outside', () => {
  const file = snapshotFiles(reading(), { now: new Date(READ), leaveOut: [X] }).get('links/state.json');
  assert.equal(file.readAt, READ);
  assert.match(file.note, /both sides/);
  assert.deepEqual(rows(file), [[A, B, 'memberOf', 'mutual'], [A, U, 'peerOf', 'unknown']]);
  assert.equal(file.links[0].since, AT);
  assert.ok(!JSON.stringify(file).includes(X) && !JSON.stringify(file).includes(O));
});

test('read back from the folder, the earlier links make a deleted record withdrawn, said once', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'links-prev-'));
  try {
    const first = snapshotFiles(reading(), { now: new Date(READ), leaveOut: [X] });
    mkdirSync(path.join(dir, 'links'));
    writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify(first.get('snapshot.json')));
    writeFileSync(path.join(dir, 'links', 'state.json'), JSON.stringify(first.get('links/state.json')));
    const previous = readPrevious(dir);
    assert.equal(previous.links.length, 2);
    const without = ALL.filter((r) => r.rkey !== 'b1');
    const second = snapshotFiles(reading(without), { now: new Date(READ), leaveOut: [X], previous }).get('links/state.json');
    assert.deepEqual(rows(second)[0], [A, B, 'memberOf', 'claimed']);
    assert.deepEqual(second.links[0].withdrawnBy, [B]);
    const gone = ALL.filter((r) => !['a1', 'b1'].includes(r.rkey));
    const third = snapshotFiles(reading(gone), { now: new Date(READ), leaveOut: [X], previous: { ...previous, links: second.links } }).get('links/state.json');
    assert.deepEqual(rows(third)[0], [A, B, 'memberOf', 'withdrawn']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('no links file when the index does not follow links; an empty list when it does and there is none', () => {
  assert.equal(snapshotFiles(reading(ALL, ['xyz.regencoordination.kb.*']), { now: new Date(READ) }).get('links/state.json'), undefined);
  assert.deepEqual(snapshotFiles(reading([]), { now: new Date(READ) }).get('links/state.json').links, []);
});

test('a folder with no links file gives no earlier links', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'links-none-'));
  try {
    writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify({ readAt: READ }));
    assert.deepEqual(readPrevious(dir).links, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
