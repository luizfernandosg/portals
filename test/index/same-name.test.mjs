// Accounts are counted as accounts: 199 of them hold 189 names. Nothing is merged; each says which others share its name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { snapshotFiles } from '../../index/src/snapshot.mjs';

const READ = '2026-11-28T21:00:00.000Z';
const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const acc = (k, name, over = {}) => ({ did: did(k), name, about: null, types: [], site: null, place: null, ...over });
function snap(groups, opts = {}) {
  const db = openDb();
  replaceAll(db, { members: [], records: [], indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return snapshotFiles(db, { now: new Date('2026-11-28T21:10:00.000Z'), certified: { readAt: READ, scope: 'posting', groups, updates: [], left: { leftOff: 0 } }, ...opts });
}
const list = (files) => files.get('certified/groups.json').groups;
const counts = (files) => { const { accounts, distinctNames, accountsSharingAName } = files.get('snapshot.json').certified; return [accounts, distinctNames, accountsSharingAName]; };

test('accounts that share a name each list the others, by DID, in order; one that shares none lists none', () => {
  const got = list(snap([acc('c', 'River'), acc('a', 'River'), acc('b', 'Forest'), acc('d', 'River')]));
  const of = Object.fromEntries(got.map((g) => [g.did, g.sameName]));
  assert.deepEqual(of, { [did('c')]: [did('a'), did('d')], [did('a')]: [did('c'), did('d')].sort(), [did('b')]: [], [did('d')]: [did('a'), did('c')] });
});

test('nothing is merged: as many entries as accounts, each with its own name as written', () => {
  const groups = [acc('a', 'River'), acc('b', ' river '), acc('c', 'RIVER')];
  assert.deepEqual(list(snap(groups)).map((g) => [g.did, g.name]), groups.map((g) => [g.did, g.name]));
});

test('the same name: case, spaces and letter forms do not make it another; accents, punctuation and other words do', () => {
  const same = (a, b) => list(snap([acc('a', a), acc('b', b)]))[0].sameName.length === 1;
  for (const [a, b] of [['River', 'river'], ['River  Trust', ' River Trust '], ['Ｒiver', 'River'], ['Ação', 'Ação'], ['Straße', 'STRASSE']]) assert.equal(same(a, b), true, `${a} / ${b}`);
  for (const [a, b] of [['Ação', 'Acao'], ['River', 'River Trust'], ['River', 'R.iver'], ['River 1', 'River 2'], ['__proto__', 'constructor']]) assert.equal(same(a, b), false, `${a} / ${b}`);
  assert.equal(same('__proto__', '__proto__'), true);
});

test('counted as accounts, with the names beside: never as groups', () => {
  const s = snap([acc('a', 'River'), acc('b', 'river'), acc('c', 'Forest'), acc('d', 'Sea'), acc('e', 'sea')]);
  assert.deepEqual(counts(s), [5, 3, 4]);
  assert.equal('groups' in s.get('snapshot.json').certified, false);
  assert.deepEqual(counts(snap([])), [0, 0, 0]);
});

test('an account left off, or saying not to connect, is in nobody’s list and in no count', () => {
  const groups = [acc('a', 'River'), acc('b', 'River'), acc('c', 'River', { site: 'https://river.example/' })];
  const s = snap(groups, { leaveOut: [did('b')], leaveOff: { dids: [], sites: ['https://river.example'], checked: [] } });
  assert.deepEqual(list(s).map((g) => [g.did, g.sameName]), [[did('a'), []]]);
  assert.deepEqual(counts(s), [1, 1, 0]);
  assert.doesNotMatch(JSON.stringify([...s.values()]), new RegExp(`${did('b')}|${did('c')}`));
});

test('the file says what sharing a name does not mean', () => {
  assert.match(snap([acc('a', 'River')]).get('certified/groups.json').note, /accounts.*may or may not be the same group/is);
});
