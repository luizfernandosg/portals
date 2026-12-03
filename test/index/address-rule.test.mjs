// One address rule (index/docs/LEAVE-OFF.md §2): the reader takes exactly the addresses org-os's knowledge system writes. The table is the
// same file in both repositories; changing it here without changing it there fails on its checksum, there and here.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { homeProblem, loadLibraries } from '../../index/src/libraries.mjs';

const text = readFileSync(new URL('./fixtures/site-addresses.json', import.meta.url));
const { ok, no } = JSON.parse(text);

test('the table is the one org-os has', () => {
  assert.equal(createHash('sha256').update(text).digest('hex'), 'f68129df54457bb33f20463a023cc9efed27a9c93b9e46c1b763911a4490b780');
  assert.ok(ok.length > 10 && no.length > 40);
});
test('what it calls an address is one', () => { for (const a of ok) assert.equal(homeProblem(a), null, a); });
test('what it does not, is not, and a reason is given that never repeats it', () => {
  for (const a of no) {
    const why = homeProblem(a);
    assert.equal(typeof why, 'string', JSON.stringify(a));
    if (typeof a === 'string' && a.trim().length > 8) assert.ok(!why.includes(a.trim()), a);
  }
});
test('the keeper’s list asks the same', () => {
  const entry = (home) => [{ name: 'a', title: 'A', home, did: null, own: false }];
  for (const a of ok) assert.equal(loadLibraries(entry(a))[0].home, a);
  for (const a of no) assert.throws(() => loadLibraries(entry(a)), undefined, JSON.stringify(a));
});
