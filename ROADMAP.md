# Roadmap

The order of work for portals. Each step says how we will know it is done. No dates are promised.

## What this repository was

It began as "the org-os network". That is no longer a product or a name (decided 6 December 2026). org-os is an
organisation's own side: its files, its library, publishing to its own account, and the shared types. Portals are the
reading side. This repository became the portals repository; its history and links are kept.

## What works today

- **The engine**, released as `@org-os/portals` 0.4.4 (see [CHANGELOG.md](CHANGELOG.md)): a portal file, boards,
  sources, five starters, themes, a static build and its own command, `portals`; the same page can be made in a
  browser, and a page can name its own address on any static host. A page from one account builds with the package
  alone, as a preview; a public page needs the organisation's profile record on the account, or a display name on its ordinary profile. Its source is in org-os (`packages/portals`) until it moves in.
- **The index** here rebuilds, serves, follows and writes a snapshot portals can read. It reads each tie between two
  organisations from both sides: mutual, claimed, unknown or withdrawn.
- **A network's page** here builds as one static page from the index, on invented organisations.
- **The checks** on GitHub run the tests and the lexicon check at each push to `main` and on each pull request.

Nothing is hosted or published, and nobody has joined anything.

## Next, in order

| Step | What | Done when | Issues |
|---|---|---|---|
| 1. The engine moves in | Before it moves, the engine gets its own tests for the page it draws, its own stylesheet and command, and its own type check. Then it comes here with its history, under a folder of its own; the published package (0.1.0 onward) does not change when it does | its releases are built from this repository; one rule decides what may be shown, in one place | [#4](https://github.com/luizfernandosg/portals/issues/4), [#5](https://github.com/luizfernandosg/portals/issues/5), [#6](https://github.com/luizfernandosg/portals/issues/6) |
| 2. A page from one account | A public account's page, with nothing installed but the package. Its Semble reading lists and its Matadisco Datasets board are in since 0.1.0; a page names its own address since 0.3.0, and a page at its domain's root that keeps its publication carries the well-known file (at an address with a path, the build says where it must be served); what is left is writing the portal's own record to the account (`portals publish` without `--dry-run`) | a public account's page builds from the package alone, and reads the same with or without those records | [#7](https://github.com/luizfernandosg/portals/issues/7) |
| 3. Share as a Web Tile | A portal's static build shared as a snapshot tile that shows inside posts, published by the group from its own account and replaced at each rebuild, never live | a tile built from a test portal opens as the same page | [#8](https://github.com/luizfernandosg/portals/issues/8) |
| 4. The website | The portals website, with a way to open a portal of your own, and Explore: starting points, the portals whose groups published a record, each one a place to begin from (its arrangement, none of its content) | someone with only an account reaches a page of their own in one sitting | [#9](https://github.com/luizfernandosg/portals/issues/9) |
| 5. A network's page on the engine | The page in `portal/` rebuilt on the engine, reading the same records as before; then a members' board that reads a members-only space for a signed-in member, in their browser, never in a public build | one build where there were two; a public build never reads the members' space | [#10](https://github.com/luizfernandosg/portals/issues/10) |

## Not planned here

Hosting groups' accounts, a relay, a labeller or moderation of our own.

## Waits for a decision

- Each publication: of a package, of a type, of a hosted page or index. The maintainer's, one at a time.
- Where the index is hosted, and its first public snapshot.
- `need` and `offer`: drafts until they are designed with the people who will use them.
