# Contributing

Portals is developed in the open, in two places that hold the same code:

- **GitHub**: `github.com/luizfernandosg/portals`. Its `main` leads.
- **Tangled**: `tangled.org/luizfernando.net/portals`. It is pushed to each time work lands on GitHub's `main`.

Issues and pull requests are welcome in either place. Use the one where you already have an account: on Tangled any
AT Protocol account signs in, a Bluesky account included. A pull request merged on one side is carried to the other by
a maintainer, so both stay the same.

## What a pull request needs

- **Tests pass.** Run `npm test` first; the checks run the same.
- **Tests come first.** A change to what a portal shows arrives with the test that would have failed without it.
- **No real group in a test.** Fixtures are invented organisations and accounts; a test never reaches the network.
- **The show rule is asked, never copied.** What may appear on a public page (drafts, private fields, the members'
  layer, the leave-off list) is decided in org-os; portals asks it.

## Where things are decided

- **The order of work** is in [ROADMAP.md](ROADMAP.md).
- **A new choice** is opened as an issue that says what is to be decided and recommends an answer.
- **Words** are in the README's "Words"; please use them.

## What does not belong here

- Anything from inside a group's membrane (members-only or private material), and anyone's personal data.
- A real group's page as an example, without that group's yes.
- Changes to other projects' record types (standard.site, Semble, Matadisco, Web Tiles). Propose those upstream and
  link the proposal in an issue here.
