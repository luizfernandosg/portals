// This repository is public. No fixture, document or source file may hold a part of what a group published as its place, or an
// account's name. Checked against a local reading: ORG_OS_READING, or index/data/certified.json, or the keeper's own; skipped,
// saying so, where there is none. A failure names the file and the kind of thing, never the thing.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { addressLeaks, checkInvented, namesOnly, plusCodesNotInvented, published, sources, textLeaks, wordsOf } from './invented.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const countries = JSON.parse(readFileSync(path.join(ROOT, 'index', 'countries.json'), 'utf8'));
const { addresses, seen, notSeen, names, nameIsFine } = JSON.parse(readFileSync(new URL('./fixtures/addresses.json', import.meta.url), 'utf8'));
const FIXTURES = [...addresses.map(([s]) => s), ...seen, ...notSeen, ...names, ...nameIsFine];
const where = process.env.ORG_OS_READING ? [process.env.ORG_OS_READING] : [path.join(ROOT, 'index', 'data', 'certified.json'), path.join(homedir(), '.cache', 'org-os-network', 'reads', 'certified.json')];
const file = where.find((f) => existsSync(f));
const skip = file ? false : 'no local reading to check against (set ORG_OS_READING)';
const reading = file ? JSON.parse(readFileSync(file, 'utf8')) : null;
const places = reading?.groups.some((g) => g.placeWords) ?? false;
const pub = reading ? (places ? published(reading, countries) : namesOnly(reading, countries)) : null;
const skipPlaces = skip || (places ? false : 'the reading holds no words of places, as none does since 29 Nov 2026: run npm run index:invented');

test('every address fixture is invented: no part of it, no number in it and no plus-code is one a group published', { skip: skipPlaces }, () => {
  assert.deepEqual(addressLeaks(FIXTURES, pub), []);
});

test('no file of this repository holds a part of a published place, or an account’s name', { skip }, () => {
  const found = ['test', 'docs', 'index', 'portal', 'lexicons', 'README.md'].map((d) => path.join(ROOT, d)).filter(existsSync)
    .flatMap((d) => (d.endsWith('.md') ? [d] : [...sources(d)])).flatMap((f) => textLeaks(wordsOf(f, readFileSync(f, 'utf8')), pub).map((w) => `${path.relative(ROOT, f)}: ${w}`));
  assert.deepEqual(found, []);
});

test('the check itself sees each kind, and says where and what kind, never what', () => {
  const p = published({ groups: [{ name: 'Madeup Account', placeWords: '3333+333, Hidden Lane 47, Secretbury 98765, Kenya' }, { name: 'X', placeWords: null }] }, countries);
  for (const [s, why] of [['at Hidden Lane 47', null], ['Hidden Lane 47', 'a part of a place'], ['x, hidden lane 47', 'a part of a place'], ['Other 47', 'a number in a place'], ['Other 98765', 'a number in a place'], ['3333+333 Elsewhere', 'a plus-code'], ['3333+33', 'a plus-code'], ['madeup  account', 'an account’s name']]) {
    const got = addressLeaks([s], p);
    if (why) assert.ok(got.includes(`#0: ${why}`), s);
    assert.ok(got.every((g) => !/hidden|secret|madeup|47|98765|3333/i.test(g)), s);
  }
  for (const s of ['Kenya', 'Example, Kenya', '2222+222', 'Example 00', '']) assert.deepEqual(addressLeaks([s], p), [], s);
  for (const [t, why] of [['…the Hidden Lane 47…', 'a part of a place'], ['id 98765.', 'a number in a place'], ['a3333+333y', 'a plus-code'], ['MADEUP ACCOUNT', 'an account’s name']]) assert.ok(textLeaks(t, p).includes(why), t);
  for (const t of ['Kenya', 'port 47', 'hidden', '']) assert.deepEqual(textLeaks(t, p), [], t);
  assert.deepEqual(textLeaks(wordsOf('a.json', '{"limit": 98765, "deep": [{"n": 98765}]}'), p), []);
  for (const j of ['{"a": "x 98765"}', '{"a": [{"b": "98765"}]}', '{"98765": 1}']) assert.ok(textLeaks(wordsOf('a.json', j), p).includes('a number in a place'), j);
  assert.ok(textLeaks(wordsOf('a.md', '98765'), p).includes('a number in a place'));
  assert.throws(() => published({ groups: [{ name: 'X', placeWords: null }] }, countries), /nothing to check/);
});

// Needs no reading, because the reading holds no plus-code since positions are cut (index/docs/READS.md §4d).
test('a plus-code in this repository is one letter repeated, so it is nowhere: any other is refused, and not repeated', () => {
  const real = ['CF', 'GH', '+', '23'].join('');
  assert.deepEqual([plusCodesNotInvented('2222+222 and 22222222+22, 1+1, C++'), plusCodesNotInvented(`x ${real} y`), plusCodesNotInvented(`${real.toLowerCase()} ${real}`), plusCodesNotInvented(`${real}4`), plusCodesNotInvented(['cC', 'Cc', '+', 'cC'].join('')), plusCodesNotInvented(['CF', 'CF', '+', 'CF'].join(''))], [0, 1, 2, 1, 0, 1]);
  for (const f of sources(ROOT)) assert.equal(plusCodesNotInvented(readFileSync(f, 'utf8')), 0, path.relative(ROOT, f));
});

// Places' words are in no reading since 29 Nov 2026 (index/docs/READS.md §2), so a reading can only be checked for names. The places are
// checked by a command that reads them into memory, looks, and keeps nothing: npm run index:invented.
test('a reading with no words of places can still be checked for names', () => {
  const p = namesOnly({ groups: [{ name: 'Madeup Account' }, { name: 'X' }] }, countries);
  assert.deepEqual(textLeaks('the MADEUP ACCOUNT, Hidden Lane 47', p), ['an account’s name']);
  assert.deepEqual(textLeaks('Kenya, 98765, X', p), []);
  assert.deepEqual(addressLeaks(['madeup  account', 'Hidden Lane 47, Kenya'], p), ['#0: an account’s name']);
});

test('the command looks at every file and every address fixture, says where and what kind, never what, and keeps nothing', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'invented-'));
  const put = (f, s) => { mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); writeFileSync(path.join(root, f), s); };
  const read = async ({ onPlace }) => { for (const w of ['Hidden Lane 47, Secretbury 98765, Kenya', '3333+333']) onPlace(w); return { groups: [{ name: 'Madeup Account' }] }; };
  const list = (o = {}) => ({ addresses: [['Example 00', null]], seen: [], notSeen: [], names: [], nameIsFine: [], ...o });
  const check = (over = {}) => checkInvented({ root, countries, fixtures: list(), read, ...over });
  try {
    put('README.md', 'Kenya'); put('docs/a.md', 'clean'); put('index/src/a.mjs', '// clean');
    assert.deepEqual(await check(), { places: 2, names: 1, found: [] });
    put('docs/a.md', 'at Hidden Lane 47'); put('index/src/a.mjs', '// Madeup Account'); put('test/b.json', '{"n": 98765, "s": "98765"}'); put('README.md', 'a3333+333b'); put('node_modules/x.md', 'Hidden Lane 47'); put('explorations/m.html', 'Secretbury 98765'); put('scripts/s.mjs', '// madeup account'); put('explorations/r.tsx', '// Hidden Lane 47'); put('explorations/r.ts', '// Hidden Lane 47'); put('index/k.command', '# Hidden Lane 47'); put('test/c.json', '{"limit": 98765}'); put('LEFT.md', 'Hidden Lane 47');
    const got = await check({ fixtures: list({ seen: ['Secretbury 98765'] }) });
    assert.deepEqual(got.found.slice().sort(), ['LEFT.md: a part of a place', 'README.md: a plus-code', 'docs/a.md: a part of a place', 'explorations/m.html: a number in a place', 'explorations/m.html: a part of a place', 'fixture #1: a number in a place', 'explorations/r.ts: a part of a place', 'explorations/r.tsx: a part of a place', 'index/k.command: a part of a place', 'fixture #1: a part of a place', 'index/src/a.mjs: an account’s name', 'scripts/s.mjs: an account’s name', 'test/b.json: a number in a place'].sort());
    assert.doesNotMatch(JSON.stringify(got), /hidden|secret|madeup|98765|3333/i);
    const before = readdirSync(root, { recursive: true }).sort();
    await check();
    assert.deepEqual(readdirSync(root, { recursive: true }).sort(), before);
    await assert.rejects(check({ read: async () => ({ groups: [{ name: 'X' }] }) }), /nothing to check/);
    await assert.rejects(check({ read: async ({ onPlace }) => { onPlace('Kenya'); return { groups: [] }; } }), /no names/);
    for (const k of ['addresses', 'notSeen', 'names', 'nameIsFine']) assert.ok((await check({ fixtures: list({ [k]: k === 'addresses' ? [['Other 47', null]] : ['Other 47'] }) })).found.some((x) => /^fixture #\d: a number/.test(x)), k);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
