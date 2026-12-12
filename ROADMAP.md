# Roadmap

A read-only index of what organisations publish, a page drawn from it, and the first drafts of the types they share.
What works, what comes next, and what waits for someone's decision. No dates are promised here.

## What this repository becomes

It was started as "the org-os network". That is no longer a product or a name of its own (decided 6 December 2026):

- **[org-os](https://github.com/regen-coordination/org-os-template)** is an organisation's own side: its files, its
  library, publishing to its own account, its links with others, and the shared types.
- **Portals** are the reading side: a page for any account, group or network, made from what it already published.
  This repository becomes the portals repository. Its history and its links are kept.

The old name is still in the README, the code and the type names. It leaves with the steps below, not before.

## What works today

The first two run on GitHub at each push to `main` or a `release/**` branch, and on each pull request to `main`
(`.github/workflows/validate.yml`):

- `npm test`: the index, the link states, the lexicons and the page's model, offline. The tests that draw the page run in
  a step of their own, with org-os's components at a pinned commit (`ORG_OS_PIN`). Two tests compare the files here with a
  reading of real accounts; they skip where there is none, so on GitHub they skip.
- `npm run check:lexicons`: the four built lexicons match their templates. `publish:lexicons` is a dry run by default and
  is tested against a fake server only.
- The index rebuilds, serves, follows and writes a snapshot that portals can read. It reads each link from both
  organisations' repositories: mutual, claimed, unknown (a side not read) or withdrawn. It also reads Open Social's
  hierarchy and profile.
- The portal builds one static page from the index. A section shows only when something public exists for it, and the map
  draws each link's state. `explorations/portal-preview/` builds it on invented organisations.

Nothing is published under the shared types, no index or page is hosted, and nobody has joined anything.

## Next, in order

| # | What | Done when |
|---|---|---|
| 1 | The repository is renamed to portals | the old address leads to the new one |
| 2 | The portal engine moves here from org-os, as a package. It asks org-os for the rule of what may be shown, and never copies it | the Hub and a static build both draw from the package |
| 3 | The shared types move to org-os, under one domain of its own; `org.orgosnetwork` is a working name that is never published | nothing here defines a type |
| 4 | Before `profile` and `link` are published, they are settled: a network named by its hub's DID, no field repeated that Certified already holds, `certifiedProfile` dropped or loosened, limits and relations that agree with every reader | the types and the readers say the same, with examples and tests |
| 5 | A page from one account, with no org-os installed | a public account's page builds with the package alone |
| 6 | The first link between two organisations, each writing its own side | it reads as mutual, from both repositories |

## Waits for a decision

- The rename, the domain the shared types sit under, and each publication: the maintainer's, one at a time.
- Where the index is hosted, and its first public snapshot.
- `need` and `offer`: they stay drafts until they are designed together with the people who will use them.
- How an organisation keeps its people's membership, Open Social or another group host.
- Renaming the index's list from "members" to "accounts" (proposed, not decided).
- Whether needs and offers get the portal's rule for sums, or only a length bound.
- The portal's joining section, which stays out until each network says how it takes requests in its own words.
