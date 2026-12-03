// Slice 3 (index/docs/READS.md): points a group keeps in a blob, and updates on activities Certified marks as tests.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { ACTIVITY_LABELER, BLOB_HOST, LABELER, blobCid, readCertified } from '../../index/src/certified.mjs';

const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const A = did('river'), B = did('forest'), C = did('cov');
const NOW = new Date('2026-11-28T22:00:00.000Z');
const act = (d, k) => `at://${d}/org.hypercerts.claim.activity/${k}`;
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
/** A raw sha-256 CIDv1 in base32, worked out here and not by the code under test. */
function cidOf(bytes) {
  const all = Buffer.concat([Buffer.from([1, 0x55, 0x12, 32]), createHash('sha256').update(bytes).digest()]);
  let bits = '';
  for (const b of all) bits += b.toString(2).padStart(8, '0');
  let s = 'b';
  for (let i = 0; i < bits.length; i += 5) s += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return s;
}
const loc = (d, body, over = {}) => ({ uri: `at://${d}/app.certified.location/l`, did: d, record: { locationType: 'coordinate-decimal', name: 'Rio Claro, Brazil', location: { $type: 'org.hypercerts.defs#smallBlob', blob: { $type: 'blob', mimeType: 'text/plain', size: Buffer.byteLength(body), ref: { $link: cidOf(body) }, ...over } } } });
const org = (d, name, location) => ({ did: d, profile: { record: { displayName: name } }, organization: { did: d, record: {} }, ...(location ? { location } : {}) });
const upd = (d, k, ...on) => ({ uri: `at://${d}/org.hypercerts.context.attachment/${k}`, did: d, record: { contentType: 'update', title: k, subjects: on.map((uri) => ({ uri })) } });
const lab = (uri, val, over = {}) => ({ src: ACTIVITY_LABELER.did, uri, val, cts: '2026-06-25T20:00:00.000Z', ...over });

function net({ orgs, updates = orgs.map((o) => upd(o.did, 'u')), blobs = {}, activityLabels = [], activityStatus = 200, orgLabels = [] }) {
  const calls = [];
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(input);
    calls.push({ url, init });
    const op = url.pathname.replace('/xrpc/', '');
    if (url.origin === LABELER.base) return json({ labels: [{ src: LABELER.did, uri: did('other'), val: 'standard', cts: '2026-06-25T20:00:00.000Z' }, ...orgLabels] });
    if (url.origin === ACTIVITY_LABELER.base) { const asked = url.searchParams.getAll('uriPatterns'); return json({ labels: activityLabels.filter((l) => asked.includes(l.uri)) }, activityStatus); }
    if (url.origin === BLOB_HOST) { const b = blobs[`${url.searchParams.get('did')} ${url.searchParams.get('cid')}`]; return b === undefined ? json({ error: 'BlobNotFound' }, 400) : b instanceof Response ? b : new Response(b); }
    if (op === 'org.hypercerts.context.listAttachments') return json({ attachments: updates });
    if (op === 'app.certified.actor.getOrganizations') return json({ organizations: url.searchParams.getAll('actors').map((a) => ({ actor: a, organization: orgs.find((o) => o.did === a) })) });
    return json({}, 404);
  };
  return { fetchImpl, calls, blobCalls: () => calls.filter((c) => c.url.origin === BLOB_HOST) };
}
const read = (n) => readCertified({ fetchImpl: n.fetchImpl, now: () => NOW, pause: 0 });
const one = (body, { served = body, location = loc(A, body) } = {}) => net({ orgs: [org(A, 'River', location)], blobs: { [`${A} ${location.record.location.blob.ref.$link}`]: served } });

test('blobCid: the address a raw blob has, as known from the specification', () => {
  assert.equal(blobCid(Buffer.from('-22.418765,-47.561234')), cidOf('-22.418765,-47.561234'));
  assert.equal(blobCid(Buffer.from('')), 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku');
});

test('a point in a blob is read and rounded', async () => {
  const got = await read(one('-22.418765,-47.561234'));
  assert.deepEqual(got.groups[0].place, { name: 'Brazil', lat: -22.4, lon: -47.6 });
  assert.deepEqual(got.places, { points: 1, countryOnly: 0, none: 0, unread: 0 });
  assert.doesNotMatch(JSON.stringify(got), /418765|561234|bafkrei/);
});

test('only certified.one is asked, by GET, for that group’s own blob, with no cookie and no redirect', async () => {
  const n = one('1.5, 2.5');
  await read(n);
  const [{ url, init }] = n.blobCalls();
  assert.equal(n.blobCalls().length, 1);
  assert.equal(BLOB_HOST, 'https://certified.one');
  assert.equal(`${url.origin}${url.pathname}`, 'https://certified.one/xrpc/com.atproto.sync.getBlob');
  assert.deepEqual([...url.searchParams.keys()], ['did', 'cid']);
  assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'error', 'omit']);
});

test('what does not match its own hash is not a place, whoever served it', async () => {
  const good = Array.from({ length: 9 }, (_, i) => did(`g${'bcdefghij'[i]}`));
  const bad = loc(A, '1.5,2.5');
  const orgs = [...good.map((d) => org(d, d, loc(d, '1.5,2.5'))), org(A, 'River', bad)];
  const blobs = Object.fromEntries(good.map((d) => [`${d} ${cidOf('1.5,2.5')}`, '1.5,2.5']));
  blobs[`${A} ${cidOf('1.5,2.5')}`] = '9.9,9.9';
  const got = await read(net({ orgs, blobs }));
  assert.deepEqual(got.groups.find((g) => g.did === A).place, { name: 'Brazil', lat: null, lon: null });
  assert.deepEqual(got.places, { points: 9, countryOnly: 1, none: 0, unread: 1 });
});

test('nothing is fetched for a blob that is not a small text point: too large, another type, a bad hash, a polygon, another repository', async () => {
  const body = '1.5,2.5';
  const poly = loc(A, body); poly.record.locationType = 'geojson-polygon';
  for (const location of [loc(A, body, { size: 5000 }), loc(A, body, { size: '7' }), loc(A, body, { mimeType: 'image/png' }), loc(A, body, { ref: { $link: '../../etc' } }), loc(A, body, { ref: { $link: `bafyrei${cidOf(body).slice(7)}` } }), poly, loc(B, body)]) {
    const n = net({ orgs: [org(A, 'River', location)], blobs: { [`${A} ${cidOf(body)}`]: body } });
    const got = await read(n);
    assert.equal(n.blobCalls().length, 0, JSON.stringify(location.record.location.blob));
    assert.equal(got.groups[0].place?.lat ?? null, null);
  }
});

test('a blob that is not exactly "lat,lon" in range is no point; 0,0 is the empty form, not a place', async () => {
  for (const body of ['', '1.5', '1,2,3', '91,0', '0,181', '1e1,2', 'x,y', '<b>1</b>,2', '0,0', '0.000,-0.0', 'NaN,1']) {
    assert.equal((await read(one(body, { location: loc(A, body, { size: Math.max(1, Buffer.byteLength(body)) }) }))).groups[0].place.lat, null, body);
  }
});

test('a body longer than the record said is cut off, not read whole', async () => {
  let pulled = 0;
  const endless = new Response(new ReadableStream({ pull(c) { pulled++; if (pulled > 1000) throw new Error('read too far'); c.enqueue(new Uint8Array(1024).fill(49)); } }));
  const good = Array.from({ length: 9 }, (_, i) => did(`g${'bcdefghij'[i]}`));
  const blobs = Object.fromEntries(good.map((d) => [`${d} ${cidOf('1.5,2.5')}`, '1.5,2.5']));
  blobs[`${A} ${cidOf('1.5,2.5')}`] = endless;
  const got = await read(net({ orgs: [...good.map((d) => org(d, d, loc(d, '1.5,2.5'))), org(A, 'River', loc(A, '1.5,2.5'))], blobs }));
  assert.equal(got.places.unread, 1);
  assert.ok(pulled < 10, `pulled ${pulled}`);
});

test('a few unread points are counted; more than a fifth fails the reading, so a globe never empties silently', async () => {
  const ds = Array.from({ length: 10 }, (_, i) => did(`g${'bcdefghijk'[i]}`));
  const orgs = ds.map((d) => org(d, d, loc(d, '1.5,2.5')));
  const blobs = (n) => Object.fromEntries(ds.slice(n).map((d) => [`${d} ${cidOf('1.5,2.5')}`, '1.5,2.5']));
  assert.deepEqual((await read(net({ orgs, blobs: blobs(2) }))).places, { points: 8, countryOnly: 2, none: 0, unread: 2 });
  await assert.rejects(read(net({ orgs, blobs: blobs(3) })), /3 of 10 places/);
});

test('an update on an activity marked likely-test is dropped, and a group with no other update is not a posting group', async () => {
  const n = net({
    orgs: [org(A, 'River'), org(B, 'Forest'), org(C, 'Cov')],
    updates: [upd(A, 'a1', act(A, 'x')), upd(A, 'a2', act(A, 'y')), upd(B, 'b1', act(B, 'z')), upd(C, 'c1', act(C, 'w')), upd(C, 'c2', act(C, 'v')), upd(C, 'c3', act(C, 't'))],
    activityLabels: [lab(act(A, 'x'), 'likely-test'), lab(act(B, 'z'), 'likely-test'),
      lab(act(C, 'w'), 'likely-test'), lab(act(C, 'w'), 'likely-test', { neg: true, cts: '2026-07-01T00:00:00.000Z' }),
      lab(act(C, 'v'), 'likely-test', { src: did('stranger') }), lab(act(C, 't'), 'draft')],
  });
  const got = await read(n);
  assert.deepEqual(got.updates.map((u) => u.title).sort(), ['a2', 'c1', 'c2', 'c3']);
  assert.deepEqual(got.groups.map((g) => g.name), ['Cov', 'River']);
  assert.deepEqual([got.left.testUpdates, got.left.onlyTestUpdates], [2, 1]);
});

test('the organisation’s own label wins: a real group is not dropped because one of its activities looks like a test', async () => {
  const D = did('dov'), E = did('eov'), F = did('fov'), G = did('gov');
  const all = [A, B, C, D, E, F, G];
  const o = (uri, val, over = {}) => ({ src: LABELER.did, uri, val, cts: '2026-06-25T20:00:00.000Z', ...over });
  const got = await read(net({
    orgs: all.map((d) => org(d, d)),
    updates: all.map((d) => upd(d, d, act(d, 'x'))),
    activityLabels: all.map((d) => lab(act(d, 'x'), 'likely-test')),
    orgLabels: [o(A, 'standard'), o(B, 'high-quality'),
      o(C, 'standard', { src: did('stranger') }),
      o(D, 'standard'), o(D, 'standard', { neg: true, cts: '2026-07-01T00:00:00.000Z' }),
      o(E, 'standard', { exp: '2026-07-01T00:00:00.000Z' }),
      o(F, 'draft'),
      o(G, 'standard'), o(G, 'likely-test')],
  }));
  assert.deepEqual(got.groups.map((g) => g.did).sort(), [A, B].sort());
  assert.deepEqual(got.updates.map((u) => u.title).sort(), [A, B].sort());
  assert.deepEqual([got.left.testUpdates, got.left.onlyTestUpdates, got.left.likelyTest], [4, 4, 1]);
});

test('every activity is asked about, 25 at a time; a labeler that does not answer fails the reading', async () => {
  const updates = Array.from({ length: 60 }, (_, i) => upd(A, `u${i}`, act(A, `x${i}`)));
  const n = net({ orgs: [org(A, 'River')], updates, activityLabels: [lab(act(A, 'x59'), 'likely-test')] });
  const got = await read(n);
  assert.equal(got.updates.length, 59);
  const asked = n.calls.filter((c) => c.url.origin === ACTIVITY_LABELER.base).map((c) => c.url.searchParams.getAll('uriPatterns').length);
  assert.deepEqual(asked, [25, 25, 10]);
  await assert.rejects(read(net({ orgs: [org(A, 'River')], updates, activityStatus: 503 })), /503/);
});

test('an activity address holding a wildcard never becomes a pattern', async () => {
  const n = net({ orgs: [org(A, 'River')], updates: [upd(A, 'u', act(A, '*'))] });
  await read(n);
  assert.equal(n.calls.some((c) => c.url.origin === ACTIVITY_LABELER.base), false);
});

test('no place is read for a group that was dropped', async () => {
  const n = net({ orgs: [org(A, 'River', loc(A, '1.5,2.5'))], updates: [upd(A, 'u', act(A, 'x'))], activityLabels: [lab(act(A, 'x'), 'likely-test')], blobs: { [`${A} ${cidOf('1.5,2.5')}`]: '1.5,2.5' } });
  assert.deepEqual((await read(n)).groups, []);
  assert.equal(n.blobCalls().length, 0);
});
