// The check where files go out. What a page may show without asking (a short form, a place, a name) is looked at in every
// file, whatever made it; what a group published (`asPublished`, a record's `value`) is marked, and left as it is.
import { COUNTRIES, looksLikeAddress } from './country.mjs';
import { PUBLIC_USE } from './libraries.mjs';
import { anyPosition, onGrid } from './position.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const keysAre = (v, keys) => Object.keys(v).sort().join() === keys;
const KINDS = ['created', 'key', 'firstSeen', 'reviewed'];
const SHORT = 'holds a short form that is not group, date, dateKind and link, or carries an address';
const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/;
const rounded = (n, max) => typeof n === 'number' && Math.abs(n) <= max && onGrid(n) === n;

function placeIsRight(p) {
  if (p === null) return true;
  if (!isObject(p) || !keysAre(p, 'lat,lon,name') || !COUNTRIES.has(p.name)) return false;
  return (p.lat === null && p.lon === null) || (rounded(p.lat, 90) && rounded(p.lon, 180));
}
function shortIsRight(s) {
  if (!isObject(s) || !keysAre(s, 'date,dateKind,group,link')) return false;
  return (s.group === null || (typeof s.group === 'string' && !looksLikeAddress(s.group)))
    && (s.date === null || (typeof s.date === 'string' && DATE.test(s.date)))
    && (s.dateKind === null || KINDS.includes(s.dateKind))
    && (s.link === null || (typeof s.link === 'string' && /^https:\/\/[^\s]+$/.test(s.link)));
}

/** The title a library note's short form may have, or null: only from a library its group publishes itself, only marked for public
 *  use, never on another group's behalf, and never shaped like an address. */
export function titleShown(lib, n) {
  const title = n?.asPublished?.title;
  return lib.own === true && n.onBehalf === false && PUBLIC_USE.includes(n.publicUse) && typeof title === 'string' && !looksLikeAddress(title) ? title : null;
}
/** A library file's notes: the same short form, with a title where one may be. */
function notesProblem(lib) {
  for (const n of Array.isArray(lib.notes) ? lib.notes : []) {
    if (!isObject(n?.short)) return 'holds a note with no short form';
    const { title, ...rest } = n.short;
    if (!shortIsRight(rest)) return SHORT;
    if (title !== undefined && title !== null && title !== titleShown(lib, n)) return 'holds a note title that may not be shown';
  }
  return null;
}

/** Whether a place is anywhere in what a group published: the words of one are often an address (index/docs/READS.md §2). */
function placeInWords(v, inside = false) {
  if (Array.isArray(v)) return v.some((x) => placeInWords(x, inside));
  if (!isObject(v)) return false;
  return Object.entries(v).some(([k, x]) => k === 'placeWords' || (inside && k === 'place') || placeInWords(x, inside || k === 'asPublished'));
}

/** What is wrong with one file of a snapshot, in words that never repeat what it holds, or null. */
export function edgeProblem(rel, v) {
  if (rel.startsWith('certified/') && placeInWords(v)) return 'holds the words of a place';
  if (rel.startsWith('certified/') && anyPosition(v)) return 'holds a position written out in words';
  if (!/^libraries\/[a-z0-9-]+\.json$/.test(rel) || !isObject(v)) return problemIn(v);
  const { notes, ...head } = v;
  if (notes !== undefined && !Array.isArray(notes)) return 'holds no list of notes';
  return notesProblem(v) ?? problemIn(head) ?? problemIn((notes ?? []).map(({ short, ...n }) => n));
}

/** What is wrong with a file, in words that never repeat what it holds, or null. */
function problemIn(v) {
  if (Array.isArray(v)) { for (const x of v) { const p = problemIn(x); if (p) return p; } return null; }
  if (!isObject(v)) return null;
  for (const [k, x] of Object.entries(v)) {
    if (k === 'asPublished' || k === 'value') continue;
    if (k === 'place') { if (!placeIsRight(x)) return 'holds a place that is not a country on the list with a rounded point'; continue; }
    if (k === 'short') { if (!shortIsRight(x)) return SHORT; continue; }
    if ((k === 'name' || k === 'title' || k === 'account') && typeof x === 'string' && looksLikeAddress(x)) return 'holds a name shaped like an address';
    const p = problemIn(x);
    if (p) return p;
  }
  return null;
}
