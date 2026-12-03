// No position finer than about 10 km leaves Certified's reading (index/docs/READS.md §4d, decided 29 Nov 2026). Every position here is invented.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ACTIVITY_LABELER, LABELER, blobCid, checkReading, readCertified } from '../../index/src/certified.mjs';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { keeper } from '../../index/src/keep.mjs';
import { holdsPosition } from '../../index/src/position.mjs';
import { snapshotFiles, writeSnapshot } from '../../index/src/snapshot.mjs';

const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const A = did('river');
const READ = '2026-11-29T14:30:00.000Z';
const NOW = new Date(READ);
const string = (s) => ({ $type: 'app.certified.location#string', string: s });

/** Positions written out, all invented; and words that hold none. */
const WRITTEN = ['-22.418765, -47.561234', '-22.418765,-47.561234', '-22.41 -47.56', '(12.34; 56.78)', '22.4187° S, 47.5612° W', '22.4187S 47.5612W', '22°25\'07" S', '22° 25′ 07″', 'at 2222+222 today', '22222222+22', '222222+222', '22+22', 'https://maps.example/@-22.418765,-47.561234,15z', 'https://maps.example/?q=-22.418765%2C-47.561234', 'https://maps.example/place/2222%2B222', 'lat -22.418765 lon -47.561234', 'lat: -22.41, lng: -47.56', '−22.418765, −47.561234', '２２.４１８７, ４７.５６１２'];
const NONE = ['', 'River', 'Kenya', '00 Example Street, Exampleville', 'planted 12.5, 13.5 and 14 ha', '-22.4, -47.6', 'v1.2.3', '2026-11-29', '12.34', 'a 99.95, then nothing', 'score 412.50, 913.75', '412.50, 13.75', '95.50, 100.25', '45.50, 180.25', '1 + 1', 'C++', '10%', 'https://river.example/a', '20° in the shade', 'from 25+ people'];

test('a position written out is seen, however it is written; words that hold none are left alone', () => {
  for (const s of WRITTEN) assert.equal(holdsPosition(s), true, s);
  for (const s of NONE) assert.equal(holdsPosition(s), false, s);
  for (const x of [null, undefined, 7, {}]) assert.equal(holdsPosition(x), false);
});

// ---- The reading ----

function net({ location = string('-22.418765,-47.561234'), locationType = 'coordinate-decimal', name = 'Brazil', displayName = 'River', about = 'About.', url = 'https://river.example/', title = 'T', body = 'Text.', blob } = {}) {
  const org = { did: A, profile: { record: { displayName, description: about } }, organization: { did: A, record: { urls: [{ url }], longDescription: about } }, location: { uri: `at://${A}/app.certified.location/l`, did: A, record: { locationType, name, location } } };
  return async (u) => {
    const x = new URL(u);
    if (x.pathname.endsWith('getBlob')) return blob === undefined ? new Response('', { status: 404 }) : new Response(blob);
    const answer = x.origin === LABELER.base ? { labels: [{ src: LABELER.did, uri: did('o'), val: 'standard', cts: READ }] } : x.origin === ACTIVITY_LABELER.base ? { labels: [] }
      : x.pathname.endsWith('listAttachments') ? { attachments: [{ uri: `at://${A}/org.hypercerts.context.attachment/u`, did: A, record: { contentType: 'update', title, description: body, createdAt: READ } }] }
        : x.pathname.endsWith('getOrganizations') ? { organizations: [{ actor: A, organization: org }] } : null;
    return answer ? new Response(JSON.stringify(answer)) : new Response('', { status: 404 });
  };
}
const read = (o) => readCertified({ fetchImpl: net(o), now: () => NOW, pause: 0 });
const placed = async (o) => (await read(o)).groups[0].place;
const inBlob = (text) => ({ blob: text, location: { $type: 'org.hypercerts.defs#smallBlob', blob: { mimeType: 'text/plain', size: Buffer.byteLength(text), ref: { $link: blobCid(Buffer.from(text)) } } } });

test('a point is cut to one decimal degree, to the nearest, each number on its own: a string, a point of GeoJSON, a blob', async () => {
  for (const [lat, lon, a, b] of [[-22.418765, -47.561234, -22.4, -47.6], [-22.449999, 47.65, -22.4, 47.7], [0.04, 12.34, 0, 12.3], [-0.04, -12.36, 0, -12.4], [89.99, 179.99, 90, 180], [1, 2, 1, 2], [5.55, 5.549, 5.6, 5.5]]) {
    const want = { name: 'Brazil', lat: a, lon: b };
    assert.deepEqual(await placed({ location: string(`${lat},${lon}`) }), want, `${lat},${lon}`);
    assert.deepEqual(await placed({ location: string(JSON.stringify({ type: 'Point', coordinates: [lon, lat] })), locationType: 'geojson-point' }), want);
    assert.deepEqual(await placed(inBlob(`${lat},${lon}`)), want);
  }
});

test('a point that rounds to 0,0 is none', async () => {
  for (const s of ['0.04,0.04', '-0.04,0.02', '0,0']) assert.deepEqual(await placed({ location: string(s) }), { name: 'Brazil', lat: null, lon: null }, s);
});

test('the exact value is nowhere in the reading, wherever the group wrote it', async () => {
  const got = JSON.stringify(await read({ about: 'We are at -22.418765, -47.561234.', body: 'Meet at 2222+222.', title: '22.4187S 47.5612W', url: 'https://maps.example/@-22.418765,-47.561234,15z', name: '2222+222, Exampleville, Brazil' }));
  assert.doesNotMatch(got, /418765|561234|4187|5612|2222\+222|-22\.42|-47\.56/);
});

test('text that holds one is withheld whole, and the group, its place and its update stay', async () => {
  for (const s of WRITTEN) {
    const g = await read({ about: `Ours: ${s}`, body: `Go: ${s}`, title: `T ${s}`, name: `${s}, Brazil` });
    assert.equal(g.groups.length, 1, s); assert.equal(g.updates.length, 1, s);
    assert.equal(g.groups[0].about, null, s); assert.deepEqual(g.groups[0].place, { name: 'Brazil', lat: -22.4, lon: -47.6 }, s);
    assert.deepEqual([g.updates[0].title, g.updates[0].text], [null, null], s);
  }
  for (const s of NONE.filter((x) => x !== '')) assert.equal((await read({ about: s })).groups[0].about, s);
});

test('a site that holds one is none; an account called by one is left out', async () => {
  assert.equal((await read({ url: 'https://maps.example/@-22.418765,-47.561234,15z' })).groups[0].site, null);
  assert.equal((await read({ url: 'https://maps.example/place/2222%2B222' })).groups[0].site, null);
  assert.equal((await read({ url: 'https://river.example/a' })).groups[0].site, 'https://river.example/a');
  for (const displayName of ['-22.418765, -47.561234', 'River 22.4187S 47.5612W']) assert.deepEqual((await read({ displayName })).groups, []);
});

// ---- An older reading, and the way out ----

const reading = (place, over = {}) => ({ readAt: READ, scope: 'posting', groups: [{ did: A, name: 'River', about: null, types: [], site: null, place, ...over }], updates: [], left: {} });

test('a reading made before this is refused, and says what to do; the new one is not', () => {
  for (const place of [{ name: 'Brazil', lat: -22.42, lon: -47.6 }, { name: 'Brazil', lat: -22.4, lon: -47.56 }, { name: 'Brazil', lat: -22.418765, lon: -47.561234 }]) {
    assert.throws(() => checkReading(reading(place), NOW), (e) => /index:certified/.test(e.message) && !/22\.4|47\.5/.test(e.message));
  }
  for (const place of [null, { name: 'Brazil', lat: null, lon: null }, { name: 'Brazil', lat: -22.4, lon: -47.6 }, { name: 'Brazil', lat: 0.1, lon: 0.3 }, { name: 'Brazil', lat: 12.7, lon: 179.9 }]) checkReading(reading(place), NOW);
});

function files(r) {
  const db = openDb();
  replaceAll(db, { members: [], records: [], indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return snapshotFiles(db, { now: NOW, certified: r });
}
const inTmp = async (fn) => { const t = realpathSync(mkdtempSync(path.join(tmpdir(), 'position-'))); try { return await fn(t); } finally { rmSync(t, { recursive: true, force: true }); } };

test('every point on the grid can go out, and no finer one can', () => inTmp((t) => {
  for (let i = -900; i <= 900; i += 59) writeSnapshot(files(reading({ name: 'Brazil', lat: i / 10, lon: Math.round(i * 1.9) / 10 })), path.join(t, 's'));
  for (const place of [{ name: 'Brazil', lat: 1.01, lon: 2 }, { name: 'Brazil', lat: 1, lon: 2.99 }, { name: 'Brazil', lat: 1.05, lon: 2 }]) assert.throws(() => writeSnapshot(files(reading(place)), path.join(t, 'no')), /certified\/groups\.json/);
  assert.equal(existsSync(path.join(t, 'no')), false);
}));

test('the way out refuses a position written out anywhere in Certified’s files, also under asPublished, and never repeats it', () => inTmp((t) => {
  const place = { name: 'Brazil', lat: 1, lon: 2 };
  for (const s of WRITTEN) {
    for (const over of [{ about: s }]) assert.throws(() => writeSnapshot(files(reading(place, over)), path.join(t, 's')), (e) => /certified\/groups\.json/.test(e.message) && !e.message.includes(s), s);
    const f = files({ ...reading(place), updates: [{ uri: `at://${A}/org.hypercerts.context.attachment/u`, did: A, date: READ, title: null, text: s, on: [] }] });
    assert.throws(() => writeSnapshot(f, path.join(t, 's')), (e) => /certified\/updates\.json/.test(e.message) && !e.message.includes(s), s);
  }
  assert.equal(existsSync(path.join(t, 's')), false);
}));

test('a snapshot written over an old one leaves no exact point behind, in any file of the folder', () => inTmp((t) => {
  const out = path.join(t, 's'); mkdirSync(path.join(out, 'certified'), { recursive: true });
  writeFileSync(path.join(out, 'snapshot.json'), JSON.stringify({ readAt: READ }));
  writeFileSync(path.join(out, 'certified', 'groups.json'), JSON.stringify({ groups: [{ did: A, place: { name: 'Brazil', lat: -22.42, lon: -47.56 } }] }));
  writeSnapshot(files(reading({ name: 'Brazil', lat: -22.4, lon: -47.6 })), out);
  const text = readdirSync(t, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(path.join(e.parentPath, e.name), 'utf8')).join('\n');
  assert.match(text, /-22\.4\b/); assert.doesNotMatch(text, /22\.42|47\.56/);
  assert.equal(createHash('sha256').update(readFileSync(path.join(out, 'certified', 'groups.json'))).digest('hex'), JSON.parse(readFileSync(path.join(out, 'snapshot.json'), 'utf8')).files['certified/groups.json']);
}));

test('the keeper’s page reads Certified again when its reading has finer points, or the words of places, however fresh, and keeps the cut one', () => inTmp(async (t) => {
  for (const [name, old, gone] of [['points', reading({ name: 'Brazil', lat: -22.42, lon: -47.56 }), /22\.42|47\.56/], ['words', reading({ name: 'Brazil', lat: -22.4, lon: -47.6 }, { placeWords: 'Madeup Example Road' }), /Madeup/]]) {
  const { files: SAMPLE } = JSON.parse(readFileSync(new URL('./fixtures/library.json', import.meta.url), 'utf8'));
  const folder = path.join(t, name); mkdirSync(folder);
  writeFileSync(path.join(folder, 'certified.json'), JSON.stringify(old));
  let asked = 0;
  const k = keeper({ folder, dbPath: path.join(t, 'none.sqlite'), now: () => NOW, readCertified: async () => { asked++; return reading({ name: 'Brazil', lat: -22.4, lon: -47.6 }); },
    fetchImpl: async (u) => { const v = SAMPLE[new URL(u).pathname]; return v ? new Response(JSON.stringify(v)) : new Response('', { status: 404 }); } });
  await k.add({ address: 'https://library.example' });
  assert.equal(asked, 1);
  assert.doesNotMatch(readFileSync(path.join(folder, 'certified.json'), 'utf8'), gone);
  assert.doesNotMatch(readFileSync(path.join(folder, 'snapshot', 'certified', 'groups.json'), 'utf8'), gone);
  }
}));
