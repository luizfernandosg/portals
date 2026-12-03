# The keeper's page

A spec, 29 Nov 2026. Nothing here publishes or hosts anything: it
writes a folder on the keeper's machine, as `index:snapshot` does. Built on [READS.md](READS.md) §3.

## 1. What it is for

Adding a library took three things by hand: an entry typed into a file, `index:libraries`, `index:snapshot`. A keeper of a
commons should paste an address and press a button. And when a reading comes back empty, it should say why.

## 2. A reading that ends empty says why

Each library in a reading gains `why` (a sentence, or null when notes were read) and `left` (how many notes were there and
left out, by reason: `notForPublic`, `held`, `noTitleOrId`). They stay in the reading and on the keeper's screen and are
in no snapshot: they are for the keeper, and a page has no use for them.

| What was found | Status | It says |
|---|---|---|
| Sign-in is asked for | `gated` | it asks for a sign-in, so it isn't public |
| No `knowledge.json` | `gone` | there are no library files at this address |
| The files list nothing | `read` | its files list no notes |
| Only types that aren't read here | `read` | it lists *n* kinds of entry, none of them notes this reads |
| Notes, all left out | `read` | it holds *n* notes, none shown: *a* not marked for public use, *b* held back, *c* without a title or id |
| **Every address in the files is another one** | **the reading fails** | its files say they are at *that address*, and the list says *this one* |

The last is a failure and not an empty library, because an empty reading withdraws a group's notes, and two addresses that
disagree say nothing about what the group wants. The address the files give is named only if it could be a library's home
(https, a public name, nothing else in it). Otherwise it says the files give an address this can't read, and doesn't repeat it. Some addresses elsewhere and some here: those here are read, as today.

## 3. A library by its address, one action

`index/src/keep.mjs`. A **keeper's folder** (`index/data/keep/` unless `--folder` says otherwise, and never one git would
keep) holds `libraries.json` (the list), `leave-off.json` if there is one, `libraries-reading.json`, `certified.json` if the
keeper reads Certified, and `snapshot/`. The index's database is where it was.

**The page**, `npm run index:keep`, at `http://127.0.0.1:4691/`:

1. **Address.** Paste what the group gave: the site, the folder, or the address of `knowledge.json` itself. No scheme means
   https. `http` is refused.
2. **Look.** Reads the library and writes nothing. Shows the name its files give, how many notes are reviewed, unreviewed,
   or say both reviewed and drafted with AI, what was left out and why, and the account it names. An address already listed, or left off, stops here.
3. **Add.** The name (from its files, to correct). One box, off: *The group publishes this library itself*. Without it no
   title is shown (READS.md 4b). If the files name an account, a second, off: *This account is the group's own*. It only
   decides whether a note read from both is listed once. Then the button does everything: list, read, snapshot.

Below: the libraries listed, each with what its last reading found and **Stop reading**, which takes it off the list and
writes the snapshot again (asked for once more first).

**By command**, the same code: `npm run index:keep -- add <address> [--title <t>] [--own] [--account]`.

**Rules:**

- **All or nothing.** The list, the reading and the snapshot change together. If any step fails, each is as it was, and the
  page says which step and why. Another listed library that can't be read stops an add, by its name: writing without it
  would withdraw its notes.
- **Nothing the snapshot already had is dropped by an add.** A snapshot that holds Certified's records is written again with
  them: from the folder's reading if it is under a day old, else read again. One that holds accounts needs the database.
- **Taking one off always works**, whatever the others' sites answer: they keep a reading of the last day, or are read again and
  one that can't be reached is left unread. Only Certified's own failure can stop it.
- **A library that can't be read, or that shows nothing, isn't added.** The reason is §2's.
- The page is for the keeper only: 127.0.0.1, its own `Host` and `Origin` only, a token made at each start, JSON only, a
  content security policy with no outside source. Words from a library are put in as text, never as HTML.
- The page names no person and asks for none. It sends nothing but the GETs a reading makes.

## 4. Not here, or not decided

- **It isn't in the Hub.** The index is a program of its own, in its own repository, and the Hub does not carry it. Opening
  the page is one command, or a double click on `index/keep.command`. A Hub button that opens it is possible later.
- Taking a request to be left off back: that is still the file (§5 has the rest).
- Where a snapshot is published: the keeper's word, as before.
- Whether a library that went `gone` should keep its notes for a while (the walk's note). Unchanged here.
- A group's domain that points into the keeper's own network: refused by name, not by what the name resolves to. As today.

## 5. Requests to be left off, on the page (29 Nov 2026)

So that the keeper's side ends at no file.

- **Enter one:** an address or an account. It is kept in `leave-off.json`, and what it names goes out of the snapshot at once. One that names nobody shown is kept too.
- **Settle one that can't be told** (LEAVE-OFF.md §1): the page shows what was asked for and each thing it could mean, by name and address,
  with two buttons: *This one asked* and *Not this one*. The answer goes into `sites` or `checked`. While any question is open the snapshot
  isn't written: what is shown stays as it was, and nothing is added. At the last answer it is written.
- **An answer is kept even if the writing fails then**, and the page says so. The other way round would lose a request.
- What was asked for is shown on the page and nowhere else: not in a message, a log, a file or a report. The page asks for it with the token.
- Only an address that can't be told now can be settled. Taking a request back is not on the page: it is the one thing left to the file.
