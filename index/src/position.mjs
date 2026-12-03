// A position written out in words: a plus-code, a pair of coordinates, degrees and minutes, or a map link holding one
// (index/docs/READS.md §4d). Nothing finer than about 10 km leaves Certified's reading, and a point is not the only way to say where.
const PLUS = /(?<![\p{L}\p{N}])[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,3}(?![\p{L}\p{N}])/iu;
/** Two numbers to two decimals or more, in range, with only signs, marks or the words for them in between. */
const PAIR = /(?<![\d.])([+-]?\d{1,2}\.\d{2,})\s*°?\s*[NS]?(?:\s*[,;\/|]\s*|\s+)(?:(?:and\s+)?(?:lon|lng|long|longitude)\s*[:=]?\s*)?([+-]?\d{1,3}\.\d{2,})(?![\d.]*\d)/gi;
const DEGREES = /\d{1,3}\s*°\s*\d{1,2}(?:\.\d+)?\s*['′’]/u;

export function holdsPosition(s) {
  if (typeof s !== 'string') return false;
  const t = s.normalize('NFKC').replace(/%2C/gi, ',').replace(/%2B/gi, '+').replace(/%20/g, ' ').replace(/[−–]/g, '-');
  if (PLUS.test(t) || DEGREES.test(t)) return true;
  return [...t.matchAll(PAIR)].some(([, lat, lon]) => Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180);
}

/** Whether any string in a JSON value holds one. */
export function anyPosition(v) {
  if (typeof v === 'string') return holdsPosition(v);
  return v !== null && typeof v === 'object' && Object.values(v).some(anyPosition);
}

/** The grid: one decimal degree, to the nearest. About 10 km. */
export const onGrid = (n) => Math.round(n * 10) / 10 + 0;
/** A point as it may leave: on the grid, and never 0,0, which is a map's empty form. */
export function cutPoint(lat, lon) {
  const p = { lat: onGrid(lat), lon: onGrid(lon) };
  return p.lat === 0 && p.lon === 0 ? null : p;
}
