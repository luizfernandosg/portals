// What a page may say of a note: the words of its review, and whether its title states an amount. Pure: no I/O, no clock.
// Decided 29 Nov 2026; the same rule and patterns as org-os's walls (server/portal/v2).

/** Of a note that is reviewed and drafted with AI. Neither is taken away, and neither is said alone. */
export const SAYS_BOTH = 'its record says reviewed and drafted with AI';
const REVIEWS = ['reviewed', 'field-informed', 'pattern-generating'];

/** A real day, written YYYY-MM-DD, and not after the day of the reading. */
const isDay = (d, readAt) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d && d <= (readAt ?? '').slice(0, 10);

/** The words beside a note, or null where nothing is to be said: one that is not drafted with AI and not marked by its library. */
export function markOf(record, readAt) {
  if (record?.public_use === 'source-linked-unreviewed') return 'unreviewed';
  if (record?.ai_assisted !== true) return null;
  return REVIEWS.includes(record.maturity) && isDay(record.last_reviewed, readAt) ? SAYS_BOTH : 'unreviewed';
}

/** Some tokens are also words ("12 bread ovens") or names with a version ("Celo 2.0"): those count in capitals, or after. */
const SUM = '\\d[\\d.,]*\\s?(?:k|m|bn|thousand|million|billion)?\\s?', CODE = '(?:USD[CT]?|cUSD|cEUR|EUR|GBP|BRL|DAI)';
const AMOUNTS = [
  /[$€£¥₿]\s?\d/, new RegExp(`${SUM}(?:${CODE}|W?ETH|CELO|BTC|GTC|USDGLO|dollars?|euros?|pounds?|reais)\\b`, 'i'), new RegExp(`\\b${CODE}\\s?\\d`, 'i'),
  new RegExp(`${SUM}(?:BREAD|GLO|MATIC|POL|OP|ARB)\\b`),
];
/** Whether a title states an amount of money. */
export const statesAmount = (title) => typeof title === 'string' && AMOUNTS.some((a) => a.test(title));

/** Whose records these are, as a line says it: an organisation read from a test account is not read from its own. */
export const fromWhom = (name, isTest) => (isTest ? `${name}, from a test account` : name);
const aTest = (names) => (names.length === 1 ? 'a test account' : 'test accounts');
/** Where the page says whose accounts it reads: each with the names of those read from a test account. */
export const headOf = (names) => (names.length ? `Read from each organisation’s account (${names.join(', ')}: ${aTest(names)})` : 'Read from each organisation’s own account');
export const firstWords = (names) => (names.length ? `from their own accounts (of ${names.join(', ')}, ${aTest(names)}).` : 'from their own accounts.');
export const testsWords = (names) => (names.length ? ` Those of ${names.join(', ')} come from ${aTest(names)}.` : '');
