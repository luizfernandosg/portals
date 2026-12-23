# portals

A portal is a public page for an account, a group or a network, drawn from what it has already published on its own
account on the open social web (AT Protocol). Nothing is copied into a database of ours: the page reads the records
where they live, shows only what lies outside every boundary the group drew around its members, and can be built as a
static site anyone can host. The machine that builds a portal needs no org-os: the page draws what the account
already holds, such as an organisation's profile and the notes its [org-os](https://github.com/regen-coordination/org-os-template)
library published, its reading lists from Semble and its datasets from Matadisco. An organisation running org-os can
draw more from its own files.

**Status:** 0.4.9, the engine as a package of its own, `@org-os/portals`, usable in a browser; a page can name its own
address on any static host, a library's notes can be drawn by subject, and every file of a build is read for the names
list before any is written. A page can draw what people wrote in their own tools (a Writing board) a group's own short posts (a News board), its photo galleries (a Photos board) and its books (a Books board), and every picture a build copies loses its metadata. 0.1.0 was a pre-release: a page begun from some starters did not build in an empty folder. Nothing is hosted from here. [CHANGELOG.md](CHANGELOG.md) says
what is in each release; [ROADMAP.md](ROADMAP.md) says what comes next.

## Quickstart

In an empty folder, with Node 22.13 or later. Until the packages are on npm, they install from this repository's
release pages: the engine from 0.4.9, the show rule from 0.5.0 (its own release) and the core from 0.1.0:

```bash
R=https://github.com/luizfernandosg/portals/releases/download
npm init -y
npm install $R/portals-v0.1.0/org-os-atproto-core-0.1.0.tgz $R/show-rule-v0.5.0/org-os-show-rule-0.5.0.tgz \
  $R/portals-v0.4.9/org-os-portals-0.4.9.tgz
npx portals new our-page --starter group --account <your organisation's DID>
touch names.txt
npx portals build our-page --out site --names names.txt --preview
```

`new` writes the portal file, `portals/our-page.yaml`, in this folder (with `--repo <folder>`, in that folder:
`<folder>/portals/our-page.yaml`), says the path it wrote and that nothing is committed, and prints the line that
builds it. For every starter, that line builds a **preview**, marked on screen as not published and never indexed; the
public build is the same line without `--preview`. `site/` must be empty or not there yet; the page lands in
`site/site/` as plain static files, and that inner folder, with `index.html` at its top, is the one to host.

`names.txt` holds one name or @handle a line that nothing the build writes may show, and `never: <word>` for a word
that must never show. It stays on this machine and is never copied into the build; an empty file checks against none. `new` does not write it, and the line it prints stops until
the file exists. A public build of a page with a board that draws words somebody wrote (notes, records, events,
releases) is refused without `--names`, before any account is read or any board reads a record; an empty file is enough.
This refusal is new in 0.3.0: 0.2.0 and earlier built such a page with no name check when `--names` was left out. Since
0.4.1 one matcher looks for a name, an @handle and a never-show word alike, with or without accents, its words in either
order, apart, joined or run together: in everything a note carries, where a note that holds one is left out and counted,
and in every file of the build, read before any is written (but the package's own files, known by their sha256, and a
file that is not text, which the build's line counts). A page it refuses says which line of the list it met, by its
number, never its words, and a refused build writes nothing.

**A group's public build** (the same line without `--preview`) needs a name on the account: the organisation's profile
record, which org-os publishes, or else the display name on the account's ordinary profile, checked by the names list
and the amount rule like every word the page draws. Without either, the build says so, says how to set one, and points
back to `--preview`.

**The other starters.** Each one's `new` prints its own line:

| Starter | Its line adds | Before it builds or is published |
|---|---|---|
| `library` | nothing | builds in an empty folder; a board with nothing to show is left out, and the build says so |
| `collection` | nothing | a preview without `--index` leaves out, and says, the boards that read the network's index; a public build needs `--index <the index folder>`; the file's `leave_off`, commented, needs the address of a page where a group can ask not to be shown: a public build of the file as `new` writes it is refused until it is set |
| `network` | `--index <the index folder> --leave-off <the leave-off list>` | the network's index or a snapshot of it: at this repository's root, `npm run index:rebuild`, then `npm run index:snapshot`, or, for a first look as a preview, the package's own invented `samples/snapshot`; the file's `leave_off`, commented, needs the address of a page where a group can ask not to be shown: a public build is refused until it is set |
| `group` with `--repo <folder>` | `--repo <folder>` | a group's page of an org-os instance: as for a collection, its file's `leave_off` is commented, and a public build is refused until it is set. A group's page from its account alone (`--account`, the quickstart's) draws no other group and does not need it |
| `project` | `--repo <folder>` | an org-os instance: `new` refuses a project without `--repo`; name the project's public repository in the file's repository board |

A static build carries each font it keeps with its licence text beside it in `assets/` (every font the engine ships is
under the SIL Open Font License).

## Publishing at your own address

A portal file can name only the address the page will live at, `publish: { url: https://our-group.example }`, and the
page is the group's to host there on any static host: put `<out>/site/` at that address. `portals publish our-page
--dry-run` shows the record readers would find the page by; nothing is sent anywhere, and `portals publish` without
`--dry-run` refuses it. Since 0.4.6 `portals record our-page` shows the same record and the account it would go to,
and with `--apply` writes it to the group's own account, with an app password. When the file keeps its `publication`, a public build of a page at a domain's root writes
`.well-known/site.standard.publication` so readers can check whose the page is; for an address with a path the build
says the exact address where the domain's holder must serve it. The README inside the package says the rest.

Since 0.4.1 a page is drawn at a domain's root and below one alike (an address with a path, a GitHub project page): it
names its sheets, their fonts and its script from its own folder. A page built by 0.3.0 or earlier and hosted below a
root is drawn without its styles; build it again with 0.4.1.

## In a browser

`@org-os/portals/browser` reads a portal file, draws its page and makes the same files `portals build` writes, byte for
byte, in a browser and with nothing of Node; the starters, stylesheets and fonts come through the package's exports. It
reads an account through the page's own fetch with the command's limits: https, a host name and never an address, no
redirect, no credentials, ten seconds, a size cap. A board that reads an org-os folder's own files is left out of a page
made in a browser, and said. A page that draws words somebody wrote is made only with a names list and a page check
handed in. What a browser cannot guard: it cannot ask what a name resolves to, so a public name whose
address is a private one is asked all the same, where the command refuses it.

## Where the code is

| Part | Where it is today | State |
|---|---|---|
| **The engine**: the portal file, boards, sources, starters, themes and the static build | org-os, [`packages/portals`](https://github.com/regen-coordination/org-os-template/tree/main/packages/portals) | Published as `@org-os/portals` (0.4.1 now), built from org-os, where its source lives with its own install and tests. It moves into this repository later, with its history, under a folder of its own; the package does not change when it does |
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
- **Reading list**: links a group gathered in Semble, shown on its portal's links board (since 0.1.0).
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
