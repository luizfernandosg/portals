// Open Social's links on the map (DESIGN Q30): a parent-and-child pair both sides approved is drawn as a member line,
// marked as written through Open Social, since one server wrote both sides. Our own link, where there is one, stands.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { portalModel } from '../../portal/src/model.mjs';
import { index, links, openSocial, openSocialHalf, openSocialOutside, openSocialSame, recordsNoLinks } from './fixtures.mjs';

test('a pair both sides approved is a mutual member line, marked as written through Open Social', () => {
  const m = portalModel(index([...recordsNoLinks, ...openSocial]));
  assert.deepEqual(m.map.edges, [{ from: 'valley-commons', to: 'quiet-grove', relation: 'member', mutual: true, state: 'mutual', via: 'opensocial' }]);
  assert.equal(m.map.fromOpenSocial, 1);
  assert.deepEqual(m.map.links, { total: 0, drawn: 0, outside: 0, unreadable: 0, state: [] }, 'our own links are counted apart');
  assert.equal(m.map.empty, false);
});

test('one side only, or a side still pending, draws nothing', () => {
  const m = portalModel(index([...recordsNoLinks, ...openSocialHalf]));
  assert.deepEqual(m.map.edges, []);
  assert.equal(m.map.fromOpenSocial, 0);
});

test('where our own link already joins the pair, it stands alone, with no second line', () => {
  const m = portalModel(index([...recordsNoLinks, links[0], links[1], ...openSocialSame]));
  assert.deepEqual(m.map.edges, [{ from: 'valley-commons', to: 'riverbend-seeds', relation: 'member', mutual: true, state: 'mutual' }]);
  assert.equal(m.map.fromOpenSocial, 0);
});

test('a parent outside the roster is never drawn or named', () => {
  const m = portalModel(index([...recordsNoLinks, ...openSocialOutside]));
  assert.deepEqual(m.map.edges, []);
  assert.ok(!JSON.stringify(m).includes('did:plc:exampleoutsiderorgaaaaaa'));
});
