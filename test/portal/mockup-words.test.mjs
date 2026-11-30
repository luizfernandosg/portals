// The mock-ups show real records of a real commons. Each of them says two things of itself: that a person reviewed it and that it was
// drafted with AI. A page says both or neither, gives no day for it, and draws no title that states an amount of money.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (f) => readFileSync(new URL(`../../explorations/${f}`, import.meta.url), 'utf8');
const WORDS = 'its record says reviewed and drafted with AI';
const FILES = { 'window-mockup/index.html': 6, 'portal-mockup/index.html': 2, 'portal-mockup/render.tsx': 2 };
/** As org-os's walls ask it of a title (server/portal/v2/titles.ts). */
const SUM = '\\d[\\d.,]*\\s?(?:k|m|bn|thousand|million|billion)?\\s?', CODE = '(?:USD[CT]?|cUSD|cEUR|EUR|GBP|BRL|DAI)';
const AMOUNTS = [/[$€£¥₿]\s?\d/, new RegExp(`${SUM}(?:${CODE}|W?ETH|CELO|BTC|GTC|USDGLO|dollars?|euros?|pounds?|reais)\\b`, 'i'), new RegExp(`\\b${CODE}\\s?\\d`, 'i'), new RegExp(`${SUM}(?:BREAD|GLO|MATIC|POL|OP|ARB)\\b`)];
const statesAmount = (t) => AMOUNTS.some((a) => a.test(t));

for (const [file, times] of Object.entries(FILES)) test(`${file}: "reviewed" is said only with what else the record says`, () => {
  const page = read(file);
  assert.equal(page.split(WORDS).length - 1, times);
  assert.doesNotMatch(page.replaceAll(WORDS, ''), /review/i);
});

test('the window’s mock-up: every record drawn carries the words, and none a day', () => {
  const page = read('window-mockup/index.html');
  const rows = page.slice(page.indexOf('<h2>What the network knows')).split('\n').filter((l) => l.includes('<div class="row"><div><span class="kind">'));
  assert.equal(rows.length, 5);
  for (const r of rows) { assert.ok(r.includes(WORDS), r); assert.doesNotMatch(r.slice(r.indexOf('<div class="m">')), /\b20\d\d\b|\d{1,2} [A-Z][a-z]{2}\b/, r); }
});

test('no title drawn in a mock-up states an amount of money, and the check sees one', () => {
  for (const t of ['Grants of $100,000 across eight', 'A fund of 20k USDC', '3 million euros', 'EUR 500 each']) assert.ok(statesAmount(t), t);
  for (const t of ['Three objectives and four templates', '~22 Local Nodes across six continents in 2023', 'the 2021 crypto-carbon boom']) assert.ok(!statesAmount(t), t);
  const titles = [...read('window-mockup/index.html').matchAll(/<div class="t">([^<]*)</g), ...read('portal-mockup/index.html').matchAll(/<span class="portal-row-t">([^<]*)</g)].map((m) => m[1]);
  assert.ok(titles.length >= 12, String(titles.length));
  assert.deepEqual(titles.filter(statesAmount), []);
});

// ReFi DAO's 1,607 records are read from a test account: wherever the portal's mock-up names an organisation's own account, or ReFi
// DAO over them, it says so.
for (const [file, rows] of Object.entries({ 'portal-mockup/index.html': 5, 'portal-mockup/render.tsx': 1 })) test(`${file}: a test account is said where an own account was, and beside the 1,607`, () => {
  const page = read(file);
  assert.ok(page.includes('Read from each organisation’s account (ReFi DAO: a test account) · 23 Nov'), 'the map’s head');
  assert.ok(page.includes('from their own accounts (of ReFi DAO, a test account).'), 'the first words');
  assert.ok(page.includes('test account · 1,607') && !page.includes('network · 1,607 records'), 'the map’s node');
  assert.ok(page.includes('a knowledge commons of 1,607 records, read here from a test account; of each,'), 'the card');
  assert.ok(page.includes('They are ReFi DAO’s, read from a test account, in a vocabulary'), 'what they know');
  assert.equal(page.split('ReFi DAO, from a test account').length - 1, rows);
  assert.doesNotMatch(page.replaceAll('own accounts (of ReFi DAO, a test account)', ''), /own account|ReFi DAO(’s)? commons/i);
});
