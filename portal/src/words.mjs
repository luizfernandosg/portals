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

/** Whether a title states an amount of money, where it can tell. A title is another group's words. Some tokens are also words ("12 bread ovens") or names with a version ("Celo 2.0"), and some codes are
 *  ("TOP 10", "COP28"): those count in capitals, or after, or before a sum by its size. Not told: a sum in words ("half a million",
 *  "40 bucks"), a token that is in no list here. A title longer than any is not read, and is kept out: nobody can tell what it states. */
const LONGEST = 300
// A number that stands by itself (not ERC20's, not ERC-20's), as people write one: 12,000 · 12 000 · 2.5m · 1M+ · ~300,000 (~10%).
const MANY = '(?:[kKmMbB]|[mMbB][nN]|[mM][iI][lL]|[tT][hH][oO][uU][sS][aA][nN][dD]|[mMbB][iI][lL][lL][iI][oO][nN]|[lL][aA][kK][hH]|[cC][rR][oO][rR][eE])'
const SUM = `(?<![A-Za-z\\d]|[A-Za-z]-|\\d[.,])\\d[\\d.,\\u00a0\\u202f ]*${MANY}?\\s?\\+?\\s?(?:\\(~?\\d+\\s?%\\)\\s?)?`
/** A number large enough to be a sum where the words about it say so. */
const BIG = `~?(?:\\d{1,3}(?:[.,'’ ]\\d{3})+|\\d{5,}|\\d+(?:[.,]\\d+)?\\s?${MANY}\\b)`
const CODE = '(?:USD[CT]?|cUSD|cEUR|EUR|GBP|BRL|DAI)', OF = '(?:grant|round|pool|budget|prize|donation|bounty|loan)'
/** ISO 4217, apart from the codes above; and, apart from these, the ones that are also a word or a name people write before a number. */
const ISO = 'AED|AFN|AOA|ARS|AUD|AWG|AZN|BBD|BDT|BGN|BHD|BIF|BMD|BND|BSD|BTN|BWP|BYN|BZD|CAD|CDF|CHF|CLP|CNY|CRC|CUC|CVE|CZK|DJF|DKK|DOP|DZD|EGP|ERN|ETB|FJD|FKP|GHS|GIP|GMD|GNF|GTQ|GYD|HKD|HNL|HRK|HTG|HUF|IDR|ILS|INR|IQD|IRR|ISK|JMD|JOD|JPY|KES|KGS|KHR|KMF|KPW|KRW|KWD|KYD|KZT|LBP|LKR|LRD|LSL|LYD|MDL|MGA|MKD|MMK|MNT|MRU|MUR|MVR|MWK|MXN|MYR|MZN|NAD|NGN|NOK|NPR|NZD|OMR|PAB|PGK|PHP|PKR|PLN|PYG|QAR|RSD|RUB|RWF|SBD|SCR|SDG|SEK|SGD|SHP|SLE|SLL|SRD|SSP|STN|SVC|SYP|SZL|THB|TJS|TMT|TND|TTD|TWD|TZS|UAH|UGX|UYU|UZS|VED|VES|VND|VUV|WST|XAF|XCD|XCG|XDR|XOF|XPF|XSU|YER|ZAR|ZMW|ZWG|ZWL'
const WORDS = 'ALL|AMD|ANG|BAM|BOB|COP|CUP|GEL|LAK|MAD|MOP|NIO|PEN|RON|SAR|SOS|TOP|TRY'
const AMOUNTS = [
  // a sign of any currency, before or after ($EARTH and 2022 $REGEN are tokens' names)
  /\p{Sc}\s?\.?\d/u, new RegExp(`${SUM}\\p{Sc}(?![A-Za-z])`, 'u'), new RegExp(`\\b${CODE}\\s?\\d`, 'i'),
  new RegExp(`(?<![A-Za-z\\d$])(?:${ISO})\\s?\\d`), new RegExp(`(?<![A-Za-z\\d$])(?:${WORDS})\\s?${BIG}`), new RegExp(`${SUM}(?:${ISO}|${WORDS})\\b`),
  new RegExp(`${SUM}(?:${CODE}|c(?:REAL|KES)|(?:w|s)?x?DAI|(?:w|st|r)?ETH|CELO|BTC|GTC|USDGLO|MCO2|BCT|NCT|KLIMA|(?:[A-Z][a-z]+ |US )?dollars?|euros?|pounds?|reais|pesos|rupees|tokens?)\\b`, 'i'),
  new RegExp(`${SUM}(?:BREAD|GLO|MATIC|POL|OP|ARB)\\b`), /\b(?:thousand|million|billion)[- ]dollar/i,
  new RegExp(`${BIG}\\s?\\+?\\s?(?:\\(~?\\d+\\s?%\\)\\s?)?(?:in|of) (?:the|its|their|a|[\\w.-]+['’]s?) treasury`, 'i'), new RegExp(`\\btreasury of ${BIG}`, 'i'),
  new RegExp(`\\braise[sd]? (?:about |over |nearly |some )?${BIG}`, 'i'), new RegExp(`\\b${OF}s? of (?:about |over |nearly |some )?${BIG}`, 'i'), new RegExp(`${BIG}\\s?\\+? (?:\\w+ )?${OF}\\b`, 'i'),
]
export const statesAmount = (title) => {
  if (typeof title !== 'string') return false
  // asked before anything is read: no pattern may cost more than a title's length allows (a full-width digit is a digit)
  if (title.length > LONGEST) return true
  const plain = title.normalize('NFKC')
  if (plain.length > 2 * LONGEST) return true
  return AMOUNTS.some(a => a.test(title) || (plain !== title && a.test(plain)))
}

/** What the build says of the titles it left out; nothing where there is none. */
export const leftOutWords = (n) => (n ? `; ${n} ${n === 1 ? 'title left out: it states' : 'titles left out: each states'} an amount, or is too long to be read for one` : '');

/** Whose records these are, as a line says it: an organisation read from a test account is not read from its own. */
export const fromWhom = (name, isTest) => (isTest ? `${name}, from a test account` : name);
const aTest = (names) => (names.length === 1 ? 'a test account' : 'test accounts');
/** Where the page says whose accounts it reads: each with the names of those read from a test account. */
export const headOf = (names) => (names.length ? `Read from each organisation’s account (${names.join(', ')}: ${aTest(names)})` : 'Read from each organisation’s own account');
export const firstWords = (names) => (names.length ? `from their own accounts (of ${names.join(', ')}, ${aTest(names)}).` : 'from their own accounts.');
export const testsWords = (names) => (names.length ? ` Those of ${names.join(', ')} come from ${aTest(names)}.` : '');
