// The keeper's page is the keeper's only (index/docs/KEEP.md §3). A real server on 127.0.0.1, a fake keeper behind it.
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { afterEach, beforeEach, test } from 'node:test';
import { createKeepServer } from '../../index/src/keep-page.mjs';

let server, port, calls, fake, token, page;
const ask = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((done, fail) => {
  const req = http.request({ host: '127.0.0.1', port, path, method, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
    let text = ''; res.on('data', (c) => { text += c; }); res.on('end', () => done({ status: res.statusCode, headers: res.headers, text, json: () => JSON.parse(text) }));
  });
  req.on('error', fail); req.end(body);
});
const post = (path, body, headers = {}) => ask(path, { method: 'POST', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json', 'x-keep': token, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
beforeEach(async () => {
  calls = [];
  fake = { list: () => [{ name: 'a', title: '<b>Evil</b>', home: 'https://a.example', own: false, status: 'read', notes: 1, why: null, readAt: 'x' }],
    look: async (address) => { calls.push(['look', address]); return { home: 'https://a.example' }; },
    add: async (o) => { calls.push(['add', o]); return { name: 'a', notes: 1 }; },
    remove: async (name) => { calls.push(['remove', name]); },
    requests: () => ({ count: 1, questions: [{ asked: 'https://asked.example', things: [{ kind: 'library', name: '<b>Evil</b>', address: 'https://a.example' }] }] }),
    settle: async (o) => { calls.push(['settle', o]); return { left: 0, written: true }; },
    leaveOff: async (o) => { calls.push(['leaveOff', o]); return { left: 0, written: true, taken: 1 }; } };
  server = createKeepServer(fake);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
  page = await ask('/');
  token = /data-keep="([^"]+)"/.exec(page.text)?.[1];
});
afterEach(() => new Promise((r) => server.close(r)));

// The words decided on 29 Nov 2026 (index/docs/READS.md §3). The value in a file stays `unclear`: a wall shows no mark for a value it does not know.
test('a note that says both is called what its record says, and nothing on the page calls it unclear or a contradiction', () => {
  assert.ok(page.text.includes("'its record says reviewed and drafted with AI'"));
  assert.doesNotMatch(page.text, /saying both reviewed|review unclear|contradict/);
});

test('the page: one file, nothing from outside, its script and style under a nonce', () => {
  assert.equal(page.status, 200);
  const csp = page.headers['content-security-policy'];
  assert.match(csp, /default-src 'none'/); assert.match(csp, /connect-src 'self'/); assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /base-uri 'none'/); assert.match(csp, /form-action 'none'/);
  assert.doesNotMatch(csp, /unsafe|https?:/);
  const nonce = /script-src 'nonce-([^']+)'/.exec(csp)[1];
  for (const tag of page.text.match(/<(script|style)\b[^>]*>/g)) assert.ok(tag.includes(`nonce="${nonce}"`), tag);
  assert.doesNotMatch(page.text, /\bon\w+="|style="|src="|<link/);
  assert.doesNotMatch(page.text, /innerHTML|insertAdjacentHTML|document\.write|eval\(/);
  assert.equal(page.headers['cache-control'], 'no-store'); assert.equal(page.headers['x-content-type-options'], 'nosniff'); assert.equal(page.headers['referrer-policy'], 'no-referrer');
});

test('the page holds no library’s words: they come as JSON and are put in as text', async () => {
  assert.doesNotMatch(page.text, /Evil/);
  assert.equal((await ask('/libraries', { headers: { 'x-keep': token } })).json().libraries[0].title, '<b>Evil</b>');
});

test('the nonce and the token are new at each start and each page', async () => {
  const again = await ask('/');
  assert.notEqual(again.headers['content-security-policy'], page.headers['content-security-policy']);
  assert.ok(token.length >= 32);
  const other = createKeepServer(fake); await new Promise((r) => other.listen(0, '127.0.0.1', r));
  const its = await new Promise((r) => http.get({ host: '127.0.0.1', port: other.address().port, headers: { host: `127.0.0.1:${other.address().port}` } }, (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => r(t)); }));
  await new Promise((r) => other.close(r));
  assert.notEqual(/data-keep="([^"]+)"/.exec(its)[1], token);
});

test('only for its own address: any other Host is refused, the page too', async () => {
  for (const host of ['evil.example', `evil.example:${port}`, `localhost.evil.example:${port}`, '127.0.0.1', `127.0.0.1:${port + 1}`]) assert.equal((await ask('/', { headers: { host } })).status, 403, host);
  assert.equal((await ask('/', { headers: { host: `localhost:${port}` } })).status, 200);
});

test('an empty Host, or none, is refused as well: sent by hand, because Node’s client fills it in', async () => {
  const raw = (head) => new Promise((done, fail) => { const s = net.connect(port, '127.0.0.1', () => s.end(head)); let t = ''; s.on('data', (c) => { t += c; }); s.on('end', () => done(t)); s.on('error', fail); });
  assert.match(await raw(`GET / HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`), /^HTTP\/1\.1 200 /, 'the control');
  for (const head of ['GET / HTTP/1.1\r\nHost:\r\nConnection: close\r\n\r\n', 'GET / HTTP/1.1\r\nConnection: close\r\n\r\n', 'GET / HTTP/1.0\r\n\r\n']) {
    const got = await raw(head);
    assert.match(got, /^HTTP\/1\.1 (400|403) /); assert.doesNotMatch(got, /data-keep/);
  }
});

test('each act reaches the keeper with exactly what the page sends', async () => {
  assert.equal((await post('/look', { address: 'a.example' })).status, 200);
  assert.equal((await post('/add', { address: 'a.example', title: 'A', own: true, account: false, extra: 1 })).status, 200);
  assert.equal((await post('/remove', { name: 'a' })).status, 200);
  assert.deepEqual(calls, [['look', 'a.example'], ['add', { address: 'a.example', title: 'A', own: true, account: false }], ['remove', 'a']]);
});

test('a request and its answer reach the keeper the same way, and what was asked for is in no page', async () => {
  assert.deepEqual((await post('/settle', { address: 'https://a.example', meant: true, extra: 1 })).json(), { left: 0, written: true });
  assert.deepEqual((await post('/leave-off', { who: 'https://a.example', extra: 1 })).json(), { left: 0, written: true, taken: 1 });
  assert.deepEqual(calls, [['settle', { address: 'https://a.example', meant: true }], ['leaveOff', { who: 'https://a.example' }]]);
  assert.equal((await ask('/requests', { headers: { 'x-keep': token } })).json().questions[0].asked, 'https://asked.example');
  assert.equal((await ask('/requests')).status, 403);
  assert.doesNotMatch(page.text, /asked\.example|Evil/);
});

test('a look that can’t be told carries its question; a defect carries nothing', async () => {
  fake.look = async () => { throw Object.assign(new Error('can’t be told'), { refusal: true, question: { asked: 'https://q.example', address: 'https://a.example' } }); };
  assert.deepEqual((await post('/look', { address: 'x' })).json(), { error: 'can’t be told', question: { asked: 'https://q.example', address: 'https://a.example' } });
  fake.look = async () => { throw Object.assign(new TypeError('x'), { question: { asked: 'SECRET' } }); };
  assert.doesNotMatch((await post('/look', { address: 'x' })).text, /SECRET/);
});

test('an act without the token, from another origin, not as JSON, or too long never reaches the keeper', async () => {
  const body = { address: 'a.example', name: 'a' };
  for (const path of ['/look', '/add', '/remove', '/settle', '/leave-off']) {
    for (const headers of [{ 'x-keep': '' }, { 'x-keep': `${token}x` }, { 'x-keep': token.slice(0, -1) }, { origin: 'https://evil.example' }, { origin: 'null' }, { origin: '' }, { 'content-type': 'text/plain' }, { 'content-type': 'application/x-www-form-urlencoded' }, { host: `evil.example:${port}` }]) {
      const res = await post(path, body, headers);
      assert.ok(res.status === 403 || res.status === 415, `${path} ${JSON.stringify(headers)} ${res.status}`);
    }
    assert.equal((await post(path, 'x'.repeat(20_000))).status, 413);
    for (const bad of ['{', '[]', '"x"', 'null']) assert.equal((await post(path, bad)).status, 400);
    assert.equal((await ask(path)).status, 405);
  }
  assert.deepEqual(calls, []);
});

test('the list needs the token as well; anything else is not found', async () => {
  assert.equal((await ask('/libraries')).status, 403);
  assert.equal((await ask('/nope')).status, 404);
  assert.equal((await ask('/', { method: 'PUT' })).status, 405);
});

test('a refusal is the keeper’s sentence, with the other address where there is one; a defect says nothing of itself', async () => {
  fake.look = async () => { throw Object.assign(new Error('its files say elsewhere'), { refusal: true, elsewhere: 'https://b.example' }); };
  const res = await post('/look', { address: 'x' });
  assert.equal(res.status, 409); assert.deepEqual(res.json(), { error: 'its files say elsewhere', elsewhere: 'https://b.example' });
  fake.add = async () => { throw new TypeError('SECRET /Users/x'); };
  const bad = await post('/add', { address: 'x' });
  assert.equal(bad.status, 500); assert.doesNotMatch(bad.text, /SECRET|Users/);
});
