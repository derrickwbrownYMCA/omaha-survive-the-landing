// The rail, boat and water tower share a rhythm. Times are in cinematic seconds.
export const FIRST_KNOCK = 3.65;
export const GAP = 0.31;

// The knuckles leave the steel before each beat, then make contact at the sound cue.
export function railLift(time) {
  for (const beat of [FIRST_KNOCK, FIRST_KNOCK + GAP]) {
    const lead = beat - time;
    if (lead > 0 && lead < 0.26) return 0.095 * Math.sin((Math.PI * lead) / 0.26);
  }
  return 0;
}

export function canReply(time) {
  return (time >= FIRST_KNOCK + GAP + 0.25 && time < 9.8) || (time >= 26.9 && time < 31.85);
}

export function railCaption(time, answeredAt) {
  if (answeredAt != null && time >= answeredAt && time - answeredAt < 2.85) {
    return ['Cal Reed', 'Heard you. That makes three of us.'];
  }
  if (time < 0.85) return null;
  if (time < 3.6) return ['Will Lyle', 'Cal. Remember the piano on Fifth Street?'];
  if (time < 9.8)
    return [
      'Cal Reed',
      answeredAt != null
        ? 'Five flights. I still owe you for the last one.'
        : 'Two knocks. Means I’ve got my end.',
    ];
  if (time >= 12.65 && time < 16.4) return ['Kit Ames', 'There. White cloth on the water tower.'];
  if (time >= 17.2 && time < 20.9) return ['Len Rusk', 'If we lose each other, that’s where we meet.'];
  if (time >= 27 && time < 31.85)
    return answeredAt != null
      ? ['Will Lyle', 'Two knocks when you get up there. We’ll be listening.']
      : ['Will Lyle', 'You got your end?'];
  return null;
}

// A short, damped metallic note synthesized through the parent game's audio bus.
export function knock(ctx, bus, delay = 0, pitch = 1) {
  if (!ctx || !bus || ctx.state !== 'running') return;
  const start = ctx.currentTime + delay;
  for (const [hz, volume, life] of [
    [194, 0.34, 0.14],
    [563, 0.21, 0.21],
    [1237, 0.115, 0.08],
    [2177, 0.06, 0.034],
  ]) {
    const wave = ctx.createOscillator(),
      gain = ctx.createGain();
    wave.frequency.value = hz * pitch;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + life);
    wave.connect(gain).connect(bus);
    wave.start(start);
    wave.stop(start + life + 0.01);
  }
}

export function knockTwice(ctx, bus, pitch = 1) {
  knock(ctx, bus, 0, pitch);
  knock(ctx, bus, GAP, pitch * 0.97);
}
