// The bow faces -Z. Both ways into the game end at the same ramp, with
// the waterline and all beach objectives staying in world coordinates.
export const landing = Object.freeze({
  boatZ: 59,            // hull centre at rest
  bowToBoots: 11,       // just clear of the lowered gate
  stopAt: 11.5,
  lowerAt: 12,
  leaveAt: 15,
  sandZ: 34,
});

export const exitZ = landing.boatZ - landing.bowToBoots;

function smooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

export function runInZ(time) {
  // Keep the cinematic handoff at z=180 and match its incoming speed.
  // Cover the extra distance mid-approach, then coast to a stop.
  const u = Math.max(0, Math.min(1, time / landing.stopAt));
  return 180 + (landing.boatZ - 180) * smooth(u) - 9.7 * landing.stopAt * u * (1 - u) ** 2;
}

export function rampPitch(time) {
  // Negative X rotation lowers the gate away from the men. The top
  // edge is 1.95 m above its hinge and comes to rest in the wash.
  if (time <= landing.lowerAt) return 0;
  return -2.36 * smooth((time - landing.lowerAt) / 2.2);
}

// Preserve the order of the four files on deck. The front ranks move
// farther out to the sides, leaving room to walk between the two pairs.
export function landingSlot(deckX, deckZ) {
  const lead = 6 - deckZ * .82;
  return {
    x: deckX * (1.2 + lead * .105),
    z: exitZ - lead,
    heading: deckX * .085,
  };
}
