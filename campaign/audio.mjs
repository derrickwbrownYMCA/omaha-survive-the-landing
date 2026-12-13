// Procedural Web Audio soundscape for the inland 3D campaign.
import { knockTwice } from '../opening/rail.mjs';
// Shares `omahaMute` and `omahaVolume` localStorage keys with index.html.

const MUTE_KEY = 'omahaMute';
const VOL_KEY = 'omahaVolume';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function readStoredAudioPrefs() {
  let muted = false;
  let volume = 0.65;
  try {
    muted = localStorage.getItem(MUTE_KEY) === 'true';
    const raw = localStorage.getItem(VOL_KEY);
    if (raw !== null) {
      const n = Number(raw);
      if (Number.isFinite(n)) volume = clamp(n, 0, 100) / 100;
    }
  } catch {
    // Ignore storage unavailability.
  }
  return { muted, volume };
}

function writeStoredMute(muted) {
  try {
    localStorage.setItem(MUTE_KEY, String(Boolean(muted)));
  } catch {
    // Ignore storage unavailability.
  }
}

function makeNoiseBuffer(ctx, seconds = 2.5, pink = false) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (pink) {
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      data[i] = w;
    }
  }
  return buf;
}

export function createCampaignAudio() {
  const prefs = readStoredAudioPrefs();
  let muted = prefs.muted;
  let volume = prefs.volume;
  let ctx = null;
  let master = null;
  let whiteBuf = null;
  let pinkBuf = null;
  let sceneMode = null;
  let bed = null;
  let stepTimer = 0;
  let eventTimer = 4;
  let crackleTimer = 0.12;
  let spatialState = {
    streamDist: 20,
    streamPan: 0,
    stoveDist: 20,
    stovePan: 0,
    jeepDist: 20,
    jeepPan: 0,
  };
  const listeners = new Set();

  function notify() {
    for (const fn of listeners) fn({ muted, volume, unlocked: Boolean(ctx) });
  }

  function applyMasterGain() {
    if (!ctx || !master) return;
    const target = muted ? 0.0001 : Math.max(0.0001, volume * 0.72);
    master.gain.setTargetAtTime(target, ctx.currentTime, 0.04);
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const Ctor =
      typeof window !== 'undefined' &&
      (window.AudioContext || window.webkitAudioContext);
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0.0001 : Math.max(0.0001, volume * 0.72);
      master.connect(ctx.destination);
      whiteBuf = makeNoiseBuffer(ctx, 2.5, false);
      pinkBuf = makeNoiseBuffer(ctx, 3.0, true);
      if (sceneMode) startBed(sceneMode);
      notify();
      return ctx;
    } catch {
      return null;
    }
  }

  function stopBed() {
    if (!bed) return;
    const old = bed;
    bed = null;
    try {
      if (old.gain && ctx) {
        old.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      }
      setTimeout(() => {
        for (const n of old.nodes || []) {
          try {
            n.stop?.();
          } catch {}
          try {
            n.disconnect?.();
          } catch {}
        }
      }, 350);
    } catch {}
  }

  function startBed(mode) {
    stopBed();
    if (!ctx || !master || !mode) return;
    const nodes = [];
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    bedGain.gain.setTargetAtTime(1, ctx.currentTime, 0.35);
    bedGain.connect(master);
    nodes.push(bedGain);

    function makeLoopNoise(buf, filterType, freq, q, gainVal) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gainVal;
      src.connect(filter);
      filter.connect(g);
      g.connect(bedGain);
      src.start();
      nodes.push(src, filter, g);
      return { src, filter, g };
    }

    const extra = {};
    if (mode === 'rally') {
      makeLoopNoise(pinkBuf, 'lowpass', 480, .5, .15);
      makeLoopNoise(pinkBuf, 'bandpass', 1050, .82, .048);
    } else if (mode === 'village') {
      // Gentle hedgerow wind with slow LFO sway.
      const wind = makeLoopNoise(pinkBuf, 'bandpass', 360, 0.9, 0.18);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(wind.filter.frequency);
      lfo.start();
      nodes.push(lfo, lfoGain);
      eventTimer = 2.4;
    } else if (mode === 'road') {
      // Wind through pines.
      const pineWind = makeLoopNoise(pinkBuf, 'bandpass', 540, 1.4, 0.16);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.19;
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain);
      lfoGain.connect(pineWind.filter.frequency);
      lfo.start();
      nodes.push(lfo, lfoGain);

      // Rushing flooded stream with spatial gain & stereo pan.
      const src = ctx.createBufferSource();
      src.buffer = whiteBuf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 820;
      lp.Q.value = 0.55;
      const streamGain = ctx.createGain();
      streamGain.gain.value = 0.08;
      const panner = ctx.createStereoPanner
        ? ctx.createStereoPanner()
        : null;
      src.connect(lp);
      lp.connect(streamGain);
      if (panner) {
        streamGain.connect(panner);
        panner.connect(bedGain);
        nodes.push(panner);
      } else {
        streamGain.connect(bedGain);
      }
      src.start();
      nodes.push(src, lp, streamGain);
      extra.streamGain = streamGain;
      extra.streamPanner = panner;
      extra.streamFilter = lp;
    } else if (mode === 'roll') {
      // Soft mist/rain ambience.
      makeLoopNoise(whiteBuf, 'bandpass', 1550, 0.5, 0.085);
      makeLoopNoise(pinkBuf, 'lowpass', 420, 0.7, 0.09);

      // Warm low stove bed, scaled by proximity to cast-iron stove.
      const stoveSrc = ctx.createBufferSource();
      stoveSrc.buffer = pinkBuf;
      stoveSrc.loop = true;
      const stoveFilter = ctx.createBiquadFilter();
      stoveFilter.type = 'lowpass';
      stoveFilter.frequency.value = 260;
      const stoveGain = ctx.createGain();
      stoveGain.gain.value = 0.001;
      const stovePanner = ctx.createStereoPanner
        ? ctx.createStereoPanner()
        : null;
      stoveSrc.connect(stoveFilter);
      stoveFilter.connect(stoveGain);
      if (stovePanner) {
        stoveGain.connect(stovePanner);
        stovePanner.connect(bedGain);
        nodes.push(stovePanner);
      } else {
        stoveGain.connect(bedGain);
      }
      stoveSrc.start();
      nodes.push(stoveSrc, stoveFilter, stoveGain);
      extra.stoveGain = stoveGain;
      extra.stovePanner = stovePanner;
      eventTimer = 6.5;
      crackleTimer = 0.15;
    } else if (mode === 'dawn') {
      // Warm Normandy dawn breeze across hedgerows.
      const breeze = makeLoopNoise(pinkBuf, 'bandpass', 420, 0.85, 0.13);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain);
      lfoGain.connect(breeze.filter.frequency);
      lfo.start();
      nodes.push(lfo, lfoGain);

      // Subtle spatialized idling Jeep engine thrum.
      const jeepOsc = ctx.createOscillator();
      jeepOsc.type = 'sawtooth';
      jeepOsc.frequency.value = 46;
      const jeepFilter = ctx.createBiquadFilter();
      jeepFilter.type = 'lowpass';
      jeepFilter.frequency.value = 115;
      const jeepGain = ctx.createGain();
      jeepGain.gain.value = 0.008;
      const jeepPanner = ctx.createStereoPanner
        ? ctx.createStereoPanner()
        : null;
      jeepOsc.connect(jeepFilter);
      jeepFilter.connect(jeepGain);
      if (jeepPanner) {
        jeepGain.connect(jeepPanner);
        jeepPanner.connect(bedGain);
        nodes.push(jeepPanner);
      } else {
        jeepGain.connect(bedGain);
      }
      jeepOsc.start();
      nodes.push(jeepOsc, jeepFilter, jeepGain);
      extra.jeepGain = jeepGain;
      extra.jeepPanner = jeepPanner;
      eventTimer = 1.8;
    }

    bed = { mode, gain: bedGain, nodes, ...extra };
    applySpatial();
  }

  function applySpatial() {
    if (!ctx || !bed) return;
    const now = ctx.currentTime;
    if (bed.mode === 'road' && bed.streamGain) {
      const prox = clamp(1 - spatialState.streamDist / 18, 0.06, 1);
      bed.streamGain.gain.setTargetAtTime(0.05 + prox * prox * 0.28, now, 0.09);
      if (bed.streamFilter) {
        bed.streamFilter.frequency.setTargetAtTime(
          520 + prox * 620,
          now,
          0.12,
        );
      }
      if (bed.streamPanner) {
        bed.streamPanner.pan.setTargetAtTime(
          clamp(spatialState.streamPan, -0.9, 0.9),
          now,
          0.09,
        );
      }
    }
    if (bed.mode === 'roll' && bed.stoveGain) {
      const prox = clamp(1 - spatialState.stoveDist / 7.5, 0, 1);
      bed.stoveGain.gain.setTargetAtTime(
        0.001 + prox * prox * 0.22,
        now,
        0.09,
      );
      if (bed.stovePanner) {
        bed.stovePanner.pan.setTargetAtTime(
          clamp(spatialState.stovePan, -0.85, 0.85),
          now,
          0.09,
        );
      }
    }
    if (bed.mode === 'dawn' && bed.jeepGain) {
      const prox = clamp(1 - spatialState.jeepDist / 16, 0.04, 1);
      bed.jeepGain.gain.setTargetAtTime(
        0.004 + prox * prox * 0.045,
        now,
        0.1,
      );
      if (bed.jeepPanner) {
        bed.jeepPanner.pan.setTargetAtTime(
          clamp(spatialState.jeepPan, -0.85, 0.85),
          now,
          0.1,
        );
      }
    }
  }

  function playBirdsong() {
    if (!ctx || !master || muted) return;
    const now = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 2);
    const base = 2400 + Math.random() * 900;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = (Math.random() - 0.5) * 1.4;
      panner.connect(master);
    }
    const out = panner || master;
    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * (1 + i * 0.08), t);
      osc.frequency.exponentialRampToValueAtTime(base * (1.18 - i * 0.05), t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.028, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  function playDistantRumble() {
    if (!ctx || !master || muted || !pinkBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = pinkBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(115, now);
    lp.frequency.exponentialRampToValueAtTime(52, now + 1.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    src.connect(lp);
    lp.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + 2.3);
  }

  function playDistantBell() {
    if (!ctx || !master || muted) return;
    const now = ctx.currentTime;
    const freqs = [440, 882, 1318];
    const gains = [0.032, 0.014, 0.007];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gains[idx], now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6 - idx * 0.5);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 2.7);
    });
  }

  function playStoveCrackle(prox, pan) {
    if (!ctx || !master || muted || !whiteBuf || prox <= 0.05) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = whiteBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 2400;
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    const peak = (0.02 + Math.random() * 0.045) * prox * prox;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035 + Math.random() * 0.025);
    src.connect(bp);
    bp.connect(g);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -0.85, 0.85);
      g.connect(p);
      p.connect(master);
    } else {
      g.connect(master);
    }
    src.start(now, Math.random() * 1.5, 0.08);
  }

  function playFootstep(jogging = false, surface = null) {
    if (!ctx || !master || muted || !pinkBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = pinkBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const grass = surface === 'grass';
    // Keep the existing footfall for other chapters; the bluff gets a softer,
    // lower verge step against the slightly drier dirt lane.
    bp.frequency.value = (jogging ? 460 : 320) + Math.random() * 140 +
      (grass ? -75 : surface === 'lane' ? 35 : 0);
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    const peak = (jogging ? 0.11 : 0.068) * (grass ? 0.78 : surface === 'lane' ? 1.06 : 1);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (jogging ? 0.085 : 0.105) * (grass ? 1.18 : 1));
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(now, Math.random() * 1.8, 0.14);
  }

  function playCue(kind = 'landmark') {
    if (!ensureContext() || muted || !whiteBuf) return;
    if (kind === 'knock') return knockTwice(ctx, master, .82);
    if (kind === 'echo') return knockTwice(ctx, master, 1.07);
    const now = ctx.currentTime;
    if (kind === 'camera') {
      // Crisp 1944 mechanical leaf-shutter click (double transient).
      for (const offset of [0, 0.045]) {
        const src = ctx.createBufferSource();
        src.buffer = whiteBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = offset === 0 ? 3200 : 2100;
        hp.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.linearRampToValueAtTime(offset === 0 ? 0.14 : 0.09, now + offset + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.032);
        src.connect(hp);
        hp.connect(g);
        g.connect(master);
        src.start(now + offset, Math.random() * 0.5, 0.05);
      }
      return;
    }
    if (kind === 'radio') {
      // Short SCR-300 static burst + soft squelch click.
      const src = ctx.createBufferSource();
      src.buffer = whiteBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.linearRampToValueAtTime(2400, now + 0.18);
      bp.Q.value = 2.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.02);
      g.gain.setValueAtTime(0.075, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(now, 0, 0.3);

      const tone = ctx.createOscillator();
      const tg = ctx.createGain();
      tone.type = 'sine';
      tone.frequency.setValueAtTime(980, now + 0.04);
      tg.gain.setValueAtTime(0.0001, now + 0.04);
      tg.gain.linearRampToValueAtTime(0.025, now + 0.06);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      tone.connect(tg);
      tg.connect(master);
      tone.start(now + 0.04);
      tone.stop(now + 0.24);
      return;
    }

    if (kind === 'blanket') {
      // The cloth unfolds as the player helps with the blanket.
      const src = ctx.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(720, now);
      bp.frequency.exponentialRampToValueAtTime(390, now + 0.28);
      bp.Q.value = 0.72;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.038, now + 0.055);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(now, Math.random() * 1.2, 0.32);
      return;
    }

    // Cloth / paper / map rustle cue.
    const src = ctx.createBufferSource();
    src.buffer = kind === 'paper' ? whiteBuf : pinkBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(kind === 'paper' ? 2100 : kind === 'map' ? 1250 : 950, now);
    bp.frequency.exponentialRampToValueAtTime(kind === 'paper' ? 3200 : 620, now + 0.16);
    bp.Q.value = kind === 'paper' ? 1.8 : 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(now, Math.random() * 1.2, 0.22);
  }

  function unlock() {
    ensureContext();
  }

  // Unlock automatically on first user gesture.
  if (typeof window !== 'undefined') {
    const onceUnlock = () => {
      unlock();
      window.removeEventListener('pointerdown', onceUnlock);
      window.removeEventListener('keydown', onceUnlock);
      window.removeEventListener('touchstart', onceUnlock);
    };
    window.addEventListener('pointerdown', onceUnlock, { passive: true });
    window.addEventListener('keydown', onceUnlock, { passive: true });
    window.addEventListener('touchstart', onceUnlock, { passive: true });
  }

  return {
    unlock,
    isMuted: () => muted,
    getVolume: () => volume,
    setMuted(next) {
      muted = Boolean(next);
      writeStoredMute(muted);
      if (!muted) ensureContext();
      applyMasterGain();
      notify();
      return muted;
    },
    toggleMute() {
      return this.setMuted(!muted);
    },
    onChange(fn) {
      listeners.add(fn);
      fn({ muted, volume, unlocked: Boolean(ctx) });
      return () => listeners.delete(fn);
    },
    setScene(mode) {
      if (sceneMode === mode) return;
      sceneMode = mode || null;
      if (!ctx) return;
      if (sceneMode) startBed(sceneMode);
      else stopBed();
    },
    updateSpatial(next) {
      spatialState = { ...spatialState, ...next };
      applySpatial();
    },
    tick(dt, { speed = 0, jogging = false, surface = null } = {}) {
      if (!ctx || muted || !dt) return;
      // Footsteps synced to walk vs jog speed.
      if (speed > 0.35) {
        const cadence = jogging ? 0.31 : 0.48;
        stepTimer -= dt * clamp(speed / (jogging ? 5.0 : 3.2), 0.7, 1.4);
        if (stepTimer <= 0) {
          playFootstep(jogging, surface);
          stepTimer = cadence;
        }
      } else {
        stepTimer = Math.min(stepTimer, 0.14);
      }

      // Periodic chapter-specific ambient accents.
      if (sceneMode === 'village') {
        eventTimer -= dt;
        if (eventTimer <= 0) {
          if (Math.random() < 0.68) playBirdsong();
          else playDistantRumble();
          eventTimer = 5 + Math.random() * 8;
        }
      } else if (sceneMode === 'roll') {
        eventTimer -= dt;
        if (eventTimer <= 0) {
          playDistantBell();
          eventTimer = 14 + Math.random() * 10;
        }
        const prox = clamp(1 - spatialState.stoveDist / 7.5, 0, 1);
        if (prox > 0.08) {
          crackleTimer -= dt;
          if (crackleTimer <= 0) {
            playStoveCrackle(prox, spatialState.stovePan);
            crackleTimer = 0.09 + Math.random() * 0.28;
          }
        }
      } else if (sceneMode === 'dawn') {
        eventTimer -= dt;
        if (eventTimer <= 0) {
          if (Math.random() < 0.82) playBirdsong();
          else playDistantBell();
          eventTimer = 3.5 + Math.random() * 6.5;
        }
      }
    },
    playCue,
  };
}
