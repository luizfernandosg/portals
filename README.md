# org-os network

The shared vocabulary, a read-only index and a portal for the org-os network: organisations publishing
to each other, each from its own atproto repository, and reading what the others publish.

**Status:** early and local. Nothing is published yet, and nobody has joined. The types are drafted under
`org.orgosnetwork`, a working name that is never published. They move to org-os, and the domain they will sit
under is not registered yet.
What comes next, and what waits for a decision: [ROADMAP.md](ROADMAP.md).

## What is here

| | What it is | State |
|---|---|---|
| [`lexicons/`](lexicons/README.md) | The types that cross between organisations: `profile` and `link`, and the drafts `need` and `offer` | Written and tested; not published |
| [`index/`](index/README.md) | A rebuildable reading of what the listed accounts published, and the snapshot portals read | Prototype; runs on one machine |
| [`portal/`](portal/README.md) | One page to browse the network, built from the index | Builds locally; not hosted |

## Run it

You need Node 22.13 or later and npm. The index uses `node:sqlite`, which Node 22.5 to 22.12 only
offer behind the `--experimental-sqlite` flag. These commands were run from a fresh clone on Node 24;
older versions were not tried.

```bash
git clone https://github.com/luizfernandosg/org-os-network.git
cd org-os-network
npm ci                    # installs @atproto/lexicon, the one dependency (dev only)
npm test                  # every test; offline
npm run check:lexicons    # exit 1 if the built lexicons are out of date with lexicons/templates/
npm run build:lexicons    # rebuilds them from lexicons/authority.json; a clean clone has no diff after it
npm run publish:lexicons  # dry run: prints the schema records it would publish; sends nothing
```

The tests run the index against a fixture (`test/index/fixtures/network.json`) with a mocked fetch,
so they need no network. There is no command to run the index against the fixture by hand.

The index's own commands read the real network. They were not run for this README:

```bash
npm run index:rebuild     # network: reads each member's DID document and repository, writes index/data/index.sqlite
npm run index:serve       # serves that file at http://127.0.0.1:4690/ (run index:rebuild first)
npm run index:follow      # network: keeps the file current from Bluesky's Jetstream
```

The portal is drawn with org-os's own components, so it needs an org-os checkout with `packages/admin`
installed ([portal/README.md](portal/README.md)):

```bash
ORG_OS_ADMIN=<org-os>/packages/admin npm run portal:build   # writes portal/out/; serves and publishes nothing
```

The mock-ups are plain files: open `explorations/window-mockup/index.html` or
`explorations/portal-mockup/index.html` in a browser. The window mock-up loads its fonts from Google
Fonts; the portal's fonts are in `portal-mockup/assets/`. `portal-mockup/render.tsx` is kept as a record
of how the portal page was made; it does not run from this repository.

## Layout

| Path | What |
|---|---|
| `lexicons/` | The network's shared types: what crosses federations (window profile, links, needs, offers) |
| `index/` | The read-only index prototype, with its specs in `index/docs/` |
| `portal/` | The network portal: one static page built from what the index read, with the org-os Hub portal's components |
| `explorations/` | Two static HTML mock-ups, a member's window and the visitor's portal ([what each is](explorations/README.md)) |
| `docs/` | `DESIGN.md`: the decisions (Q1, Q2, ...), the phases, what is not being done and what is open. `PUBLISHING.md`: how the types get published. The index's own specs are in `index/docs/` |
| `scripts/` | The lexicon build and the publish script |
| `test/` | Tests, in `lexicons/`, `index/`, `links/` and `portal/` |

## Why

First, what organisations know: knowledge moving between their libraries, each note staying in its own.
Then their members and roles, what they need and offer, and, through Certified, what they did and funded.
Every org-os instance is a **window** onto the network. The code that publishes and federates lives in
org-os (`org-os-kms`, the network track); changes go back to org-os as proposals.

## Words

- **org-os network**: many organisations publishing to each other from their own repositories.
  There is one, and nobody owns it or admits anyone to it: an organisation that publishes this way
  is in it. A knowledge commons is one kind of publisher; the network holds nothing of its own.
- **Network** (*a* network): an organisation whose members are other organisations, such as ReFi
  DAO with its local nodes. There are many, each with its own rules for who is in. One joins *a*
  network, by a link both sides publish; nobody joins the org-os network.
- **Window**: what an org-os instance is to the network for its operator and members.
- **Membrane**: the boundary an organisation draws around who can see and take part in what
  (public, network peers, members, council, private). Only what lies outside every membrane is
  published on the open network.
- **Index**: a rebuildable reading of what organisations in the network have published. It reads a
  list of accounts kept by its keeper, and holds nothing an organisation has not published itself.

## Everything built so far, here and in org-os

| What | Where | State |
|---|---|---|
| Federation on atproto: asking to join a network, membership links published by each side, link state read from both repositories | [org-os](https://github.com/regen-coordination/org-os-template), [v0.7.4](https://github.com/regen-coordination/org-os-template/tree/v0.7.4) | Released |
| `org-os-kms` 0.2.0: a read-only Hypercerts/Certified connector and the needs/offers pack | org-os [v0.7.4](https://github.com/regen-coordination/org-os-template/tree/v0.7.4) | Released |
| Sign in with a Bluesky or Certified account; a network's node accounts | org-os [v0.7.5](https://github.com/regen-coordination/org-os-template/tree/v0.7.5) | Released |
| The shared vocabulary: profile, link | `lexicons/` here | Drafted under `org.orgosnetwork`; not published |
| The drafts need and offer | `lexicons/` here | Drafts, not published until co-designed with Weave |
| Publishing profile and link ([docs/PUBLISHING.md](docs/PUBLISHING.md)) | `scripts/publish-lexicons.mjs` here | Script and steps written; never run against a live account |
| The read-only index | `index/` here | Prototype, runs locally |
| Mock-ups of a member's window and the visitor's portal | `explorations/` here | Static pages, partly invented data |
| The shared types' domain (the lexicon authority) | org-os's own, when the types move there | Not registered |
| The network's own atproto account (hosts the schemas) | | Does not exist |
| A hosted index | | Does not exist |
| Live records of the network's own types | | None published |

## Rules

- Lexicons of others (Certified, Hypercerts, Leaflet) are never forked; changes go upstream.
- Nothing from inside a membrane is published. No individuals' data is republished.
- The network itself runs no accounts or hosting for groups; the index is its one service, and it can be rebuilt
  from the network. An organisation in the network may host another's files, portal or Hub, by an agreement the two
  publish; the hosted organisation keeps its own account, can see who hosts it, and can leave with its files.

## Licence

MIT. See [LICENSE](LICENSE).

The fonts in `explorations/portal-mockup/assets/` are not MIT: they are under the SIL Open Font
License 1.1 ([LICENSES](explorations/portal-mockup/assets/LICENSES/)). The vendored atproto lexicon
keeps its own licence ([lexicons/vendor](lexicons/vendor/README.md)).
