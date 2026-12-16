# Changelog

The engine, published as `@org-os/portals`, with the two packages it needs: `@org-os/show-rule` (what a page may
show) and `@org-os/atproto-core` (reading an account). Their source is in
[org-os](https://github.com/regen-coordination/org-os-template); this repository is their home and release page.

## 0.2.0

The engine works in a browser too. The command's pages are unchanged, byte for byte, except that a static build now
carries its fonts' licences.

- **`@org-os/portals/browser`**: a portal file read, its page drawn and its files made in a browser, with nothing of
  Node; a test walks every import to hold that. `buildInMemory` makes the same files `portals build` writes, as bytes,
  and a test compares each file's sha256 both ways. A board that reads an org-os folder's own files is left out of a
  page made in a browser, and said.
- **Its reader of an account** goes over the page's own fetch with the command's limits and sentences: https only, a
  host name and never an address, no redirect, no credentials, ten seconds, a size cap. A browser cannot ask what a name
  resolves to, so a public name whose address is a private one is asked all the same; the command refuses it.
- **Exports**: the starters, the stylesheets, the globe, the fonts and their licences, each by its own path; a starter
  is filled in a browser as `portals new` fills it.
- **Font licences**: a static build writes each kept font's licence text (SIL Open Font License) beside it in `assets/`.
- **A collection**: `portals new` now says, as for a network, that before the page is published its file's `leave_off`
  needs the address of a page where a group can ask not to be shown.
- **The preview's sentence** (a group's account with no organisation profile) is an entry of the words list, so a
  translation fills it in.
- **Tested as a reader would use it**: the three packages installed from their files in an empty folder; every starter
  the command offers, `new` then the printed line; the browser entry loads no Node module and makes the command's page
  byte for byte.
- `@org-os/show-rule` and `@org-os/atproto-core` stay at 0.1.0: the same files as 0.1.0's release, not rebuilt.

**Known:** `portals build --out <folder>` writes the page into `<folder>/site/`, the folder to host, as 0.1.0 and 0.1.1
did. The README inside the 0.2.0 and 0.1.1 files says the page lands in `<folder>` itself; it is wrong on this.

## 0.1.1

What the quickstart promised now holds: every starter the command offers builds in an empty folder, or says what it
still needs.

- **`portals new` prints the exact line that builds the page**, and that line, run in the same folder, writes a page
  or says in one sentence what the account or folder still lacks.
- **`names.txt`**: one name or @handle a line that no title may show, kept on the machine; an empty file checks
  against none. `new` does not write it; the build asks for it first.
- **Group**: the printed line builds a preview first (`--preview`). A public build needs the organisation's profile
  record on the account, which org-os publishes; without it the build says so and names `--preview`.
- **Library**: builds in an empty folder; a board with nothing to show is left out, and the build says so.
- **Collection and network**: the printed line carries `--index <the index folder>` (and `--leave-off <the leave-off
  list>` for a network). Before a collection's or a network's page is published, its file's `leave_off` needs the
  address of a page where a group can ask not to be shown; the build says so, and `new` says it for a network.
- **Project** (and a group without `--account`): `new` refuses it without `--repo <folder>`: a project page reads an
  org-os instance.
- **A board whose source has nothing is left out** with a line in the build, including a project's standing board when
  the folder has no development file.
- **A starter's file names the `portals` command** in its header.
- **Tested as a reader would use it**: for every starter the command offers, `new`, then the printed line, in an empty
  folder, with the installed packages.
- `@org-os/show-rule` and `@org-os/atproto-core` stay at 0.1.0: the same files as 0.1.0's release, not rebuilt.

## 0.1.0 (pre-release)

The first release of portals as a package of its own. **A pre-release:** a page begun from the project starter did
not build in an empty folder, and the group starter's public build needed a record no account had yet. Use 0.1.1.

- **One command, `portals`**: `new` (a portal file from a starter, written under the current folder, never committed),
  `build` (the public page as plain static files, into an empty folder), `tile` (a finished page packed as a Web Tile,
  written to an empty folder, published nowhere) and `publish --dry-run` (the `site.standard.publication` record
  readers would find the page by; without `--dry-run` it is refused: nothing is sent in 0.1.0).
- **Five starters**: group, project, network, library and collection. The group starter draws a page from one public
  account, with nothing else installed. The network starter draws a network's page from an index snapshot
  (`build --index <snapshot folder>`); making the snapshot is the index in this repository (`npm run index:snapshot`),
  not yet packaged.
- **What a page reads from an account**: the group's notes by subject, the ones reviewed lately and a table of every
  note it may show; its Semble reading lists on a links board; its Matadisco dataset records on a cards board.
- **One stylesheet, the engine's own**, with its fonts and their licences.
- **Six looks**: `linen`, `atlas`, `meadow`, `commons`, `evening` and `refi`, each starter opening in its own. The
  command draws a page in any of the six and refuses the org-os Hub's own skins, which stay in the Hub.
- **The name check**: `--names <file>`, the group's own list, read and never shipped; every title and page is checked
  against it. (This line first said a page that shows notes is refused without it; no version does that: without
  `--names` the build checks no names.)
- **What may be shown** is decided by `@org-os/show-rule` and asked, never copied: drafts, private fields, the members'
  layer and the leave-off list stay off a public page. "OK with caveat" with no caveat written shows "caveat not yet
  written".
- **Words**: English only. Every word a translation fills in is listed in `WORDS.md`, shipped with the package.
- **Proven outside org-os**: the three packages, installed from their tarballs in an empty folder, build the two
  invented test pages byte for byte as org-os's own build does.

Not in 0.1.0: other languages; publishing a tile (the command writes to a folder only; a Web Tile is fully contained
only in Chromium browsers); members' boards reading an AT Protocol space; new record types; the engine's move into
this repository.
