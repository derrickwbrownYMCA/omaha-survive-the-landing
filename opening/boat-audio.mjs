// Sparse, procedural boat ambience for the 32 second opening. Cues are simulation-time based.
const CUES = [
  [0.9, 'creak'], [2.25, 'wash'], [5.7, 'breath'], [9.15, 'creak'],
  [12.8, 'wash'], [17.5, 'breath'], [21.8, 'creak'], [28.2, 'wash'], [30.3, 'creak'],
];

export function createBoatAudio() {
  let cursor = 0;
  const live = new Set();

  function tone(ctx, bus, t, freq, dur, level, type = 'sine') {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (type === 'triangle') osc.frequency.exponentialRampToValueAtTime(freq * 0.78, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(bus);
    const item = { nodes: [osc, gain] };
    live.add(item);
    osc.onended = () => { for (const n of item.nodes) try { n.disconnect(); } catch {} live.delete(item); };
    osc.start(t); osc.stop(t + dur + 0.01);
  }

  function noise(ctx, bus, t, dur, level, seed, profile) {
    const length = Math.max(1, Math.ceil(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Small deterministic xorshift stream, giving each cue broadband material without assets.
    let state = seed >>> 0;
    for (let i = 0; i < length; i++) {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      data[i] = ((state >>> 0) / 0x80000000) - 1;
    }
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer; filter.type = profile.filter;
    filter.frequency.setValueAtTime(profile.cutoff, t); filter.Q.value = profile.q;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + profile.attack);
    if (profile.hold > 0) gain.gain.setValueAtTime(level, t + profile.hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(gain); gain.connect(bus);
    const item = { nodes: [src, filter, gain] };
    live.add(item);
    src.onended = () => { for (const n of item.nodes) try { n.disconnect(); } catch {} live.delete(item); };
    src.start(t); src.stop(t + dur + 0.01);
  }

  function play(kind, ctx, bus, at) {
    if (kind === 'creak') {
      tone(ctx, bus, at, 118, 0.23, 0.012, 'triangle');
      tone(ctx, bus, at + 0.035, 173, 0.16, 0.004, 'sine');
    } else if (kind === 'wash') noise(ctx, bus, at, 0.72, 0.008, 0x51ea31, {
      filter: 'lowpass', cutoff: 560, q: 0.45, attack: 0.16, hold: 0.31,
    });
    else noise(ctx, bus, at, 0.48, 0.004, 0xb4ea7, {
      filter: 'bandpass', cutoff: 980, q: 0.7, attack: 0.13, hold: 0.2,
    });
  }

  return {
    advance(t, ctx, bus, muted) {
      if (!Number.isFinite(t)) return;
      while (cursor < CUES.length && CUES[cursor][0] <= t) {
        const [cue, kind] = CUES[cursor++];
        // Consume cues while muted/suspended and after seeks, so they never replay late.
        const capable = ctx && bus && ctx.state === 'running' && Number.isFinite(ctx.currentTime) &&
          ctx.createOscillator && ctx.createGain && ctx.createBuffer && ctx.createBufferSource && ctx.createBiquadFilter;
        if (t - cue < 0.12 && t >= cue && !muted && capable) {
          play(kind, ctx, bus, ctx.currentTime);
        }
      }
    },
    reset() {
      cursor = 0;
      for (const item of live) {
        for (const node of item.nodes) {
          try { node.stop(); } catch {}
          try { node.disconnect(); } catch {}
        }
      }
      live.clear();
    },
  };
}
