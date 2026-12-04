// A local preview of the network's portal on INVENTED organisations: every name, DID, handle, host and record here is
// made up, and the page says so at its top. It shows the map's four link states and one pair written through Open
// Social, drawn by the portal's own code (portal/src/build.mjs) with the org-os Hub's components.
//
//   node explorations/portal-preview/build.mjs --admin <org-os>/packages/admin --out <dir outside the repo>
//   node explorations/portal-preview/build.mjs --out <the same dir> --serve <port>     (serves what was built; builds nothing)
//
// It writes, inside --out: roster/members.json, invented.sqlite (an index reading), previous/links/state.json (the
// reading before, which had one more link), and site/ (the page). --serve serves site/ on 127.0.0.1 only.
// No network: nothing is fetched, published or sent.
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, replaceAll } from '../../index/src/db.mjs';
import { LINK, networkLinks } from '../../index/src/link-state.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const plc = (word) => `did:plc:${word.padEnd(24, 'a')}`;

const ALDER = plc('inventedalder');
const BROOK = plc('inventedbrookside');
const CEDAR = 'did:web:cedar-hill.example';
const DUNE = plc('inventeddunecoast');
const ELM = plc('inventedelmrow');

/** The roster: five invented organisations with accounts, one without. */
const ROSTER = [
  { name: 'Alder Valley Commons', did: ALDER, handle: 'alder.example', pds: 'https://pds.alder.example' },
  { name: 'Brookside Seed Library', did: BROOK, handle: 'brookside.example', pds: 'https://pds.brookside.example' },
  { name: 'Cedar Hill Toolshed', did: CEDAR, handle: null, pds: null, caveat: 'Invented: its account could not be read in this reading.' },
  { name: 'Dune Coast Kitchen', did: DUNE, handle: 'dunecoast.example', pds: 'https://pds.dunecoast.example' },
  { name: 'Elm Row Makers', did: ELM, handle: 'elmrow.example', pds: 'https://pds.elmrow.example' },
  { name: 'Fernway Cooperative', did: null, handle: null, pds: null },
];

const READ_AT = '2026-12-04T06:00:00.000Z';
const BEFORE_AT = '2026-11-27T06:00:00.000Z';
const rec = (did, collection, rkey, value) => ({ uri: `at://${did}/${collection}/${rkey}`, did, collection, rkey, cid: `invented-${rkey}`, value });
const profile = (did, name, description, host) =>
  rec(did, 'org.orgosnetwork.profile', 'self', { $type: 'org.orgosnetwork.profile', name, description, homepage: `https://${host}/`, createdAt: '2026-11-20T10:00:00.000Z' });
const link = (did, rkey, subject, relation, createdAt) => rec(did, LINK, rkey, { $type: LINK, subject, relation, createdAt });
const HIERARCHY = 'community.opensocial.hierarchy';
const side = (did, rkey, role, counterpartyDid) =>
  rec(did, HIERARCHY, rkey, { $type: HIERARCHY, role, counterpartyDid, status: 'approved', createdAt: '2026-07-02T10:00:00.000Z' });

const PROFILES = [
  profile(ALDER, 'Alder Valley Commons', 'An invented commons of a valley, keeping land and tools in common.\n\nNot shown.', 'alder.example'),
  profile(BROOK, 'Brookside Seed Library', 'An invented seed library: seeds lent in spring, returned at harvest.', 'brookside.example'),
  profile(DUNE, 'Dune Coast Kitchen', 'An invented community kitchen on a coast, cooking with what is grown nearby.', 'dunecoast.example'),
  profile(ELM, 'Elm Row Makers', 'An invented makers’ workshop on a street of elms, repairing what others throw away.', 'elmrow.example'),
];

/** Today's links: one of each state, and one pair written through Open Social. */
const NOW = [
  // mutual: Brookside is a member of Alder, and Alder says Brookside is its member.
  link(BROOK, 'l1', ALDER, 'memberOf', '2026-11-22T10:05:00.000Z'),
  link(ALDER, 'l2', BROOK, 'hasMember', '2026-11-22T11:00:00.000Z'),
  // claimed: Dune says it is Brookside's peer; Brookside was read and says nothing of it.
  link(DUNE, 'l3', BROOK, 'peerOf', '2026-11-23T09:00:00.000Z'),
  // unknown: Alder says Cedar is its member; Cedar's account was not read.
  link(ALDER, 'l4', CEDAR, 'hasMember', '2026-11-24T12:30:00.000Z'),
  // through Open Social: Alder is Elm's parent there, both sides approved, both written by one server.
  side(ALDER, 'h1', 'parent', ELM),
  side(ELM, 'h2', 'child', ALDER),
];

/** The reading before also had Dune and Elm as peers, on both sides: since then both deleted it, so it reads as withdrawn. */
const BEFORE = [
  ...NOW.filter((r) => r.collection === LINK),
  link(DUNE, 'l5', ELM, 'peerOf', '2026-11-10T09:00:00.000Z'),
  link(ELM, 'l6', DUNE, 'peerOf', '2026-11-10T09:30:00.000Z'),
];

const readingsOf = (records, readAt) =>
  new Map(ROSTER.filter((m) => m.did).map((m) => [m.did, m.pds
    ? { records: records.filter((r) => r.did === m.did && r.collection === LINK).map((r) => ({ uri: r.uri, value: r.value })), readAt }
    : null]));

const INVENTED_NOTICE = 'Invented for a preview: every organisation, account, host and record on this page is made up, and no real group is on it. ' +
  'It shows how the portal draws a network: a link both sides published, one side only, one whose other side was not read, one withdrawn, and one pair written through Open Social. ' +
  `Built locally by the portal’s own code; nothing here is published.`;

function args(argv) {
  const got = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!['--admin', '--out', '--serve'].includes(argv[i]) || !argv[i + 1]) throw new Error(`usage: build.mjs --admin <org-os packages/admin> --out <dir> | --out <dir> --serve <port> (got ${argv[i]})`);
    got[argv[i].slice(2)] = argv[i + 1];
  }
  if (!got.out || (!got.admin && !got.serve)) throw new Error('give --out, and --admin to build or --serve to serve');
  return { admin: got.admin ? path.resolve(got.admin) : null, out: path.resolve(got.out), serve: got.serve ? Number(got.serve) : null };
}

function build({ admin, out }) {
  mkdirSync(path.join(out, 'roster'), { recursive: true });
  mkdirSync(path.join(out, 'previous', 'links'), { recursive: true });
  writeFileSync(path.join(out, 'roster', 'members.json'), JSON.stringify({
    note: 'INVENTED organisations, for a local preview of the portal. None is real.',
    members: ROSTER.map(({ pds, ...m }) => ({ ...m, source: 'invented' })),
  }, null, 2) + '\n');

  const dbPath = path.join(out, 'invented.sqlite');
  const db = openDb(dbPath);
  replaceAll(db, {
    members: ROSTER.map(({ caveat, ...m }) => ({ ...m, source: 'invented' })),
    records: [...PROFILES, ...NOW],
    indexedAt: READ_AT,
    meta: { rebuilt_at: READ_AT },
  });
  db.close();

  const previous = networkLinks(readingsOf(BEFORE, BEFORE_AT));
  writeFileSync(path.join(out, 'previous', 'links', 'state.json'),
    JSON.stringify({ note: 'INVENTED: the reading before, for the preview.', readAt: BEFORE_AT, links: previous }, null, 2) + '\n');

  const site = path.join(out, 'site');
  const run = spawnSync(process.execPath, [path.join(REPO, 'portal/src/build.mjs'), '--admin', admin, '--db', dbPath,
    '--roster', path.join(out, 'roster'), '--previous', path.join(out, 'previous'), '--out', site], { stdio: 'inherit' });
  if (run.status !== 0) throw new Error(`portal build failed (${run.status})`);

  const file = path.join(site, 'index.html');
  const html = readFileSync(file, 'utf8');
  const notice = /<p class="portal-notice">[^<]*<\/p>/;
  if (!notice.test(html)) throw new Error('the page has no notice to replace; the portal changed');
  writeFileSync(file, html
    .replace(notice, `<p class="portal-notice" style="font-weight:600">${INVENTED_NOTICE}</p>`)
    .replace('<title>The org-os network</title>', '<title>Preview, invented organisations · The org-os network</title>'));
  return site;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };

function serve(site, port) {
  createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    const file = path.join(site, path.normalize(rel));
    if (!file.startsWith(site + path.sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  }).listen(port, '127.0.0.1', () => console.log(`preview: http://127.0.0.1:${port}/ (invented organisations; Ctrl-C to stop)`));
}

const a = args(process.argv.slice(2));
if (a.serve) {
  const site = path.join(a.out, 'site');
  if (!existsSync(path.join(site, 'index.html'))) throw new Error(`nothing built in ${site}: build first with --admin`);
  serve(site, a.serve);
} else {
  build(a);
}
