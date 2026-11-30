import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDb, replaceAll, upsertRecord } from '../../index/src/db.mjs';
import { PERSON_COLLECTIONS, snapshotFiles, tidTime } from '../../index/src/snapshot.mjs';

// A small reading: a commons, an organisation under its own authority, a group with no account, an organisation whose
// profile says "connecting: nobody", and one the keeper was asked to leave out.
const A = 'did:plc:commonsaaaaaaaaaaaaaaaaaa';
const B = 'did:plc:orgbbbbbbbbbbbbbbbbbbbbbb';
const D = 'did:plc:nobodyddddddddddddddddddd';
const E = 'did:plc:leftouteeeeeeeeeeeeeeeeee';
const STRANGER = 'did:plc:strangerxxxxxxxxxxxxxxxxx';
const KB = 'xyz.regencoordination.kb';
const NOW = new Date('2026-11-28T06:00:00.000Z');
/** When the rebuild read the accounts: the snapshot's readAt, and firstSeen for a record new to the index. */
const READ = '2026-11-28T05:58:00.000Z';

const B32 = '234567abcdefghijklmnopqrstuvwxyz';
/** A TID for a time, as atproto writes them: 53 bits of microseconds, 10 bits of clock id, base32-sortable. */
function tidFor(date, clock = 0n) {
  let v = (BigInt(date.getTime()) * 1000n << 10n) | clock;
  let s = '';
  for (let i = 0; i < 13; i++) { s = B32[Number(v & 31n)] + s; v >>= 5n; }
  return s;
}
const TID = tidFor(new Date('2026-11-25T12:00:00.000Z'));

const rec = (did, collection, rkey, value, cid = `cid-${rkey}`) => ({ uri: `at://${did}/${collection}/${rkey}`, did, collection, rkey, cid, value: { $type: collection, ...value } });

const RECORDS = [
  rec(A, `${KB}.claimEvidence`, 'uuid-1', {
    title: 'Recurring funding beats one-off grants',
    summary: 'x'.repeat(400),
    domain: 'funding-public-goods',
    provenance: { origin: 'https://blog.example/funding' },
    related_resources: [`at://${B}/org.orgb.kb.encyclopediaEntry/enc-1`, `at://${STRANGER}/${KB}.resource/s-1`, `at://${A}/${KB}.resource/uuid-2`],
  }),
  rec(A, `${KB}.resource`, 'uuid-2', { title: 'A carbon registry', domain: 'carbon-markets' }),
  rec(A, `${KB}.signal`, TID, { title: 'A signal with a time-based key', domain: 'climate-finance' }),
  rec(A, 'org.orgosnetwork.profile', 'self', { name: 'Commons A', createdAt: '2026-11-01T00:00:00.000Z' }),
  rec(B, 'org.orgb.kb.encyclopediaEntry', 'enc-1', { title: 'Matching funds', domain: 'funding-public-goods', createdAt: '2026-11-20T09:00:00.000Z', source_lineage: 'https://blog.example/funding' }),
  rec(B, 'app.certified.actor.organization', 'self', { displayName: 'Org B' }),
  rec(D, 'org.orgosnetwork.profile', 'self', { name: 'Org D', connecting: 'nobody', createdAt: '2026-11-01T00:00:00.000Z' }),
  rec(D, `${KB}.resource`, 'd-1', { title: 'Something of D', domain: 'funding-public-goods' }),
  rec(E, `${KB}.resource`, 'e-1', { title: 'Something of E', domain: 'funding-public-goods' }),
];
const MEMBERS = [
  { name: 'Commons A', did: A, handle: 'commons.example', source: 'listed 22 Nov', pds: 'https://pds.example' },
  { name: 'Org B', did: B, handle: null, source: 'Certified directory', pds: 'https://certified.example' },
  { name: 'Group C', did: null, handle: null, source: 'no account found', pds: null },
  { name: 'Org D', did: D, handle: null, source: 'listed', pds: 'https://pds.example' },
  { name: 'Org E', did: E, handle: null, source: 'listed', pds: 'https://pds.example' },
];
const PATTERNS = ['org.orgosnetwork.profile', 'org.orgosnetwork.link', `${KB}.*`, 'org.orgb.kb.*', 'app.certified.actor.organization'];

function reading({ records = RECORDS, members = MEMBERS } = {}) {
  const db = openDb();
  replaceAll(db, { members, records, indexedAt: READ, meta: { rebuilt_at: READ, patterns: JSON.stringify(PATTERNS) } });
  return db;
}
const files = (opts = {}) => snapshotFiles(reading(opts.reading), { now: NOW, leaveOut: [E], ...opts });
const SHELF = { name: 'funding', title: 'Funding & Public Goods', libraries: [{ did: A, domains: ['funding-public-goods', 'climate-finance'] }, { did: B, domains: ['funding-public-goods'] }, { did: D, domains: ['funding-public-goods'] }] };

test('one records file per collection, in the shape the window reads: { records: [{ uri, did, cid, firstSeen, value }] }', () => {
  const out = files();
  const ce = out.get(`records/${KB}.claimEvidence.json`);
  assert.equal(ce.collection, `${KB}.claimEvidence`);
  assert.equal(ce.readAt, READ);
  assert.deepEqual(ce.records.map(({ short, ...r }) => r), [{ uri: `at://${A}/${KB}.claimEvidence/uuid-1`, did: A, cid: 'cid-uuid-1', firstSeen: READ, value: RECORDS[0].value }]);
  assert.equal(ce.records[0].short.group, 'Commons A'); // the short form beside it (short.test.mjs)
  assert.match(ce.note, /copy/);
  const paths = [...out.keys()].filter((p) => p.startsWith('records/')).sort();
  assert.deepEqual(paths, [
    'records/app.certified.actor.organization.json',
    'records/org.orgb.kb.encyclopediaEntry.json',
    'records/org.orgosnetwork.profile.json',
    `records/${KB}.claimEvidence.json`,
    `records/${KB}.resource.json`,
    `records/${KB}.signal.json`,
  ]);
});

test('firstSeen is carried from the previous snapshot by uri; a record new to the index gets this reading time', () => {
  const uri1 = `at://${A}/${KB}.claimEvidence/uuid-1`;
  const previous = { readAt: '2026-11-27T06:00:00.000Z', lastWithdrawal: null, firstSeen: new Map([[uri1, '2026-11-20T06:00:00.000Z']]) };
  const out = files({ previous });
  assert.equal(out.get(`records/${KB}.claimEvidence.json`).records[0].firstSeen, '2026-11-20T06:00:00.000Z');
  assert.equal(out.get(`records/${KB}.resource.json`).records[0].firstSeen, READ);
});

test('a record the live follow brought in after the rebuild is first seen when it arrived, not at the rebuild', () => {
  const db = reading();
  upsertRecord(db, rec(A, `${KB}.resource`, 'followed-in', { title: 'Arrived later' }), '2026-11-28T05:59:30.000Z');
  const recs = snapshotFiles(db, { now: NOW, leaveOut: [E] }).get(`records/${KB}.resource.json`).records;
  assert.equal(recs.find((r) => r.uri.endsWith('followed-in')).firstSeen, '2026-11-28T05:59:30.000Z');
  assert.equal(recs.find((r) => r.uri.endsWith('uuid-2')).firstSeen, READ);
});

test('withdrawn, left out and "connecting: nobody" records are not in any file; the left-out organisation is not listed at all', () => {
  const out = files({ shelves: [SHELF] });
  const all = JSON.stringify([...out.values()]);
  for (const gone of ['Something of D', 'Something of E', E]) assert.ok(!all.includes(gone), `${gone} must not appear`);
  const accounts = out.get('snapshot.json').accounts;
  assert.deepEqual(accounts.map((a) => a.name), ['Commons A', 'Group C', 'Org B', 'Org D']);
  assert.deepEqual(accounts.find((a) => a.name === 'Org D'), { name: 'Org D', did: D, handle: null, pds: 'https://pds.example', source: 'listed', records: 0, connecting: 'nobody' });
  assert.equal(accounts.find((a) => a.name === 'Group C').did, null);
});

test('snapshot.json: the reading time (the rebuild\'s), when it was written, the followed collections, counts, the rebuild command; no withdrawal on a first reading', () => {
  const s = files().get('snapshot.json');
  assert.equal(s.readAt, READ);
  assert.equal(s.writtenAt, NOW.toISOString());
  assert.equal(s.rebuiltAt, undefined);
  assert.deepEqual(s.collections, PATTERNS);
  assert.equal(s.accounts.find((a) => a.name === 'Commons A').records, 4);
  assert.equal(s.firstReading, true);
  assert.equal(s.lastWithdrawal, null);
  assert.match(s.rebuild, /index:rebuild/);
  assert.match(s.note, /copy/);
});

test('a withdrawal since the previous reading sets lastWithdrawal to this reading, without saying what was withdrawn', () => {
  const gone = `at://${A}/${KB}.resource/deleted-since`;
  const previous = { readAt: '2026-11-27T06:00:00.000Z', lastWithdrawal: '2026-11-25T06:00:00.000Z', firstSeen: new Map([[gone, '2026-11-26T06:00:00.000Z']]) };
  const s = files({ previous }).get('snapshot.json');
  assert.equal(s.lastWithdrawal, READ);
  assert.equal(s.firstReading, false);
  assert.ok(!JSON.stringify(s).includes('deleted-since'));
  const quiet = files({ previous: { ...previous, firstSeen: new Map() } }).get('snapshot.json');
  assert.equal(quiet.lastWithdrawal, '2026-11-25T06:00:00.000Z');
});

test('a record the keeper left out since the previous reading counts as a withdrawal too', () => {
  const previous = { readAt: '2026-11-27T06:00:00.000Z', lastWithdrawal: null, firstSeen: new Map([[`at://${E}/${KB}.resource/e-1`, '2026-11-26T06:00:00.000Z']]) };
  assert.equal(files({ previous }).get('snapshot.json').lastWithdrawal, READ);
});

test('organisations only: a collection about persons is refused, not written', () => {
  assert.ok(PERSON_COLLECTIONS.some((p) => 'app.bsky.actor.profile'.startsWith(p)));
  const db = reading({ records: [...RECORDS, rec(A, 'app.bsky.actor.profile', 'self', { displayName: 'Someone' })] });
  assert.throws(() => snapshotFiles(db, { now: NOW }), /app\.bsky\.actor\.profile.*person/);
});

test('tidTime reads the time inside a TID record key, and null for anything else', () => {
  assert.equal(tidTime(TID), '2026-11-25T12:00:00.000Z');
  assert.equal(tidTime('uuid-1'), null);
  assert.equal(tidTime('self'), null);
});

test('lately: notes only, newest first, each with its date and which date it is; capped; says when it is a first reading', () => {
  const l = files({ lately: 3 }).get('lately.json');
  assert.equal(l.firstReading, true);
  assert.deepEqual(l.records.map((r) => [r.asPublished.title, r.date, r.dateKind]), [
    ['Recurring funding beats one-off grants', READ, 'firstSeen'],
    ['A carbon registry', READ, 'firstSeen'],
    ['A signal with a time-based key', '2026-11-25T12:00:00.000Z', 'key'],
  ]);
  assert.deepEqual(files({ lately: 10 }).get('lately.json').records.map((r) => r.dateKind), ['firstSeen', 'firstSeen', 'key', 'created']);
  assert.ok(l.records.every((r) => !r.uri.includes('org.orgosnetwork.profile') && !r.uri.includes('app.certified')));
  assert.deepEqual(Object.keys(l.records[0]).sort(), ['account', 'asPublished', 'collection', 'date', 'dateKind', 'did', 'short', 'uri']);
});

test('search: one row per record with title, summary and subject only; no names or pointers pulled out of the record', () => {
  const rows = files().get('search.json').rows;
  const row = rows.find((r) => r.uri.endsWith('uuid-1'));
  assert.deepEqual(Object.keys(row).sort(), ['account', 'asPublished', 'collection', 'did', 'short', 'subject', 'uri']);
  assert.equal(row.subject, 'funding-public-goods');
  assert.equal(row.asPublished.summary.length, 300);
  assert.ok(row.asPublished.summary.endsWith('…'));
  assert.ok(!JSON.stringify(rows).includes(STRANGER));
  assert.equal(rows.find((r) => r.uri.includes('app.certified')).asPublished.title, 'Org B');
});

test('shelves: the records on each shelf by library, and the same-source lines; no cites unless asked; "nobody" left off', () => {
  const shelf = files({ shelves: [SHELF] }).get('shelves/funding.json');
  assert.equal(shelf.title, 'Funding & Public Goods');
  assert.deepEqual(shelf.libraries.map((l) => [l.account, l.records.map((r) => r.asPublished.title)]), [
    ['Commons A', ['Recurring funding beats one-off grants', 'A signal with a time-based key']],
    ['Org B', ['Matching funds']],
  ]);
  assert.deepEqual(shelf.sameSource, [{ a: `at://${A}/${KB}.claimEvidence/uuid-1`, b: `at://${B}/org.orgb.kb.encyclopediaEntry/enc-1`, source: 'https://blog.example/funding' }]);
  assert.equal(shelf.cites, undefined);
});

test('cites, when asked: only between records on the shelf; a pointer to anyone else, or off the shelf, is dropped', () => {
  const shelf = files({ shelves: [SHELF], cites: true }).get('shelves/funding.json');
  assert.deepEqual(shelf.cites, [
    { from: `at://${A}/${KB}.claimEvidence/uuid-1`, to: `at://${B}/org.orgb.kb.encyclopediaEntry/enc-1`, field: 'related_resources' },
  ]);
});

test('a shelf naming a library the index does not read is refused', () => {
  assert.throws(() => files({ shelves: [{ name: 'x', title: 'X', libraries: [{ did: STRANGER, domains: ['a'] }] }] }), /not an account the index reads/);
  assert.throws(() => files({ shelves: [{ name: '../x', title: 'X', libraries: [] }] }), /collection’s name/);
});
