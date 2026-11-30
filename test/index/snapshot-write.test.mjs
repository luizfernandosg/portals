import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { parseSnapshotArgs, readPrevious, snapshotFiles, writeSnapshot } from '../../index/src/snapshot.mjs';

const A = 'did:plc:commonsaaaaaaaaaaaaaaaaaa';
const KB = 'xyz.regencoordination.kb';
let tmp;
beforeEach(() => { tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'snapshot-write-'))); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

const DAY1 = new Date('2026-11-28T06:00:00.000Z');
const DAY2 = new Date('2026-11-29T06:00:00.000Z');
function reading(records, at = DAY1) {
  const db = openDb();
  replaceAll(db, {
    members: [{ name: 'Commons A', did: A, handle: null, source: 'listed', pds: 'https://pds.example' }],
    records: records.map(([collection, rkey, title]) => ({ uri: `at://${A}/${collection}/${rkey}`, did: A, collection, rkey, cid: `cid-${rkey}`, value: { $type: collection, title } })),
    indexedAt: at.toISOString(),
    meta: { rebuilt_at: at.toISOString(), patterns: JSON.stringify([`${KB}.*`]) },
  });
  return db;
}
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });

test('writes every file, and snapshot.json lists a SHA-256 for each of the others', () => {
  const out = path.join(tmp, 'snap');
  writeSnapshot(snapshotFiles(reading([[`${KB}.resource`, 'r1', 'One']]), { now: DAY1 }), out);
  const s = JSON.parse(readFileSync(path.join(out, 'snapshot.json'), 'utf8'));
  assert.deepEqual(Object.keys(s.files).sort(), ['lately.json', `records/${KB}.resource.json`, 'search.json']);
  for (const [p, h] of Object.entries(s.files)) assert.equal(h, sha(path.join(out, p)), p);
});

test('readPrevious gives back the reading time, the last withdrawal and every firstSeen; null when there is none', () => {
  const out = path.join(tmp, 'snap');
  assert.equal(readPrevious(out), null);
  writeSnapshot(snapshotFiles(reading([[`${KB}.resource`, 'r1', 'One']]), { now: DAY1 }), out);
  const prev = readPrevious(out);
  assert.equal(prev.readAt, DAY1.toISOString());
  assert.equal(prev.lastWithdrawal, null);
  assert.deepEqual([...prev.firstSeen], [[`at://${A}/${KB}.resource/r1`, DAY1.toISOString()]]);
});

test('the next day carries firstSeen through the files on disk, and a withdrawal is noted', () => {
  const out = path.join(tmp, 'snap');
  writeSnapshot(snapshotFiles(reading([[`${KB}.resource`, 'r1', 'One'], [`${KB}.signal`, 's1', 'Gone tomorrow']]), { now: DAY1 }), out);
  writeSnapshot(snapshotFiles(reading([[`${KB}.resource`, 'r1', 'One'], [`${KB}.resource`, 'r2', 'Two']], DAY2), { now: DAY2, previous: readPrevious(out) }), out);
  const recs = JSON.parse(readFileSync(path.join(out, `records/${KB}.resource.json`), 'utf8')).records;
  assert.deepEqual(recs.map((r) => [r.uri.split('/').pop(), r.firstSeen]), [['r1', DAY1.toISOString()], ['r2', DAY2.toISOString()]]);
  const s = JSON.parse(readFileSync(path.join(out, 'snapshot.json'), 'utf8'));
  assert.equal(s.lastWithdrawal, DAY2.toISOString());
  assert.equal(s.firstReading, false);
});

test('replaced, never added to: a file the new reading has no use for is gone, and nothing is left beside it', () => {
  const out = path.join(tmp, 'snap');
  writeSnapshot(snapshotFiles(reading([[`${KB}.signal`, 's1', 'Old']]), { now: DAY1 }), out);
  writeSnapshot(snapshotFiles(reading([[`${KB}.resource`, 'r1', 'New']]), { now: DAY2 }), out);
  assert.equal(existsSync(path.join(out, `records/${KB}.signal.json`)), false);
  assert.deepEqual(readdirSync(tmp), ['snap']);
});

test('refuses a folder that holds anything but a snapshot, and leaves it as it was', () => {
  const out = path.join(tmp, 'notes');
  mkdirSync(out);
  writeFileSync(path.join(out, 'mine.md'), 'keep me');
  assert.throws(() => writeSnapshot(snapshotFiles(reading([]), { now: DAY1 }), out), /not a snapshot/);
  assert.deepEqual(readdirSync(out), ['mine.md']);
  assert.deepEqual(readdirSync(tmp), ['notes']);
});

test('refuses to write where git would keep it: inside a repository and not ignored (a fresh temp repository)', () => {
  const repo = path.join(tmp, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '-q');
  assert.throws(() => writeSnapshot(snapshotFiles(reading([]), { now: DAY1 }), path.join(repo, 'snap')), /git would keep/);
  assert.equal(existsSync(path.join(repo, 'snap')), false);
  writeFileSync(path.join(repo, '.gitignore'), 'snap/\n');
  writeSnapshot(snapshotFiles(reading([]), { now: DAY1 }), path.join(repo, 'snap'));
  assert.ok(existsSync(path.join(repo, 'snap', 'snapshot.json')));
  assert.equal(git(repo, 'status', '--porcelain', '--untracked-files=all').toString().trim(), '?? .gitignore');
});

test('a snapshot path git already tracks is refused even when it is also ignored (a fresh temp repository)', () => {
  const repo = path.join(tmp, 'repo');
  mkdirSync(path.join(repo, 'snap'), { recursive: true });
  git(repo, 'init', '-q');
  writeFileSync(path.join(repo, 'snap', 'snapshot.json'), '{"readAt":"2026-11-27T06:00:00.000Z"}\n');
  git(repo, 'add', 'snap/snapshot.json');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'tracked');
  writeFileSync(path.join(repo, '.gitignore'), 'snap/\n');
  assert.throws(() => writeSnapshot(snapshotFiles(reading([]), { now: DAY1 }), path.join(repo, 'snap')), /git would keep/);
  assert.equal(readFileSync(path.join(repo, 'snap', 'snapshot.json'), 'utf8'), '{"readAt":"2026-11-27T06:00:00.000Z"}\n');
});

test('a file path that is not a folder is refused', () => {
  const file = path.join(tmp, 'a-file');
  writeFileSync(file, 'x');
  assert.throws(() => writeSnapshot(snapshotFiles(reading([]), { now: DAY1 }), file), /not a snapshot/);
  assert.equal(readFileSync(file, 'utf8'), 'x');
});

test('the command line takes --db, --out, --leave-out, --shelves and --cites, and refuses anything else', () => {
  assert.deepEqual(parseSnapshotArgs(['--db', 'x.sqlite', '--out', 'snap', '--leave-out', 'l.json', '--shelves', 's.json', '--cites']),
    { db: 'x.sqlite', out: 'snap', leaveOut: 'l.json', shelves: 's.json', cites: true, certified: null, libraries: null });
  assert.deepEqual(parseSnapshotArgs([]), { db: null, out: null, leaveOut: null, shelves: null, cites: false, certified: null, libraries: null });
  assert.throws(() => parseSnapshotArgs(['--apply']), /unknown argument/);
  assert.throws(() => parseSnapshotArgs(['--out']), /needs a value/);
  assert.throws(() => parseSnapshotArgs(['--out', '--cites']), /needs a value/);
});
