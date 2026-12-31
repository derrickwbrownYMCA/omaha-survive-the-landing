import test from 'node:test';
import assert from 'node:assert/strict';
import { landing, exitZ, runInZ, rampPitch, landingSlot } from '../opening/landing.mjs';

test('run-in joins the existing cinematic and stops before the ramp moves', () => {
  const dt = 1 / 120;
  assert.equal(runInZ(0), 180);
  assert.ok(Math.abs((runInZ(dt) - runInZ(0)) / dt + 9.7) < .03);
  for (let frame = 1; frame <= landing.leaveAt * 120; frame++) {
    const t = frame * dt;
    const speed = (runInZ(t - dt) - runInZ(t)) / dt;
    assert.ok(speed >= -1e-8 && speed < 15, 'continuous forward travel');
    if (t >= landing.stopAt) assert.equal(runInZ(t), landing.boatZ);
    if (t <= landing.lowerAt) assert.equal(rampPitch(t), 0);
    assert.ok(rampPitch(t) <= rampPitch(t - dt));
  }
  const angle = rampPitch(landing.leaveAt);
  assert.equal(angle, rampPitch(landing.leaveAt - .5));
  const tipZ = landing.boatZ - 7.65 + 1.95 * Math.sin(angle);
  const tipY = .25 + 1.15 + 1.95 * Math.cos(angle);
  assert.ok(Math.abs(tipY - .075) < .15 && tipZ < landing.boatZ - 8.5, 'gate folds outward to the water');
  assert.ok(exitZ < tipZ && tipZ - exitZ < 2, 'player clears the end of the ramp');
  assert.ok(exitZ - landing.sandZ <= 15 && landing.sandZ === 34);
  assert.ok(landing.leaveAt - landing.lowerAt <= 3);
});

test('all 22 deck positions leave a centre aisle and stay in the shallows', () => {
  for (const jitter of [-1, 1]) {
    const slots = Array.from({length:22}, (_,i) => {
      const x = [-2.6,-.92,.92,2.6][i%4] + jitter * .12;
      const z = -5.3 + Math.floor(i/4) * 1.86 + jitter * .15;
      const out = landingSlot(x,z);
      assert.ok(out.x * x > 0 && Math.abs(out.x) > 1.05);
      assert.ok(out.heading * x > 0 && Math.abs(out.heading) < .3);
      assert.ok(out.z >= 36 && out.z < exitZ - 2, 'each file starts in the shallows');
      return out;
    });
    for (let i=4; i<slots.length; i++) {
      assert.ok(slots[i].z - slots[i-4].z > 1.2, 'preserves rank order and separation');
    }
  }
});
