# What a collection needs from the index

A design note, 27 Nov 2026. Partly built since: the snapshot writes `shelves/<name>.json` for each collection the
keeper lists; the "cites" lines are off until their own decision. The decisions still needed are listed at the end.

The word was "shelf" until 28 Nov 2026; this file's name, `shelves/` and `--shelves` still say it and
mean this. AT Protocol's own "collection" is called a record type here. A group's notes held inside someone else's
commons are a hosted library, not a collection.

A **collection** is one subject read across several libraries. Each note stays in its own library, under its own
publisher's account and authority, and the collection shows the lines where one library cites another. A collection is what
commoning knowledge looks like on the org-os network. The first is **funding**, read across ReFi DAO's Knowledge
Commons and a first reviewed batch from the index keeper's practice library.

## What is there today

Read from the index's last rebuild (23 Nov, 1,608 records) and from org-os's `org-os-kms`.

- **The same schemas, different authorities.** `org-os-kms` publishes each note as `<authority>.<schema>`, with
  the schemas taken from the toolkit framework: `encyclopediaEntry`, `resource`, `claimEvidence`,
  `conceptLineage`, `signal` and others. ReFi DAO's commons uses the authority `xyz.regencoordination.kb`. A
  second library on org-os would publish the same record shapes under its own authority. Q7 keeps it that way:
  each federation keeps its own authority for its own content.
- **Subjects.** Every commons record has a `domain` field. There are 33 values, such as `funding-public-goods`
  (220 records) and `climate-finance` (38). The commons' site groups these into 13 topics. "Funding & Public
  Goods" covers 408 pages, so one topic spans several domains.
- **Citations.** 324 commons records point at other records by AT-URI, in `related_resources` and
  `related_concepts`. Every pointer found so far stays inside the commons' own repository. No record cites
  another library yet, because no other library publishes.
- **Sources.** Most records carry `provenance.origin` and `source_lineage`: the web page they were read from.
- **The privacy floor** (`index/README.md`): DIDs that appear inside a record stay inside its JSON. They are
  never extracted, indexed or followed.

## What a collection needs

1. **The authorities each account publishes under.** The index follows one fixed list of record types today,
   `xyz.regencoordination.kb.*` among them. A second library under another authority would be dropped.
   Proposal: each entry on the list of accounts names its authorities, and the index follows
   `<authority>.<schema>` for each one, only from that account. This keeps Q7, and it keeps the floor: still only
   listed accounts, still only known schemas. The profile type already has an `authorities` field for exactly this.
   Once an account publishes its profile, the index can take the authorities from there, and the keeper's list is
   only needed for accounts that don't publish one.
2. **A collection's definition: a subject plus, for each library, what counts as in the collection.** For the commons that
   means its topic's domains. For the practice, whatever subject values it publishes. The collection takes its name
   from the subject as the groups already say it (the seed's collections are ReFi DAO's 13 topics; nothing is
   coined). For the seed, the index's keeper keeps the definitions as a file in this repository (`shelves.json`),
   so they are visible and can be changed. Whether a collection later becomes a published record, and who may add one,
   is the groups' question.
3. **"Cited by"**, which comes in two strengths:
   - **Cites.** Record A names record B's AT-URI. To show "cited by" on B, the index has to pull the pointers out
     of A, which the floor forbids today. Proposed amendment: store a pointer only when its target belongs to a
     listed account, so nothing unlisted is ever followed. Keep the pointers in a table of `(from_uri, to_uri,
     field)` pairs, rebuilt like everything else.
   - **Same source.** Two records with the same `provenance.origin` or `source_lineage`. The index can compute
     this today without any new field. It is a weaker line ("both read this page"), and the collection must label it
     as that, never as a citation.
4. **The smallest common shape.** For libraries on org-os none is needed: they publish the same schemas, and a
   collection reads `title`, `summary`, `domain`, `maturity`, `provenance.origin`, `last_reviewed` and the record's
   URI. For a library that does not use org-os, `org-os-kms` already writes a readable `site.standard.document`
   beside each note. The index could follow that as the fallback shape, which is title, text and a link back. So
   no new network type is needed for the first collection.

## What the practice must publish for its first batch

- **An account.** Step 4 of the first-record sitting, after the domain.
- **An authority for its notes.** Today `kms.yaml` has no atproto publishing set. Recommended: its own, under
  its own domain (Q7). Publishing under `xyz.regencoordination.kb` would put the practice's notes in the
  commons' namespace.
- **A reviewed batch on funding.** Notes moved from internal to public by review, through the publication gate,
  each with:
  - a `domain` value matching the commons' own, such as `funding-public-goods`, so the collection needs no translation;
  - its sources in `provenance`;
  - the commons record's AT-URI in `related_resources` or `related_concepts` wherever the note builds on one. That
    is what makes a "cites" line.

  Which notes go in is the seed's choice.

## Decisions this note asks for

1. Authorities per listed account (item 1): an index change, small.
2. The floor's amendment for pointers to listed accounts (item 3): a change to a written rule, so it needs a word
   from the index's keeper before code.
3. `shelves.json` kept by the keeper for the seed (item 2).
4. The practice's authority. Publishing its schemas would need a `_lexicon`
   DNS record at its domain, which only its owner can add. Records can be published before that, but nobody can resolve their
   schemas until it exists.
