import test from 'node:test';
import assert from 'node:assert/strict';
import { createCampaignAudio } from '../campaign/audio.mjs';

function mockAudioContext() {
  const nodes = [];
  const param = () => ({
    value: 0,
    calls: [],
    setValueAtTime(v) { this.value = v; this.calls.push(v); },
    linearRampToValueAtTime(v) { this.value = v; this.calls.push(v); },
    exponentialRampToValueAtTime(v) { this.value = v; this.calls.push(v); },
    setTargetAtTime(v) { this.value = v; },
  });
  class AudioContext {
    state = 'running';
    currentTime = 1;
    sampleRate = 1000;
    destination = {};
    createGain() { const n = { gain: param(), connect() {} }; nodes.push(n); return n; }
    createBiquadFilter() { const n = { frequency: param(), Q: param(), connect() {} }; nodes.push(n); return n; }
    createBuffer(_channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
    createBufferSource() { const n = { connect() {}, start() {}, stop() {} }; nodes.push(n); return n; }
  }
  return { AudioContext, nodes };
}

test('bluff footfalls subtly vary between grass and lane while preserving default footfalls', (t) => {
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.localStorage;
  const mock = mockAudioContext();
  globalThis.window = { AudioContext: mock.AudioContext, addEventListener() {}, removeEventListener() {} };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  try {
    const audio = createCampaignAudio();
    audio.unlock();
    // Compare surfaces at equal pitch jitter: the 140 Hz random range exceeds the 110 Hz surface difference.
    t.mock.method(Math, 'random', () => 0.5);
    audio.tick(0.01, { speed: 3.2, surface: 'grass' });
    const grassFreq = mock.nodes.find(n => n.frequency)?.frequency.value;
    const grassGain = Math.max(...mock.nodes.filter(n => n.gain).at(-1).gain.calls);
    audio.tick(0.5, { speed: 3.2, surface: 'lane' });
    const laneFilter = mock.nodes.filter(n => n.frequency).at(-1);
    const laneGain = Math.max(...mock.nodes.filter(n => n.gain).at(-1).gain.calls);
    assert.equal(laneFilter.frequency.value - grassFreq, 110);
    assert.ok(grassFreq < laneFilter.frequency.value, 'grass has a softer, lower filtered thud');
    assert.ok(grassGain < laneGain, 'grass footfall is quieter than the lane');
  } finally {
    globalThis.window = previousWindow;
    globalThis.localStorage = previousStorage;
  }
});

test('blanket cue is a soft, longer cloth rustle', () => {
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.localStorage;
  const mock = mockAudioContext();
  globalThis.window = { AudioContext: mock.AudioContext, addEventListener() {}, removeEventListener() {} };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  try {
    const audio = createCampaignAudio();
    audio.playCue('blanket');
    const filter = mock.nodes.find(n => n.frequency);
    const cueGain = mock.nodes.filter(n => n.gain).at(-1)?.gain.value;
    assert.equal(filter.frequency.value, 390);
    assert.equal(cueGain, 0.0001, 'rustle fades gently to silence');
    assert.ok(mock.nodes.some(n => typeof n.start === 'function'));
  } finally {
    globalThis.window = previousWindow;
    globalThis.localStorage = previousStorage;
  }
});
