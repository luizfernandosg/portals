# Design

The decisions behind the org-os network, as they stand. Each has a number (Q1, Q2, ...) so the
other files can cite it. Numbers missing from this list were decided but say nothing an outsider
needs here.

## Decisions

**Q1. What it is.** A set of lexicons and conventions, with org-os as the first client, plus a light
index. It is not a hosted platform. Identity stays with Certified and with each group's own account
host.

**Q2. How it splits from org-os.** This project owns the design: the lexicons, the federation
protocol and the membrane rules. Code keeps landing in org-os packages. What cannot live in org-os
(the index, portal apps) lives here. Changes go back to org-os as proposals.

**Q3. Membranes.** Version 1 publishes only what lies outside every membrane. Membranes are named
from the start (public, network peers, members, council, private), on top of the visibility levels
org-os already has. What is inside a membrane stays in the instance: in its files, in git, or behind
the Hub's sign-in.

**Q6. The index.** At first it is run by the project's maintainer on a small host. It is handed to a steward
group once one exists. It reads only the network's types, only from the accounts on its list (Q12), which its keeper keeps.
It is read-only, it can be rebuilt from the network at any time, and it holds no accounts.

**Q7. The vocabulary.** One shared vocabulary, under the network's own domain, for the types that
cross federations: extensions to an organisation's profile, membership, needs and offers. Each
federation keeps its own authority for its own content. Needs and offers are designed together with
Weave rather than coined twice. The domain is `orgosnetwork.org`, so the authority is
`org.orgosnetwork` (it replaced the placeholder `example.orgosnetwork`). Only profile and link are
published under it; need and offer stay drafts until they are co-designed with Weave.

**Q8. Federation on atproto.** A public membership link is a record that each side publishes in its
own repository. It is mutual when both sides have published it. Invite tokens and requests that are
not public stay on org-os's file and GitHub transports.

**Q12. The first accounts the index reads.** The four in `index/members.json`, the first
organisations expected to publish this way. None has published a link yet (Q8). Every other organisation is
read through Certified until it publishes from its own
account. *Amended 27 Nov 2026:* decided on 22 Nov as "the first members"; nobody is a member of the
org-os network, which nobody admits anyone to, so the list is what the index reads, kept by its
keeper. Membership belongs to a network: an organisation is a member once it and the network it joins
have each published the link (Q8).

**Q18. Who speaks for an organisation.** The account its org-os instance names.

**Q20 to Q24. The network portal.**

- It is for groups deciding whether to publish this way or to join one of its networks, and for funders.
- What the organisations know comes first: knowledge moving between their libraries, read as
  summaries that link to the publisher's own site. Organisations, what they do, and their needs and
  offers follow. *Amended 27 Nov 2026:* decided on 23 Nov the other way round, with knowledge "a
  strong second"; commoning knowledge is now the network's first and leading use.
- A section shows only when something public exists for it.
- It is its own small app, reading the index.

**Q30. Open Social, and people's membership.** Open Social is read, not adopted. The index reads its community
hierarchy and profile as it reads Certified: a pair approved on both sides is a mutual link, shown as written through
Open Social, and pending requests and the name of who asked are never kept. Its server writes both sides of a
hierarchy, and a hierarchy works only between communities on the same server, so it is not the network's base.
People's membership (joining, admins, roles, member-only posts) becomes an option each instance runs for its own
people, self-hosted; links between organisations stay `link`, each side written by its own organisation. The software
is chosen after comparing Open Social with Atmosphere Groups' group host. *Decided 2 Dec 2026.*

## Phases

1. **Certified.** org-os's knowledge tooling (`org-os-kms`) reads and publishes alongside Certified
   and Hypercerts.
2. **The vocabulary** under the network's domain.
3. **Federation on atproto.**
4. **The index**, and one page to browse it.
5. **Proposals back to org-os.**
6. **People's membership, per instance** (Q30).

Today: phase 3's code and phase 1's connector are released in org-os 0.7.4 and 0.7.5. Phases 2 and 4
are the drafts in this repository (`lexicons/`, `index/`). Phase 2 has its domain, `orgosnetwork.org`,
not yet registered; nothing is published under it.

## Not doing

- No fork of other projects' lexicons. Changes go upstream.
- The network runs no hosted accounts or PDS for groups, and no labeler. Hosting is a role an organisation in the
  network may take instead: one organisation may host another's files, portal or Hub by an agreement the two publish; the
  hosted one keeps its own account, can see who hosts it, and can leave with its files and its private store.
- Nothing from inside a membrane on the open network.
- No republishing of individuals' data.

## Left open

- Registering `orgosnetwork.org` and publishing profile and link under it (Q7; see
  [PUBLISHING.md](PUBLISHING.md)).
- Where the index is hosted (Q6).
- Renaming the index's list from "members" to "accounts" (Q12), proposed 27 Nov 2026 and not done. The
  prose already says "the accounts the index reads". A rename would touch: `index/members.json` (the file
  and its `members` field); `index/src/config.mjs` (`loadMembers`); `index/src/db.mjs` (the `members`
  table, `memberDids`), which changes the database's shape, so every reader must move with it, including
  org-os's member's window (`server/network-index/read.ts`, not yet merged in org-os, selects
  from `members`); `index/src/backfill.mjs` and `follow.mjs`; `index/src/serve.mjs` (the
  `/members` route, which would keep answering for a while, and the page's "Members" heading);
  `portal/src/read.mjs` and `model.mjs`; and the tests and fixtures under `test/index/` and
  `test/portal/`. Proposed order: the file and loader first, accepting both names; the table and route
  with org-os's reader in the same step; then drop the old names.
