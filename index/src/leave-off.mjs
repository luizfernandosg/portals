// Who asked to be left off (index/docs/LEAVE-OFF.md §1): by account or by whole address, never by host. Where one address is inside
// the other it can't be told whether the request means this one, so the answer is to ask, and the run stops.
const FILES = /\/(index\.html?|\.well-known\/knowledge\.json|api\/[^?]*\.json)$/;

/** An address as two people can write it, or null. Scheme, www., case, a last slash, a fragment and kms's own files don't count. */
function addressOf(s) {
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  let path = u.pathname;
  try { path = decodeURIComponent(path); } catch { /* as it is */ }
  return { host: u.host.replace(/^www\./, ''), path: path.toLowerCase().replace(FILES, '').replace(/\/+$/, ''), query: u.search };
}
const same = (a, b) => a.host === b.host && a.path === b.path && a.query === b.query;
const inside = (a, b) => a.startsWith(`${b}/`);
/** One is inside the other, by path or by subdomain, or they differ only in what follows the `?`. */
const near = (a, b) => (a.host === b.host ? a.path === b.path || inside(a.path, b.path) || inside(b.path, a.path) : a.host.endsWith(`.${b.host}`) || b.host.endsWith(`.${a.host}`));

/** { answer: 'off' | 'ask' | 'no', entry }: `entry` is the place in `sites` (from 1) of what can't be told. */
function judge({ site, sites: its = [site], dids = [] }, { dids: off = [], sites = [], checked = [] }) {
  if (dids.some((d) => d && [...off].includes(d))) return { answer: 'off' };
  const here = its.map(addressOf).filter((a) => a !== null);
  const asked = sites.map(addressOf);
  const one = (list, b) => list.some((a) => a && same(a, b));
  if (here.some((b) => one(asked, b))) return { answer: 'off' };
  const open = here.filter((b) => !one(checked.map(addressOf), b));
  const i = asked.findIndex((a) => a && open.some((b) => near(a, b)));
  return i < 0 ? { answer: 'no' } : { answer: 'ask', entry: i + 1 };
}

/** The address asked for that could mean this thing and can't be told, or null. For the keeper's own page only. */
export function leaveOffQuestion(thing, off) {
  const { answer, entry } = judge(thing, off);
  return answer === 'ask' ? off.sites[entry - 1] : null;
}

/** Whether a thing ({ site or sites, dids }) asked to be left off, did not, or can't be told. */
export const leaveOffAnswer = (thing, off) => judge(thing, off).answer;

/** Those that were not left off. Where any can't be told it throws, with the entry's place and a count: never a name or an address. */
export function notLeftOff(things, off, as) {
  const judged = things.map((t) => judge(as(t), off));
  const entry = judged.find((j) => j.answer === 'ask')?.entry;
  if (entry !== undefined) {
    const n = judged.filter((j) => j.answer === 'ask' && j.entry === entry).length;
    throw new Error(`the leave-off list: entry ${entry} of its sites could mean ${n} of what would be shown, and it can’t be told. Put the address that is meant in "sites", or the one that is not in "checked". Nothing was written`);
  }
  return things.filter((_, i) => judged[i].answer === 'no');
}
