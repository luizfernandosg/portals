// The state of a link between two organisations, computed from the records in both repositories (phase 3, DESIGN Q8):
// each side publishes its own `org.orgosnetwork.link`; a link is mutual when both do, claimed when one does, and ended
// by deleting the record. Read the way org-os's N2 reads it: a failed read never moves a link. Every DID here is invented;
// no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LINK, linkStates, networkLinks, parseLink } from '../../index/src/link-state.mjs';

const A = 'did:plc:alderaaaaaaaaaaaaaaaaaaa';
const B = 'did:plc:birchbbbbbbbbbbbbbbbbbbb';
const C = 'did:web:cedar.example';
const T1 = '2026-11-22T10:00:00.000Z';
const T2 = '2026-11-23T09:30:00.000Z';
const READ = '2026-12-03T06:00:00.000Z';

let n = 0;
const rec = (did, subject, relation, extra = {}) =>
  ({ uri: `at://${did}/${LINK}/r${++n}`, value: { $type: LINK, subject, relation, createdAt: T1, ...extra } });
const side = (did, records, extra = {}) => ({ did, reading: { records, readAt: READ }, ...extra });
const unread = (did, failedAt = null) => ({ did, reading: null, failedAt });
const states = (links) => links.map((l) => [l.relation, l.state]);

test('both sides publish the reciprocal: one mutual link, since the later side said so', () => {
  const links = linkStates(side(A, [rec(A, B, 'memberOf')]), side(B, [rec(B, A, 'hasMember', { createdAt: T2 })]));
  assert.equal(links.length, 1);
  assert.equal(links[0].relation, 'memberOf', 'told from the first side');
  assert.equal(links[0].state, 'mutual');
  assert.deepEqual(links[0].by, [A, B]);
  assert.equal(links[0].since, T2);
});

test('peers are peers from both sides', () => {
  assert.deepEqual(states(linkStates(side(A, [rec(A, B, 'peerOf')]), side(B, [rec(B, A, 'peerOf')]))), [['peerOf', 'mutual']]);
});

test('told from the other side, the same link is the reciprocal relation', () => {
  const a = side(A, [rec(A, B, 'memberOf')]);
  const b = side(B, [rec(B, A, 'hasMember')]);
  assert.deepEqual(states(linkStates(b, a)), [['hasMember', 'mutual']]);
});

test('one side only, the other read and silent: claimed, by that side', () => {
  const links = linkStates(side(A, [rec(A, B, 'memberOf')]), side(B, []));
  assert.deepEqual(states(links), [['memberOf', 'claimed']]);
  assert.deepEqual(links[0].by, [A]);
  assert.equal(links[0].since, T1);
});

test('two sides claiming the same direction are two claims, not a link', () => {
  // A says it is B's member, and B says it is A's member: neither answers the other.
  const links = linkStates(side(A, [rec(A, B, 'memberOf')]), side(B, [rec(B, A, 'memberOf')]));
  assert.deepEqual(states(links), [['hasMember', 'claimed'], ['memberOf', 'claimed']]);
});

test('a side never read: what the other side states is unknown, never claimed', () => {
  const links = linkStates(side(A, [rec(A, B, 'memberOf')]), unread(B));
  assert.deepEqual(states(links), [['memberOf', 'unknown']]);
  assert.match(links[0].reason, /never read/);
});

test('a failed read with an earlier success uses the earlier reading, and says its date', () => {
  const b = { ...side(B, [rec(B, A, 'hasMember')]), failedAt: '2026-12-03T07:00:00.000Z' };
  const links = linkStates(side(A, [rec(A, B, 'memberOf')]), b);
  assert.deepEqual(states(links), [['memberOf', 'mutual']]);
  assert.match(links[0].reason, /2026-12-03T07:00:00\.000Z/);
  assert.match(links[0].reason, new RegExp(READ.replace(/\./g, '\\.')));
});

test('one side deletes its record: the link is claimed by the other, and says who withdrew', () => {
  const before = linkStates(side(A, [rec(A, B, 'memberOf')]), side(B, [rec(B, A, 'hasMember')]));
  const links = linkStates(side(A, [rec(A, B, 'memberOf')]), side(B, []), { previous: before });
  assert.deepEqual(states(links), [['memberOf', 'claimed']]);
  assert.deepEqual(links[0].withdrawnBy, [B]);
});

test('both delete: the link is withdrawn, once; the next reading no longer lists it', () => {
  const before = linkStates(side(A, [rec(A, B, 'peerOf')]), side(B, [rec(B, A, 'peerOf')]));
  const now = linkStates(side(A, []), side(B, []), { previous: before });
  assert.deepEqual(states(now), [['peerOf', 'withdrawn']]);
  assert.deepEqual(now[0].withdrawnBy, [A, B]);
  assert.deepEqual(now[0].by, []);
  assert.equal(now[0].since, null);
  assert.deepEqual(linkStates(side(A, []), side(B, []), { previous: now }), []);
});

test('a side that stated it before and cannot be read now is unknown, not withdrawn', () => {
  const before = linkStates(side(A, [rec(A, B, 'memberOf')]), side(B, [rec(B, A, 'hasMember')]));
  const links = linkStates(side(A, []), unread(B, '2026-12-03T07:00:00.000Z'), { previous: before });
  assert.deepEqual(states(links), [['memberOf', 'unknown']]);
  assert.deepEqual(links[0].withdrawnBy, [A]);
});

test('nothing stated and nothing before: no link', () => {
  assert.deepEqual(linkStates(side(A, []), side(B, [])), []);
  assert.deepEqual(linkStates(side(A, [rec(A, C, 'peerOf')]), side(B, [rec(B, C, 'peerOf')])), [], 'links to a third organisation are not this pair’s');
});

test('a network named on one side only is the same link; two different networks are two links', () => {
  const one = linkStates(side(A, [rec(A, B, 'memberOf', { network: 'Valley network' })]), side(B, [rec(B, A, 'hasMember')]));
  assert.deepEqual(states(one), [['memberOf', 'mutual']]);
  assert.equal(one[0].network, 'Valley network');
  const two = linkStates(side(A, [rec(A, B, 'memberOf', { network: 'Valley network' })]), side(B, [rec(B, A, 'hasMember', { network: 'Hill network' })]));
  assert.deepEqual(states(two), [['memberOf', 'claimed'], ['memberOf', 'claimed']]);
  assert.deepEqual(two.map((l) => l.network), ['Hill network', 'Valley network']);
});

test('the same statement twice on one side is one, since its earliest', () => {
  const links = linkStates(side(A, [rec(A, B, 'peerOf', { createdAt: T2 }), rec(A, B, 'peerOf')]), side(B, []));
  assert.equal(links.length, 1);
  assert.equal(links[0].since, T1);
  assert.equal(links[0].uris[A].length, 2);
});

test('a record outside its side’s own repository, about itself, or that does not parse is not read', () => {
  const stray = { uri: `at://${C}/${LINK}/x`, value: { $type: LINK, subject: B, relation: 'memberOf', createdAt: T1 } };
  const self = rec(A, A, 'peerOf');
  assert.deepEqual(linkStates(side(A, [stray, self, rec(A, B, 'friendOf'), rec(A, 'not a did', 'peerOf')]), side(B, [])), []);
});

test('parsing keeps the four fields, and refuses what the lexicon does not allow', () => {
  assert.deepEqual(parseLink({ $type: LINK, subject: B, relation: 'peerOf', createdAt: T1, note: 'x' }), { subject: B, relation: 'peerOf', createdAt: T1 });
  assert.deepEqual(parseLink({ subject: C, relation: 'hasMember', network: 'N', createdAt: T1 }), { subject: C, relation: 'hasMember', network: 'N', createdAt: T1 });
  for (const bad of [
    null, [], { $type: 'org.orgosnetwork.profile', subject: B, relation: 'peerOf', createdAt: T1 },
    { subject: B, relation: 'peerOf' },
    { subject: B, relation: 'peerOf', createdAt: '3 Dec' },
    { subject: B, relation: 'peerOf', createdAt: '2026-13-01T00:00:00Z' },
    { subject: B, relation: 'peerOf', createdAt: '2026-02-31T00:00:00Z' },
    { subject: B, relation: 'peerOf', createdAt: '2026-01-01T24:00:00Z' },
    { subject: B, relation: 'peerOf', createdAt: T1, network: '' },
    { subject: B, relation: 'peerOf', createdAt: T1, network: 'x'.repeat(129) },
    { subject: 'did:key:z6Mk', relation: 'peerOf', createdAt: T1 },
    { subject: 'did:plc:examplevalleycommons', relation: 'peerOf', createdAt: T1 }, // a did:plc of 20 characters, not 24
  ]) assert.equal(parseLink(bad), null, JSON.stringify(bad));
});

test('the two sides must be two organisations', () => {
  assert.throws(() => linkStates(side(A, []), side(A, [])), /two organisations/);
});

// ---- every pair of a network, as the snapshot and the portal read it

test('networkLinks gives every pair with a link once, its DIDs in order, told from the first', () => {
  const readings = new Map([
    [B, { records: [rec(B, A, 'hasMember'), rec(B, C, 'peerOf')], readAt: READ }],
    [A, { records: [rec(A, B, 'memberOf')], readAt: READ }],
    [C, { records: [], readAt: READ }],
  ]);
  const all = networkLinks(readings);
  assert.deepEqual(all.map((l) => [l.a, l.b, l.relation, l.state]), [[A, B, 'memberOf', 'mutual'], [B, C, 'peerOf', 'claimed']]);
});

test('networkLinks: an account with no reading makes what is said of it unknown; one not given is not paired', () => {
  const readings = new Map([[A, { records: [rec(A, B, 'memberOf'), rec(A, C, 'peerOf')], readAt: READ }], [B, null]]);
  assert.deepEqual(networkLinks(readings).map((l) => [l.b, l.state]), [[B, 'unknown']]);
});

test('networkLinks takes its own earlier answer, so a deleted record reads as withdrawn', () => {
  const was = networkLinks(new Map([[A, { records: [rec(A, B, 'peerOf')], readAt: READ }], [B, { records: [rec(B, A, 'peerOf')], readAt: READ }]]));
  const now = networkLinks(new Map([[A, { records: [], readAt: READ }], [B, { records: [], readAt: READ }]]), { previous: was });
  assert.deepEqual(now.map((l) => [l.a, l.b, l.state, l.withdrawnBy]), [[A, B, 'withdrawn', [A, B]]]);
  assert.deepEqual(networkLinks(new Map([[A, { records: [], readAt: READ }], [B, { records: [], readAt: READ }]]), { previous: now }), []);
});
