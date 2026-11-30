// Whether a fixture holds a part of something a group published. Used by fixtures-invented.test.mjs. It answers with where,
// never with what: the point is that the value is not repeated.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const key = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const PLUS = /[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,3}/giu;
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const whole = (s) => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(s)}(?![\\p{L}\\p{N}])`, 'u');
const tokens = (s) => s.split(/[^\p{L}\p{N}+]+/u).filter((t) => /\p{N}/u.test(t));
const parts = (s, isCountry) => s.split(/[,;\n]/).map((x) => x.trim()).filter((x) => x.length >= 4 && /\p{L}/u.test(x) && !isCountry(x));

/** How many plus-codes in a text are not plainly invented: one letter repeated, which is nowhere a group is. */
export const plusCodesNotInvented = (text) => (text.match(new RegExp(`(?<![\\p{L}\\p{N}])${PLUS.source}`, PLUS.flags)) ?? []).filter((c) => new Set(c.replace('+', '').toUpperCase()).size > 1).length;

/** What was published: its places' parts, number tokens and plus-codes, and the accounts' names. */
function parted(words, names, countries) {
  const known = new Set([...Object.keys(countries.names), ...Object.values(countries.codes)].map(key));
  const isCountry = (s) => known.has(key(s)) || ['georgia', 'jersey', 'new jersey'].includes(key(s));
  return {
    isCountry,
    parts: new Set(words.flatMap((w) => parts(w, isCountry).map(key))),
    tokens: new Set(words.flatMap((w) => tokens(w).map(key))),
    plus: new Set(words.flatMap((w) => (w.match(PLUS) ?? []).map(key))),
    names: new Set(names.map(key).filter((n) => n.length >= 5)),
  };
}
export function published(reading, countries, words = reading.groups.map((g) => g.placeWords).filter(Boolean)) {
  if (words.length === 0) throw new Error('no places as published: nothing to check against');
  return parted(words, reading.groups.map((g) => g.name), countries);
}
/** What a reading is checked for when it holds no words of places, as none does since 29 Nov 2026: the accounts' names. */
export const namesOnly = (reading, countries) => parted([], reading.groups.map((g) => g.name), countries);

/** An address fixture: no part of it, no number in it, however short, and no plus-code may be published. */
export function addressLeaks(list, pub) {
  return list.flatMap((s, i) => {
    const why = [];
    if (parts(s, pub.isCountry).some((x) => pub.parts.has(key(x)))) why.push('a part of a place');
    if (tokens(s).some((x) => pub.tokens.has(key(x)))) why.push('a number in a place');
    if ((s.match(PLUS) ?? []).some((x) => [...pub.plus].some((p) => p.includes(key(x)) || key(x).includes(p)))) why.push('a plus-code');
    if (pub.names.has(key(s))) why.push('an account’s name');
    return why.map((w) => `#${i}: ${w}`);
  });
}

/** Any other file: no published part, plus-code, name, or number token of five characters or more may be in it. */
export function textLeaks(text, pub) {
  const t = key(text);
  const why = [];
  if ([...pub.parts].some((x) => whole(x).test(t))) why.push('a part of a place');
  if ([...pub.tokens].some((x) => x.length >= 5 && whole(x).test(t))) why.push('a number in a place');
  if ([...pub.plus].some((x) => t.includes(x))) why.push('a plus-code');
  if ([...pub.names].some((x) => whole(x).test(t))) why.push('an account’s name');
  return why;
}

export function* sources(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'data', 'out', '.git'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* sources(p);
    else if (/\.(mjs|js|ts|tsx|json|md|html|css|txt|command)$/.test(e.name) && !['countries.json', 'members.json', 'package-lock.json'].includes(e.name)) yield p;
  }
}

/** A JSON file's strings and keys: a bare number in one (a schema's limit) is not an address. Any other file: all of it. */
export function wordsOf(f, text) {
  if (!f.endsWith('.json')) return text;
  const out = [];
  JSON.parse(text, (k, v) => { out.push(k); if (typeof v === 'string') out.push(v); return v; });
  return out.join('\n');
}

/** Reads what groups publish as their places, looks for any of it in every file under `root`, and keeps nothing: counts, and
 *  where and what kind, never what. `read` is readCertified, or a test's. */
export async function checkInvented({ root, countries, fixtures, read }) {
  const words = [];
  const { groups } = await read({ onPlace: (w) => words.push(w) });
  if (groups.length === 0) throw new Error('the reading has no names: nothing to check against');
  const pub = published({ groups }, countries, words);
  const list = [...fixtures.addresses.map(([s]) => s), ...fixtures.seen, ...fixtures.notSeen, ...fixtures.names, ...fixtures.nameIsFine];
  const found = addressLeaks(list, pub).map((x) => `fixture ${x}`);
  for (const f of sources(root)) found.push(...textLeaks(wordsOf(f, readFileSync(f, 'utf8')), pub).map((w) => `${path.relative(root, f)}: ${w}`));
  return { places: words.length, names: groups.length, found };
}
