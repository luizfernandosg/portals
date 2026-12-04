// Draws the fixtures with org-os's real portal components. Needs org-os's packages/admin: runs only when
// ORG_OS_ADMIN points at it (ORG_OS_ADMIN=<path> npm test), and is skipped otherwise.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { OUTSIDER, REBUILT_AT, ROSTER_DIR, linkToUnread, links, members, openSocial, recordsNoLinks } from './fixtures.mjs';
import { portalModel } from '../../portal/src/model.mjs';
import { index } from './fixtures.mjs';

const ADMIN = process.env.ORG_OS_ADMIN;
const skip = ADMIN ? false : 'set ORG_OS_ADMIN to org-os packages/admin to draw the page';
const BUILD = new URL('../../portal/src/build.mjs', import.meta.url).pathname;
let dir;

function build(records, name, roster = ROSTER_DIR, more = []) {
  const db = path.join(dir, `${name}.sqlite`);
  const h = openDb(db);
  replaceAll(h, { members, records: records.map(({ record, ...r }) => ({ ...r, cid: null, value: record })), indexedAt: REBUILT_AT, meta: { rebuilt_at: REBUILT_AT } });
  h.close();
  const out = path.join(dir, name);
  const run = spawnSync(process.execPath, [BUILD, '--admin', ADMIN, '--db', db, '--out', out, '--roster', roster, ...more], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return { out, html: readFileSync(path.join(out, 'index.html'), 'utf8'), said: run.stdout };
}

before(() => {
  if (!skip) dir = mkdtempSync(path.join(tmpdir(), 'portal-render-'));
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

/** The text of the element with the given id, roughly: from the id to the element's close. */
const section = (html, id) => html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
const card = (html, id) => html.slice(html.indexOf(`id="org-${id}"`), html.indexOf('</article>', html.indexOf(`id="org-${id}"`)));

test('the page draws the index with no example marker on read data, and says the map has no links', { skip }, () => {
  const { out, html } = build(recordsNoLinks, 'nolinks');
  for (const f of ['assets/hub.css', 'assets/fraunces-latin-normal-CFFu7zhK.woff2', 'assets/LICENSES/OFL-Geist.txt', 'model.json']) assert.ok(existsSync(path.join(out, f)), f);
  assert.match(html, /class="portal-top"/);
  assert.match(html, /class="hnode/);
  assert.match(html, /No organisation has published a link \(org\.orgosnetwork\.link\) yet, so no lines are drawn/);
  assert.doesNotMatch(html, /<path class="hedge/, 'no line on the map');
  for (const id of ['valley-commons', 'riverbend-seeds', 'hilltop-toolshed', 'quiet-grove', 'coastal-group']) {
    assert.doesNotMatch(card(html, id), /nx-ex/, `${id}'s card has no example marker`);
  }
  assert.match(card(html, 'valley-commons'), /A commons of the valley\./);
  assert.match(card(html, 'riverbend-seeds'), /Nonprofit · on atproto · certified\.example/);
  assert.match(card(html, 'coastal-group'), /No atproto account yet\./);
  assert.doesNotMatch(section(html, 'plate-h'), /nx-ex/, 'the map is read, not hand-written');
  assert.doesNotMatch(section(html, 'know'), /nx-ex/, 'what they know is read');
  assert.match(section(html, 'know'), /Soil carbon claim/);
  assert.match(section(html, 'asks'), /Advice on cold storage/);
  assert.doesNotMatch(section(html, 'asks'), /nx-ex/, 'a published need replaces the examples');
  assert.ok(!html.includes(OUTSIDER) && !html.includes('Not a member'));
});

// Q24: a section shows only when something public exists for it; the examples stay in the mock-up.
const shown = (html) => ['orgs', 'asks', 'know', 'join'].filter((id) => html.includes(`id="${id}"`));
const navTo = (html) => [...html.matchAll(/href="#(orgs|asks|know|join)"/g)].map((m) => m[1]);
const numberOf = (html, id) => /<p class="portal-sec-no"[^>]*>(\d+)<\/p>/.exec(section(html, id))?.[1];

test('nothing hand-written is drawn: no example marker, no joining section, the nav lists what is shown', { skip }, () => {
  const { html } = build(recordsNoLinks, 'noexamples');
  assert.doesNotMatch(html, /nx-ex/, 'no example marker anywhere');
  assert.doesNotMatch(html, /hand-written/);
  assert.deepEqual(shown(html), ['orgs', 'asks', 'know']);
  assert.deepEqual([...new Set(navTo(html))], ['orgs', 'asks', 'know']);
  assert.deepEqual(['orgs', 'asks', 'know'].map((id) => numberOf(html, id)), ['01', '02', '03']);
  assert.doesNotMatch(html, /the network’s feed/, 'the foot has no promised links');
});

test('with no need or offer published, the needs and offers section and its nav entry are hidden, and the next takes its number', { skip }, () => {
  const { html } = build(recordsNoLinks.filter((r) => !r.collection.endsWith('.need')), 'noasks');
  assert.deepEqual(shown(html), ['orgs', 'know']);
  assert.ok(!navTo(html).includes('asks'));
  assert.equal(numberOf(html, 'know'), '02');
  assert.doesNotMatch(html, /nx-ex/);
  assert.doesNotMatch(html, /Riverbend Seed Library|Hillside Tool Co-op/, 'the mock-up’s invented rows are not on the page');
});

test('with no record published, only the organisations and the map show', { skip }, () => {
  const { html } = build([], 'norecords');
  assert.deepEqual(shown(html), ['orgs']);
  assert.deepEqual([...new Set(navTo(html))], ['orgs']);
  assert.match(html, /class="hnode/);
  assert.doesNotMatch(html, /nx-ex/);
});

test('a link to an account not read is drawn as unknown, keyed and said so on the card', { skip }, () => {
  const { html } = build([...recordsNoLinks, linkToUnread], 'unknown');
  assert.equal(html.match(/<path class="hedge nx-unknown"/g).length, 1);
  assert.match(html, /class="nx-k-unknown"><\/span> other side not read yet/);
  assert.match(card(html, 'valley-commons'), /Hilltop Toolshed is a member \(other side not read yet\)/);
});

test('given the earlier snapshot, a link both sides deleted is named in the note, and drawn as no line', { skip }, () => {
  const prev = path.join(dir, 'prev');
  mkdirSync(path.join(prev, 'links'), { recursive: true });
  writeFileSync(path.join(prev, 'links', 'state.json'), JSON.stringify({ links: portalModel(index([...recordsNoLinks, links[0], links[1]])).map.links.state }));
  const { html } = build(recordsNoLinks, 'withdrawn', ROSTER_DIR, ['--previous', prev]);
  assert.equal((html.match(/<path class="hedge/g) ?? []).length, 0);
  assert.match(html, /Withdrawn since the reading before: Riverbend Seeds as a member of Valley Commons\./);
  assert.doesNotMatch(html, /No organisation has published a link/);
  const still = build([...recordsNoLinks, links[2]], 'withdrawn-and-lines', ROSTER_DIR, ['--previous', prev]);
  assert.match(still.html, /1 line, each from link records the organisations published\. Withdrawn since the reading before: Riverbend Seeds as a member of Valley Commons\./);
});

test('a link written through Open Social is drawn dotted, keyed and said so on both cards', { skip }, () => {
  const { html } = build([...recordsNoLinks, ...openSocial], 'opensocial');
  assert.equal(html.match(/<path class="hedge nx-os"/g).length, 1);
  assert.match(html, /class="nx-k-os"><\/span> written through Open Social/);
  assert.match(section(html, 'plate-h'), /1 of them through Open Social, whose server wrote both sides/);
  assert.match(card(html, 'quiet-grove'), /member of Valley Commons \(through Open Social\)/);
  assert.match(card(html, 'valley-commons'), /Quiet Grove is a member \(through Open Social\)/);
});

/** The declarations of one rule in the page's own style element. */
const rule = (html, selector) => {
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? null : css.slice(at + selector.length + 2, css.indexOf('}', at));
};

test('a peer line and a line whose other side was not read are not drawn alike, on the map or in its key', { skip }, () => {
  const { html } = build([...recordsNoLinks, ...links, linkToUnread], 'alike');
  const dash = (sel) => rule(html, sel)?.match(/stroke-dasharray:\s*([^;]+)/)?.[1].trim();
  assert.ok(dash('.nx-peer') && dash('.nx-unknown'));
  assert.notEqual(dash('.nx-unknown'), dash('.nx-peer'));
  assert.equal(dash('.nx-unknown').split(/\s+/).length, 4, 'a dash and a dot, unlike the even dashes of peers');
  const keyUnknown = rule(html, '.nx-key > span.nx-k-unknown');
  assert.doesNotMatch(keyUnknown, /dashed/, 'its key is not the peers’ dashed mark');
  assert.match(keyUnknown, /repeating-linear-gradient/);
});

test('a pill on an organisation’s card wraps inside the card rather than running past its edge', { skip }, () => {
  const { html } = build([...recordsNoLinks, linkToUnread], 'pills');
  const pill = rule(html, '.nx-cards .portal-pill');
  assert.ok(pill, 'the page styles the cards’ pills');
  assert.match(pill, /white-space:\s*normal/);
  assert.match(pill, /max-inline-size:\s*100%/);
});

test('the page names its icon, so a browser asks the server for none', { skip }, () => {
  const { html } = build(recordsNoLinks, 'icon');
  assert.match(html.slice(0, html.indexOf('</head>')), /<link rel="icon" href="data:,">/);
});

test('with no Open Social link, the page does not speak of it', { skip }, () => {
  const { html } = build([...recordsNoLinks, ...links], 'nolinkos');
  assert.doesNotMatch(html, /Open Social/);
  assert.doesNotMatch(html, /class="[^"]*nx-(k-)?os\b/, 'no line or key drawn as Open Social’s');
});

test('link records draw lines, mutual solid and one-sided faint, and never the outside organisation', { skip }, () => {
  const { html } = build([...recordsNoLinks, ...links], 'links');
  assert.equal(html.match(/<path class="hedge/g).length, 2);
  assert.match(html, /class="hedge nx-peer nx-claimed"/);
  assert.match(html, /class="hedge" d=/);
  assert.match(html, /1 link to organisations outside the network is not drawn/);
  assert.match(card(html, 'riverbend-seeds'), /member of Valley Commons/);
  assert.ok(!html.includes(OUTSIDER));
});

test('a note drafted with AI is drawn with what its record says and no day of review; a title that states an amount is not drawn', { skip }, () => {
  const kb = (rkey, record) => ({ uri: `at://${members[0].did}/xyz.regencoordination.kb.signal/${rkey}`, did: members[0].did, collection: 'xyz.regencoordination.kb.signal', rkey, record: { public_use: 'ok-with-caveat', ai_assisted: true, maturity: 'reviewed', last_reviewed: '2026-09-21', ...record } });
  const { html } = build([...recordsNoLinks.filter((r) => !r.collection.includes('.kb.')), kb('both', { title: 'Says both' }), kb('money', { title: 'Grants of $100,000' }), kb('draft', { title: 'A draft of an agent', maturity: 'draft' })], 'words');
  const row = (t) => { const s = section(html, 'know'), i = s.indexOf(t); assert.ok(i > 0, t); return s.slice(i, s.indexOf('</li>', i)); };
  assert.match(row('Says both'), /its record says reviewed and drafted with AI/); assert.doesNotMatch(row('Says both'), /21 Sep|2026/);
  assert.ok(!html.includes('$100,000'));
  assert.match(row('A draft of an agent'), /unreviewed/); assert.doesNotMatch(row('A draft of an agent'), /21 Sep|2026/);
});

test('the build says how many titles it left out, and nothing where there is none', { skip }, () => {
  const kb = (rkey, title) => ({ uri: `at://${members[0].did}/xyz.regencoordination.kb.signal/${rkey}`, did: members[0].did, collection: 'xyz.regencoordination.kb.signal', rkey, record: { title } });
  const rest = recordsNoLinks.filter((r) => !r.collection.includes('.kb.'));
  assert.match(build([...rest, kb('money', 'Grants of CHF 300'), kb('long', 'a'.repeat(301))], 'left-out').said, /lines on the map; 2 titles left out: each states an amount, or is too long to be read for one\)/);
  assert.match(build(rest, 'none-left-out').said, /lines on the map\)/);
});

test('what is read from a test account is drawn as that, wherever its organisation is named over it; with no test account, as before', { skip }, () => {
  const { html } = build(recordsNoLinks, 'tests');
  assert.match(section(html, 'plate-h'), /Read from each organisation’s account \(Riverbend Seeds: a test account\) · /);
  assert.match(section(html, 'plate-h'), /test account · 2 records/);
  assert.match(html, /know from their own accounts \(of Riverbend Seeds, a test account\)\. This page/);
  assert.match(card(html, 'riverbend-seeds'), /on atproto · certified\.example · a test account/);
  assert.doesNotMatch(card(html, 'valley-commons'), /test account/);
  assert.match(section(html, 'asks'), /Riverbend Seeds, from a test account/);
  const know = section(html, 'know');
  assert.match(know, /Those of Riverbend Seeds come from a test account\./);
  const row = know.slice(know.indexOf('Advice on cold storage'));
  assert.match(row.slice(0, row.indexOf('</li>')), /Riverbend Seeds, from a test account/);
  assert.doesNotMatch(html, /Valley Commons, from a test account/);
  const plain = path.join(dir, 'plain-roster'); mkdirSync(plain);
  const list = JSON.parse(readFileSync(path.join(ROSTER_DIR, 'members.json'), 'utf8'));
  writeFileSync(path.join(plain, 'members.json'), JSON.stringify({ members: list.members.map(({ test: _t, caveat: _c, ...m }) => m) }));
  const before = build(recordsNoLinks, 'plain', plain).html;
  assert.match(before, /Read from each organisation’s own account · /); assert.match(before, /know from their own accounts\. This page/);
  assert.doesNotMatch(before, /test account/);
});
