// Where the leave-off list reaches (index/docs/LEAVE-OFF.md §1a): a request by address reaches the account that names it too, in every file.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { keeper } from '../../index/src/keep.mjs';
import { leaveOffAnswer } from '../../index/src/leave-off.mjs';
import { snapshotFiles } from '../../index/src/snapshot.mjs';

const text = readFileSync(new URL('./fixtures/leave-off-cases.json', import.meta.url));
const { cases } = JSON.parse(text);
const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-11-29T18:00:00.000Z'), READ = NOW.toISOString();
const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const R = did('river'), F = did('forest');
const PROFILE = 'org.orgosnetwork.profile', ORG = 'app.certified.actor.organization', NOTE = 'org.example.kb.resource';
let tmp; beforeEach(() => { tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'everywhere-'))); }); afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });
function fill(d, river = {}) {
  const rec = (o, c, k, value) => ({ uri: `at://${o}/${c}/${k}`, did: o, collection: c, rkey: k, cid: 'c', value });
  const records = [rec(R, NOTE, 'n1', { title: 'A river note', domain: 'water' }), rec(F, NOTE, 'n2', { title: 'A forest note', domain: 'water' }), rec(F, PROFILE, 'self', { name: 'Forest', homepage: 'https://forest.example' })];
  if (river.profile) records.push(rec(R, PROFILE, 'self', { name: 'River', ...river.profile }));
  if (river.org) records.push(rec(R, ORG, 'self', { displayName: 'River', ...river.org }));
  replaceAll(d, { members: [{ name: 'River', did: R }, { name: 'Forest', did: F }], records, indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return d;
}
const off = (over) => ({ dids: [], sites: [], checked: [], ...over });
const snap = (river, leaveOff, more = {}) => snapshotFiles(fill(openDb(), river), { now: NOW, leaveOff, shelves: [{ name: 'water', title: 'Water', libraries: [{ did: F, domains: ['water'] }] }], ...more });
const all = (files) => JSON.stringify([...files.values()]);
const group = (d, site) => ({ did: d, name: 'River', about: null, types: [], site, place: null });
const certified = (groups) => ({ readAt: READ, scope: 'posting', groups, updates: [], left: {} });

test('the table is the one org-os has, and the rule gives every answer in it', () => {
  assert.equal(createHash('sha256').update(text).digest('hex'), '465c421b3d712c5611d7a591045d1b95fd708b23137dae37f26d4679bc103edd');
  assert.ok(cases.length >= 39);
  for (const [what, sites, dids, list, want] of cases) assert.equal(leaveOffAnswer({ sites, dids }, off(list)), want, what);
});

test('a request by address reaches the account whose own profile names it, as its site or as its instance: no account, no record, no row', () => {
  for (const river of [{ profile: { homepage: 'https://river.example' } }, { profile: { instance: 'https://www.river.example/' } }, { org: { urls: [{ url: 'https://else.example' }, { url: 'https://river.example/' }] } }]) {
    assert.match(all(snap(river, off())), /A river note/);
    const files = snap(river, off({ sites: ['https://river.example'] }));
    assert.doesNotMatch(all(files), /river/i, JSON.stringify(river));
    assert.match(all(files), /A forest note/);
    assert.deepEqual(files.get('snapshot.json').accounts.map((a) => a.did), [F]);
  }
});

test('one that can’t be told stops the writing, counted and never named', () => {
  assert.throws(() => snap({ profile: { homepage: 'https://river.example/en' } }, off({ sites: ['https://river.example'] })), (e) => /leave-off/.test(e.message) && /entry 1\b/.test(e.message) && !/river/i.test(e.message));
  assert.match(all(snap({ profile: { homepage: 'https://river.example/en' } }, off({ sites: ['https://river.example'], checked: ['https://river.example/en'] }))), /A river note/);
});

test('a group left off by its site is off as an account too: one request, one group, every file', () => {
  const files = snap({}, off({ sites: ['https://river.example'] }), { certified: certified([group(R, 'https://river.example/')]) });
  assert.doesNotMatch(all(files), /river/i);
});

test('and the other way: an account left off by its profile is off in Certified and as a library, whatever site they give', () => {
  const lib = { name: 'river-kb', title: 'River', home: 'https://kb.example', did: R, own: true, status: 'read', notes: [] };
  const files = snap({ profile: { homepage: 'https://river.example' } }, off({ sites: ['https://river.example'] }), { certified: certified([group(R, 'https://other.example')]), libraries: { readAt: READ, libraries: [lib, { ...lib, name: 'named', did: null, namesDid: R, home: 'https://kb2.example' }] } });
  assert.doesNotMatch(all(files), /river|kb\.example|kb2\.example/i);
});

test('a library left off by its address does not take its account’s records: the request named the library', () => {
  const lib = { name: 'river-kb', title: 'Kb', home: 'https://kb.example', did: R, own: true, status: 'read', notes: [] };
  const files = snap({}, off({ sites: ['https://kb.example'] }), { libraries: { readAt: READ, libraries: [lib] } });
  assert.equal(files.has('libraries/river-kb.json'), false);
  assert.match(all(files), /A river note/);
});

test('a record that points at an account that is off goes with it, whoever published it; what is said of it in words, and another subject, stays', () => {
  const LINK = 'org.orgosnetwork.link';
  for (const subject of [R, `at://${R}/${PROFILE}/self`, { uri: `at://${R}/${NOTE}/n1`, cid: 'c' }]) {
    const d = fill(openDb());
    const rec = (k, value) => d.prepare('INSERT INTO records (uri, did, collection, rkey, cid, record_json, indexed_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(`at://${F}/${LINK}/${k}`, F, LINK, k, 'c', JSON.stringify(value), READ);
    rec('l1', { subject, relation: 'peerOf' }); rec('l2', { subject: did('other'), relation: 'peerOf' }); rec('l3', { subject: `${R}x`, relation: 'peerOf' }); rec('l4', { relation: 'peerOf', words: 'we work with the river group' });
    const keys = (leaveOff) => (snapshotFiles(d, { now: NOW, leaveOff }).get(`records/${LINK}.json`)?.records ?? []).map((r) => r.uri.split('/').pop());
    assert.deepEqual(keys(off()), ['l1', 'l2', 'l3', 'l4']);
    assert.deepEqual(keys(off({ dids: [R] })), ['l2', 'l3', 'l4']);
    assert.doesNotMatch(JSON.stringify([...snapshotFiles(d, { now: NOW, leaveOff: off({ dids: [R] }) }).values()]).replaceAll(`${R}x`, ''), new RegExp(R));
  }
});

test('the same for one that said "connecting: nobody" itself', () => {
  const d = fill(openDb(), { profile: { connecting: 'nobody' } });
  d.prepare('INSERT INTO records (uri, did, collection, rkey, cid, record_json, indexed_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(`at://${F}/org.orgosnetwork.link/l1`, F, 'org.orgosnetwork.link', 'l1', 'c', JSON.stringify({ subject: R, relation: 'peerOf' }), READ);
  assert.equal(snapshotFiles(d, { now: NOW }).has('records/org.orgosnetwork.link.json'), false);
});

test('words in a profile that are not its own address reach nothing', () => {
  assert.match(all(snap({ profile: { homepage: ['https://river.example'], instance: 7, description: 'https://river.example' }, org: { urls: 'https://river.example' } }, off({ sites: ['https://river.example'] }))), /A river note/);
});

test('the keeper’s page: an account is among what a request could mean, is settled the same, and goes at once', async () => {
  const dbPath = path.join(tmp, 'index.sqlite'), folder = path.join(tmp, 'keep');
  fill(openDb(dbPath), { profile: { homepage: 'https://river.example/en' } }).close();
  const k = keeper({ folder, dbPath, now: () => NOW, fetchImpl: async (u) => { const v = SAMPLE[new URL(u).pathname]; return v ? new Response(JSON.stringify(v)) : new Response('', { status: 404 }); } });
  await k.add({ address: 'https://library.example' });
  const shown = () => readdirSync(path.join(folder, 'snapshot'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(path.join(e.parentPath, e.name), 'utf8')).join('');
  assert.match(shown(), /A river note/);
  assert.deepEqual(await k.leaveOff({ who: 'https://river.example' }), { left: 1, written: false, taken: 0 });
  assert.deepEqual(k.requests().questions, [{ asked: 'https://river.example', things: [{ kind: 'account', name: 'River', address: 'https://river.example/en' }] }]);
  assert.deepEqual(await k.settle({ address: 'https://river.example/en', meant: true }), { left: 0, written: true });
  assert.doesNotMatch(shown(), /river/i);
});

test('an account with two addresses is one thing taken out, and both are asked about', async () => {
  const dbPath = path.join(tmp, 'index.sqlite'), folder = path.join(tmp, 'keep');
  fill(openDb(dbPath), { profile: { homepage: 'https://river.example/en', instance: 'https://river.example/kb' } }).close();
  const k = keeper({ folder, dbPath, now: () => NOW, fetchImpl: async (u) => { const v = SAMPLE[new URL(u).pathname]; return v ? new Response(JSON.stringify(v)) : new Response('', { status: 404 }); } });
  await k.add({ address: 'https://library.example' });
  assert.equal((await k.leaveOff({ who: 'https://river.example' })).left, 2);
  assert.deepEqual(await k.settle({ address: 'https://river.example/en', meant: false }), { left: 1, written: false });
  assert.deepEqual(await k.settle({ address: 'https://river.example/kb', meant: false }), { left: 0, written: true });
  assert.deepEqual(await k.leaveOff({ who: R }), { left: 0, written: true, taken: 1 });
});

const page = async (river) => {
  const dbPath = path.join(tmp, 'index.sqlite');
  fill(openDb(dbPath), river).close();
  const k = keeper({ folder: path.join(tmp, 'keep'), dbPath, now: () => NOW, fetchImpl: async (u) => { const v = SAMPLE[new URL(u).pathname]; return v ? new Response(JSON.stringify(v)) : new Response('', { status: 404 }); } });
  await k.add({ address: 'https://library.example' });
  return k;
};

test('an account that is off by one of its addresses is not asked about for another', async () => {
  const k = await page({ profile: { homepage: 'https://river.example', instance: 'https://river.example/kb' } });
  assert.deepEqual(await k.leaveOff({ who: 'https://river.example' }), { left: 0, written: true, taken: 1 });
  assert.deepEqual(k.requests().questions, []);
});

test('an account that publishes no address is still something a request by account takes out', async () => {
  assert.deepEqual(await (await page({})).leaveOff({ who: R }), { left: 0, written: true, taken: 1 });
});
