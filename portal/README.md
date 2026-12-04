# The portal

Phase 4's "one page to browse it" ([phases](../docs/DESIGN.md#phases)): the network portal, drawn from
the [index](../index/README.md) with the org-os Hub portal's own components. It is the design of
[the mock-up](../explorations/portal-mockup/render.tsx), with its hand-written data replaced by
what the index read wherever the index has it.

It is local. `portal:build` writes a static page into `portal/out/` (gitignored) and stops: it
serves nothing, publishes nothing and touches no network. The network hosts nothing of its own
([not doing](../docs/DESIGN.md#not-doing)); where a page like this is served, if anywhere, is left
open with the index's host (Q6).

## What it reads

| From | What |
|---|---|
| `index/members.json` | The members, in order: names, DIDs, handles, caveats, and whether an account is a test (`test`: then every place that names it over what was read says so). One map node and one card each. |
| `index/data/index.sqlite` | What the last `npm run index:rebuild` read: each member's PDS and its followed records. |
| org-os `packages/admin` | `PortalTop`, `Hero`, `PortalSection` (`app/src/portal/`) and `HouseNode` (`app/src/map/`), and the React they use. Read, never written. |
| `explorations/portal-mockup/assets/` | The house stylesheet (`hub.css`) and the fonts with their licences, copied into `out/assets/`. |

## Run it

```sh
npm run index:rebuild                         # read-only GETs to plc.directory and the members' PDSes
ORG_OS_ADMIN=<org-os>/packages/admin npm run portal:build
# or: npm run portal:build -- --admin <org-os>/packages/admin [--db <index.sqlite>] [--out <dir>] [--roster <dir>] [--previous <an earlier snapshot folder>]
```

`packages/admin` needs its `node_modules` installed: the render runs with its `tsx` (and its
`tsconfig.json`) so the components load as they do in org-os. Unknown arguments are refused. The
output folder must be outside org-os and is not the repository itself. Open `out/index.html` from a
local server (fonts don't load over `file://`). `out/model.json` is the model the page was drawn
from.

## What it shows

Everything is read from the index. A section shows only when something public exists for it, as on
the Hub portal (DESIGN Q24), and the top menu and the section numbers follow what is shown:

- the organisations: name, DID, handle, account state (no account / not read / account with nothing
  followed / publishing), where the account lives, counts per collection, and what each says about
  itself: its `org.orgosnetwork.profile`, else its Certified `app.certified.actor.organization`
  (first paragraph only), with the host names of its own URLs;
- the map: one node per member; one line per pair joined by `org.orgosnetwork.link` records, its state
  computed from both sides' records by the index's `src/link-state.mjs`, as the snapshot writes it:
  solid when both sides published it, faint when one side has, dash-and-dot and faint, unlike the even dashes of peers ("other side not read
  yet") when the other side's account was not read. Given `--previous`, an earlier snapshot's folder,
  a link deleted since then is drawn as no line and named in the map's note, once. Links to
  organisations outside the network are counted, never drawn or named. With no link record the map
  draws no line and says so. A
  parent-and-child pair on Open Social that both sides approved is a member line too, dotted, and
  said to be written through Open Social, whose server wrote both sides (DESIGN Q30); where a
  `link` already joins the pair, that line stands alone;
- what they know: the records' topics (their `domain`) and the latest records of each member, by the
  date each record gives itself (`createdAt`, else `last_reviewed`; ties by URI), titled only where
  the record has a title. One drafted with AI says what its record says, with no day of review; one whose title states an
  amount of money, where the page can tell that it does, or is longer than 300 characters is left out;
- needs and offers, only when an `org.orgosnetwork.need` or `.offer` is published;
- the hero's figures and the date of the reading.

With no record at all, the page shows the hero, the map and the organisations. Nothing is
hand-written: the examples (needs and offers, Joining, the foot's "also on" links) stay in the
[mock-up](../explorations/portal-mockup/render.tsx). Joining comes back when the index reads how each
network takes requests, in its own words. The hero's words are the network's own, as in the mock-up.

## Files

| File | What |
|---|---|
| `src/model.mjs` | `portalModel`: the index reading in, the page's model out. Pure. |
| `src/layout.mjs` | Where the map's nodes sit and how its lines run. Pure. |
| `src/read.mjs` | Reads `members.json` and the index file, read-only. |
| `src/args.mjs` | The build's arguments. |
| `src/build.mjs` | `npm run portal:build`: checks the arguments, runs the render with org-os's `tsx`. |
| `src/render.mjs` | Draws the model with the portal components (`renderToStaticMarkup`) and writes `out/`. |

Tests are in `test/portal/`. The render tests draw the fixtures with the real components and run
only when `ORG_OS_ADMIN` is set (`ORG_OS_ADMIN=<path> npm test`); otherwise they are skipped.
