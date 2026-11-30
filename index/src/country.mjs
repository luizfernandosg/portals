// A place is a country on a fixed list, or nothing. What a group publishes as its place is often a full address, sometimes a
// home, and a street can't be told from a town by its words. So nothing is cut out of it: either its last part is a country
// as the list spells it, or there is no place.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { INDEX_DIR } from './config.mjs';

const LIST = JSON.parse(readFileSync(path.join(INDEX_DIR, 'countries.json'), 'utf8'));
const NAMES = new Map(Object.entries(LIST.names));
const CODES = new Map(Object.entries(LIST.codes));
/** The only words a place may be. */
export const COUNTRIES = new Set(CODES.values());

const key = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** The country a published place ends in, in the list's own spelling, or null. */
export function countryOf(words) {
  if (typeof words !== 'string') return null;
  return NAMES.get(key(words.split(',').pop())) ?? null;
}
/** The country of a two-letter code, or null. */
export const countryOfCode = (code) => (typeof code === 'string' ? CODES.get(code) ?? null : null);

const PLUS_CODE = /(?<![\p{L}\p{N}])[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,3}(?![\p{L}\p{N}])/iu;
const POSTCODE = /\b[A-Z]{2} \d{5}(-\d{4})?\b|\b\d{5}-\d{3}\b|\b\d{4}-\d{3}\b|〒|\b\d{3}-\d{4}\b|\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b|\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b/;
const STREET = /(?<!\p{L})(street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|drive|dr\.?|crescent|highway|hwy\.?|rua|avenida|av\.?|rodovia|br|calle|carrera|cra\.?|cl\.?|rue|via|jalan|jl\.?|rt\.?|travessa|estrada|apt\.?|suite|unit|plot|p\.? ?o\.? box)(?!\p{L})|(straße|strasse|str\.)/iu;
/** Whether words are shaped like an address: a plus-code, a postcode, or a street word beside a number. Catches shapes, not
 *  every address; it guards names. A place is never judged by it: a place is on the list or it is nothing. */
export const looksLikeAddress = (s) => PLUS_CODE.test(s) || POSTCODE.test(s) || (/\p{N}/u.test(s) && STREET.test(s));
