// Open Social, read and not adopted (docs/DESIGN.md Q30). Its community hierarchy is a link written through one server:
// only an approved side is kept, never who asked; a pair approved on both sides reads as mutual. Its profile is kept by
// a few fields. Its records about persons are refused like any other. Every DID here is invented; no network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { collectMember } from '../../index/src/backfill.mjs';
import { openDb, replaceAll, upsertRecord } from '../../index/src/db.mjs';
import { applyEvent } from '../../index/src/follow.mjs';
import { HIERARCHY, OS_PROFILE, asRead, hierarchyPairs } from '../../index/src/open-social.mjs';
import { PERSON_COLLECTIONS, snapshotFiles } from '../../index/src/snapshot.mjs';
import { makeFetch } from './helpers.mjs';

const P = 'did:plc:parentpppppppppppppppppp';
const C = 'did:plc:childccccccccccccccccccc';
const Q = 'did:plc:otherqqqqqqqqqqqqqqqqqqq';
const ADMIN = 'did:plc:anadminaaaaaaaaaaaaaaaaa';
const AT = '2026-07-02T10:00:00.000Z';
const READ = '2026-12-03T06:00:00.000Z';

const side = (role, counterpartyDid, status = 'approved', extra = {}) =>
  ({ $type: HIERARCHY, role, counterpartyDid, status, requestedBy: ADMIN, createdAt: AT, ...extra });
const rec = (did, collection, rkey, value) => ({ uri: `at://${did}/${collection}/${rkey}`, did, collection, rkey, cid: `cid-${rkey}`, value });

test('an approved side is kept with its role, counterpart, status and date only: never who asked', () => {
  assert.deepEqual(asRead(HIERARCHY, side('parent', C, 'approved', { note: 'x' })),
    { $type: HIERARCHY, role: 'parent', counterpartyDid: C, status: 'approved', createdAt: AT });
});

test('a pending side, an unknown role, a counterpart that is no DID, or a missing value is not kept', () => {
  assert.equal(asRead(HIERARCHY, side('parent', C, 'pending')), null);
  assert.equal(asRead(HIERARCHY, side('sibling', C)), null);
  assert.equal(asRead(HIERARCHY, side('child', 'not a did')), null);
  assert.equal(asRead(HIERARCHY, null), null);
});

test('a community profile is kept by its name, description, joining type and date; guidelines, links and images stay out', () => {
  const v = { $type: OS_PROFILE, displayName: 'Hikers', description: 'We walk', type: 'open', guidelines: 'Be kind', links: [{ name: 'site', url: 'https://x.example' }], labelers: [ADMIN], avatar: { $type: 'blob' }, createdAt: AT };
  assert.deepEqual(asRead(OS_PROFILE, v), { $type: OS_PROFILE, displayName: 'Hikers', description: 'We walk', type: 'open', createdAt: AT });
});

test('other collections pass as they are', () => {
  const v = { $type: 'org.orgosnetwork.link', subject: C, relation: 'memberOf' };
  assert.equal(asRead('org.orgosnetwork.link', v), v);
});

test('a pair approved on both sides is one mutual link; one side, a self-reference, two parents or two children is none', () => {
  const kept = (pairs) => pairs.map(([did, v]) => ({ did, collection: HIERARCHY, value: v }));
  assert.deepEqual(hierarchyPairs(kept([[P, asRead(HIERARCHY, side('parent', C))], [C, asRead(HIERARCHY, side('child', P))]])),
    [{ parent: P, child: C, since: AT }]);
  assert.deepEqual(hierarchyPairs(kept([[P, asRead(HIERARCHY, side('parent', C))]])), []);
  assert.deepEqual(hierarchyPairs(kept([[P, asRead(HIERARCHY, side('parent', P))], [P, asRead(HIERARCHY, side('child', P))]])), []);
  assert.deepEqual(hierarchyPairs(kept([[P, asRead(HIERARCHY, side('parent', C))], [C, asRead(HIERARCHY, side('parent', P))]])), []);
  assert.deepEqual(hierarchyPairs(kept([[P, asRead(HIERARCHY, side('child', C))], [C, asRead(HIERARCHY, side('child', P))]])), []);
  assert.deepEqual(hierarchyPairs([{ did: P, collection: 'org.orgosnetwork.link', value: { subject: C } }]), []);
});

test('the index follows the two Open Social collections, and none about persons', () => {
  const { collections } = JSON.parse(readFileSync(new URL('../../index/config.json', import.meta.url), 'utf8'));
  assert.deepEqual(collections.opensocial, [HIERARCHY, OS_PROFILE]);
  for (const c of ['community.opensocial.membership', 'community.opensocial.membershipProof', 'community.opensocial.admins']) {
    assert.ok(PERSON_COLLECTIONS.some((p) => c.startsWith(p)), c);
    assert.ok(!Object.values(collections).flat().includes(c), c);
  }
});

test('a rebuild keeps an approved side without who asked, and nothing of a pending one', async () => {
  const net = {
    didDocs: { [`https://plc.example/${P}`]: { id: P, service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://pds.example' }] } },
    repos: { [P]: { pds: 'https://pds.example', records: [
      { uri: `at://${P}/${HIERARCHY}/one`, cid: 'c1', value: side('parent', C) },
      { uri: `at://${P}/${HIERARCHY}/two`, cid: 'c2', value: side('parent', Q, 'pending') },
    ] } },
  };
  const { fetchImpl } = makeFetch(net);
  const { records } = await collectMember({ name: 'P', did: P }, { fetchImpl, patterns: [HIERARCHY], plcBase: 'https://plc.example', userAgent: 'test' });
  assert.deepEqual(records.map((r) => r.rkey), ['one']);
  assert.equal(records[0].value.requestedBy, undefined);
});

test('following: an approved side is stored without who asked; a side that turns pending leaves', () => {
  const db = openDb();
  replaceAll(db, { members: [{ name: 'P', did: P }], records: [], indexedAt: READ });
  const opts = { memberDids: new Set([P]), patterns: [HIERARCHY] };
  const event = (status) => ({ did: P, kind: 'commit', commit: { operation: 'create', collection: HIERARCHY, rkey: 'one', cid: 'c1', record: side('parent', C, status) } });
  applyEvent(db, event('approved'), opts);
  const stored = () => db.prepare('SELECT record_json FROM records').all().map((r) => JSON.parse(r.record_json));
  assert.equal(stored().length, 1);
  assert.equal(stored()[0].requestedBy, undefined);
  applyEvent(db, { ...event('pending'), commit: { ...event('pending').commit, operation: 'update' } }, opts);
  assert.deepEqual(stored(), []);
});

function reading(records, members = [{ name: 'P', did: P, pds: 'https://pds.example' }, { name: 'C', did: C, pds: 'https://pds.example' }, { name: 'Q', did: Q, pds: 'https://pds.example' }]) {
  const db = openDb();
  replaceAll(db, { members, records: [], indexedAt: READ, meta: { rebuilt_at: READ, patterns: JSON.stringify([HIERARCHY, OS_PROFILE]) } });
  // Rows as an older index might hold them, written straight to the table: the snapshot keeps its own floor.
  for (const r of records) upsertRecord(db, r, READ);
  return db;
}

test('the snapshot writes the mutual pairs, said to be written by one server, and no record with who asked or a pending side', () => {
  const db = reading([
    rec(P, HIERARCHY, 'one', side('parent', C)),
    rec(C, HIERARCHY, 'two', side('child', P)),
    rec(P, HIERARCHY, 'three', side('parent', Q, 'pending')),
    rec(Q, HIERARCHY, 'four', side('child', P)),
  ]);
  const out = snapshotFiles(db, { now: new Date(READ) });
  const links = out.get('links/open-social.json');
  assert.deepEqual(links.pairs, [{ parent: P, child: C, since: AT }]);
  assert.match(links.note, /one server/);
  const recs = out.get(`records/${HIERARCHY}.json`).records;
  assert.deepEqual(recs.map((r) => r.uri.split('/').pop()).sort(), ['four', 'one', 'two']);
  assert.ok(recs.every((r) => r.value.requestedBy === undefined && r.value.status === 'approved'));
  assert.ok(!JSON.stringify([...out.values()]).includes(ADMIN));
  assert.ok(!(out.get('lately.json').records ?? []).some((r) => r.uri.includes(HIERARCHY)));
});

test('a side pointing at an organisation left off goes with it, and so does the pair', () => {
  const db = reading([rec(P, HIERARCHY, 'one', side('parent', C)), rec(C, HIERARCHY, 'two', side('child', P))]);
  const out = snapshotFiles(db, { now: new Date(READ), leaveOut: [C] });
  assert.deepEqual(out.get('links/open-social.json').pairs, []);
  assert.equal(out.get(`records/${HIERARCHY}.json`), undefined);
});

test('a reading that holds Open Social records about persons is refused', () => {
  const db = reading([rec(P, 'community.opensocial.membershipProof', 'm1', { memberDid: ADMIN, confirmedAt: AT })]);
  assert.throws(() => snapshotFiles(db, { now: new Date(READ) }), /person/);
});
