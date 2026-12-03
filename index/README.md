# The index

A rebuildable reading of what organisations in the org-os network have published on atproto. It
reads only the types the network follows, only from the accounts on its list (`members.json`, kept
by the index's keeper; [Q12](../docs/DESIGN.md#decisions)), and only by GET. Being on the list is
not membership of anything: nobody is a member of the org-os network, joining is always to *a*
network, by link records, and none of the four has published one yet. The code still calls the list "members"; renaming it is proposed, not done. It holds no accounts, writes to no
repository, and runs locally (on `127.0.0.1`) for now. Where it is hosted is left for phase 4 ([phases](../docs/DESIGN.md#phases)).

## Rebuildable

Nothing in `data/index.sqlite` exists only here. `npm run index:rebuild` drops the database and
reads it back from each listed account's own repository:

1. resolve the account's DID (`plc.directory` for `did:plc`, `/.well-known/did.json` for `did:web`)
   and take the PDS endpoint from the document;
2. `com.atproto.repo.describeRepo` for the repository's record types, kept if they match a followed
   NSID or NSID prefix;
3. `com.atproto.repo.listRecords` for each, page by page.

The new reading replaces the old one in one transaction, and only if every listed account was read (pass
`--partial` to write what was read anyway). Two rebuilds give the same rows, apart from
`indexed_at`. Delete the file at any time; the next rebuild brings it back.

`npm run index:follow` keeps it current from Jetstream between rebuilds. It asks only for listed
DIDs and followed record types (an empty list means "everything" to Jetstream, so it refuses to
start without both), applies creates, updates and deletes, and stores its cursor. A rebuild resets
the cursor to a minute before the rebuild began, so nothing published meanwhile is lost.

`npm run index:serve` serves it at `http://127.0.0.1:4690/`: `/members`, `/records?collection=&did=&q=&limit=&offset=`
(`collection`, the record type, may be a prefix such as `xyz.regencoordination.kb.*`), `/stats`, and one HTML page with
members, counts per record type and a search box.

## Snapshot

`npm run index:snapshot` writes the index's first public form ([docs/SNAPSHOT.md](docs/SNAPSHOT.md), decided as
F2): plain JSON files that portals and the member's window read, into `index/data/snapshot/` (gitignored) unless
`--out` says otherwise. It reads the database read-only, after `npm run index:rebuild`.

- `snapshot.json`: when the accounts were read (`readAt`, the rebuild's time) and when it was written, the last withdrawal applied (never what), the followed record types, the accounts
  with their record counts, a SHA-256 of every other file, and the rebuild command.
- `records/<collection>.json`: `{ records: [{ uri, did, cid, firstSeen, value }] }`, the shape the window reads.
  `firstSeen` is carried from the previous snapshot by URI.
- `lately.json`: the newest notes, dated by `createdAt`, then the time in a TID key, then `firstSeen`, and saying which.
- `search.json`: title and summary (under `asPublished`) and subject per record; nothing pulled out of the text.
- `shelves/<name>.json`, from `--shelves <file>` (`{ "shelves": [{ "name", "title", "libraries": [{ "did", "domains" }] }] }`).
  `--cites` adds the "cites" lines, which wait for their own word.

Each run replaces the folder: nothing from an older reading survives it. Records of an organisation in
`--leave-out <file>` (`{ "dids": [...] }`) or whose profile says `connecting: "nobody"` are in no file, and a
record type about persons is refused. It refuses to write where git would keep the files, and into a folder that
holds anything but a snapshot. Nothing here puts a snapshot online.

## The keeper's page

`npm run index:keep` (or a double click on `index/keep.command`) opens a page at `http://127.0.0.1:4691/` where a library is
added by its address: it is listed, read and in the snapshot, or none of the three. Nothing is edited by hand. It keeps its
list, its reading and its snapshot in `index/data/keep/` (gitignored). `npm run index:keep -- add <address>` does the same by
command. A library that shows no note says why. [docs/KEEP.md](docs/KEEP.md).

## Certified's public records

`npm run index:certified` reads organisations, their updates and their places from Certified, by GET with no sign-in,
into `index/data/certified.json` (gitignored). `npm run index:snapshot -- --certified index/data/certified.json` puts
them in the snapshot as `certified/groups.json` and `certified/updates.json`. A reading over a day old is refused.
`--leave-off <file>` (`{ "dids": [], "sites": [] }`, kept out of git) is given to both commands. Rules and reasons:
[docs/READS.md](docs/READS.md).

## A library's plain files

`npm run index:libraries` reads the libraries listed in `libraries.json` (empty until the keeper lists one) from the
plain files org-os-kms writes; `npm run index:snapshot -- --libraries index/data/libraries.json` puts each in the snapshot
as `libraries/<name>.json`. One behind a sign-in is said to be gated and is not read.

Every record in a snapshot has a `short` form (group, date, link), and every file lists, in `asPublished`, which
fields are the group's own words, titles among them. A public page shows a group's update by its short form only.

## Scope

| File | What |
|---|---|
| `members.json` | The accounts the index reads ([decision Q12](../docs/DESIGN.md#decisions)): name, DID or null, where the DID was found |
| `config.json` | Followed record types, PLC directory, Jetstream endpoint, database path, port |
| `src/backfill.mjs` | Backfill and rebuild |
| `src/follow.mjs` | Live follow over Jetstream |
| `src/serve.mjs` | The read surface |
| `src/link-state.mjs` | The state of a link between two organisations, from both repositories' `link` records: mutual, claimed, unknown or withdrawn (phase 3; pure). The snapshot writes it as `links/state.json`, and the portal draws its map from it |

Followed record types: the network's own types (`org.orgosnetwork.profile`, `.link`, and the drafts
`.need` and `.offer`), the federation's `xyz.regencoordination.kb.*`, and
Certified's `app.certified.actor.organization` and `org.hypercerts.context.attachment`, and Open Social's
`community.opensocial.hierarchy` and `community.opensocial.profile`, read and not adopted
([Q30](../docs/DESIGN.md#decisions); `src/open-social.mjs`): a hierarchy side is kept only when approved, and never
with who asked; a profile only by its name, description, joining type and date. Open Social's records about persons
(membership, admins) are refused like Bluesky's.

Privacy floor:

- Only records whose AT-URI is in a listed account's own repository are stored. Events from any other DID
  are dropped before they touch the database.
- Other DIDs that appear inside a record stay inside its JSON; they are never extracted, indexed or
  followed.
- Attachments are stored as published; no link out of them is fetched.
- Link state is computed by `src/link-state.mjs` from both sides' own records, for the snapshot (`links/state.json`)
  and the portal's map alike. An account the index could not read makes what is said of it `unknown`, never claimed.

## Smoke run, 2026-11-23

`npm run index:rebuild` against the four organisations listed, read-only, 00:27 UTC. 1,608 records, no errors.

| Organisation | Record type | Records |
|---|---|---|
| ReFi DAO | `xyz.regencoordination.kb.claimEvidence` | 341 |
| ReFi DAO | `xyz.regencoordination.kb.conceptLineage` | 53 |
| ReFi DAO | `xyz.regencoordination.kb.encyclopediaEntry` | 218 |
| ReFi DAO | `xyz.regencoordination.kb.resource` | 628 |
| ReFi DAO | `xyz.regencoordination.kb.signal` | 367 |
| ReFi BCN | `app.certified.actor.organization` | 1 |
| Regen Coordination (Knowledge Commons WG) | (no account) | 0 |
| Brasil Regenerativo | (no account) | 0 |

Nobody on the list publishes the network's own types or `org.hypercerts.context.attachment` records yet.
ReFi BCN's repository also holds `org.hypercerts.claim.activity` and others; they are not followed.

## Open

- Jetstream mirrors Bluesky's relay. Whether that relay crawls `certified.one` (ReFi BCN's PDS) was
  not checked; if it doesn't, ReFi BCN's changes arrive only at the next rebuild.
- ReFi DAO's DID is the commons' dev identity, which its own notes mark as disposable. When it is
  replaced, change `members.json` and rebuild.
- Node 22.5–22.12 need `--experimental-sqlite` for `node:sqlite`; 22.13 and later don't.
