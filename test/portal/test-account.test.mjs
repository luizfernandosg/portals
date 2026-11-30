// An account that is a test: the list the index reads says so (`test`), and every place of the portal page that names it over what was
// read from it says so too.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { portalModel } from '../../portal/src/model.mjs';
import { readRoster } from '../../portal/src/read.mjs';
import { firstWords, fromWhom, headOf, testsWords } from '../../portal/src/words.mjs';
import { ROSTER_DIR, index, recordsNoLinks, roster } from './fixtures.mjs';

const withTests = (ids) => roster.map((m) => ({ ...m, test: ids.includes(m.name) }));
const model = (ids, records = recordsNoLinks) => portalModel({ ...index(records), roster: withTests(ids) });
const org = (m, id) => m.orgs.find((o) => o.id === id);

test('the list: an account whose caveat calls it disposable is marked a test, and only that one', () => {
  const listed = JSON.parse(readFileSync(new URL('../../index/members.json', import.meta.url), 'utf8')).members;
  const said = listed.filter((m) => /disposable/.test(m.caveat ?? ''));
  assert.equal(said.length, 1);
  assert.deepEqual(listed.filter((m) => m.test !== undefined).map((m) => [m.did, m.test]), [[said[0].did, true]]);
  assert.deepEqual(readRoster().filter((m) => m.test).map((m) => m.did), [said[0].did], 'the portal reads it');
  assert.deepEqual(readRoster(ROSTER_DIR).map((m) => [m.name, m.test]).filter(([, t]) => t), [['Riverbend Seeds', true]]);
});

/** The marks the portal reads from a list of these accounts, in the list's order. */
const read = (t, listed) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'portal-list-'));
  t.after(() => rmSync(dir, { recursive: true }));
  writeFileSync(path.join(dir, 'members.json'), JSON.stringify({ members: listed.map((m, i) => ({ did: `did:plc:example${i}`, ...m })) }));
  return readRoster(dir).map((m) => m.test);
};

test('the reader: a caveat alone is no test, and a test needs no caveat', (t) => {
  assert.deepEqual(read(t, [{ name: 'A', caveat: 'Not confirmed by its people yet.' }, { name: 'B', test: true }, { name: 'C' }]), [false, true, false]);
});

test('the reader: only true is a test', (t) => {
  const said = ['true', 1, 'yes', {}, [], null, false];
  assert.deepEqual(read(t, said.map((s, i) => ({ name: `A${i}`, test: s }))), said.map(() => false));
});

test('the reader: an organisation’s own account keeps its own mark, with a test account of the same name listed before it', (t) => {
  assert.deepEqual(read(t, [{ name: 'A', test: true }, { name: 'A' }]), [true, false]);
});

test('the reader: and with one listed after it', (t) => {
  assert.deepEqual(read(t, [{ name: 'A' }, { name: 'A', test: true }]), [false, true]);
});

test('the reader: where there is no account there is no test account, of its own or of another with none', (t) => {
  assert.deepEqual(read(t, [{ name: 'A', did: null, test: true }, { name: 'B', did: null }, { name: 'C' }]), [false, false, false]);
});

test('only true is a test: a word or a number in the list marks nothing', () => {
  for (const t of ['true', 1, 'yes', {}, [], null, undefined, false]) { const m = portalModel({ ...index(recordsNoLinks), roster: roster.map((r) => ({ ...r, test: t })) }); assert.deepEqual([m.tests, m.orgs.some((o) => o.test)], [[], false], JSON.stringify(t)); }
});

test('its notes, its needs and its place on the map say it; another organisation’s do not', () => {
  const m = model(['Valley Commons', 'Riverbend Seeds']);
  assert.deepEqual(m.tests, ['Valley Commons', 'Riverbend Seeds']);
  assert.equal(org(m, 'valley-commons').from, 'Valley Commons, from a test account');
  assert.equal(m.asks[0].who, 'Riverbend Seeds, from a test account');
  assert.match(m.map.nodes.find((n) => n.id === 'valley-commons').facts, /^test account · \d+ records$/);
  const one = model(['Valley Commons']);
  assert.equal(org(one, 'riverbend-seeds').from, 'Riverbend Seeds');
  assert.equal(one.asks[0].who, 'Riverbend Seeds');
  assert.match(one.map.nodes.find((n) => n.id === 'riverbend-seeds').facts, /^\d+ records$/);
  assert.equal(model(['Quiet Grove']).map.nodes.find((n) => n.id === 'quiet-grove').facts, 'test account · nothing followed yet');
  assert.equal(model(['Coastal Group']).map.nodes.find((n) => n.id === 'coastal-group').facts, 'no account yet');
  assert.deepEqual(model(['Coastal Group']).tests, [], 'no account, so no test account');
});

test('the words: where it said "own account" it names whose is a test; with none it says what it said', () => {
  assert.equal(headOf([]), 'Read from each organisation’s own account');
  assert.equal(headOf(['A']), 'Read from each organisation’s account (A: a test account)');
  assert.equal(headOf(['A', 'B']), 'Read from each organisation’s account (A, B: test accounts)');
  assert.equal(firstWords([]), 'from their own accounts.');
  assert.equal(firstWords(['A']), 'from their own accounts (of A, a test account).');
  assert.equal(firstWords(['A', 'B']), 'from their own accounts (of A, B, test accounts).');
  assert.equal(testsWords([]), '');
  assert.equal(testsWords(['A']), ' Those of A come from a test account.');
  assert.equal(testsWords(['A', 'B']), ' Those of A, B come from test accounts.');
  assert.deepEqual([fromWhom('A', true), fromWhom('A', false)], ['A, from a test account', 'A']);
});
