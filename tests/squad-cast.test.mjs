import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector4 } from 'three';
import { cast, inlandIdentity, people, recollection, rollAtShore, roster, seats } from '../squad-cast.mjs';
import { parseBeachRun } from '../campaign/beach-continuity.mjs';
import { performanceAt } from '../opening/performance.mjs';
import rally from '../campaign/rally.mjs';

test('seven named seats, player and supporting cast have distinct portraits', () => {
  assert.equal(roster.length, 8);
  assert.deepEqual(['rusk', ...seats.filter(Boolean)].sort(), Object.keys(people).sort());
  assert.deepEqual(seats.slice(0, 2), ['reed', 'lyle']);
  const faces = Object.values(cast).map(c => c.face);
  assert.equal(new Set(faces).size, faces.length);
  for (const { id, partner } of roster) {
    assert.ok(cast[id].face < 8);
    assert.equal(people[partner].partner, id);
  }
});

test('a man who was helped stays on the roll, a recycled slot cannot bring back a missing man', () => {
  const group = seats.map(squadId => ({ squadId, alive: true }));
  const get = id => group.find(s => s.squadId === id);
  assert.deepEqual(rollAtShore(group, false), []);
  get('reed').wounded = true;
  get('lyle').down = true;
  get('fenn').squadId = null;
  get('ames').alive = false;
  const missing = rollAtShore(group, false);
  assert.deepEqual(missing.sort(), ['ames', 'fenn', 'lyle', 'reed']);
  get('reed').aided = true;
  assert.ok(!rollAtShore(group, true).includes('reed'));
  assert.ok(rollAtShore(group, true).includes('rusk'));
  assert.equal(inlandIdentity('reed', { missing }), 'porter');
  assert.equal(inlandIdentity('lyle', { missing }), null);
  assert.equal(inlandIdentity('ives', { missing }), 'ives');
  assert.equal(inlandIdentity('webb', { missing }), 'webb');
});

test('only recognized IDs survive a saved crossing and a replacement cannot inherit the answer', () => {
  const saved = parseBeachRun({ survived: true, missing: ['rusk', 'reed', 'reed', 'webb', 0], returnedKnock: true });
  assert.deepEqual(saved.missing, ['rusk', 'reed']);
  assert.equal(saved.returnedKnock, undefined);
  assert.equal(inlandIdentity('rusk', saved), 'replacement');
  assert.deepEqual(parseBeachRun(JSON.stringify(saved)), saved);
  assert.equal(parseBeachRun({ survived: false, missing: ['lyle'] }).missing, undefined);
  assert.equal(parseBeachRun({ survived: true, missing: 'reed' }).missing, undefined);
  const old = parseBeachRun({ survived: true, returnedKnock: true });
  assert.equal(inlandIdentity('lyle', old), 'lyle');
  assert.ok(old.returnedKnock);
  assert.doesNotMatch(rally({ node: 'start', beachRun: saved }).body, /Reed/);
});

test('the field notes remember choices, with absence taking priority', () => {
  const state = { chapter: 0, node: 'tower', beachRun: { returnedKnock: true }, helped: true };
  assert.match(recollection('reed', state), /heavy end/);
  assert.match(recollection('lyle', state), /listening/);
  state.foundWebb = true;
  assert.match(recollection('lyle', state), /next boat/);
  state.beachRun.missing = ['reed'];
  assert.match(recollection('reed', state), /No answer/);
  assert.equal(recollection('reed', null), people.reed.bio);
});

test('the speakers take turns, hear an answer and reset before the wide shot', () => {
  const face = new Vector4();
  performanceAt('lyle', 1.4, null, face);
  assert.ok(face.y > 0.5);
  performanceAt('reed', 1.4, null, face);
  assert.equal(face.y, 0);
  performanceAt('reed', 4.95, null, face);
  assert.ok(face.y > 0.5);
  for (const id of ['reed', 'lyle']) {
    performanceAt(id, 6.2, null, face);
    assert.equal(face.z, 0);
    const tension = face.x;
    performanceAt(id, 6.2, 5.4, face);
    assert.ok(face.z > 0.8 && face.x < tension && face.w !== 0);
    performanceAt(id, 10, 9.5, face);
    assert.equal(face.lengthSq(), 0);
  }
  performanceAt('ames', 5.3, 4.6, face);
  assert.equal(face.lengthSq(), 0);
});
