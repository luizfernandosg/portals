// The example needs and offers of the two mock-ups (the portal draws only published ones, DESIGN Q24). They are public:
// no real organisation is given one it never said.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
/** The words the list's own names and handles are made of, so that no name is written here; the plain nouns among them aside. */
const realWords = () => JSON.parse(read('index/members.json')).members.flatMap((m) => `${m.name} ${m.handle ?? ''}`.toLowerCase().split(/[^\p{L}]+/u))
  .filter((w) => w.length > 2 && !['certified', 'one', 'bsky', 'social', 'commons', 'knowledge', 'coordination'].includes(w));
const INVENTED = ['Riverbend Seed Library', 'Valley Commons', 'Hillside Tool Co-op'];
/** The mock-ups' rows, as they were on the portal page before it drew only what is published. */
const EXAMPLE_ASKS = [
  { who: 'Riverbend Seed Library', kind: 'need', title: 'Cold storage for 40 kg of seed over the winter', reply: 'reply to the library' },
  { who: 'Valley Commons', kind: 'offer', title: 'A shared cold room, two shelves free until March', reply: 'ask the commons' },
  { who: 'Hillside Tool Co-op', kind: 'need', title: 'A spring workshop for its members', reply: 'reply to the co-op' },
];

test('an example need or offer is an invented organisation’s, and none the index reads', () => {
  assert.equal(EXAMPLE_ASKS.length, 3);
  const listed = JSON.parse(read('index/members.json')).members.map((m) => m.name);
  for (const a of EXAMPLE_ASKS) {
    assert.ok(INVENTED.includes(a.who), a.who);
    assert.ok(!listed.some((n) => n.startsWith(a.who)), a.who);
  }
});

test('an example sends nobody anywhere: it names no site, no place and no group that exists', () => {
  for (const a of EXAMPLE_ASKS) {
    assert.doesNotMatch(`${a.title} ${a.reply}`, /\.(?!example\b)[a-z]{2,}\b|https?:|@|Gitcoin|Knowledge Commons/i, a.title);
    assert.ok(!realWords().some((w) => `${a.title} ${a.reply}`.toLowerCase().includes(w)), a.title);
    assert.deepEqual(Object.keys(a).sort(), ['kind', 'reply', 'title', 'who']);
    assert.ok(['need', 'offer'].includes(a.kind));
  }
});

test('the portal holds none of them: it draws only needs and offers that are published', () => {
  const source = read('portal/src/render.mjs');
  for (const a of EXAMPLE_ASKS) assert.ok(!source.includes(a.who) && !source.includes(a.title), a.who);
  assert.doesNotMatch(source, /EXAMPLE_ASKS|nx-ex/);
});

// The portal's mock-up is public too. Its page was built by hand from render.tsx, so both files are held to the same rows.
test('the mock-up shows the same three rows, in its source and in its built page, and no other', () => {
  const source = read('explorations/portal-mockup/render.tsx');
  const page = read('explorations/portal-mockup/index.html');
  const rows = [...source.slice(source.indexOf('const asks:'), source.indexOf('const records:')).matchAll(/\{ who: '([^']+)', kind: '([^']+)', title: '([^']+)', reply: '([^']+)' \}/g)].map((m) => m.slice(1));
  assert.deepEqual(rows, EXAMPLE_ASKS.map((a) => [a.who, a.kind[0].toUpperCase() + a.kind.slice(1), a.title, a.reply]));
  const asks = page.slice(page.indexOf('id="asks"'), page.indexOf('id="know"'));
  assert.equal(asks.match(/class="portal-row"/g).length, 3);
  for (const a of EXAMPLE_ASKS) assert.ok(asks.includes(`<span class="portal-row-t">${a.title}</span><span class="portal-row-s">${a.who} · ${a.reply} · <span class="nx-ex">example</span></span>`), a.title);
  assert.ok(!realWords().some((w) => asks.toLowerCase().includes(w)));
  for (const text of [source, page]) assert.match(text, /The organisations named in needs and offers are invented\./);
});

test('the window’s mock-up is of the same invented organisations, and gives no real one a need or an offer', () => {
  const mockup = read('explorations/window-mockup/index.html');
  for (const a of EXAMPLE_ASKS) assert.ok(mockup.includes(a.who), a.who);
  const asks = [...mockup.matchAll(/<div class="side-[no]">.*/g)].map((m) => m[0].toLowerCase());
  assert.equal(asks.length, 4);
  assert.deepEqual(asks.filter((x) => realWords().some((w) => x.includes(w))).length, 0);
});

test('the window’s mock-up says its records are read from a test account, on each of them, and calls none a publisher’s own', () => {
  const mockup = read('explorations/window-mockup/index.html');
  assert.match(mockup, /The knowledge records are real: read from the local index, which reads a test account of ReFi DAO's commons\./);
  assert.match(mockup, /Real records, read from a test account\./);
  assert.match(mockup, /\(ReFi DAO, from a test account, 1,607;/);
  const rows = mockup.split('\n').filter((l) => l.includes('<div class="row"><div><span class="kind">'));
  assert.ok(rows.length >= 5, String(rows.length));
  for (const r of rows) assert.ok(r.includes('ReFi DAO, from a test account'), r);
  assert.doesNotMatch(mockup, /real publisher|own account|ReFi DAO commons/i);
});
