// What the portal page says of a note in the latest records: what its record says, the words decided on 29 Nov 2026, as org-os's walls
// and the index's reading have them. And no title that states an amount of money.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { portalModel } from '../../portal/src/model.mjs';
import { DIDS, index } from './fixtures.mjs';

const BOTH = 'its record says reviewed and drafted with AI';
const note = (record, rkey = 'n1') => ({ uri: `at://${DIDS.VALLEY}/xyz.regencoordination.kb.signal/${rkey}`, did: DIDS.VALLEY, collection: 'xyz.regencoordination.kb.signal', rkey, record: { title: 'A note', public_use: 'ok-with-caveat', ...record } });
const model = (records, over = {}) => portalModel({ ...index(records), ...over }, { latest: 5 });
const rows = (records, over) => model(records, over).orgs.find((o) => o.id === 'valley-commons').latest;
const one = (record, over) => rows([note(record)], over)[0];
const REVIEWS = ['reviewed', 'field-informed', 'pattern-generating'];

test('a note that is reviewed and drafted with AI says both, and its review’s day is not drawn', () => {
  for (const maturity of REVIEWS) for (const last_reviewed of ['2026-09-20', '2026-11-26']) {
    const r = one({ maturity, ai_assisted: true, last_reviewed });
    assert.deepEqual([r.mark, r.day], [BOTH, null], `${maturity} ${last_reviewed}`);
  }
});

test('drafted with AI and no real day that has come, or no review: unreviewed', () => {
  for (const last_reviewed of [undefined, null, '', '2026-11-31', '2026-11-27', '2027-01-01', '2026-09-20T10:00:00Z', '+012026-11', ['2026-09-20'], 20260920]) for (const maturity of REVIEWS) {
    const r = one({ maturity, ai_assisted: true, last_reviewed }); assert.deepEqual([r.mark, r.day], ['unreviewed', null], JSON.stringify(last_reviewed));
  }
  for (const maturity of ['draft', 'raw', 'source-linked', 'structured', undefined, ['reviewed']]) { const r = one({ maturity, ai_assisted: true, last_reviewed: '2026-09-20' }); assert.deepEqual([r.mark, r.day], ['unreviewed', null], String(maturity)); }
  assert.equal(one({ maturity: 'reviewed', ai_assisted: true, last_reviewed: '2026-09-20' }, { rebuiltAt: null }).mark, 'unreviewed', 'no date of the reading');
});

test('marked unreviewed by its library, with the AI mark or without: unreviewed, and no day', () => {
  for (const ai_assisted of [true, false, undefined]) { const r = one({ maturity: 'reviewed', public_use: 'source-linked-unreviewed', ai_assisted, last_reviewed: '2026-09-20' }); assert.deepEqual([r.mark, r.day], ['unreviewed', null]); }
});

test('without the mark nothing changes: no words, and the day it gives itself', () => {
  for (const ai_assisted of [false, undefined, 'true', 1]) { const r = one({ maturity: 'reviewed', ai_assisted, last_reviewed: '2026-09-20' }); assert.deepEqual([r.mark, r.day], [null, '20 Sep 2026']); }
});

test('a day the record was made is not its review’s, and stays', () => {
  const r = one({ maturity: 'reviewed', ai_assisted: true, last_reviewed: '2026-09-20', createdAt: '2026-09-01T10:00:00.000Z' });
  assert.deepEqual([r.mark, r.day], [BOTH, '1 Sep 2026']);
});

// The same titles as org-os's walls (tests/portal/v2.amounts.test.ts, "what an amount is").
const AMOUNTS = ['A grant of $5,000 was paid', 'It raised 18 ETH', 'A pool of €2.5m', '12,000 USDC went out', 'R$ 300 each', 'About 40k dollars', 'It cost 5000 DAI', 'They asked for £80', '25 thousand euros', 'USD 4000 a year', '300 BREAD in all', 'It raised 2.5m cUSD', 'EUR 40 a head', '1 million dollars'];
const PLAIN = ['Live since 2026-06-16', 'The first 90 days', 'GG21 and what followed', 'A method in 3 steps', 'Ethereum mainnet', 'Celo 2.0 and what it changes', '15 op-eds on soil', '12 bread ovens', '250k tonnes of carbon', '100M hectares restored'];
test('a title that states an amount is not drawn, the next one is, and how many is said', () => {
  const day = (i) => new Date(Date.UTC(2026, 9, 30 - i)).toISOString().slice(0, 10);
  const all = [...AMOUNTS, ...PLAIN];
  const m = portalModel({ ...index(all.map((title, i) => note({ title, maturity: 'reviewed', createdAt: day(i) }, `n${i}`))) }, { latest: 50 });
  assert.deepEqual(m.orgs.find((o) => o.id === 'valley-commons').latest.map((r) => r.title), PLAIN);
  assert.equal(m.amounts, AMOUNTS.length);
  assert.equal(m.totals.records, all.length, 'they are still counted as records');
  const five = portalModel({ ...index(all.map((title, i) => note({ title, createdAt: day(i) }, `n${i}`))) }, { latest: 5 });
  assert.deepEqual(five.orgs.find((o) => o.id === 'valley-commons').latest.map((r) => r.title), PLAIN.slice(0, 5));
});
