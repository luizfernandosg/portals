// The keeper's page (index/docs/KEEP.md §3), on 127.0.0.1 for whoever sits at this machine: its own Host and Origin only, a token
// made at each start, JSON only, nothing from outside. What a library says of itself is put in as text, never as HTML.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import http from 'node:http';

const BODY_MAX = 16 * 1024;
const same = (a, b) => { const [x, y] = [Buffer.from(String(a ?? '')), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };

const STYLE = `
body { font: 16px/1.5 system-ui, sans-serif; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; color: #222; background: #fff; }
h1 { font-size: 1.4rem; } h2 { font-size: 1.1rem; margin-top: 2rem; }
label { display: block; margin: 0.75rem 0 0.25rem; }
input[type=text] { font: inherit; width: 100%; box-sizing: border-box; padding: 0.4rem; border: 1px solid #888; border-radius: 4px; background: inherit; color: inherit; }
.check { display: flex; gap: 0.5rem; align-items: baseline; } .check input { flex: none; }
button { font: inherit; padding: 0.4rem 0.9rem; margin-top: 0.75rem; border: 1px solid #444; border-radius: 4px; background: #f2f2f2; color: inherit; cursor: pointer; }
button:disabled { opacity: 0.5; cursor: default; }
li { margin-bottom: 1rem; overflow-wrap: anywhere; } ul { padding-left: 1.2rem; }
.quiet { color: #595959; } #said { min-height: 1.5rem; font-weight: 600; overflow-wrap: anywhere; }
[hidden] { display: none; }
:focus-visible { outline: 2px solid #1a5fb4; outline-offset: 2px; }
@media (prefers-color-scheme: dark) { body { color: #ddd; background: #161616; } button { background: #2a2a2a; border-color: #777; } .quiet { color: #a5a5a5; } :focus-visible { outline-color: #8ab4f8; } }
`;

const BODY = `
<h1>Libraries this reads</h1>
<p class="quiet">Add a group’s library by its address. It is read from its public files, on this machine. Nothing is sent to the group and nothing is published from here.</p>
<form id="look">
  <label for="address">Address of the library</label>
  <input type="text" id="address" autocomplete="off" spellcheck="false" inputmode="url">
  <button type="submit">Look</button>
</form>
<p id="said" role="status"></p>
<button type="button" id="there" hidden></button>
<form id="add" hidden>
  <h2 id="found" tabindex="-1"></h2>
  <p id="what"></p>
  <label for="title">Name to show</label>
  <input type="text" id="title" maxlength="120" autocomplete="off">
  <label class="check"><input type="checkbox" id="own"><span>The group publishes this library itself. <span class="quiet">Without this, pages show no titles of its notes.</span></span></label>
  <label class="check" id="account-row" hidden><input type="checkbox" id="account"><span>The account its files name is the group’s own: <span id="did"></span>. <span class="quiet">Then a note that is in both is shown once.</span></span></label>
  <button type="submit">Add this library</button>
</form>
<form id="off">
  <h2>Asked to be left off</h2>
  <p id="kept" class="quiet"></p>
  <ul id="questions"></ul>
  <label for="who">An address or an account (did:…) that asked</label>
  <input type="text" id="who" autocomplete="off" spellcheck="false">
  <button type="submit">Leave it off</button>
</form>
<h2>On the list</h2>
<ul id="list"></ul>
<p id="none" class="quiet" hidden>No library yet.</p>
`;

const SCRIPT = `
const $ = (id) => document.getElementById(id);
const token = document.body.dataset.keep;
let home = null, working = false, ask1 = null, again = null;
const say = (text) => { $('said').textContent = text; };
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
async function ask(path, body) {
  const res = await fetch(path, body === undefined ? { headers: { 'x-keep': token } } : { method: 'POST', headers: { 'content-type': 'application/json', 'x-keep': token }, body: JSON.stringify(body) });
  const got = await res.json();
  if (!res.ok) throw Object.assign(new Error(got.error), got);
  return got;
}
async function act(words, fn) {
  if (working) return;
  working = true; $('there').hidden = true; say(words);
  for (const b of document.querySelectorAll('button')) b.disabled = true;
  try { await fn(); } catch (err) {
    say(err.error ? err.message : 'The page can’t reach the program it belongs to. Is it still running?');
    if (err.question) ask1 = err.question;
    await requests().catch(() => {});
    if (err.elsewhere) { $('there').textContent = 'Look at ' + err.elsewhere + ' instead'; $('there').dataset.at = err.elsewhere; $('there').hidden = false; }
  } finally { working = false; for (const b of document.querySelectorAll('button')) b.disabled = false; }
  if (again !== null) { const a = again; again = null; look(a); }
}
async function list() {
  await requests();
  const { libraries } = await ask('/libraries');
  $('none').hidden = libraries.length > 0;
  $('list').replaceChildren(...libraries.map((l) => {
    const li = el('li', '');
    const read = l.status === 'left off' ? 'It asked to be left off: not read, and in no snapshot.' : l.status === null ? 'Not read yet.' : l.notes > 0 ? many(l.notes, 'note') + ', read ' + new Date(l.readAt).toLocaleString() + '.' : 'No notes: ' + (l.why ?? 'no reason given') + '.';
    const stop = el('button', 'Stop reading'); stop.type = 'button'; stop.setAttribute('aria-label', 'Stop reading ' + l.title);
    stop.addEventListener('click', () => {
      if (stop.dataset.sure !== 'yes') { stop.dataset.sure = 'yes'; stop.textContent = 'Stop reading it and take its notes out?'; return; }
      act('Taking it off…', async () => { await ask('/remove', { name: l.name }); await list(); say(l.title + ' is off the list and out of the snapshot.'); $('address').focus(); });
    });
    stop.addEventListener('blur', () => { delete stop.dataset.sure; stop.textContent = 'Stop reading'; });
    li.append(el('strong', l.title), document.createElement('br'), el('span', l.home, 'quiet'), document.createElement('br'), el('span', read + (l.own || l.status === 'left off' ? '' : ' Its titles aren’t shown.')), document.createElement('br'), stop);
    return li;
  }));
}
const answer = (address, meant) => act('Keeping the answer…', async () => {
  const looked = ask1 !== null && ask1.address === address;
  const got = await ask('/settle', { address, meant });
  if (looked) ask1 = null;
  await list();
  say(meant ? 'Kept: it is left off.' : 'Kept: it isn’t the one that asked.');
  if (got.written) $('said').textContent += ' The snapshot is written.';
  else if (got.left > 0) $('said').textContent += ' ' + many(got.left, 'thing') + ' still to answer before the snapshot is written.';
  if (looked && !meant) { $('address').value = address; again = address; }
});
async function requests() {
  const { count, questions } = await ask('/requests');
  $('kept').textContent = count === 0 ? 'Nobody has asked.' : 'On the leave-off list: ' + count + (count === 1 ? ' address or account.' : ' addresses and accounts.');
  const all = [...questions, ...(ask1 === null ? [] : [{ asked: ask1.asked, things: [{ kind: 'library', name: 'The library you looked at', address: ask1.address }] }])];
  $('questions').replaceChildren(...all.map((q) => {
    const li = el('li', 'Asked for: ' + q.asked + '. It can’t be told whether it means:');
    for (const t of q.things) {
      const p = el('p', t.name + ' (' + t.kind + '), ' + t.address), yes = el('button', 'This one asked'), no = el('button', 'Not this one');
      for (const [b, meant] of [[yes, true], [no, false]]) { b.type = 'button'; b.setAttribute('aria-label', b.textContent + ': ' + t.name); b.addEventListener('click', () => answer(t.address, meant)); p.append(' ', b); }
      li.append(p);
    }
    return li;
  }));
}
$('off').addEventListener('submit', (e) => {
  e.preventDefault();
  act('Keeping the request…', async () => {
    const got = await ask('/leave-off', { who: $('who').value });
    $('who').value = '';
    await list();
    say('The request is kept. ' + (got.left > 0 ? 'It can’t be told what it means: answer below.' : got.taken > 0 ? many(got.taken, 'thing') + ' taken out, and the snapshot is written.' : 'Nothing shown here is at that address.'));
  });
});
const look = (address) => act('Reading…', async () => {
  $('add').hidden = true; home = null; ask1 = null;
  const got = await ask('/look', { address });
  home = got.home;
  $('found').textContent = 'Found at ' + got.home;
  const n = got.notes, left = got.left.notForPublic + got.left.held + got.left.noTitleOrId;
  $('what').textContent = many(n.reviewed + n.unreviewed + n.unclear, 'note') + ': ' + n.reviewed + ' reviewed, ' + n.unreviewed + ' unreviewed' + (n.unclear ? ', ' + n.unclear + ' where ' + 'its record says reviewed and drafted with AI' : '') + '.' + (left ? ' ' + left + ' more left out: ' + got.left.notForPublic + ' not marked for public use, ' + got.left.held + ' held back, ' + got.left.noTitleOrId + ' without a title or an id.' : '');
  $('title').value = got.title; $('own').checked = false; $('account').checked = false;
  $('account-row').hidden = got.did === null; $('did').textContent = got.did ?? '';
  say(''); $('add').hidden = false; $('found').focus();
});
$('look').addEventListener('submit', (e) => { e.preventDefault(); look($('address').value); });
$('there').addEventListener('click', () => { $('address').value = $('there').dataset.at; look($('there').dataset.at); });
$('address').addEventListener('input', () => { $('add').hidden = true; home = null; });
$('add').addEventListener('submit', (e) => {
  e.preventDefault();
  if (home === null) return;
  act('Adding: reading every library on the list and writing the snapshot…', async () => {
    const got = await ask('/add', { address: home, title: $('title').value, own: $('own').checked, account: $('account').checked });
    $('add').hidden = true; home = null; $('address').value = '';
    await list();
    say(got.title + ' is added: ' + many(got.notes, 'note') + (got.titles ? ', ' + got.titles + ' with a title pages may show' : '') + '. The snapshot is written.');
    $('address').focus();
  });
});
act('', list);
`;

function pageOf(token, nonce) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The keeper’s page</title>
<style nonce="${nonce}">${STYLE}</style></head>
<body data-keep="${token}"><main>${BODY}</main>
<script nonce="${nonce}">${SCRIPT}</script></body></html>
`;
}

/** The body as an object, or the status that says why not. */
async function objectOf(req) {
  let n = 0;
  const chunks = [];
  for await (const c of req) { n += c.length; if (n <= BODY_MAX) chunks.push(c); }
  if (n > BODY_MAX) return 413;
  try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : 400; } catch { return 400; }
}

export function createKeepServer(k) {
  const token = randomBytes(32).toString('base64url');
  const ACTS = {
    '/look': (b) => k.look(b.address),
    '/add': (b) => k.add({ address: b.address, title: b.title, own: b.own, account: b.account }),
    '/settle': (b) => k.settle({ address: b.address, meant: b.meant }),
    '/leave-off': (b) => k.leaveOff({ who: b.who }),
    '/remove': async (b) => { await k.remove(b.name); return { removed: true }; },
  };
  return http.createServer(async (req, res) => {
    const send = (status, type, body, headers = {}) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...headers });
      res.end(body);
    };
    const json = (status, body) => send(status, 'application/json; charset=utf-8', JSON.stringify(body));
    const no = (status, error) => { req.resume(); json(status, { error }); };
    const answer = async (fn) => {
      try { json(200, await fn()); } catch (err) {
        if (err?.refusal === true) return json(409, { error: err.message, ...(err.elsewhere ? { elsewhere: err.elsewhere } : {}), ...(err.question ? { question: err.question } : {}) });
        console.error(err);
        json(500, { error: 'Something went wrong that isn’t the library’s doing. The window this was started from says what.' });
      }
    };
    const { host } = req.headers;
    if (host !== `127.0.0.1:${req.socket.localPort}` && host !== `localhost:${req.socket.localPort}`) return no(403, 'not this page');
    const url = req.url.split('?')[0];
    if (url === '/' && req.method === 'GET') {
      const nonce = randomBytes(16).toString('base64url');
      return send(200, 'text/html; charset=utf-8', pageOf(token, nonce), { 'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
    }
    const known = same(req.headers['x-keep'], token);
    if (url === '/libraries' && req.method === 'GET') return known ? answer(async () => ({ libraries: k.list() })) : no(403, 'not this page');
    if (url === '/requests' && req.method === 'GET') return known ? answer(async () => k.requests()) : no(403, 'not this page');
    if (!['/', '/libraries', '/requests'].includes(url) && !Object.hasOwn(ACTS, url)) return no(404, 'not found');
    if (req.method !== 'POST' || !Object.hasOwn(ACTS, url)) return no(405, 'not that way');
    if (!known || req.headers.origin !== `http://${host}`) return no(403, 'not this page');
    if (req.headers['content-type'] !== 'application/json') return no(415, 'JSON only');
    const body = await objectOf(req);
    if (typeof body === 'number') return no(body, 'not understood');
    return answer(() => ACTS[url](body));
  });
}
