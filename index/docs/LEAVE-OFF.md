# Leaving off by whole address, and one address rule

A spec, 29 Nov 2026.

## 1. Leaving off

**Today** an entry in `sites` takes off everything on that host. Two libraries a commons keeps on one host, or two groups
whose site is a page on the same service, can't be told apart: one's request hides the other.

**The rule.** A request names an account or a whole address, never a host.

- **An address** matches a library's home, or a group's site, when they are the same address. Not counted as a difference:
  `http` or `https`, `www.`, letter case, a last `/`, `index.html`, a fragment, and the library's own files (`/.well-known/knowledge.json`,
  `/api/….json`), so a person can paste what they see.
- **An account** matches a group's DID, a library's DID on the list, and **the DID the library's own files name**, also where the
  keeper didn't tick "this account is the group's own". A reading keeps that DID for this; no snapshot holds it.
- **When it can't be told, it asks.** One address inside the other (`https://group.example` and `https://group.example/library`),
  or the same one with another `?query`: the request may mean this one. Guessing yes hides a group nobody asked to hide;
  guessing no shows a group that asked not to be. So the run stops before anything is fetched or written, and says which
  entry of the list it is, by its place in it, and how many things it could mean. Never a name or an address.
- **The keeper answers in the same file**: the address meant goes into `sites`, or the one *not* meant into `checked`. An entry that is
  exactly one thing's address still asks about another it could mean, until `checked` says so.
- **A bare host** is the address of its front page and nothing else. What is under it, or on a subdomain of it, is asked about
  (and the other way round), never taken off or shown without an answer.
- Two addresses beside each other on a host (`/a`, `/b`), or two subdomains beside each other, have nothing to do with one another.

`{ "dids": [], "sites": [], "checked": [] }`. `checked` is as private as the rest of it.

**What changes for a keeper:** an entry that was a host and took off a library in a folder now stops the run and asks. Nothing
that was left off is shown without an answer.

## 1a. Where the list reaches

Found on 29 Nov 2026: a request by address reached Certified's groups and libraries, and not an
account whose own profile names that address. Its records stayed.

- **The addresses of an account** are the ones it publishes of itself: its `org.orgosnetwork.profile`'s `homepage` and `instance`, and
  its Certified organisation record's `urls`. Words elsewhere in a record are not its address.
- **One request, one group, every file.** An account or a Certified group that is left off, by whichever of its addresses, is off by its DID
  everywhere: records, rows, collections, groups, updates, and a library listed under that DID or whose own files name it. A request
  that names a *library's* address takes off the library and not its group's other records.
- **The list is applied where data is read and where a snapshot is written**, by whoever holds it. It is the keeper's, so a reader
  elsewhere has no list and can't have one. What protects there is that a snapshot was written with it, and is recent.

**For a reader in a Hub** (the member's window and the walls). Six rules:

1. **A list is named by `ORG_OS_NETWORK_LEAVE_OFF`**, for every reader in that Hub: what the walls read already. It is applied in the one
   place the index is read (`network-index/read.ts`), to accounts and records alike, before anything else sees them. Members' screens too.
2. **The keeper's database** (the SQLite file) is never filtered: it holds everyone. **A Hub that is pointed at it and has no list shows
   nothing of it**, in a sentence. A snapshot needs no list, because it was written with one.
3. **A list that can't be read, or is not one, or holds a request that can't be told:** nothing of the index is shown, in a sentence that
   names neither the group nor the path. Never "unfiltered".
4. **A snapshot older than 14 days is not shown** (SNAPSHOT.md §4), in the window as on a wall.
5. A group that is off is absent, and so is a record that points at it (`subject`), whoever published it: not named as a publisher, not counted, not offered to connect to, and no note of it is offered to put
   beside the group's own. What the Hub's own group wrote in its own files stays: that is theirs.
6. **All three readers are held to `leave-off-cases.json`**, the same file in both repositories, to one checksum.

## 2. One address rule

kms lets `publish.base_url` be an address with a port, or a name in `.lan`, `.home`, `.test` or `.arpa`; the reader refuses them. So a
library could write files no commons can read. The reader's rule is kept, and made exact: https, a public name, no port, no
sign-in, no query, no fragment, nothing around it. `test/index/fixtures/site-addresses.json` is the same file in org-os; kms, the
launcher and this reader are each held to it, and each repository holds it to one checksum.

A port is refused and not read because the keeper's machine is what makes the request. A library on another port needs an
address without one.
