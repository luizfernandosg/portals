// Open Social, read and not adopted (docs/DESIGN.md Q30). Its community hierarchy is one side of a parent-and-child link,
// written into each community's repository by Open Social's server, logged in as that community. The index keeps an
// approved side only, and never who asked (`requestedBy` names a person); a request still pending is not a link, as
// requests are never records here. Its community profile is kept by a few fields. Its records about persons
// (membership, membershipProof, admins) are refused with the other person collections (snapshot.mjs).

export const HIERARCHY = 'community.opensocial.hierarchy';
export const OS_PROFILE = 'community.opensocial.profile';
const ROLES = ['parent', 'child'];
const PROFILE_FIELDS = ['$type', 'displayName', 'description', 'type', 'createdAt'];
const DID = /^did:[a-z]+:[A-Za-z0-9._:%-]{1,2048}$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A record as the index keeps it: an Open Social record trimmed to what may be kept, or null when it is not kept at all.
 *  Any other collection's record is returned as it is. */
export function asRead(collection, value) {
  if (collection === HIERARCHY) {
    if (!isObject(value) || value.status !== 'approved' || !ROLES.includes(value.role)) return null;
    if (typeof value.counterpartyDid !== 'string' || !DID.test(value.counterpartyDid)) return null;
    return { $type: HIERARCHY, role: value.role, counterpartyDid: value.counterpartyDid, status: 'approved', ...(typeof value.createdAt === 'string' ? { createdAt: value.createdAt } : {}) };
  }
  if (collection === OS_PROFILE) {
    if (!isObject(value)) return null;
    return Object.fromEntries(PROFILE_FIELDS.filter((k) => Object.hasOwn(value, k)).map((k) => [k, value[k]]));
  }
  return value;
}

/** The parent-and-child pairs both sides approved, from kept records ({ did, collection, value }), in a stable order.
 *  `since` is the later of the two sides' dates, when both give one. */
export function hierarchyPairs(records) {
  const sides = new Map();
  for (const r of records) {
    if (r.collection !== HIERARCHY) continue;
    const v = asRead(HIERARCHY, r.value);
    if (v === null || v.counterpartyDid === r.did) continue;
    sides.set(`${r.did} ${v.role} ${v.counterpartyDid}`, v.createdAt ?? null);
  }
  const pairs = [];
  for (const [key, at] of sides) {
    const [parent, role, child] = key.split(' ');
    if (role !== 'parent' || !sides.has(`${child} child ${parent}`)) continue;
    const other = sides.get(`${child} child ${parent}`);
    pairs.push({ parent, child, since: at && other ? (at > other ? at : other) : null });
  }
  return pairs.sort((a, b) => (`${a.parent} ${a.child}` < `${b.parent} ${b.child}` ? -1 : 1));
}
