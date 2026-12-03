// The portal's model: what the page says, computed from a reading of the index. Pure: no I/O, no clock.
//
//   portalModel({ roster, members, records, rebuiltAt }, { latest, topics }) → model
//
// roster:  the members as index/members.json lists them ({ name, did, handle, caveat, test }), in its order.
// members: the index's members table ({ name, did, handle, pds }): what the last rebuild read.
// records: the index's records ({ uri, did, collection, rkey, record }), record being the parsed JSON.
// rebuiltAt: the index's rebuilt_at (an ISO date), or null.

import { networkLinks, parseLink } from '../../index/src/link-state.mjs';
import { hierarchyPairs } from '../../index/src/open-social.mjs';
import { fromWhom, markOf, statesAmount } from './words.mjs';

export const NETWORK = 'org.orgosnetwork';
export const LINK = `${NETWORK}.link`;
export const PROFILE = `${NETWORK}.profile`;
export const NEED = `${NETWORK}.need`;
export const OFFER = `${NETWORK}.offer`;
export const CERTIFIED_ORG = 'app.certified.actor.organization';

/** The short word a collection's records go by ("claim", "entry"), from the last NSID segment. */
const KIND_WORDS = {
  'xyz.regencoordination.kb.claimEvidence': 'claim',
  'xyz.regencoordination.kb.conceptLineage': 'lineage',
  'xyz.regencoordination.kb.encyclopediaEntry': 'entry',
  [CERTIFIED_ORG]: 'Certified profile',
  'org.hypercerts.context.attachment': 'attachment',
};

export function kindOf(collection) {
  if (KIND_WORDS[collection]) return KIND_WORDS[collection];
  const last = String(collection).split('.').pop() ?? '';
  return last.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
}

export function plural(word, n) {
  if (n === 1) return word;
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + 'ies';
  if (/(s|x|ch|sh)$/.test(word)) return word + 'es';
  return word + 's';
}

const nonEmpty = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** A record's own title, when it has one; null otherwise (never made up from other fields). */
export function recordTitle(record) {
  for (const k of ['title', 'name', 'displayName']) {
    const v = nonEmpty(record?.[k]);
    if (v) return v;
  }
  return null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2}))?$/;

/** The date a record gives itself: createdAt, else last_reviewed (the commons' records carry no createdAt). */
export function dateOf(record) {
  for (const k of ['createdAt', 'last_reviewed']) {
    const v = nonEmpty(record?.[k]);
    if (v && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v))) return v;
  }
  return null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "26 Nov 2026", in UTC; null for no date. */
export function formatDay(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "21:21 UTC"; null when the date carries no time. */
export function formatTime(iso) {
  if (!iso || !/T/.test(iso)) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

export const formatCount = (n) => n.toLocaleString('en-US');

export function slug(name) {
  return String(name)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** A domain id ("carbon-markets") as words ("carbon markets"). */
export const domainWords = (d) => String(d).replace(/[-_]+/g, ' ').trim();

/** The first paragraph of a text, cut at a word near `max` characters. */
export function firstParagraph(text, max = 420) {
  const p = String(text ?? '').trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
  if (p.length <= max) return p;
  const cut = p.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : max).replace(/[\s,;:—-]+$/, '') + '…';
}

/** The host names of a record's http(s) URLs, without "www.", deduplicated, at most `max`. */
export function hostsOf(urls, max = 3) {
  const out = [];
  for (const u of urls ?? []) {
    const href = typeof u === 'string' ? u : u?.url;
    try {
      const url = new URL(href);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
      const host = url.hostname.replace(/^www\./, '');
      if (host && !out.includes(host)) out.push(host);
    } catch {
      // not a URL: left out
    }
    if (out.length >= max) break;
  }
  return out;
}

/** The registrable-looking tail of a PDS host ("certified.one", "bsky.network"), for words, not for links. */
export function pdsWord(pds) {
  try {
    const labels = new URL(pds).hostname.split('.');
    return labels.slice(-2).join('.');
  } catch {
    return null;
  }
}

const byDateThenUri = (a, b) => {
  if (a.date !== b.date) {
    if (a.date === null) return 1;
    if (b.date === null) return -1;
    return a.date < b.date ? 1 : -1;
  }
  return a.uri < b.uri ? -1 : a.uri > b.uri ? 1 : 0;
};

const countBy = (items, key) => {
  const m = new Map();
  for (const it of items) {
    const k = key(it);
    if (k === null || k === undefined) continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
};

/** What a member says about itself: its network profile first, else its Certified organisation record. */
function selfDescription(records) {
  const profile = records.find((r) => r.collection === PROFILE && r.rkey === 'self') ?? records.find((r) => r.collection === PROFILE);
  const cert = records.find((r) => r.collection === CERTIFIED_ORG);
  const p = profile?.record ?? {};
  const c = cert?.record ?? {};
  const certText = nonEmpty(c.longDescription?.value) ?? nonEmpty(c.longDescription) ?? nonEmpty(c.description?.value) ?? nonEmpty(c.description);
  const text = nonEmpty(p.description) ?? certText;
  const from = nonEmpty(p.description) ? PROFILE : certText ? CERTIFIED_ORG : null;
  const hosts = hostsOf([...(nonEmpty(p.homepage) ? [p.homepage] : []), ...(Array.isArray(c.urls) ? c.urls : [])]);
  const types = Array.isArray(c.organizationType) ? c.organizationType.filter(nonEmpty) : [];
  return { description: text ? firstParagraph(text) : null, descriptionFrom: from, hosts, types };
}

/**
 * The network map: one node per member of the roster, and one edge per link between two of them, with the link's state
 * computed from both sides' `link` records by index/src/link-state.mjs (as the snapshot writes it): mutual, claimed,
 * or unknown when the other side's account was not read. A link both sides deleted since `previousLinks` (an earlier
 * answer, `links.state`) is no line: it is listed in `withdrawn`, once. Links to DIDs outside the roster are counted,
 * never drawn or named (index privacy floor). Open Social's parent-and-child pairs that both sides approved are member
 * lines too, marked `via: 'opensocial'`, since one server wrote both sides (DESIGN Q30); where our own link already
 * joins the pair, ours stands alone.
 */
export function networkMap(roster, recordsByDid, { readOf = () => true, readAt = null, previousLinks = [] } = {}) {
  const didToId = new Map(roster.filter((m) => m.did).map((m) => [m.did, slug(m.name)]));
  const links = { total: 0, drawn: 0, outside: 0, unreadable: 0 };
  const readings = new Map();
  for (const m of roster) {
    if (!m.did) continue;
    const own = [];
    for (const r of recordsByDid.get(m.did) ?? []) {
      if (r.collection !== LINK) continue;
      links.total++;
      const v = parseLink(r.record);
      if (!v || v.subject === m.did) links.unreadable++;
      else if (!didToId.has(v.subject)) links.outside++;
      else links.drawn++;
      own.push({ uri: r.uri, value: r.record });
    }
    readings.set(m.did, readOf(m.did) ? { records: own, readAt } : null);
  }
  const state = networkLinks(readings, { previous: previousLinks });

  const RANK = { mutual: 3, claimed: 2, unknown: 1 };
  const pairs = new Map();
  const withdrawn = [];
  for (const l of state) {
    let key, edge;
    if (l.relation === 'peerOf') {
      key = `peer ${l.a} ${l.b}`;
      edge = { from: didToId.get(l.a), to: didToId.get(l.b), relation: 'peer' };
    } else {
      const [parent, child] = l.relation === 'hasMember' ? [l.a, l.b] : [l.b, l.a];
      key = `member ${parent} ${child}`;
      edge = { from: didToId.get(parent), to: didToId.get(child), relation: 'member' };
    }
    if (l.state === 'withdrawn') {
      withdrawn.push(edge);
      continue;
    }
    // Two links on the same line (two networks): the line shows the stronger.
    const had = pairs.get(key);
    if (!had || RANK[l.state] > RANK[had.state]) pairs.set(key, { ...edge, mutual: l.state === 'mutual', state: l.state });
  }
  let fromOpenSocial = 0;
  const all = roster.filter((m) => m.did).flatMap((m) => (recordsByDid.get(m.did) ?? []).map((r) => ({ did: m.did, collection: r.collection, value: r.record })));
  for (const { parent, child } of hierarchyPairs(all)) {
    const key = `member ${parent} ${child}`;
    // Both sides are roster members: the pairs are read from their records only.
    if (pairs.has(key)) continue;
    pairs.set(key, { from: didToId.get(parent), to: didToId.get(child), relation: 'member', mutual: true, state: 'mutual', via: 'opensocial' });
    fromOpenSocial++;
  }
  const order = (a, b) => `${a.relation} ${a.from} ${a.to}`.localeCompare(`${b.relation} ${b.from} ${b.to}`);
  const edges = [...pairs.values()].sort(order);
  return { edges, withdrawn: withdrawn.sort(order), links: { ...links, state }, fromOpenSocial, empty: edges.length === 0 };
}

export function portalModel({ roster, members = [], records = [], rebuiltAt = null, previousLinks = [] }, { latest = 5, topics = 8 } = {}) {
  if (!Array.isArray(roster) || roster.length === 0) throw new Error('portalModel: the roster (index/members.json) is empty');
  const read = new Map(members.filter((m) => m.did).map((m) => [m.did, m]));
  const rosterDids = new Set(roster.filter((m) => m.did).map((m) => m.did));
  const own = records.filter((r) => rosterDids.has(r.did));
  const byDid = new Map();
  for (const r of own) byDid.set(r.did, [...(byDid.get(r.did) ?? []), r]);

  let amounts = 0;
  const isTest = (m) => Boolean(m.did) && m.test === true;
  const orgs = roster.map((m) => {
    const id = slug(m.name);
    const mine = m.did ? byDid.get(m.did) ?? [] : [];
    const row = m.did ? read.get(m.did) : null;
    const state = !m.did ? 'no-account' : !row || !row.pds ? 'not-read' : mine.length ? 'publishing' : 'quiet';
    const counts = [...countBy(mine, (r) => r.collection)]
      .map(([collection, count]) => ({ collection, kind: kindOf(collection), count }))
      .sort((a, b) => b.count - a.count || a.collection.localeCompare(b.collection));
    const latestRecords = mine
      .map((r) => ({
        uri: r.uri,
        collection: r.collection,
        kind: kindOf(r.collection),
        title: recordTitle(r.record),
        topic: nonEmpty(r.record?.domain) ? domainWords(r.record.domain) : null,
        date: dateOf(r.record),
        mark: markOf(r.record, rebuiltAt),
        created: dateOf({ createdAt: r.record?.createdAt }),
      }))
      .filter((r) => { const out = statesAmount(r.title); if (out) amounts++; return !out; })
      .sort(byDateThenUri)
      .slice(0, latest)
      // beside a mark, the day of a review is not drawn: it would read as a review of these words
      .map(({ created, ...r }) => ({ ...r, date: r.mark ? created : r.date, day: formatDay(r.mark ? created : r.date) }));
    return {
      id,
      name: m.name,
      test: isTest(m),
      from: fromWhom(m.name, isTest(m)),
      did: m.did ?? null,
      handle: m.handle ?? row?.handle ?? null,
      pds: row?.pds ?? null,
      host: row?.pds ? pdsWord(row.pds) : null,
      caveat: nonEmpty(m.caveat),
      state,
      records: mine.length,
      counts,
      latest: latestRecords,
      ...selfDescription(mine),
    };
  });

  const map = networkMap(roster, byDid, { readOf: (did) => Boolean(read.get(did)?.pds), readAt: rebuiltAt, previousLinks });
  const nodes = orgs.map((o) => ({
    id: o.id,
    name: o.name,
    state: o.state,
    facts:
      o.state === 'publishing'
        ? `${o.test ? 'test account · ' : ''}${formatCount(o.records)} ${plural('record', o.records)}`
        : o.state === 'quiet'
          ? `${o.test ? 'test ' : ''}account · nothing followed yet`
          : o.state === 'not-read'
            ? 'not read yet'
            : 'no account yet',
    parent: map.edges.some((e) => e.relation === 'member' && e.from === o.id),
  }));

  const asks = own
    .filter((r) => r.collection === NEED || r.collection === OFFER)
    .map((r) => ({
      uri: r.uri,
      kind: r.collection === NEED ? 'need' : 'offer',
      title: recordTitle(r.record),
      who: orgs.find((o) => o.did === r.did)?.from ?? null,
      status: nonEmpty(r.record?.status),
      date: dateOf(r.record),
    }))
    .filter((a) => a.title)
    .sort(byDateThenUri)
    .map((a) => ({ ...a, day: formatDay(a.date) }));

  const collections = [...countBy(own, (r) => r.collection)]
    .map(([collection, count]) => ({ collection, kind: kindOf(collection), count }))
    .sort((a, b) => b.count - a.count || a.collection.localeCompare(b.collection));
  const topicList = [...countBy(own, (r) => nonEmpty(r.record?.domain))]
    .map(([domain, count]) => ({ domain, words: domainWords(domain), count }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
    .slice(0, topics);

  return {
    rebuiltAt,
    readDay: formatDay(rebuiltAt),
    readTime: formatTime(rebuiltAt),
    totals: {
      organisations: orgs.length,
      accounts: orgs.filter((o) => o.did).length,
      publishing: orgs.filter((o) => o.state === 'publishing').length,
      records: own.length,
    },
    orgs,
    tests: orgs.filter((o) => o.test).map((o) => o.name),
    map: { nodes, edges: map.edges, withdrawn: map.withdrawn, links: map.links, fromOpenSocial: map.fromOpenSocial, empty: map.empty },
    collections,
    topics: topicList,
    asks,
    amounts,
  };
}
