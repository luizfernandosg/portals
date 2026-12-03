# The index's first public form: a snapshot

A design note, 27 Nov 2026, for a decided thing. Built since: `npm run index:snapshot` writes it
(`index/src/snapshot.mjs`). Decided (F2): the index's first public form is
a **snapshot**, not a service. It is a set of dated plain files that the keeper rebuilds daily to start, and at once
when a group withdraws something. Portals and the member's window read it. Beside it is the index's own page, where
everything it holds can be browsed and searched. The live hosted index comes later, for the feed. Where the
snapshot is put online, and when, is the keeper's word.

## 1. The privacy floor, read again for a published snapshot

The floor ([index/README.md](../README.md)) and the Rules ([README](../../README.md#rules)) were written for an
index that answers on one machine. A published snapshot is a copy of other organisations' public records that
anyone can download. Read again, the floor says this about what it may show.

- **Only what the owners published openly, from their own repositories.** Listed accounts, followed record types,
  records whose address is in the owner's own repository, read by GET. Nothing from inside a membrane, which is
  never published in the first place. Nothing from an account not on the list, even when a record names it.
- **Organisations, not people.** "No individuals' data is republished" is read as follows:
  - The snapshot follows no record type about persons: no personal profiles, posts or member lists.
  - It reads no account that belongs to a person.
  - Organisations' published notes can name people in their text. Those notes appear as their owners published
    them, with their origin and a link back. People named inside them are never extracted, listed or made
    searchable as people. The search covers titles, summaries and subjects, not names pulled out.
  - A record type added to the followed list is checked against this before it goes in.
- **No new extraction.** Other DIDs inside a record stay inside its JSON. The one exception is the "cites" pointers
  to listed accounts proposed in [SHELVES.md](SHELVES.md), which waits for its own word.
- **It says what it is.** Every file and the page carry the reading's time, the accounts it was read from, and a
  line saying that it is a copy and that the owners' repositories are the source.
- **Searchable is new.** The owners published to atproto, where their records can already be read one by one.
  Gathering them into one searchable page is the index's purpose, and the Q24 rule still applies: the page shows a
  part only when something public exists for it.

## 2. Withdrawal

A withdrawal has to win, and fast.

- **What counts.** A record deleted from its owner's repository. A record type the owner stops publishing. An
  organisation that asks to be left out, which takes it off the list and drops all its records. A
  `connecting: "nobody"` line, once the index honours it (portal types proposal).
- **How the keeper learns of one.**
  - Each daily rebuild compares with the previous reading and lists every address that went missing.
  - `index:follow`, while it runs, sees deletes as they happen.
  - A group can also tell the keeper directly. The page says how, in one line, with no account needed.
- **"At once" means:**
  - a rebuild and a new snapshot replacing the old one, the same day, as soon as the keeper knows;
  - the page saying "last withdrawal applied: date", without naming what was withdrawn.
- **Replaced, never added to.** Each file carries its date, but only the newest set is public. The previous set is
  removed when the new one goes up, and nothing keeps an archive of old readings.
- **Never committed to git**, whose history would keep a withdrawn record forever. That includes this repository.
  The snapshot is built outside the working tree, or into a gitignored folder.
- **What can't be recalled.** Copies someone already downloaded, and any cache or web archive the host doesn't
  control. The page asks readers to read it again rather than keep copies, and the host chosen for it should allow
  archives to be turned off. Both are named plainly, not promised away.

## 3. The files

All plain JSON, so a portal on a static host can read them without a database. The window keeps reading the SQLite
database on the keeper's machine (`ORG_OS_NETWORK_INDEX`, already built).

| File | What |
|---|---|
| `snapshot.json` | When it was read; the last withdrawal applied; the followed record types; each account's name, handle, account host, authorities and record count, and how it came onto the list; a SHA-256 of each file; the command that rebuilds it |
| `records/<collection>.json` | Every record held, as published: address, account, CID, the record, and `firstSeen` (section 5) |
| `links/state.json` | Every link between two organisations named in `snapshot.json`, `{ a, b, relation, network, state, by, withdrawnBy, since, uris, reason }`, told from `a` (the DIDs in sort order). `state` is computed from both sides' own `org.orgosnetwork.link` records by `src/link-state.mjs`: `mutual`, `claimed`, `unknown` (the other side's account was not read) or `withdrawn` (a side deleted its record since the previous snapshot, which is read back from the same folder; said once). Links to anyone not named there are not in it. Written when the index follows `link` |
| `links/open-social.json` | Parent-and-child links on Open Social that both sides approved, `{ parent, child, since }`, said to be written by one server (DESIGN Q30). Written when the index follows the hierarchy |
| `lately.json` | The newest records across the accounts, newest first, capped (say 50): address, account, date and which date it is, the link, and (as published) title and summary |
| `search.json` | One row per record for the page's search: address, account, record type, subject, and (as published) title and summary. Never names pulled out of the text |
| `shelves/<name>.json` | For each collection: the records on it, grouped by library, and the "cites" and "same source" lines ([SHELVES.md](SHELVES.md)) |

Today's reading is 1,608 records in a 3.9 MB database, so the files are small.

## 4. How old it may be

- Rebuilt daily (decided), and at once after a withdrawal.
- Every reader shows "read by the index on …", never "live". A reader warns when the snapshot is more than 2 days
  old and stops showing it after 14, so a forgotten snapshot fails visibly rather than going quietly stale.
- A daily rebuild needs the keeper's machine, or later a scheduled job somewhere. Choosing where is a hosting
  decision.

## 5. What "published lately" needs

**Today "latest" is not latest.** ReFi DAO's commons records have no `createdAt`, their record keys are random IDs,
not time-based TIDs, and all share `last_reviewed: 2026-09-20`. The network portal sorts by that date and then by
address, so its "latest" is effectively alphabetical.

- **Each record's own date where it has one:** `createdAt`, else the time inside a TID record key.
- **Otherwise `firstSeen`**, carried across rebuilds. A rebuild drops the database, so it first takes `firstSeen`
  from the previous snapshot by address. A new address gets the rebuild time, or the event time when
  `index:follow` saw it arrive.
- **Honest words:** "first read by the index on …" wherever only `firstSeen` is known. Never "published on".
- **A known limit:** the first snapshot marks everything as seen at once. Until the second daily reading, the
  board says so instead of showing an arbitrary 50.

## 6. What a collection needs from it

What [SHELVES.md](SHELVES.md) lists, written into `shelves/<name>.json` at each rebuild:

- the authorities per account;
- the collection definitions;
- the "cites" pointers;
- the "same source" pairs.

A collection is a query over the snapshot, saved as a file.

## 7. The index's own page

The seventh mock-up, revised. The one drawn on 27 Nov says "members' windows" and lists the feed. The page:

- **The reading.** When it was read and how old it is; how many records; the last withdrawal applied; checksums;
  "rebuild it yourself" with the command.
- **Browse and search everything it holds.** By account, by record type (named in words first: "notes from
  libraries", "organisation profiles", "links"), by subject. Search over titles, summaries and subjects. Each
  record shows its origin, its date and which date that is, and a link to the owner's own page where one exists.
  What the organisations know comes first.
- **Published lately and the collections.** A board each.
- **The accounts it reads.** Name, handle, account host, authorities, record count, and how each came onto the
  list. "No account yet" is shown plainly. One line names who keeps the list (the practice, as keeper, until the
  groups choose a steward). It never says "members".
- **What it won't do.** Hold accounts, write anywhere, read inside a membrane, follow anyone not on the list, pull
  people out of the text, keep old readings. Then how to ask for something to be taken out.
- **What reads it.** Portals and the member's window.
- **Where it is.** "Not online yet" until the keeper says where. The feed is not mentioned until it exists.

## 8. Decisions this asks for

1. The floor read as in §1, especially "organisations, not people" and the search that never pulls out names.
   This changes a written rule, so it needs the keeper's word.
2. Withdrawal as in §2, including "never in git" and how a group tells the keeper.
3. The 2- and 14-day reader limits.
4. `firstSeen` and the words "first read by the index on".
5. Where the snapshot and the page go online: the keeper's.
