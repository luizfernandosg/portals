// Every record has a short form beside its words, and every file says which of its fields are the group's own words
// (index/docs/READS.md §4b). Nothing is scrubbed of names: a public page shows a group's update by its short form only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { snapshotFiles } from '../../index/src/snapshot.mjs';

const did = (n) => `did:plc:${n.padEnd(24, 'a')}`;
const A = did('commons'), G = did('river');
const KB = 'xyz.regencoordination.kb';
const READ = '2026-11-28T21:00:00.000Z';
const NOW = new Date('2026-11-28T21:10:00.000Z');
const WORDS = 'Maria spoke with the group.';
const att = (k) => `at://${G}/org.hypercerts.context.attachment/${k}`;
const update = (k, over = {}) => ({ uri: att(k), did: G, date: '2026-11-27T10:00:00.000Z', title: `${WORDS} title`, text: `${WORDS} text`, on: [`at://${G}/org.hypercerts.collection/c1`, `at://${G}/org.hypercerts.claim.activity/x1`], ...over });
const certified = (updates = [update('u1')]) => ({ readAt: READ, scope: 'posting', groups: [{ did: G, name: 'River', about: `${WORDS} about`, types: ['nonprofit'], site: 'https://river.example/', place: { name: 'Brazil', lat: 1, lon: 2 } }], updates, left: {} });
function files(opts = {}, member = { name: 'Commons', did: A, pds: 'https://pds.example' }) {
  const db = openDb();
  replaceAll(db, { members: [member], records: [{ uri: `at://${A}/${KB}.resource/r1`, did: A, collection: `${KB}.resource`, rkey: 'r1', cid: 'c', value: { title: `${WORDS} note`, summary: `${WORDS} summary`, domain: 'd', body: WORDS } }], indexedAt: READ, meta: { rebuilt_at: READ, patterns: '[]' } });
  return snapshotFiles(db, { now: NOW, certified: certified(), shelves: [{ name: 's', libraries: [{ did: A, domains: ['d'] }] }], ...opts });
}
const PDS = `https://pds.example/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(A)}&collection=${KB}.resource&rkey=r1`;

test('a Certified update: the short form, and its words apart', () => {
  const f = files().get('certified/updates.json');
  assert.deepEqual(f.updates, [{
    uri: att('u1'), did: G, on: certified().updates[0].on,
    short: { date: '2026-11-27T10:00:00.000Z', dateKind: 'created', group: 'River', link: `https://certified.app/${G}/activity/x1` },
    asPublished: { title: `${WORDS} title`, text: `${WORDS} text` },
  }]);
});

test('an update’s link: the activity it is on, else the group’s own page', () => {
  const link = (on) => files({ certified: certified([update('u', { on })]) }).get('certified/updates.json').updates[0].short.link;
  assert.equal(link([]), `https://certified.app/${G}`);
  assert.equal(link([`at://${G}/org.hypercerts.collection/c1`]), `https://certified.app/${G}`);
  assert.equal(link([`at://${G}/org.hypercerts.claim.activity/a b?c#d`]), `https://certified.app/${G}/activity/a%20b%3Fc%23d`);
});

test('an update with no title or no date says so, with nothing put in its place', () => {
  const { short, asPublished } = files({ certified: certified([update('u', { title: null, date: null })]) }).get('certified/updates.json').updates[0];
  assert.deepEqual([asPublished.title, short.date, short.dateKind], [null, null, null]);
});

test('a group: its facts, the short form, and what it says about itself apart', () => {
  assert.deepEqual(files().get('certified/groups.json').groups, [{
    did: G, name: 'River', types: ['nonprofit'], site: 'https://river.example/', place: { name: 'Brazil', lat: 1, lon: 2 }, sameName: [],
    short: { date: null, dateKind: null, group: 'River', link: `https://certified.app/${G}` },
    asPublished: { about: `${WORDS} about` },
  }]);
});

test('a record from an account: short beside its value, which stays as published', () => {
  const r = files().get(`records/${KB}.resource.json`).records[0];
  assert.deepEqual(r.short, { date: READ, dateKind: 'firstSeen', group: 'Commons', link: PDS });
  assert.equal(r.value.summary, `${WORDS} summary`);
});

test('a record of an account whose host is not known, or not https, has no link rather than a made-up one', () => {
  for (const pds of [null, 'http://pds.example', 'javascript:1']) {
    assert.equal(files({}, { name: 'Commons', did: A, pds }).get(`records/${KB}.resource.json`).records[0].short.link, null, String(pds));
  }
});

test('lately, search and shelves: the same short form; title and summary only under asPublished', () => {
  const f = files();
  for (const r of [f.get('lately.json').records[0], f.get('search.json').rows[0], f.get('shelves/s.json').libraries[0].records[0]]) {
    assert.deepEqual(r.short, { date: READ, dateKind: 'firstSeen', group: 'Commons', link: PDS });
    assert.deepEqual(r.asPublished, { title: `${WORDS} note`, summary: `${WORDS} summary` });
    assert.equal('summary' in r || 'title' in r, false);
  }
});

/** Every field path in a file whose words came from a group: worked out from the content, not from the list. */
function pathsHolding(v, at = '') {
  if (typeof v === 'string') return v.includes(WORDS) ? [at] : [];
  if (Array.isArray(v)) return v.flatMap((x) => pathsHolding(x, `${at}[]`));
  return v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => pathsHolding(x, at ? `${at}.${k}` : k)) : [];
}

test('every file that holds a group’s words lists every field that does', () => {
  let checked = 0;
  for (const [name, f] of files()) {
    const found = [...new Set(pathsHolding(f))];
    for (const p of found) assert.ok(f.asPublished?.some((a) => p === a || p.startsWith(`${a}.`) || p.startsWith(`${a}[`)), `${name}: ${p} is not marked`);
    checked += found.length;
  }
  assert.ok(checked > 10, String(checked));
});

test('a page that takes what is not marked is left with the group, the date and the link, and not one of their words', () => {
  for (const [name, f] of files()) {
    const bare = structuredClone(f);
    for (const p of f.asPublished ?? []) {
      const drop = (v, [k, ...rest]) => {
        if (k === undefined || v === null || typeof v !== 'object') return;
        const list = k.endsWith('[]'), key = list ? k.slice(0, -2) : k;
        if (rest.length === 0) { delete v[key]; return; }
        for (const x of list ? v[key] ?? [] : [v[key]]) drop(x, rest);
      };
      drop(bare, p.split('.'));
    }
    assert.doesNotMatch(JSON.stringify(bare), /Maria/, name);
  }
  const u = files().get('certified/updates.json').updates[0].short;
  assert.ok(u.group && u.date && u.link);
});

test('short is group, date, dateKind and link, and never a word of theirs, but for a library note’s title where it may show (note-title.test.mjs)', () => {
  let n = 0;
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    if (v.short) { n++; const { title, ...rest } = v.short; assert.deepEqual(Object.keys(rest).sort(), ['date', 'dateKind', 'group', 'link']); assert.equal(title ?? null, null); assert.doesNotMatch(JSON.stringify(v.short), /Maria/); }
    Object.values(v).forEach(walk);
  };
  const lib = { readAt: READ, libraries: [{ name: 'l', title: 'L', home: 'https://l.example', did: null, status: 'read', notes: [{ id: 'i', short: { date: null, dateKind: null, group: 'L', link: 'https://l.example/api/resource/i.json' }, asPublished: { title: WORDS, summary: WORDS }, publicUse: 'ok-with-caveat', maturity: 'draft', aiAssisted: false, review: 'unreviewed', atUri: null }] }] };
  for (const [name, f] of files({ libraries: lib })) {
    walk(f);
    assert.ok((f.asPublished ?? []).every((p) => !p.includes('short')), name);
  }
  assert.equal(n, 7);
});

test('what a reader is told says collection, not shelf; AT Protocol’s own is a record type', () => {
  for (const [name, f] of files()) assert.doesNotMatch(`${f.note}`, /shel(f|ves)|collection/i, name);
  assert.throws(() => files({ shelves: [{ name: '../x', libraries: [] }] }), /^Error: a collection’s name/);
  assert.throws(() => files({ shelves: [{ name: 'x', libraries: [{ did: did('other'), domains: [] }] }] }), /^Error: collection x:/);
});
