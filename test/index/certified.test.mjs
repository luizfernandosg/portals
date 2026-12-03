// Certified's public records as a portal may show them (index/docs/READS.md §2, §4). Fixtures only: no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIVITY_LABELER, LABELER, readCertified } from '../../index/src/certified.mjs';

const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const A = did('river'), B = did('forest'), P = did('person'), T = did('qa'), U = did('hidden');
const NOW = new Date('2026-11-28T21:00:00.000Z');
const at = (d, coll, key) => `at://${d}/${coll}/${key}`;
const doc = (...ps) => ({ $type: 'pub.leaflet.pages.linearDocument', blocks: ps.map((p) => ({ block: { $type: 'pub.leaflet.blocks.text', plaintext: p } })) });

const point = (d, over = {}) => ({ uri: at(d, 'app.certified.location', 'l1'), did: d, record: { locationType: 'geojson-point', name: 'Rio Claro, Brazil', location: { $type: 'app.certified.location#string', string: '{"type":"Point","coordinates":[-47.561234,-22.418765]}' }, ...over } });
function org(d, name, { record = {}, profile = {}, location = null, noOrg = false } = {}) {
  return { did: d, profile: { record: { displayName: name, ...profile } }, ...(noOrg ? {} : { organization: { did: d, record: { organizationType: ['nonprofit'], publicEmail: 'secret@group.example', legalName: 'A Person Ltda', ...record } } }), ...(location ? { location } : {}) };
}
const upd = (d, key, over = {}) => ({ uri: at(d, 'org.hypercerts.context.attachment', key), did: d, record: { contentType: 'update', title: 'A title', createdAt: '2026-11-27T10:00:00.000Z', description: doc('First paragraph.'), subjects: [{ uri: at(d, 'org.hypercerts.claim.activity', 'x1') }], ...over } });
const label = (d, val, over = {}) => ({ src: LABELER.did, uri: d, val, cts: '2026-06-25T20:00:00.000Z', ...over });

/** A fetch serving the API and the labeler from lists, a page at a time; records every call. */
function net({ orgs = [], updates = [], labels = [label(did('other'), 'standard')], pageSize = 2, broken = null } = {}) {
  const calls = [];
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(input);
    calls.push({ url, init });
    const op = url.pathname.replace('/xrpc/', '');
    if (broken && op === broken) return json({ error: 'x', message: 'INTERNAL at 10.0.0.1' }, 503);
    const paged = (list, key) => {
      const start = Number(url.searchParams.get('cursor') ?? 0);
      const next = start + pageSize;
      return json({ [key]: list.slice(start, next), ...(next < list.length ? { cursor: String(next) } : {}) });
    };
    if (op === 'com.atproto.label.queryLabels' && url.origin === LABELER.base) return paged(labels, 'labels');
    if (url.origin === ACTIVITY_LABELER.base) return json({ labels: [] });
    if (url.origin !== 'https://api.hypercerts.dev') return json({}, 404);
    const view = (d) => orgs.find((o) => o.did === d);
    if (op === 'org.hypercerts.context.listAttachments') return paged(updates.map((u) => ({ ...u, author: { did: u.did, ...(view(u.did)?.organization ? { organization: view(u.did).organization } : {}) } })), 'attachments');
    if (op === 'app.certified.actor.listOrganizations') return paged(orgs.filter((o) => o.organization), 'actors');
    if (op === 'app.certified.actor.getOrganizations') return json({ organizations: url.searchParams.getAll('actors').map((a) => ({ actor: a, organization: view(a)?.organization ? view(a) : undefined })) });
    return json({}, 404);
  };
  return { fetchImpl, calls };
}
const read = (n, opts = {}) => readCertified({ fetchImpl: net(n).fetchImpl, now: () => NOW, ...opts });

test('a group and its update, with named fields only: no email, no legal name, no field nobody named', async () => {
  const got = await read({
    orgs: [org(A, 'River Keepers', { record: { longDescription: { value: 'We keep the river.' }, urls: [{ url: 'mailto:a@b.example' }, { url: 'https://river.example/' }], surprise: 'SURPRISE' }, location: point(A) })],
    updates: [upd(A, 'u1', { surprise: 'SURPRISE' })],
  });
  assert.deepEqual(got.groups, [{ did: A, name: 'River Keepers', about: 'We keep the river.', types: ['nonprofit'], site: 'https://river.example/', place: { name: 'Brazil', lat: -22.4, lon: -47.6 } }]);
  assert.deepEqual(got.updates, [{ uri: at(A, 'org.hypercerts.context.attachment', 'u1'), did: A, date: '2026-11-27T10:00:00.000Z', title: 'A title', text: 'First paragraph.', on: [at(A, 'org.hypercerts.claim.activity', 'x1')] }]);
  assert.equal(got.readAt, NOW.toISOString());
  assert.doesNotMatch(JSON.stringify(got), /secret@|Ltda|SURPRISE|mailto/);
});

test('organisations only: an account that posted an update but has no organisation record is left out, and counted', async () => {
  const got = await read({ orgs: [org(A, 'River Keepers'), org(P, 'Someone', { noOrg: true })], updates: [upd(A, 'u1'), upd(P, 'u2')] });
  assert.deepEqual(got.groups.map((g) => g.did), [A]);
  assert.deepEqual(got.updates.map((u) => u.did), [A]);
  assert.equal(got.left.noOrganisation, 1);
});

test('visibility: public or unsaid is shown; unlisted, or a word nobody knows, is not', async () => {
  const got = await read({
    orgs: [org(A, 'River', { record: { visibility: 'public' } }), org(B, 'Forest'), org(U, 'Hidden', { record: { visibility: 'unlisted' } }), org(P, 'New word', { record: { visibility: 'friends' } })],
    updates: [A, B, U, P].map((d, i) => upd(d, `u${i}`)),
  });
  assert.deepEqual(got.groups.map((g) => g.name), ['Forest', 'River']);
  assert.equal(got.left.notPublic, 2);
});

test('likely-test drops a group and its updates; another label, a withdrawn one, an expired one or another labeler does not', async () => {
  const C = did('cov'), D = did('dov'), E = did('eov');
  const got = await read({
    orgs: [org(T, 'QA Org'), org(A, 'Test Valley Trust'), org(B, 'Forest'), org(C, 'C'), org(D, 'D'), org(E, 'E')],
    updates: [T, A, B, C, D, E].map((d, i) => upd(d, `u${i}`)),
    labels: [
      label(T, 'likely-test'), label(A, 'standard'),
      label(B, 'likely-test', { neg: true, cts: '2026-07-01T00:00:00.000Z' }), label(B, 'likely-test'),
      label(C, 'likely-test', { exp: '2026-08-01T00:00:00.000Z' }),
      label(D, 'likely-test', { src: did('stranger') }),
      label(E, 'high-quality'),
    ],
  });
  assert.deepEqual(got.groups.map((g) => g.name), ['C', 'D', 'E', 'Forest', 'Test Valley Trust']);
  assert.equal(got.left.likelyTest, 1);
});

test('when the labels cannot be read nothing is returned, and the error does not repeat what a server said', async () => {
  for (const broken of ['com.atproto.label.queryLabels', 'org.hypercerts.context.listAttachments', 'app.certified.actor.getOrganizations']) {
    await assert.rejects(read({ orgs: [org(A, 'River')], updates: [upd(A, 'u1')], broken }), (e) => /HTTP 503/.test(e.message) && !/10\.0\.0\.1/.test(e.message), broken);
  }
});

test('a label list that answers but is not a list is a failure, never "no labels"', async () => {
  const n = net({ orgs: [org(A, 'River')], updates: [upd(A, 'u1')] });
  const fetchImpl = async (u, i) => (String(u).includes('queryLabels') ? new Response('{}') : n.fetchImpl(u, i));
  await assert.rejects(readCertified({ fetchImpl, now: () => NOW }), /labels/);
  // and a labeler that gives none of its own labels is not taken as "nothing is a test" either
  await assert.rejects(readCertified({ fetchImpl: net({ orgs: [org(A, 'River')], updates: [upd(A, 'u1')], labels: [label(A, 'standard', { src: did('stranger') })] }).fetchImpl, now: () => NOW }), /labels/);
});

test('posting groups by default; every organisation only when asked', async () => {
  const n = { orgs: [org(A, 'River'), org(B, 'Forest')], updates: [upd(A, 'u1')] };
  assert.deepEqual((await read(n)).groups.map((g) => g.name), ['River']);
  assert.deepEqual((await read(n, { scope: 'all' })).groups.map((g) => g.name), ['Forest', 'River']);
  await assert.rejects(read(n, { scope: 'everything' }), /scope/);
});

test('left off: the group, its updates and its count are gone, and no name or DID of it is returned', async () => {
  const got = await read({ orgs: [org(A, 'River'), org(B, 'Forest')], updates: [upd(A, 'u1'), upd(B, 'u2')] }, { leaveOff: [B] });
  assert.deepEqual(got.groups.map((g) => g.did), [A]);
  assert.equal(got.left.leftOff, 1);
  assert.doesNotMatch(JSON.stringify(got), new RegExp(`${B}|Forest`));
});

test('a place: rounded; only from the group’s own repository; a polygon or a blob gives a country only; nonsense gives nothing', async () => {
  const C = did('cov'), D = did('dov'), E = did('eov');
  const poly = point(C, { locationType: 'geojson-polygon', location: { $type: 'app.certified.location#string', string: '{"type":"Polygon","coordinates":[[[1,2],[3,4],[5,6],[1,2]]]}' } });
  const got = await read({
    orgs: [
      org(A, 'A', { location: point(A, { locationType: 'coordinate-decimal', location: { $type: 'app.certified.location#string', string: '-22.418765, -47.561234' } }) }),
      org(B, 'B', { location: point(A) }),
      org(C, 'C', { location: poly }),
      org(D, 'D', { location: point(D, { locationType: 'coordinate-decimal', location: { $type: 'org.hypercerts.defs#smallBlob', blob: { ref: { $link: 'bafy' } } } }) }),
      org(E, 'E', { location: point(E, { name: ' ', location: { $type: 'app.certified.location#string', string: '{"type":"Point","coordinates":[999,5]}' } }) }),
    ],
    updates: [A, B, C, D, E].map((d, i) => upd(d, `u${i}`)),
  });
  const n = 'Brazil';
  assert.deepEqual(got.groups.map((g) => g.place), [{ name: n, lat: -22.4, lon: -47.6 }, null, { name: n, lat: null, lon: null }, { name: n, lat: null, lon: null }, null]);
});

test('a site is an https address with no sign-in in it, or nothing', async () => {
  for (const [url, want] of [['http://river.example/', null], ['javascript:alert(1)', null], ['https://u:p@river.example/', null], ['river.example', null], ['https://river.example/a', 'https://river.example/a']]) {
    const got = await read({ orgs: [org(A, 'River', { record: { urls: [{ url }] } })], updates: [upd(A, 'u1')] });
    assert.equal(got.groups[0].site, want, url);
  }
});

test('a coordinate that is blank or null is no point, never 0,0', async () => {
  const s = (string, locationType) => point(A, { locationType, location: { $type: 'app.certified.location#string', string } });
  for (const location of [s(',', 'coordinate-decimal'), s('-22.4', 'coordinate-decimal'), s('{"type":"Point","coordinates":[null,null]}', 'geojson-point'), s('{"type":"Point","coordinates":["",""]}', 'geojson-point'), s('null', 'geojson-point')]) {
    const got = await read({ orgs: [org(A, 'River', { location })], updates: [upd(A, 'u1')] });
    assert.deepEqual(got.groups[0].place, { name: 'Brazil', lat: null, lon: null }, JSON.stringify(location.record.location));
  }
});

test('an update belongs to its author: one in another repository is dropped, a pointer elsewhere is not kept', async () => {
  const got = await read({
    orgs: [org(A, 'River'), org(B, 'Forest')],
    updates: [
      upd(A, 'u1', { subjects: [{ uri: at(B, 'org.hypercerts.claim.activity', 'b1') }, { uri: at(A, 'org.hypercerts.collection', 'c1') }, { uri: 'https://x.example' }, null] }),
      { ...upd(B, 'u2'), did: A },
      upd(A, 'u3', { contentType: 'comment' }),
    ],
  });
  assert.deepEqual(got.updates.map((u) => u.uri), [at(A, 'org.hypercerts.context.attachment', 'u1')]);
  assert.deepEqual(got.updates[0].on, [at(A, 'org.hypercerts.collection', 'c1')]);
});

test('text shaped like an email or a phone number is left out whole, never edited; the rest stays', async () => {
  const got = await read({
    orgs: [org(A, 'River', { record: { longDescription: 'Write to us at hi@river.example today.' } })],
    updates: [upd(A, 'u1', { description: doc('Call +55 11 91234-5678 for seeds.') }), upd(A, 'u2', { title: 'mail me@x.example', description: doc('Planted 4,200 trees in 2026-11.') })],
  });
  assert.equal(got.groups[0].about, null);
  assert.deepEqual(got.updates.map((u) => [u.title, u.text]), [['A title', null], [null, 'Planted 4,200 trees in 2026-11.']]);
});

test('a group whose name holds an address is left out: there is nothing to call it', async () => {
  const got = await read({ orgs: [org(A, 'someone@example.org'), org(B, ' ')], updates: [upd(A, 'u1'), upd(B, 'u2')] });
  assert.deepEqual([got.groups, got.updates, got.left.unnamed], [[], [], 2]);
});

test('updates come newest first; a date that is not one is null; text is cut at 300', async () => {
  const got = await read({ orgs: [org(A, 'River')], updates: [upd(A, 'u1', { createdAt: 'soon' }), upd(A, 'u2', { createdAt: '2026-11-01T00:00:00Z' }), upd(A, 'u3', { description: doc('x'.repeat(500)) })] });
  assert.deepEqual(got.updates.map((u) => u.uri.split('/').pop()), ['u3', 'u2', 'u1']);
  assert.equal(got.updates[2].date, null);
  assert.equal(got.updates[0].text.length, 300);
});

test('only GET, only named operations, no cookie or credential, and no redirect followed', async () => {
  const n = net({ orgs: [org(A, 'River')], updates: [upd(A, 'u1')], labels: [label(B, 'standard')] });
  await readCertified({ fetchImpl: n.fetchImpl, now: () => NOW });
  assert.ok(n.calls.length >= 3);
  for (const { url, init } of n.calls) {
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.deepEqual(Object.keys(init.headers).sort(), ['accept', 'user-agent']);
    assert.ok(['https://api.hypercerts.dev', LABELER.base, ACTIVITY_LABELER.base].includes(url.origin));
  }
});

test('a cursor that repeats stops the reading rather than looping or returning part of it', async () => {
  const n = net({ orgs: [org(A, 'River')], updates: [upd(A, 'u1')] });
  const fetchImpl = async (u, i) => (String(u).includes('listAttachments') ? new Response(JSON.stringify({ attachments: [], cursor: 'same' })) : n.fetchImpl(u, i));
  await assert.rejects(readCertified({ fetchImpl, now: () => NOW }), /cursor/);
});
