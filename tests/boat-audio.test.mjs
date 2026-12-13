import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatAudio } from '../opening/boat-audio.mjs';

function context() {
  const nodes = [];
  const param = () => ({ value: 0, calls: [], setValueAtTime(v, t) { this.calls.push(['set', v, t]); }, exponentialRampToValueAtTime(v, t) { this.calls.push(['ramp', v, t]); } });
  const ctx = {
    state: 'running', currentTime: 10, sampleRate: 8000,
    createOscillator() { const n = { frequency: param(), connect() {}, disconnect() {}, start() {}, stop() { this.stopped = true; }, }; nodes.push(n); return n; },
    createGain() { const n = { gain: param(), connect() {}, disconnect() {} }; nodes.push(n); return n; },
    createBiquadFilter() { const n = { frequency: param(), Q: param(), connect() {}, disconnect() {} }; nodes.push(n); return n; },
    createBuffer(_channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; },
    createBufferSource() { const n = { connect() {}, disconnect() {}, start() {}, stop() { this.stopped = true; } }; nodes.push(n); return n; },
  };
  return { ctx, nodes };
}

test('boat cues are quiet, sparse, and reset cleans scheduled nodes for replay', () => {
  const audio = createBoatAudio(), { ctx, nodes } = context(), bus = {};
  audio.advance(0.9, ctx, bus, false);
  assert.equal(nodes.filter(n => n.frequency).length, 2, 'one short paired timber strain');
  audio.advance(2.25, ctx, bus, false);
  assert.ok(nodes.some(n => n.buffer), 'spray uses a brief noise wash');
  audio.reset();
  assert.ok(nodes.every(n => n.stopped || !n.stop), 'reset stops scheduled sources');
  const before = nodes.length;
  audio.advance(0.9, ctx, bus, false);
  assert.ok(nodes.length > before, 'reset permits a clean replay');
});

test('muted, suspended, and missed cues are consumed without late replay', () => {
  const audio = createBoatAudio(), { ctx, nodes } = context();
  audio.advance(0.9, ctx, {}, true);
  ctx.state = 'suspended'; audio.advance(2.25, ctx, {}, false);
  ctx.state = 'running'; audio.advance(2.5, ctx, {}, false);
  assert.equal(nodes.length, 0);
  audio.advance(5.7, ctx, {}, false);
  assert.ok(nodes.length > 0);
});

test('invalid time and disabled audio do not throw or create nodes', () => {
  const audio = createBoatAudio(), { ctx, nodes } = context();
  audio.advance(NaN, ctx, {}, false);
  audio.advance(0.9, null, null, false);
  assert.equal(nodes.length, 0);
});

test('spray is deterministic broadband noise with quiet low-pass wash; breath uses a distinct band', () => {
  const audio = createBoatAudio(), { ctx, nodes } = context(), bus = {};
  audio.advance(2.25, ctx, bus, false);
  const washData = nodes.find(n => n.buffer)?.buffer.getChannelData(0);
  assert.ok(washData && washData.length > 1000);
  assert.ok(washData.some((v, i) => i && v !== washData[i - 1]), 'samples vary instead of repeating a tone');
  const washFilter = nodes.find(n => n.type === 'lowpass');
  assert.ok(washFilter && washFilter.frequency.calls.some(c => c[1] === 560));
  const washGain = nodes.find(n => n.gain)?.gain;
  assert.ok(washGain.calls.some(c => c[0] === 'ramp' && Math.abs(c[1] - 0.008) < 1e-9));

  audio.advance(5.7, ctx, bus, false);
  const breathFilter = nodes.find(n => n.type === 'bandpass');
  assert.ok(breathFilter && breathFilter.frequency.calls.some(c => c[1] === 980));
  const breathData = nodes.filter(n => n.buffer).at(-1).buffer.getChannelData(0);
  assert.notDeepEqual(Array.from(washData.slice(0, 24)), Array.from(breathData.slice(0, 24)), 'each gesture has distinct deterministic noise');
  const creakAudio = createBoatAudio();
  creakAudio.advance(0.9, ctx, bus, false);
  const triangle = nodes.find(n => n.frequency && n.type === 'triangle');
  assert.ok(triangle.frequency.calls.some(c => c[0] === 'ramp' && c[1] < 118), 'creak softens with a falling pitch');
});
