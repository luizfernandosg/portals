# Changelog

The engine, published as `@org-os/portals`, with the two packages it needs: `@org-os/show-rule` (what a page may
show) and `@org-os/atproto-core` (reading an account). Their source is in
[org-os](https://github.com/regen-coordination/org-os-template); this repository is their home and release page.

## 0.4.9

Two boards: Photos, galleries a group made on Grain, and Books, a group's own shelf on Bookhive. It asks for the show
rule at 0.5.0, which already admits both, and the core at 0.1.0, as 0.4.8 did.

### Added

- **A Photos board** (`kind: photos`): from 1 to 6 galleries by their at:// address; each as a card with its title,
  description, day and photos with their alt text; pictures read from the account's own server only, cleaned of their
  metadata, at most 1 MB each and 24 MB a page. A public page shows a gallery only because the group's file named it.
- **A Books board** (`kind: books`): the portal's own account's books, by status; each with its title, authors, status
  and cover; never stars, reviews or reading dates. A book marked abandoned is always left out.
- Both read an account's profile first, read every text as drawn and as written, need a names list; no starter has
  either.

### Changed on a page

- Every page's stylesheet gains one rule, used only where a Photos board is drawn.
- The profile check fails closed on Writing, News, Photos and Books; a profile the board's minute ran out on is said as
  late, once.

### Fixed

- `portals record` leaves no temporary file when writing the portal's file fails; a first write that fails after sign-in
  says to add `publication:` with the address tried; signing in as another account is refused in one sentence.

## 0.4.8

Two boards: Writing, posts people wrote in their own tools (standard.site documents), and News, a group's own short
posts (`app.bsky.feed.post`). Every picture a build copies loses its metadata. It asks for the show rule at 0.5.0,
released before it, which admits these records and reads a longer text for an amount; the core stays at 0.1.0.

There is no 0.4.7 and no show rule 0.4.0: both were built, with the Writing board, and not released, because review
found the Writing board drew posts from an account that asks not to be shown to people who are not signed in. 0.4.8
reads that wish; everything else in them is here.

### Added

- **A Writing board** (`kind: writing`): publications by address and accounts by DID or handle, from 1 to 20; each post
  by its title, description, day, tags, link, publication and a writer's handle verified both ways; verified by the
  publication's well-known file or the post's own page, or marked *not verified*.
- **A News board** (`kind: news`): from 1 to 5 accounts; each post as a card with its text, day, pictures with their
  alt and an outside link's title. Replies, quotes, mentions, links to other accounts, reposts and self-labelled posts
  are left out and counted; never a count of likes.
- Both read an account's profile first and draw nothing of one that asks not to be shown to people who are not signed
  in; both need a names list; no starter has either.

### Changed on a page

- **Pictures lose their metadata**: EXIF, XMP, comments, text chunks and ICC profiles are taken out of JPEG, PNG, WebP
  and GIF; an AVIF, or a picture that cannot be cleaned, is not carried. An SVG is carried as written.
- **The names list and the amount rule read every text as written and as a browser shows it**, on every board.
- **The amount rule reads long texts** (a post, a description) by the show rule's `statesAmountInText`.
- A profile read that fails other than "not there" is "could not be read", and nothing of the account is drawn.

## 0.4.6

The engine writes the portal's record, the `site.standard.publication` by which readers find a public page on the
group's own account. It asks for the show rule at 0.3.0 and the core at 0.1.0, as 0.4.5 did.

### Added

- **`portals record <name>`** shows the record, the account it goes to, the server that account's DID document names,
  and whether it would create or update; nothing is written. **`--apply`** signs in with an app password read from
  `ATPROTO_APP_PASSWORD` only (never from the file, never printed), writes it, reads it back and closes the session.
- **The first write** keeps the record's address in the portal's file as `publication:`, added at its end by one rename,
  and only if the file has not changed since it was read. Later writes change only `url`, `name`, `description` and
  `preferences.showInDiscover`, keep every other field and name it, and say `unchanged` when nothing differs.
- **One publication per site:** an update whose record names another address than the file's is refused unless
  `--moved`. A handle in `about:` counts only where its own https file names a DID and that DID names it back.
- There is no delete: the README inside the package says how a group deletes its record itself.

## 0.4.5

For a page that sits inside another site, such as a person's page in a folder of their own site. Nothing changes for a
file that uses none of it, but the generator line and the stylesheets' bytes. It asks for the show rule at 0.3.0 and the
core at 0.1.0, as 0.4.4 did.

### Changed on a page

- **`workings: false`** at the top of a portal file leaves off what shows how the page is made: each board's switch
  between drawings, the line saying where it reads from, and the foot. Each board draws its one drawing, with everything
  it holds. Unset or `true`, they are drawn.
- **The stylesheets a build ships carry no comments**, and the package's own sheets ship without them too. Pages built
  by 0.4.4 or earlier carry the engine's design notes in their stylesheets: build them again.
- **A list item may link an email:** its `href` may be `mailto:` and one address, with nothing after it. Any other scheme
  is still refused, and a page that was read keeps an `https://` address.
- **A public page's head names the version that made it:** `<meta name="generator" content="portals 0.4.5" />`.

### Added

- **`portals build <name> --out <folder> --under-path`** builds for a path under a host: no `_headers` and no
  `robots.txt`, which a server reads only at a domain's root, and the page as `index.html` alone, with no copy as
  `portal.html`. A file whose `publication` is kept at a domain's root is refused with it.

## 0.4.4

It asks for the show rule at 0.3.0, released before it as its own release (`show-rule-v0.3.0`), and exports the one check
a snapshot is read through. The core stays at 0.1.0.

### Changed for callers

- **It asks for the show rule at 0.3.0**: the engine is tested against its leave-off rule, and installed with 0.2.1 it
  would not be.
- **`checkedSnapshot`** is exported from `@org-os/portals/sources/index`: the one check a snapshot folder is read
  through, which a portal build already used. Every file `snapshot.json` lists is checked against its sum before any is
  read, only those files are read, and a file that does not match, or a listed path that leaves the folder, is refused
  in one sentence.

### Changed on a page

- **A leave-off address with a trailing dot on its host is the same address** (`https://example.org./a` is
  `https://example.org/a`), so a group on the leave-off list under either spelling is left off; a port still counts, as
  before.

## 0.4.3

A public page for an account with no organisation's profile, named from its ordinary profile's display name; a name
drawn without the characters that turn or hide what is around it; and refusals that say what to do. It asks for the
show rule at 0.2.1, as 0.4.2 did; the core stays at 0.1.0.

### Changed for callers

- **A reader's refusal carries the answer's HTTP status.** The engine's readers (the command's, the browser's) say
  `status` beside `problem` and `reason` when an answer was not 2xx; nothing draws it. An account reader handed to the
  engine may say it too: the engine reads it only to tell a profile that is not there (400, 404) from a read that
  failed.
- **`portals publish --dry-run` of a file about an account asks that account which profile names it**: one request
  more, nothing written. Offline, or where the account cannot be read, it fails with a sentence and does not guess. A
  page named from an ordinary profile needs `--names <file>` for its dry run, as for its build, and the dry run
  refuses what the build would. After the record it says whether the page is listed in Explore, and why: one line more
  in its output.

### Changed on a page

- **A public page from an account's ordinary profile.** A page whose account has no organisation's profile is named by
  the display name of its ordinary profile (`app.bsky.actor.profile`); where the account has both, the organisation's
  names it, as before. No handle and no description are read. The display name is whatever the account's holder typed:
  it passes the names list and the amount rule first, and one that holds a listed name or states an amount is not used
  (refused, the name never said). The build and every page that draws that name say once that the page is named from
  the ordinary profile. A page of an organisation's account is byte for byte as in 0.4.2.
- **A name is drawn without the characters that turn or hide what is around it** (direction-turning and control
  characters; joiners and selectors, which scripts and emoji need, are kept), an organisation's as an ordinary
  profile's, and so are the members' names an index draws from their own profiles. A name of nothing seen is no name:
  the roster's name is drawn instead.
- **Explore lists a page named from an ordinary profile only where its file says `listed: true`.**

### Added

- **The build says when an index uses the older word `connect: false`**: once, by count and never by name, with
  `connecting: "nobody"` as the word to write. Such an entry is still left off, as in 0.4.2.
- **A library whose entry carries its account's DID is left off by that DID** as by its site.
- **Begin from, in a browser**: `@org-os/portals/arrangement` is exported and reaches nothing of Node, and the browser
  entry gains `ARRANGEMENT_FILE`, `arrangementAddress`, `arrangementText`, `pageOf` and `beginFromText`, which gives a
  new portal's file begun from another's as text, the same text `beginFrom` writes on disk.

### Fixed

- **The refusal for an account with neither an organisation's profile nor a display name says what to do**: set a
  display name on the account, or publish an organisation's profile record; `--preview` builds the page without it.
  The line `new --starter group --account` prints says both ways.

### Known

- **A server that answers a missing profile with a 200 and no record**, against the lexicon, is refused as not read, a
  preview included; the reference PDS answers 400.
- **A library is left off by its account only where the network's keeper gave its DID** in the index's list of
  libraries; one without it is left off by its site's address only.
- From 0.4.2's Known, still so: other scripts' digits, look-alike letters, a browser's host names, pages built by
  0.3.0 or earlier, what the one gate's design still wants, a calendar's whole address in a refusal, and what else a
  board reads from the index unchecked for an amount.

## 0.4.2

Ties between groups drawn as the network's index says them, one membership rule for every board; a sum hidden by a
character nobody sees read as a sum; and a group's own amounts kept off its public page if it asks. It installs the
show rule 0.2.1, released as `show-rule-v0.2.1`; the core stays at 0.1.0.

### Changed on a page

- **Ties between groups are the index's own.** A map board and a networks board drew a tie as said by both wherever
  each group had published any link to the other, whatever each link said, and a networks board said a group was a
  member of a network from the group's own record alone. Both now draw from the states the index wrote
  (`links/state.json`), made by the index's own function, which the engine carries byte for byte: a tie both sides
  state is drawn as said by both; one that one side states, as that side's saying (on a networks board, "says it is a
  member (the network does not say so)"); one whose other side could not be read, or that no side states any more, is
  not drawn. A snapshot without `links/state.json` draws no tie, and the build says so for each map and networks
  board, by its place: make the snapshot again (`npm run index:snapshot` writes it). Ties and networks are drawn in
  the roster's order.
- **The amount check reads a title without what cannot be seen too** (the show rule 0.2.1): a zero-width space, a soft
  hyphen or any other character the name matcher drops, inside a sum or its currency, hid it. A title is read as
  written and without them; no title 0.4.1 read as stating an amount is read otherwise.
- **The shipped sample** (`samples/snapshot`) now holds the link states, and its preview draws its two ties as the
  index would. Its sha256 changes.

### Added

- **`own_amounts: preview`**, a key at the top of a portal file (its only value): the page's own notes whose titles
  state an amount are drawn in a preview and left out of a public build, from every board that draws them as the
  page's own, counted by the board's place, never named. A board naming a collection is read up to 1,000 records, and
  past them the build says so. Without the key, as before. The group, library and collection starters carry it as a
  hint line. A need's or an offer's title is a record, not a note: the page's own stay drawn as written.
- **`networkLinks`**, the index's own function for the states of the links between a network's accounts, exported from
  `@org-os/portals/sources/index`.

### Fixed

- **The line `new` prints quotes a `--repo` folder** where a shell would read it otherwise (a space, a quote, a dollar
  sign): run as printed, it builds from the same folder.
- **`new` with `--repo` says the path it wrote from where it ran** (`wrote <folder>/portals/<name>.yaml: nothing is
  committed`), where it said the path inside the instance only.

### Known

- **Digits of other scripts** (Arabic-Indic, Devanagari and the like) are not read as digits by the amount check, so a
  sum written with them is not read as a sum; nor is one with a character inside it that looks blank but is not one
  the matcher drops (a Braille blank, U+2800, say). Currency words are a closed list.
- From 0.4.1's Known, still so: look-alike letters, a browser's host names, pages built by 0.3.0 or earlier, what the
  one gate's design still wants, a calendar's whole address in a refusal, what else a board reads from the index
  unchecked for an amount, and a library left off by its site only.

## 0.4.1

The first release since 0.3.0: it holds 0.3.1, 0.3.2 and 0.4.0, below, none of which was released on its own. Four
changes for a caller of the engine; a portal file changes nothing.

### Changed for callers

- **A page made in memory or in a browser takes a way to open the index, not an index**:
  `buildInMemory({ …, openIndex: o => openIndex(dir, o), leaveOff })`, where it took `index: openIndex(dir, { leaveOff })`
  beside `leaveOff`. The engine opens it once, with the list it was given, so the list is handed once.
- **The build of a look writes into a folder, not a path**: `const folder = memoryFolder()`, then
  `buildSite({ …, folder })`, `engineWriter({ folder, … })`, `wearLook(folder, theme)`, `picturesOf(…).write(folder)`,
  where each took `out`. The files are in `folder.files`; the caller writes them where it wants.
- **`portals tile` always needs `--names <file>`**; without it, refused before anything is read. An empty file is a
  list with nobody on it.
- **`packTile` takes its gate always** (`@org-os/portals/tile/snapshot`): `packTile(dir, out, about, gate)`.

### Fixed

- **A name hidden by what cannot be seen**: a listed name is found though a character nobody sees sits inside it (a
  zero-width space or joiner, a soft hyphen, a direction mark, a control character), or though a symbol stands for its
  letters (a circled, full-width or ligature letter). Such a name was missed while the page drew it whole, in every
  earlier version, for every written source. The fold is for comparing only; the page's words are drawn as written.
  In `@org-os/show-rule` 0.2.0, which this release publishes.
- **Amounts on boards read from the index**: a needs, asks or networks board, or a members board, drew another group's
  own words as written, an amount of money in them included. What is checked now is exactly the words a board draws
  from another account's own record: a need's or an offer's title, the network a link names, and the name a profile or
  a Certified organisation is drawn under. What states an amount is left out, the board filled from what is left, and
  the build's line counts them by the board's place, never naming it. A page's own account is the one its file's
  `about` names as a `did:`; its records are drawn as written on needs, asks, networks and members boards. Where
  `about` names no account, as the group and network starters write it, every record read from the index is held to
  the rule, the page's own included, and the two starters say so beside their `about`. In every earlier version.
- **The leave-off list, finished**: an index says which list it applied (a sha256 of the list, nothing of what it
  holds), and a build handed a list refuses an index opened with another, a preview too (0.4.0's Known line). A listed
  item's picture is neither drawn nor read.
- **A page that draws groups that did not ask to be on it, with no `leave_off`**, is refused for a public build on its
  file alone, before anything is read; its preview is built. The collection and network starters, and the group
  starter for an org-os instance (`--repo`), carry the `leave_off` line, commented: a public build of any of them as
  `new` writes it is refused until it is set, and `new` says so. A group's page from its account alone does not need it.
- **A board of notes on its own page** draws each note led by its title and its library, as the wall does; it drew
  each as "posted an update".
- **A row a portal file wrote** leads with its title; **a picture board's picture** is carried into the build; **a
  calendar** takes a limit and counts from the build's day.
- **The stylesheet**: heavy titles keep their word spaces; a long group name never makes the page wider than a phone;
  a table cell breaks only a word too long for its line. Every page's stylesheet changes.

### Changed

- **Calendars and repositories** are read through the account reader's guard: a public https host, no redirect, one
  deadline, a size cap; in Node and in a browser.
- **A line of the build names a board by its place** in the file (`board 2: …`), never its heading, which can hold
  words a names list keeps off the page; a caveat refused for a listed name says which line of the list it met and the
  note's place.
- **A build says where its file still holds the starter's words** (how many places and which, never the words).
- **A tile reads its build once**, gates that read and writes exactly it, and says how many files it did not read.

### Added

- **A sample snapshot** in the package (`samples/snapshot`, every group, record and address in it invented): a
  network's page can be seen as a preview before its members publish; a public build refuses it. A snapshot marked
  `sample: true` by hand is held to the 14-day rule as any other.
- **A shelf note's `published:` day** orders a record of shelves, newest first.

### Known

- **Look-alike letters from another alphabet** (a Cyrillic а for a Latin a, say) are not folded: a listed name
  written with them is not found.
- **In a browser**, the page's reader cannot ask what a host name resolves to, so a public name whose address is a
  private one is asked all the same; the command refuses it.
- **Pages built by 0.3.0 or earlier** with a leave-off list and no `--index` may show items from groups on the list:
  build them again with 0.4.1.
- **What the one gate's design still wants** is listed under "Not yet" in the engine's
  [GATE.md](https://github.com/regen-coordination/org-os-template/blob/main/packages/portals/docs/GATE.md): the org-os
  Hub's builds read some things before they ask the names list, and catching two items that together make a name
  holds for the command and the browser only, not the Hub's builds.
- **A refusal about a calendar says its whole address**, query and all, and a build's lines can land in a shared log:
  do not write a calendar's secret address in a portal file, which is as public as the page. A later version prints an
  address's host and path only.
- **Nothing else a board reads from the index is checked for an amount**: not a member's description, read from its
  own public profile; not what the index makes from records (a topic, a library's or a map's names); and not the names
  on the network's own roster wherever a board prints them (a member's card made where a group published no profile, a
  map's nodes and ties, the group named beside a need). A later version checks them, and reads a long text in pieces.
- **A map board draws a tie as said by both** where each group published any link to the other, whatever each link
  says: the index's own record can say that only one side claims it; and a networks board says a group is a member of
  a network from the group's own record alone, whether or not the network confirms it. A later version draws only a
  tie and a membership both sides confirm as theirs, and one side's claim as that side's saying.
- **A library on the leave-off list is left off only by its site's address**, never by its account: the index does not
  record a library's account, so the check by account never meets one. A later version records it.
- **The amount check reads a text as written**: it does not take out what cannot be seen first, so a sum written with
  an invisible character inside it (a zero-width space between its digits, say) is not read as a sum; nor are digits
  of another script. A later version reads both.
- **A folder whose path holds a space**: the line `new` prints for `--repo` does not quote it; put the folder in
  quotes before you run the line. Fixed in 0.4.2.
- **With `--repo`, `new` writes the portal file in the instance's own `portals/` folder**, not in the folder it is run
  from, and commits nothing. The path it says it wrote, `portals/<name>.yaml`, is inside that instance: the folder
  named after `--repo` in the line it prints. Fixed in 0.4.2: it says the whole path.

## 0.4.0

Not released on its own: what is here is in 0.4.1.

One matcher and one gate: what a page may show is found the same way everywhere, every file of a build is read before
any is written, and the leave-off list is applied with or without an index. It holds everything 0.3.1 and 0.3.2 fixed,
which were not released on their own.

### Added

- **One matcher**, in `@org-os/show-rule` 0.2.0: the title rule, the rule for which items a page may draw and the page
  check all ask it. It finds a name, an @handle and a word the list says must never show, with or without accents, a
  name's words in either order, apart, joined by hyphens or underscores, run together as an address writes them, or
  percent-encoded.
- **`never: <word>`** in the names list: a word that must never show, anywhere on the page or in any file of the build
  it reads.
- **Every string of an item is asked**: its title, its words, the names it is drawn under, its card, its record's
  addresses and its subjects. An item that holds a listed name is left out and counted; a record gets one answer on
  every board that draws it.
- **Side by side**: two notes or records drawn one after the other that together make a listed name: the later is left
  out, and the build line counts it.
- **A refusal names the line of the list it met**, by its number, never its words.
- **`portals tile --names <file>`** reads every file it packs that is text, and its own record, first.

### Changed

- **One gate before anything is written**: every file of a build is read for the names list before any is written,
  but the package's own files (known by their sha256) and a file that is not text, which the build's line counts. A
  refused build writes nothing and leaves `<out>` as it was; before, a board's own page found after it was written
  stayed in the out folder.
- **The show rule is 0.2.0**, released on its own (`show-rule-v0.2.0`); the engine from 0.4.0 needs it. 0.3.0 and
  earlier keep 0.1.0.

### Fixed

- **The leave-off list applies with or without an index.** Before 0.4.0, `--leave-off` was used only through
  `--index`: a page that drew what a group read (a board's list of read items, the notes on a collection's shelves,
  the read items beside a runs board), built without an index, drew items from addresses and accounts on the list,
  and the build said nothing. The list is now asked of every one of them. A public build of such a page with no
  leave-off list is refused; an empty list says nobody has asked. A preview is built without one.
- Everything 0.3.1 and 0.3.2 fixed, below: a page hosted below a domain's root is drawn; a library board's own page
  draws its notes as notes.
- `@org-os/atproto-core` stays at 0.1.0: the same file as 0.1.0's release, not rebuilt.

### Known

- **A page made in memory or in a browser** with an index opened beforehand: the index's groups are left off by the
  list the index was opened with. A build handed the list with an index opened without one is refused; one opened
  with a different list is not yet compared (planned for 0.4.1). `portals build` opens the index with the list it is
  given, so it is not affected.

## 0.3.2

Not released on its own: what is here is in 0.4.1.

One fix: a page hosted below a domain's root is drawn.

### Fixed

- **A page hosted below a domain's root** (an address with a path, such as `https://our-group.example/commons`, or a
  GitHub project page) was drawn with no styles in every version from 0.1.0 to 0.3.1: it asked for its sheets from the
  domain's root (`/assets/…`), and its sheets asked for their fonts the same way. A page now names its sheets, its icon
  and its script from its own folder (`assets/…`), and the sheet a build writes names its fonts beside it; the look's
  sheet keeps only the rules of the fonts the page ships. Every byte of a built page changes, so build it again.
- **A share picture** is the one absolute address a page names: `og:image` (with `og:url`) from the address the file
  says it is published at, and left out where it names none.
- **Checked as a reader would see it**: every starter built with an address that has a path names nothing from the
  root, and drawn in Chrome at `/commons/` and at a root every file it asks for is there and it wears its look's font.
- `@org-os/show-rule` and `@org-os/atproto-core` stay at 0.1.0: the same files as 0.1.0's release, not rebuilt.

## 0.3.1

Not released on its own: what is here is in 0.4.1.

What the first real use found: a library's notes drawn by subject, a note left out by one rule, a preview marked as
one, and the README's lines made true.

### Added

- **A library's notes by subject**: `library: { own: true, subjects: N, limit: M }` on a collections board draws the N
  subjects with most notes, M of each; a note sits in each of its subjects. In one of the six looks each subject is a
  tile, its name first and whole, that opens the subject's own page with all of its notes. A portal file can give each
  subject a label (`labels: { slug: Label }`); without one the slug is tidied. A file that names no subjects builds
  the page 0.3.0 built.
- **A preview is marked on screen**: the first thing on its page says it is not published. The line `portals new`
  prints builds a preview for every starter, and the public build is the same line without `--preview`.
- **A board drawn only in a preview** (`preview: true`): a public build leaves it out before reading it, and says so.
  The collection starter carries one, the instance's own library by subject.
- **A preview without an index** leaves out, and says, the boards that read the network's index, so the collection
  starter's printed line no longer needs `--index`; a public build still refuses without it.
- **A needs board reads by a word**, `reads: needs`.

### Changed

- **One rule leaves a note out** over all a page shows of it: its title, the words beside it and its links, read as
  the page check reads them; the build counts what it leaves out, never naming it. Before, a note whose link held a
  listed name refused the whole page, and a group cannot change its notes' addresses.
- **A page refused for a name** says which file and what kind of place (words, links, other attributes), and how
  many; never the name.

### Fixed

- A library board's own page drew every note as an update ("posted an update"); it draws them as the library's table
  does. The fault was in every version before 0.3.1.
- The README inside the package: an address with a host in capitals, `:443` or a trailing slash is accepted and kept in
  its one form (0.3.0's said refused); a build without names is refused before any account is read or any board reads a
  record, the `--index` and `--leave-off` files given being opened first (0.3.0's said "before anything is read"); the
  names count says how many were left out only when any were.
- `@org-os/show-rule` and `@org-os/atproto-core` stay at 0.1.0: the same files as 0.1.0's release, not rebuilt.

**Known:** a page hosted below a domain's root (an address with a path, a GitHub project page) is drawn without its
styles: its stylesheets are asked of the domain's root. Every version from 0.1.0 to 0.3.1 has it. Fixed in 0.3.2.

## 0.3.0

A page can name its own address and live on any static host; and a page that shows what people wrote is built only
with a names list.

### Changed

- **A page that shows what people wrote needs a names list: a refusal that is new in 0.3.0.** A public build, preview or
  not, of a page with a board that draws words somebody wrote is refused without `--names`, before any account is read
  or any board reads a record, with: "a board here draws notes or records people wrote (…), and this build was given no
  names list to check them against: nothing is read. Build with one; an empty list is a list (the portals command:
  --names <file>)". It covers an account's, the index's, a library's, the certified record's and the shelves' notes and
  records, a calendar's events, co-fund's calls and pools, a repository's releases, and `opening: reads`. The check sits
  in the shared core, so `portals build`, the page made in memory and the browser entry refuse alike. Until 0.3.0 such a
  page was built with no name check when `--names` was left out, though the package's README said it was refused. A
  members' build is not changed.
- **The names count** says how many names were looked for and, when there are any, how many were left out, as a name
  of one word is not looked for; never which.
- **A refused build is said truly**: one refused before it writes leaves nothing; one refused on a board's own page,
  after the page is written, can leave a partly written `<out>/site/`, to be emptied before building again.

### Added

- **Publishing at your own address**: a portal file may give `publish: { url: https://… }` with no target; the page is
  the group's to host there, on any static host. `portals publish <name> --dry-run` says so and shows the record;
  `portals publish <name>` refuses it, since there is nowhere for it to send the page. A GitHub Pages target still needs
  its repository.
- **One form of a page's address**: the host in lowercase, no default port, no trailing slash, as standard.site asks. An
  address with a query, a fragment, a login, a backslash, a `.` or `..` segment, a doubled slash, a host ending in a
  dot, or a file name at its end is refused, each in its own sentence; one a browser cannot open, such as one with a
  port that is not one, is refused as "not an address a browser can open: check its host and port".
- **The well-known file**: when the file keeps its `publication`, a public static build of a page at its domain's root
  writes `.well-known/site.standard.publication` with the record's address, and one `_headers` block to serve it as
  text. For an address with a path, the build writes none and says the exact address where it must be served.
- **The README inside the package** now installs 0.3.0, says the page lands in `<out>/site/`, and says how to publish
  at your own address.
- `@org-os/show-rule` and `@org-os/atproto-core` stay at 0.1.0: the same files as 0.1.0's release, not rebuilt.

**Known:** the README inside the 0.3.0 file says a `publish` address with an uppercase host, `:443` or a trailing slash
is refused. It is not: the engine accepts those and keeps the address in its one form. Only what a browser would itself
rewrite, such as an accented path or an international (IDN) host, is refused, with the form to write instead. 0.3.1
corrects the README.

**Known:** the README inside the 0.3.0 file says a page without a names list is refused "before anything is read". The
command opens the group's own `--index` and `--leave-off` files first, when they are given; no account is read and no
board reads a record before the refusal.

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
  against it. (This line first said a page that shows notes is refused without it; no version before 0.3.0 does that:
  without `--names` they check no names. 0.3.0 refuses such a page.)
- **What may be shown** is decided by `@org-os/show-rule` and asked, never copied: drafts, private fields, the members'
  layer and the leave-off list stay off a public page. "OK with caveat" with no caveat written shows "caveat not yet
  written".
- **Words**: English only. Every word a translation fills in is listed in `WORDS.md`, shipped with the package.
- **Proven outside org-os**: the three packages, installed from their tarballs in an empty folder, build the two
  invented test pages byte for byte as org-os's own build does.

Not in 0.1.0: other languages; publishing a tile (the command writes to a folder only; a Web Tile is fully contained
only in Chromium browsers); members' boards reading an AT Protocol space; new record types; the engine's move into
this repository.
