# portals

A portal is a public page for an account, a group or a network, drawn from what it has already published on its own
account on the open social web (AT Protocol). Nothing is copied into a database of ours: the page reads the records
where they live, shows only what lies outside every boundary the group drew around its members, and can be built as a
static site anyone can host. A portal built from one account needs nothing else installed; an organisation running
[org-os](https://github.com/regen-coordination/org-os-template) can draw more from its own files.

**Status:** 0.1.0, the first release of the engine as a package of its own, `@org-os/portals`. Nothing is hosted from
here. [CHANGELOG.md](CHANGELOG.md) says what is in it; [ROADMAP.md](ROADMAP.md) says what comes next.

## Quickstart

In an empty folder, with Node 22.13 or later. Until the packages are on npm, they install from this repository's
release page:

```bash
R=https://github.com/luizfernandosg/portals/releases/download/portals-v0.1.0
npm init -y
npm install $R/org-os-atproto-core-0.1.0.tgz $R/org-os-show-rule-0.1.0.tgz $R/org-os-portals-0.1.0.tgz
npx portals new our-page --starter group --account <your account's DID>
npx portals build our-page --names names.txt --out site
```

`new` writes the portal file, `portals/our-page.yaml`, in this folder (`--repo <folder>` for another). `build` writes
the public page into `site/`, which must be empty: plain static files, ready for any static host. `names.txt` is your
group's own list of names, one per line: the page is checked against it, and it is never copied into the build.
Without it, a page that shows notes is refused. Other
starters: `project`, `network`, `library`, `collection`. A network's page is built from an index snapshot
(`--index <snapshot folder>`); making the snapshot is the index in this repository, not yet packaged.

## Where the code is

| Part | Where it is today | State |
|---|---|---|
| **The engine**: the portal file, boards, sources, starters, themes and the static build | org-os, [`packages/portals`](https://github.com/regen-coordination/org-os-template/tree/main/packages/portals) | Published as `@org-os/portals` 0.1.0, built from org-os, where its source lives with its own install and tests. It moves into this repository later, with its history, under a folder of its own; the package does not change when it does |
| **The index**: a rebuildable, read-only reading of what a list of accounts published | `index/` here | Prototype; runs on one machine; not hosted |
| **A network's page**, drawn from the index | `portal/` here | Builds locally, on invented organisations; not hosted |
| **First drafts of shared types** (`profile`, `link`, and the drafts `need` and `offer`) | `lexicons/` here, under a working name that is never published | Written and tested; they move to org-os, and nothing here will define a type |
| **Mock-ups** | `explorations/` here | Static pages, partly invented data |

When the engine moves in, the history it gained before it became a package stays in org-os; one line here will say
where.

## Two places, the same code

- **GitHub**: `github.com/luizfernandosg/portals`. Its `main` leads.
- **Tangled**: `tangled.org/luizfernando.net/portals`. It is a mirror, pushed to each time work lands on GitHub's `main`.

Issues and pull requests are welcome in either place; use the one where you already have an account. On Tangled any
AT Protocol account signs in, a Bluesky account included. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Run it

You need Node 22.13 or later and npm (the index uses `node:sqlite`).

```bash
git clone https://github.com/luizfernandosg/portals.git
cd portals
npm ci                    # one dependency, for development only
npm test                  # every test, offline
npm run check:lexicons    # exit 1 if the built lexicons are out of date with their templates
```

The index's own commands (`index:rebuild`, `index:serve`, `index:follow`) read real accounts over the network; see
[index/README.md](index/README.md). The network page is drawn with org-os's components and needs an org-os checkout
([portal/README.md](portal/README.md)). The checks on GitHub run the tests and the lexicon check at each push to
`main` and on each pull request (`.github/workflows/validate.yml`).

## Words

- **Portal**: a public page for an account, a group or a network, drawn from what it published.
- **Board**: one part of a portal, such as its updates, its library or its ties to others. A board shows only when
  there is something public for it.
- **Starter**: the arrangement a new portal begins from (a group, a network, a project, a library, a collection).
- **Theme**: how a portal looks, light and dark.
- **Reading list**: links a group gathered in Semble, shown on its portal (roadmap step 2, not built into a page yet).
- **Index**: a rebuildable reading of what a list of accounts published. It holds nothing an account did not publish.
- **Membrane**: the boundary a group draws around who can see what. Only what lies outside every membrane is shown.

## Neighbours

Portals read other projects' records and never fork their types: Semble's collections (shown as reading lists),
Matadisco's dataset records, standard.site for a portal's own record, and Web Tiles for sharing a portal inside posts.
Changes to their types are proposed upstream.

## Rules

- Nothing from inside a membrane is shown on a public page. No individual's data is republished.
- Portals run no accounts and host no groups. The index is rebuildable from what was published.
- What a page may show is decided in one place, org-os's show rule, and asked for, never copied.

## Licence

MIT. See [LICENSE](LICENSE). The fonts in `explorations/portal-mockup/assets/` are under the SIL Open Font License 1.1
([LICENSES](explorations/portal-mockup/assets/LICENSES/)); the vendored AT Protocol lexicon keeps its own licence
([lexicons/vendor](lexicons/vendor/README.md)).
