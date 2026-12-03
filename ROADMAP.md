# Roadmap

The org-os network's shared vocabulary, read-only index and portal. What works, what is built and waiting, what
comes next, and what waits for someone's decision. No dates are promised here that nobody decided.

## What works today

Shown by a run, not by a plan:

- `npm test`: 967 tests, 955 pass, 12 skipped, offline (on `fix/lexicon-example-dids`, the top of the stack below).
  The skipped ones draw the portal and run when `ORG_OS_ADMIN` points at org-os's `packages/admin`.
- `npm run check:lexicons`: the four built lexicons match their templates; `publish:lexicons` is a dry run by
  default and is tested against a fake server only.
- The index rebuilds, serves and follows from the code in `index/`, tested against a fixture. It has not been run
  against the live network for this roadmap.
- The portal builds one static page from the index with the org-os Hub's components, given an org-os checkout.

Nothing is published under `org.orgosnetwork`, the domain is not registered, and nobody has joined.

## Built, not landed

On local branches, each on the one before, not on `main` yet:

| What | Branch, tip |
|---|---|
| Example needs and offers are invented organisations'; the mock-ups and portal say what each record says of itself; a snapshot portals can read and the keeper's page; "nobody has joined yet"; the portal's rule for sums in titles | `land/portal-sums-2`, `9dbab16` (eight commits on `main`) |
| This tidy-up: README leads with what is here, the index's specs in `index/docs/`, tests by area, this roadmap | `tidy/newcomer-1`, on `9dbab16` |
| The portal hides a section until something public exists for it (decided as Q24) | `feat/portal-hide-empty-2`, `8ee8f27`, on the tidy-up (replaces `fc51080`) |
| The state of a link between two organisations, from both repositories: mutual, claimed, unknown (a side not read) or withdrawn, as org-os reads it (phase 3's core) | `feat/link-state`, on `feat/portal-open-social` |
| The snapshot writes every link's state (`links/state.json`), and the portal's map draws it: unknown dashed, withdrawn named once, given the earlier snapshot | `feat/link-state-wired`, on `feat/link-state` |
| The index reads Open Social's hierarchy and profile, and the portal draws an approved pair dotted, "written through Open Social" (Q30) | `feat/index-reads-open-social`, `07aa6e8`, on the tidy-up; `feat/portal-open-social`, `66efd05`, on both |

## Next, in order

| # | What | Done when |
|---|---|---|
| 1 | Land the eight commits, then the tidy-up, the hide-empty change and the Open Social reading, in that order | they are on `main`, and the open PR they replace is closed |
| 2 | Settle the link and profile types before anything is published: name a network by its hub's DID; stop repeating fields Certified already holds; drop or loosen `certifiedProfile`; make limits and relations agree with every reader (the lexicon's own examples used DIDs no reader accepts; fixed on `fix/lexicon-example-dids`, with a test that every example DID is one a reader takes) | the types and the readers say the same, with examples and tests |
| 3 | Publish `profile` and `link` under `org.orgosnetwork` (phase 2) | a third party resolves one NSID |
| 4 | The first link on atproto between two organisations, each writing its own side (phase 3 pilot) | it reads as mutual, from both repositories |
| 5 | Where the index lives, and its first public snapshot (phase 4) | a portal reads a published snapshot |
| 6 | Proposals back to org-os: every instance a window (phase 5) | the proposals are written and the maintainer has chosen which go upstream |
| 7 | People's membership per instance: compare Open Social with Atmosphere Groups' group host first (phase 6) | the comparison is written and a choice made; then one instance runs it for its own people |

## Waits for a decision

- Registering `orgosnetwork.org` and creating the network's own account (the maintainer, Luiz).
- Each landing on `main`, and closing the old PR, by name.
- Items 2 and 5: which option for each type change; where the index is hosted.
- `need` and `offer`: they stay drafts until they are designed together with the people who will use them.
- Renaming the index's list from "members" to "accounts" (proposed, not decided).
- Whether needs and offers get the portal's rule for sums, or only a length bound; and the portal's
  joining section, which stays out until each network says how it takes requests in its own words.
