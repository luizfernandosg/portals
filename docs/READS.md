# What a portal reads

A spec, 28 Nov 2026. Proposed. Publishing a snapshot, and where, stays the
keeper's word. Built on the snapshot ([SNAPSHOT.md](SNAPSHOT.md), branch `feat/index-snapshot`).

## 1. What exists and what changes

Today the snapshot holds the records of the accounts on the keeper's list. It gains two more readings and one list:

| Reading | From | Into |
|---|---|---|
| Certified's public records | `api.hypercerts.dev`, read by GET with no sign-in | `certified/groups.json`, `certified/updates.json` |
| A library's plain files | the address a listed group publishes its library at | `libraries/<name>.json` |
| The leave-off list | the keeper's own file, never committed or published | nothing: what it names is in no file |

`records/` gains a `short` form beside each record, and `lately.json`, `search.json` and `shelves/` move their words under
`asPublished` (section 4b). The window and the Portals engine read only `snapshot.json` and `records/` today, and read a
new snapshot as they read the old one. Nobody read this way is called a member of anything. The words are "what this
page reads".

## 2. Certified's public records

### What is there, counted on 28 Nov 2026 (20:45 UTC)

- The directory lists several thousand organisations, and many of their records carry a `publicEmail`.
- **646** updates, by **237** accounts. **222** of those have an organisation record. **15** do not, and may be people.
- Certified's organisation labeler marks **23** of the 222 `likely-test`. **199** accounts remain, all of them labelled. They hold **189** distinct
  names: 7 names are shared by 17 accounts, one of them by five.
- Of the 222, 148 published a point, 52 a polygon, 1 a country code and 21 no place.
- 7 updates hold text shaped like an email address.

The Portals mock-up's 162 groups were accounts that posted an update, filtered by a list of words in their names. It
did not ask for an organisation record. This reading replaces that filter.

### Rules

1. **Organisations only.** An account with no organisation record is dropped. One whose record says
   `visibility: "unlisted"`, or anything other than `public` or nothing, is dropped.
2. **Certified's own labels decide what is a test.** `likely-test` from the organisation labeler
   (`orglabeler-production.up.railway.app`, source `did:plc:pswneepkd5lesumj7ejmkbal`) drops the account. A withdrawn
   or expired label does not count. Another labeler's word does not count. If the labels cannot be read, the whole
   Certified reading fails and nothing is written, because an unfiltered reading would show test data as real. The
   label is checked by its source, not by its signature: the endpoint is trusted.
2a. **The organisation's own label wins.** The activity labeler also marks single activities `likely-test`. Taken as a
   rule, that dropped 13 real groups the organisation labeler marks `standard` (found on the real reading). So it is
   asked only about groups with no such word of their own.
3. **Only groups that posted an update**, unless the keeper asks for `all`. **They are counted as accounts**, never as
   groups. Nothing is merged by name: each entry's `sameName` lists the other accounts shown with the same name (letter
   forms, case and spaces aside), which may or may not be the same group. `snapshot.json` gives `accounts`, `distinctNames` and
   `accountsSharingAName`. The path `certified/groups.json` keeps its name for now.
4. **Named fields, copied one by one; never the record.** Group: `did`, `name`, `about`, `types`, `site`, `place`.
   Update: `uri`, `did`, `date`, `title`, `text`, `on`. So `publicEmail`, `legalName`, signatures, logos and any
   field added later cannot come through. Text holding something shaped like an email or a phone number is left
   out, not edited (section 4a).
5. **A place is a country on a fixed list, with a point to one decimal degree (about 10 km), or it is nothing** (4d). What
   groups publish as a place is often a full address: of 189 read on 28 Nov, 78 held digits and 29 a plus-code, and
   some may be homes. A street can't be told from a town by its words, so nothing is cut out of it. Either the last part is a country in
   `index/countries.json` (243 countries, 1,611 spellings, no Georgia and no Jersey), or there is no place, no point, and its blob is
   not asked for. The words themselves are in no reading and no file (decided 29 Nov 2026). The point comes from a location record in the group's own
   repository. A polygon gives no point: its outline can draw someone's land. A point kept in a small text blob is asked of
   `certified.one` only, and counts only if it matches its own hash. If more than a fifth cannot be read, the reading fails.
   **An account whose name is shaped like an address** is left out.
6. **An update belongs to its author.** Its address must be in the repository of a group that was kept. `on` keeps only
   pointers into that same repository. Text is the first paragraphs, at most 300 characters, and no image is fetched.
7. GET only, named operations and parameters only, a fixed user agent, no cookie and no credentials, a limit on
   pages, and a refusal to follow a redirect.

## 3. A library's plain files

`org-os-kms` writes `.well-known/knowledge.json` and `api/` (released, 0.7.6). Nothing else is needed, so a group
need not use AT Protocol.

1. **Only addresses the keeper lists**, in `index/libraries.json`: `{ name, title, home, did, own }`, `home` an https address.
2. **Only what is under that address.** Each path comes from `api/index.json`. It must be on the same host and under
   `home`, with no redirect, and no file over 8 MB. An address elsewhere is refused, so a library cannot make the
   keeper's machine fetch something.
3. **A library that answers 401 or 403 is not public.** It is reported as gated and left out. No credentials are
   sent. ReFi DAO's site answers 401 today, so it is read from a test account only.
4. **Only schemas about knowledge**: `encyclopedia-entry`, `resource`, `claim-evidence`, `option-entry`,
   `concept-lineage`, `signal`. Types that name people or wiring (`contribution-record`, `relationship-record`,
   `source-system` and any unknown type) are not read. `knowledge.json` may carry sources with a steward's name, so
   only its name and published domains are used.
5. **The gate read again on this side**, with the framework's own four words: `ok-with-caveat`,
   `source-linked-unreviewed`, `reviewed-for-explanation`, `reviewed-for-guidance`. (An earlier line here had `ok`, which
   is not one of them.) A held, deprecated or archived note is not read. `review` says what a note can stand behind:
   `reviewed`, `unreviewed`, or `unclear` where **its record says reviewed and drafted with AI**. Those are the words a person reads, decided 29 Nov 2026:
   a note an agent drafted and a person reviewed says both, and neither is taken away. **Of a note with the AI mark the day is asked too:** `last_reviewed`,
   a real day written YYYY-MM-DD and not after the reading's. Without it the note is `unreviewed`. Who reviewed it is private, so the library
   checks that and no reader can. A note without the mark is reviewed by its maturity alone. The day of a note that says both is kept as `reviewDay`, so a page can check it, never as
   the date in its short form. `unclear` is only the value in the file. It stays, because a
   reader that meets a value it does not know shows no mark, and the note would pass for reviewed. `public_use` is carried through, as `publicUse`, also on a
   note in `alsoHeld`. A note marked `source-linked-unreviewed` is `unreviewed` whatever its maturity or review date, its date is never
   given as a review date, and a reading that says otherwise is refused. Tested on files kms's own publish wrote with
   `publish.unreviewed: marked`. **Stricter than kms in one case:** it counts a draft with a named reviewer as reviewed, but the
   name is never published, so the reader can't see it and says `unreviewed`. `maturity` and `last_reviewed` are kept, so a page can say "unreviewed" where that is
   so. `firstSeen` is carried between readings, as for records.
6. **One note, one place.** A note that carries an `atUri` the snapshot already holds is not listed twice; its web
   address goes in `alsoHeld`. Only where the keeper lists that account as the library's own, so one group's file can't
   hide another's note.

## 4. The leave-off list

A keeper's file: `{ "dids": [], "sites": [] }`, given as `--leave-off`.

- It names groups that asked not to be shown, so it is itself sensitive. It is never committed, never published and
  never written into a snapshot. A hash would not hide it: anyone could hash every address in the directory.
- **It is applied when reading and again when writing**, to accounts, records, groups, updates, libraries and collections,
  and to any pointer the index itself writes. A note another group published that names a left-off one in its words stays
  as its owner published it; a record whose `subject` is that group goes with it. The present `--leave-out` becomes this list's `dids`; both names work.
- **Where a snapshot is read**: a left-off group is simply absent. A reader must not fill the gap by reading
  Certified or an account directly, and must not show a snapshot over 14 days old (SNAPSHOT.md §4).
- **Every run states a count, never a name**, and a group left off since the last reading counts as a withdrawal.

## 4a. No email or phone leaves with a snapshot

By value, not by field name, for everything: records, Certified, libraries.

- **Where records come in**, a field or list item that holds one is withheld whole, at any depth, also when the `@` is
  encoded. The record says which of its fields (`withheld`), because its value no longer matches its CID.
- **Where files go out**, `writeSnapshot` refuses any file that still holds one and names the file, never the value.
- The rule matches a whole `local-part@domain`. A looser one would have removed 32 web addresses
  (`medium.com/@name/...`) from the 1,608 records; this one matches the single real case.
- An organisation's own Certified record in `records/` is also copied by named fields, and left out when unlisted.
- **Not scrubbed, for a decision:** 17 published fields hold a `0x` address of 40 digits. They may be contracts or
  people's wallets, and the reader can't tell.

## 4b. A short form, and what is the group's own words

Group descriptions, update texts and titles name people, and no pattern finds them all.
Nothing is scrubbed of names. Instead:

- **Every record has `short`**: `group`, `date`, `dateKind`, and `link` to where it was published: the Certified page of
  the activity or the group, the account's own host, or the library's own file. No link is made up.
- **What the group wrote is apart**, under `asPublished`: the `title` of everything, an update's `text`, a group's
  `about`, a note's `summary`. An account's record keeps its whole `value`.
- **Each file lists its fields that are the group's own words, "as published by the group"**, in `asPublished` at its
  top. A test works out from the content, not from the list, that none is left unmarked.
- **Decided 28 Nov 2026:** on a public portal a group's update shows the group, the date and a link. No
  title and no text. The snapshot keeps them, marked, for a later decision.
- **Not marked, and worth knowing:** a group's `name` is treated as a fact, and a few groups could be named after a
  person. Its place is a country. A link to a library's note ends in the note's id; org-os-kms gives UUIDs, but a hand-made id
  could hold words.

- **A library note's title may be in its short form** (decided 28 Nov 2026), because it comes from what a group published as
  a library, not as a post. Four conditions, all needed: the keeper's entry says `own: true` (the group publishes this library
  itself; without it, none); the note has one of the four public words; kms did not publish it on another group's behalf
  (any claim mark on it: `onBehalf`); and it is not shaped like an address. Otherwise `short.title` is null. **The engine must still
  refuse a title that matches a name in the publishing group's own people file**: the index has no such file and can't.
  It should read `short.title`, not `asPublished.title`, which every note keeps. Updates, accounts and records have no title in theirs.

## 4c. The check where files go out

`writeSnapshot` looks in every file, whatever made it, and refuses the whole snapshot, naming the file and never the value, when:

- a `place` is not exactly a country on the list with a rounded point (or null);
- a `short` is not exactly group, date, dateKind and link, or its group is shaped like an address;
- a library note's title is there and the four conditions of 4b don't all hold, or it is not that note's own title;
- a `name`, `title` or `account` is shaped like an address (a plus-code, a postcode, a street word beside a number).

What a group published (`asPublished`, a record's `value`) is marked and left as it is. The shapes guard names and don't
catch every address; a place is never judged by them. A reading made before this, with the words in `place.name`, is refused.

## 4d. No position finer than about 10 km

Decided 29 Nov 2026. The grid is **one decimal degree** for latitude and for longitude, each rounded to the nearest on its own. A dot is
at most 5.6 km north or south of what was published; east or west at most 5.6 km at the equator and less away from it (a cell is
11 km wide at the equator, 7.9 at 45°, 5.6 at 60°), so near the poles a dot tells more than 10 km does.

- **Cut where it is read**, from the group's record or its blob. The exact value is in no reading and in no file.
- **A position can also be written out**: a plus-code, a pair of coordinates, degrees and minutes, or a map link holding one. In Certified's
  records, text that holds one is withheld whole, as with an email: a group's `about`, an update's title and text, a site.
  A name that holds one leaves the account out, as a name shaped like an address does.
- **A point that rounds to 0,0 is none**: that is a map's empty form.
- **The way out refuses** a finer point anywhere, and in `certified/` a written position or the words of a place, naming the file and never the value.
- **A reading made before this is refused** and has to be made again. The keeper's page makes it by itself.
- **Not touched:** a record's `value` in `records/`, which is the owner's own and not Certified's; and a street address a group wrote in its
  `about` or an update, which no pattern finds.

## 5. What the Portals engine should call, rather than repeat

| Its need | Call | Not |
|---|---|---|
| Groups, globe, the record | `certified/groups.json`, `certified/updates.json` | `api.hypercerts.dev` from the engine, or the mock-up's script |
| Notes from a group without an account | `libraries/<name>.json` | fetching a group's site during a build |
| Collections across libraries | `shelves/`, later with `libraries/` joined | a second join in the engine |
| "Published lately" | `lately.json` | dating records itself |

The engine keeps its own membrane and should admit the new files under their own reasons ("read from Certified",
"published as plain files"). Its `account` source reads a PDS directly, so it does not see the leave-off list. It
should be allowed only for the portal's own account, or take the list as well. **Found while reading:** its sums are
checked over every file in `snapshot.json`, so new files are covered already.

## 6. Slices

| # | What | Ends in | Needs |
|---|---|---|---|
| 1 | Certified: reading, labels, rules, the two files, the leave-off list applied | the real files, read locally, and their counts | nothing; scope below |
| 2 | A library's plain files. **Built 28 Nov on sample data; no library is listed.** | a sample instance's library in `libraries/`, read from a local server | which first library to list |
| 3 | Points held in blobs; the activity labeler, for groups the organisation labeler says nothing about. **Built 28 Nov: 199 accounts, 138 points.** | a globe | nothing |
| 4 | Plain-file notes on collections | one collection across two libraries | the practice's first notes (seed) |

Tests are first, one file at a time, with fixtures and no network. A real reading is a separate command.

## 7. Open, with a recommendation

1. **Decided 28 Nov 2026: the groups that posted an update**, with an organisation record and no test label (199
   on 28 Nov), not the whole directory. This also settles the 15 accounts with no organisation record: left out.
2. **Decided 29 Nov 2026: about 10 km, cut where the data is read** (4d). A group's own portal may show its own place as exactly as the group chooses.
3. **How a group asks to be left off.** A keeper's address on the page. Recommended: a mailbox or form of the
   practice's, saying the request is honoured the same day.

4. **Decided 29 Nov 2026: the words of a place are left out of the reading.** They are often a street address, so they said more than a
   10 km dot does, and no page showed them. A reading that holds them is refused and has to be made again. No fixture may hold a real place, and
   that was checked against these words: `npm run index:invented` reads them into memory, looks in every file, and keeps nothing. Run it before a landing.
