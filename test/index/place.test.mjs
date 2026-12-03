// A place is a country on a fixed list, with a point to about 10 km, or it is nothing (index/docs/READS.md §2). What a group
// publishes as its place is often a full address, sometimes a home. The addresses are in fixtures/addresses.json: plainly invented, and checked against a reading not to be anyone's.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { LABELER, ACTIVITY_LABELER, checkReading, isCut, readCertified } from '../../index/src/certified.mjs';
import { COUNTRIES, countryOf, looksLikeAddress } from '../../index/src/country.mjs';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { snapshotFiles, writeSnapshot } from '../../index/src/snapshot.mjs';

const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const A = did('river');
const READ = '2026-11-28T23:30:00.222Z';
const NOW = new Date(READ);
/** [as published, the country, or null], and shapes and names on their own: all invented (fixtures-invented.test.mjs). */
const { addresses: ADDRESSES, seen: SEEN, notSeen: NOT_SEEN, names: NAMES, nameIsFine: FINE } = JSON.parse(readFileSync(new URL('./fixtures/addresses.json', import.meta.url), 'utf8'));

test('countryOf: the last part, only when it is a country on the list, in the list’s own spelling', () => {
  for (const [s, c] of ADDRESSES) assert.equal(countryOf(s), c, s);
  for (const x of [null, undefined, 42, {}, ['Kenya'], 'Secretville\nKenya', 'x;Kenya']) assert.equal(countryOf(x), null);
});

test('the list is fixed and clean: 243 countries, each a name with no digit, comma or bracket, and each reading back as itself', () => {
  assert.equal(COUNTRIES.size, 243);
  for (const c of COUNTRIES) assert.doesNotMatch(c, /[\d,<>@]/, c);
  for (const c of COUNTRIES) if (c !== 'Georgia' && c !== 'Jersey') assert.equal(countryOf(c), c);
});

// ---- From Certified ----

function net(name, location = { $type: 'app.certified.location#string', string: '-22.418765,-47.561234' }, displayName = 'River', locationType = 'coordinate-decimal') {
  const calls = [];
  const org = { did: A, profile: { record: { displayName } }, organization: { did: A, record: {} }, location: { uri: `at://${A}/app.certified.location/l`, did: A, record: { locationType, name, location } } };
  const fetchImpl = async (u) => {
    const url = new URL(u); calls.push(url);
    const body = url.origin === LABELER.base ? { labels: [{ src: LABELER.did, uri: did('o'), val: 'standard', cts: READ }] } : url.origin === ACTIVITY_LABELER.base ? { labels: [] }
      : url.pathname.endsWith('listAttachments') ? { attachments: [{ uri: `at://${A}/org.hypercerts.context.attachment/u`, did: A, record: { contentType: 'update', title: 'T', createdAt: READ } }] }
        : url.pathname.endsWith('getOrganizations') ? { organizations: [{ actor: A, organization: org }] } : null;
    return body ? new Response(JSON.stringify(body)) : new Response('', { status: 404 });
  };
  return { fetchImpl, calls };
}
const read = (n) => readCertified({ fetchImpl: n.fetchImpl, now: () => NOW, pause: 0 });

test('a group’s place is its country and point, or nothing at all; its words are nowhere in the reading', async () => {
  for (const [s, c] of ADDRESSES) {
    const got = await read(net(s));
    const [g] = got.groups;
    assert.deepEqual(g.place, c ? { name: c, lat: -22.4, lon: -47.6 } : null, s);
    assert.deepEqual(Object.keys(g).sort(), ['about', 'did', 'name', 'place', 'site', 'types'], s);
    if (s.trim().length >= 4 && s.trim() !== c) assert.ok(!JSON.stringify(got).includes(JSON.stringify(s.trim()).slice(1, -1)), s);
  }
});

test('the words of a place are handed, whole, only to who asks for them while reading, and still are not in the reading', async () => {
  for (const s of ['2222+222, Madeup Example Road, Exampleville, Kenya', `${'Madeup Example Road, '.repeat(30)}Kenya`, '00 Example Street']) {
    const seen = [];
    const got = await readCertified({ fetchImpl: net(` ${s} `).fetchImpl, now: () => NOW, pause: 0, onPlace: (w) => seen.push(w) });
    assert.deepEqual(seen, [s]);
    assert.doesNotMatch(JSON.stringify(got), /Madeup|Example/);
  }
  const none = [];
  await readCertified({ fetchImpl: net(undefined).fetchImpl, now: () => NOW, pause: 0, onPlace: (w) => none.push(w) });
  assert.deepEqual(none, []);
});

test('a reading made while the words were kept is refused, and the sentence says what to run and no word of it', () => {
  const at = (g) => ({ readAt: READ, scope: 'posting', groups: [{ did: A, name: 'River', about: null, types: [], site: null, place: null, ...g }], updates: [], left: {} });
  for (const w of ['Madeup Example Road, Exampleville, Kenya', null, '']) {
    assert.equal(isCut(at({ placeWords: w })), false, String(w));
    assert.throws(() => checkReading(at({ placeWords: w }), NOW), (e) => /index:certified/.test(e.message) && !/Madeup/.test(e.message), String(w));
  }
  assert.equal(isCut(at({})), true);
  assert.equal(checkReading(at({}), NOW).groups.length, 1);
});

test('no country, no point: its blob is not even asked for', async () => {
  const blob = { $type: 'org.hypercerts.defs#smallBlob', blob: { mimeType: 'text/plain', size: 8, ref: { $link: `bafkrei${'a'.repeat(52)}` } } };
  const n = net('00 Example Street', blob);
  const got = await read(n);
  assert.equal(got.groups[0].place, null);
  assert.equal(n.calls.some((u) => u.origin === 'https://certified.one'), false);
  assert.deepEqual(got.places, { points: 0, countryOnly: 0, none: 1, unread: 0 });
});

test('a place published as a country code is that country; another string is not', async () => {
  const at = async (s) => (await read(net('00 Example Street', { $type: 'app.certified.location#string', string: s }, 'River', 'country-code'))).groups[0].place;
  assert.deepEqual(await at('BR'), { name: 'Brazil', lat: null, lon: null });
  for (const s of ['br', 'ZZ', 'GE ', 'Brazil', '00 Example Street', 'constructor', '']) assert.equal(await at(s), null, s);
});

test('a code counts only where the group published a country code', async () => {
  for (const type of ['coordinate-decimal', 'geojson-point', undefined]) assert.equal((await read(net('00 Example Street', { $type: 'app.certified.location#string', string: 'BR' }, 'River', type))).groups[0].place, null, String(type));
});

test('each shape of address is seen on its own, by nothing but itself', () => {
  for (const s of SEEN) assert.equal(looksLikeAddress(s), true, s);
  for (const s of NOT_SEEN) assert.equal(looksLikeAddress(s), false, s);
});

test('an account whose name is an address is left out: there is nothing to call it', async () => {
  for (const name of NAMES) assert.deepEqual((await read(net('Exampleville, Kenya', undefined, name))).groups, [], name);
  for (const name of FINE) assert.equal((await read(net('Exampleville, Kenya', undefined, name))).groups.length, 1, name);
});

// ---- In the snapshot, and on the way out ----

const group = (over = {}) => ({ did: A, name: 'River', about: 'About.', types: [], site: null, place: { name: 'Kenya', lat: 1.1, lon: 35 }, ...over });
function files(g = group(), opts = {}) {
  const db = openDb();
  replaceAll(db, { members: [], records: [], indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return snapshotFiles(db, { now: NOW, certified: { readAt: READ, scope: 'posting', groups: [g], updates: [{ uri: `at://${A}/org.hypercerts.context.attachment/u`, did: A, date: READ, title: 'T', text: '00 Example Street, Exampleville', on: [] }], left: {} }, ...opts });
}
const inTmp = (fn) => { const t = realpathSync(mkdtempSync(path.join(tmpdir(), 'place-'))); try { return fn(t); } finally { rmSync(t, { recursive: true, force: true }); } };

test('in the snapshot: the country and the point; the words are in no file, also when an older reading holds them', () => {
  const all = files(group({ placeWords: 'Madeup Example Road, Mockborough, Kenya' }));
  const f = all.get('certified/groups.json');
  assert.deepEqual(f.groups[0].place, { name: 'Kenya', lat: 1.1, lon: 35 });
  assert.deepEqual(f.groups[0].asPublished, { about: 'About.' });
  assert.ok(f.asPublished.includes('groups[].asPublished'));
  for (const [rel, body] of all) assert.doesNotMatch(JSON.stringify(body), /Madeup|Mockborough/, rel);
});

test('the way out refuses a place under what a group published in Certified’s files, empty too, and says which file, not what', () => inTmp((t) => {
  for (const [rel, list] of [['certified/groups.json', 'groups'], ['certified/updates.json', 'updates']]) for (const w of ['Madeup Example Road', 'Kenya', '', null]) {
    const f = files(); f.get(rel)[list][0].asPublished.place = w;
    assert.throws(() => writeSnapshot(f, path.join(t, 's')), (e) => e.message.includes(rel) && !/Madeup/.test(e.message), `${rel} ${w}`);
  }
  for (const key of ['placeWords', 'deep']) {
    const f = files(); f.get('certified/groups.json').groups[0].asPublished[key] = key === 'deep' ? [{ place: 'Madeup Example Road' }] : 'Madeup Example Road';
    assert.throws(() => writeSnapshot(f, path.join(t, 's')), /certified\/groups\.json/, key);
  }
  assert.equal(existsSync(path.join(t, 's')), false);
}));

test('an entry is made of named fields: one a reading adds does not come through', () => {
  assert.deepEqual(Object.keys(files(group({ address: '00 Example Street', place: { name: 'Kenya', lat: 1, lon: 2, street: 'Example Street' } })).get('certified/groups.json').groups[0]).sort(), ['asPublished', 'did', 'name', 'place', 'sameName', 'short', 'site', 'types']);
  assert.deepEqual(files(group({ place: { name: 'Kenya', lat: 1, lon: 2, street: 'x' } })).get('certified/groups.json').groups[0].place, { name: 'Kenya', lat: 1, lon: 2 });
});

test('written as it should be, it is written', () => inTmp((t) => {
  writeSnapshot(files(), path.join(t, 's'));
  writeSnapshot(files(group({ place: null })), path.join(t, 's2'));
  writeSnapshot(files(group({ place: { name: 'Kenya', lat: null, lon: null } })), path.join(t, 's3'));
}));

test('the way out refuses every real shape of address as a place, as an older reading has it, and says which file, not what', () => inTmp((t) => {
  for (const [s] of ADDRESSES) {
    if (COUNTRIES.has(s)) continue;
    assert.throws(() => writeSnapshot(files(group({ place: { name: s, lat: 1, lon: 2 } })), path.join(t, 's')), (e) => /certified\/groups\.json/.test(e.message) && (s.trim().length < 4 || !e.message.includes(s.trim())), s);
  }
  assert.equal(existsSync(path.join(t, 's')), false);
}));

test('the way out refuses a place that is not exactly a country and a rounded point', () => inTmp((t) => {
  const spoil = (place) => { const f = files(); f.get('certified/groups.json').groups[0].place = place; return () => writeSnapshot(f, path.join(t, 's')); };
  for (const p of ['Kenya', 'Example Street', {}, [], 7, { name: 'Kenya' }, { name: null, lat: 1, lon: 2 }, { name: 'kenya', lat: 1, lon: 2 }, { name: 'Kenya', lat: 1.23, lon: 2 }, { name: 'Kenya', lat: 1, lon: 2.01 }, { name: 'Kenya', lat: 1.234, lon: 2 }, { name: 'Kenya', lat: 1, lon: 2.0001 }, { name: 'Kenya', lat: 91, lon: 2 }, { name: 'Kenya', lat: 1, lon: 181 }, { name: 'Kenya', lat: 1, lon: null }, { name: 'Kenya', lat: '1', lon: '2' }, { name: 'Kenya', lat: 1, lon: 2, street: 'x' }]) assert.throws(spoil(p), /certified\/groups\.json/, JSON.stringify(p));
}));

test('the way out refuses a short form that carries an address, or anything but group, date, dateKind and link', () => inTmp((t) => {
  const spoil = (over) => { const f = files(); Object.assign(f.get('certified/updates.json').updates[0].short, over); return () => writeSnapshot(f, path.join(t, 's')); };
  for (const [s] of ADDRESSES.filter(([x]) => looksLikeAddress(x))) assert.throws(spoil({ group: s }), (e) => /certified\/updates\.json/.test(e.message) && !e.message.includes(s), s);
  for (const over of [{ title: 'T' }, { place: 'Kenya' }, { link: 'http://x.example' }, { link: '00 Example Street' }, { link: 'javascript:1' }, { date: '00 Example Street' }, { dateKind: 'Example Street' }, { group: 7 }, { group: { a: 1 } }]) assert.throws(spoil(over), /certified\/updates\.json/, JSON.stringify(over));
  const short = files().get('certified/updates.json').updates[0];
  delete short.short.link;
  const f = files(); f.get('certified/updates.json').updates[0] = short;
  assert.throws(() => writeSnapshot(f, path.join(t, 's')), /updates\.json/);
}));

test('the way out looks in every file, and at names: an account, a library or a collection called by an address is refused', () => inTmp((t) => {
  for (const [file, body] of [['snapshot.json', { accounts: [{ name: '00 Example Street, Exampleville, ZZ 00000' }] }], ['libraries/x.json', { title: 'Rua do Exemplo, 00 - Centro do Exemplo, 00000-222', notes: [] }], ['shelves/s.json', { libraries: [{ records: [{ short: { group: '2222+222 Exampletown', date: null, dateKind: null, link: null } }] }] }], ['records/a.json', { records: [{ short: { group: '2222+222 Exampletown', date: null, dateKind: null, link: null }, value: {} }] }], ['new.json', { deep: [{ place: { name: 'Exampleville, Kenya' } }] }]]) {
    const f = files(); f.set(file, body);
    assert.throws(() => writeSnapshot(f, path.join(t, 's')), (e) => e.message.includes(file), file);
  }
}));

test('what an account’s own record holds stays as it published it: its value may hold an address', () => inTmp((t) => {
  const f = files();
  f.set('records/a.json', { asPublished: ['records[].value'], records: [{ short: { group: 'G', date: READ, dateKind: 'created', link: null }, value: { place: '00 Example Street', placeWords: 'x', asPublished: { place: '00 Example Street' }, short: 'x', title: '00 Example Street, Exampleville, ZZ 00000' } }] });
  writeSnapshot(f, path.join(t, 's'));
}));
