// No email or phone number leaves with a snapshot. Found by value, wherever it sits: a field or list item that holds one
// is withheld whole, never edited. `@` is matched in a whole local-part@domain, so an address like
// https://medium.com/@name.of/post is left alone.
const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/u;
const PHONE = /\+\d[\d\s().-]{7,}\d|\(\d{2,4}\)\s?\d{3,5}[\s.-]\d{3,4}/;

/** Whether a string holds an email or a phone number, also when the @ is encoded. */
export function holdsContact(s) {
  const t = s.normalize('NFKC').replace(/%40|&#0*64;|&#x0*40;|&commat;/gi, '@');
  return EMAIL.test(t) || PHONE.test(s);
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function walk(v, hit) {
  if (Array.isArray(v)) return v.filter((x) => !(typeof x === 'string' && holdsContact(x) && hit())).map((x) => walk(x, hit));
  if (!isObject(v)) return v;
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => !((holdsContact(k) || (typeof x === 'string' && holdsContact(x))) && hit())).map(([k, x]) => [k, walk(x, hit)]));
}
/** A copy of a record without those values, and the names of the top-level fields something was withheld from. */
export function scrub(value) {
  const fields = [];
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (holdsContact(k)) { fields.push('(a field name)'); continue; }
    if (typeof v === 'string' && holdsContact(v)) { fields.push(k); continue; }
    let hit = false;
    const w = walk(v, () => { hit = true; return true; });
    if (hit) fields.push(k);
    Object.defineProperty(out, k, { value: w, enumerable: true, writable: true, configurable: true });
  }
  return { value: out, fields };
}

/** Whether any string or key in a JSON value holds one: the check at the edge. */
export function anyContact(v) {
  if (typeof v === 'string') return holdsContact(v);
  if (Array.isArray(v)) return v.some(anyContact);
  return isObject(v) && Object.entries(v).some(([k, x]) => holdsContact(k) || anyContact(x));
}
