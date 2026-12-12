import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIRST_KNOCK, GAP, railLift, canReply, railCaption, knockTwice } from '../opening/rail.mjs';
import { waterTower } from '../opening/tower.mjs';
import rally from '../campaign/rally.mjs';
import { parseBeachRun } from '../campaign/beach-continuity.mjs';
import { advance, fresh } from '../campaign/state.mjs';

test('the rail gesture makes contact on both beats and gives a second chance before the landing', () => {
  for (const beat of [FIRST_KNOCK, FIRST_KNOCK + GAP]) {
    assert.ok(railLift(beat - 0.1) > 0.04);
    assert.equal(railLift(beat), 0);
  }
  for (const t of [1, 3, 11, 23, 32]) assert.equal(canReply(t), false);
  for (const t of [5.5, 28]) {
    assert.equal(canReply(t), true);
    assert.equal(railCaption(t, t)[0], 'Cal Reed');
    assert.match(railCaption(t, t)[1], /Heard you/);
  }
  assert.match(railCaption(29, 5)[1], /listening/);
  assert.doesNotThrow(() => knockTwice(null, null));
});

test('the water tower cloth deforms in the wind, keeping the hem against the mast', () => {
  for (const distant of [true, false]) {
    const { group, wave } = waterTower(T, mergeGeometries, distant);
    assert.equal(group.children.length, 2);
    const cloth = group.children[1].geometry.getAttribute('position');
    const initial = cloth.array.slice();
    wave(1.11);
    assert.equal(cloth.getX(0), initial[0]);
    assert.equal(cloth.getY(0), initial[1]);
    assert.equal(cloth.getZ(0), initial[2]);
    assert.notEqual(cloth.getZ(21), initial[21 * 3 + 2]);
    assert.ok([...cloth.array].every(Number.isFinite));
  }
});

test('the signal belongs to the cleared crossing and tolerates original, malformed and missing saves', () => {
  for (const raw of [
    null,
    '{}',
    { survived: true },
    { survived: false, returnedKnock: true },
    { timeSec: 9, returnedKnock: true },
    { survived: true, returnedKnock: 'true' },
    { outcome: 'fallen', returnedKnock: true },
  ]) {
    const crossing = parseBeachRun(raw);
    assert.equal(crossing?.returnedKnock, undefined);
    const state = { ...fresh(), beachRun: crossing, node: 'tower' };
    assert.equal(rally(state).actions.length, 2);
  }
});

test('both blanket choices can bring Webb back exactly once and preserve the original village handoff', () => {
  const cleared = parseBeachRun(JSON.stringify({ survived: true, returnedKnock: true, helped: 2 }));
  assert.equal(parseBeachRun(cleared).returnedKnock, true);
  for (const helped of [true, false]) {
    let s = { ...fresh(), beachRun: cleared };
    const go = (target) => {
      const choice = rally(s).actions.find((a) => a.to === target);
      assert.ok(choice, 'missing ' + target);
      s = advance(s, choice);
    };
    s = advance(
      s,
      rally(s).actions.find((a) => a.set.helped === helped),
    );
    assert.equal(rally(s).actions.length, 3);
    go('look');
    assert.match(rally(s).body, /2 men/);
    go('tower');
    go('knock');
    assert.match(rally(s).body, /Webb/);
    s = JSON.parse(JSON.stringify(s));
    go('tower');
    assert.equal(s.foundWebb, true);
    assert.ok(!rally(s).actions.some((a) => a.to === 'knock'));
    go('@next');
    assert.equal(s.chapter, 1);
    assert.equal(s.helped, helped);
    assert.equal(s.foundWebb, true);
    assert.equal(fresh(s).foundWebb, undefined);
  }
});
