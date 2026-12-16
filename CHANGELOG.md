# Changelog

The engine, published as `@org-os/portals`, with the two packages it needs: `@org-os/show-rule` (what a page may
show) and `@org-os/atproto-core` (reading an account). Their source is in
[org-os](https://github.com/regen-coordination/org-os-template); this repository is their home and release page.

## 0.1.0

The first release of portals as a package of its own.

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
- **The name check**: `--names <file>`, the group's own list, read and never shipped. Without it a page that shows
  notes is refused.
- **What may be shown** is decided by `@org-os/show-rule` and asked, never copied: drafts, private fields, the members'
  layer and the leave-off list stay off a public page. "OK with caveat" with no caveat written shows "caveat not yet
  written".
- **Words**: English only. Every word a translation fills in is listed in `WORDS.md`, shipped with the package.
- **Proven outside org-os**: the three packages, installed from their tarballs in an empty folder, build the two
  invented test pages byte for byte as org-os's own build does.

Not in 0.1.0: other languages; publishing a tile (the command writes to a folder only; a Web Tile is fully contained
only in Chromium browsers); members' boards reading an AT Protocol space; new record types; the engine's move into
this repository.
