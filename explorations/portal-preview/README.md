# A local preview of the portal, on invented organisations

Every organisation, DID, handle, host and record here is **invented**; no real group is on it, and the page says so
at its top. It shows how [the portal](../../portal/README.md) draws a network, with the portal's own code and the
org-os Hub's components:

| Pair | What the records say | How the map draws it |
|---|---|---|
| Brookside Seed Library, Alder Valley Commons | each side published its half of the membership | solid: mutual |
| Dune Coast Kitchen, Brookside Seed Library | only Dune says they are peers; Brookside was read | faint: one side |
| Alder Valley Commons, Cedar Hill Toolshed | Alder says Cedar is its member; Cedar's account was not read | dash-and-dot and faint: "other side not read yet" |
| Dune Coast Kitchen, Elm Row Makers | peers in the reading before; both deleted it since | no line, named once in the map's note |
| Alder Valley Commons, Elm Row Makers | parent and child on Open Social, both approved | dotted: "through Open Social" |

Fernway Cooperative has no account, to show that card too.

```sh
node explorations/portal-preview/build.mjs --admin <org-os>/packages/admin --out <a folder outside the repo>
node explorations/portal-preview/build.mjs --out <the same folder> --serve 4711   # http://127.0.0.1:4711/
```

The build writes an invented roster, index file and earlier reading into the folder, runs `portal/src/build.mjs`
on them, and replaces the page's notice with one saying it is invented. Serving builds nothing and listens on
127.0.0.1 only. Nothing is fetched, published or sent.
