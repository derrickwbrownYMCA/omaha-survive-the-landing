// Beach-to-Bluff continuity reader & formatters for `omaha.beachRun.v1`.
// Handles missing, partial, or malformed storage gracefully so direct visitors
// to `/campaign/` always have a seamless experience.

import { missingFromCrossing } from '../squad-cast.mjs';

export const BEACH_RUN_KEY = 'omaha.beachRun.v1';

const WEAPON_LABELS = {
  garand: 'M1 Garand',
  'm1 garand': 'M1 Garand',
  carbine: 'M1 Carbine',
  'm1 carbine': 'M1 Carbine',
  bar: 'BAR',
  thompson: 'Thompson',
};

export function formatWeaponLabel(weapon) {
  if (typeof weapon !== 'string') return null;
  const trimmed = weapon.trim();
  if (!trimmed) return null;
  const mapped = WEAPON_LABELS[trimmed.toLowerCase()];
  if (mapped) return mapped;
  return trimmed.slice(0, 40);
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
}

export function parseBeachRun(raw) {
  if (raw == null) return null;
  let obj = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return null;
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;

  const weaponRaw =
    typeof obj.weapon === 'string' && obj.weapon.trim()
      ? obj.weapon.trim().slice(0, 40)
      : null;
  const weaponLabel = formatWeaponLabel(weaponRaw);
  // The landing writes the short v1 names. Older field books used long names.
  const outcome = typeof obj.survived === 'boolean'
    ? (obj.survived ? 'cleared' : 'fallen')
    : typeof obj.outcome === 'string' && obj.outcome.trim()
      ? obj.outcome.trim().slice(0, 40)
      : null;
  const seconds = obj.timeSec ?? obj.survivalSeconds;
  const helped = obj.helped ?? obj.soldiersHelped;
  const survivalSeconds = Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : null;
  const soldiersHelped = Number.isFinite(helped) && helped >= 0 ? Math.floor(helped) : null;
  const tookHeavyFire =
    typeof obj.tookHeavyFire === 'boolean' ? obj.tookHeavyFire : null;
  const stamp = obj.timestamp ?? obj.completedAt;
  const completedAt = typeof stamp === 'string' || Number.isFinite(stamp) ? stamp : null;

  if (
    weaponLabel === null &&
    outcome === null &&
    survivalSeconds === null &&
    soldiersHelped === null &&
    tookHeavyFire === null
  ) {
    return null;
  }

  const missing = outcome === 'cleared' ? missingFromCrossing(obj.missing) : [];
  return {
    weapon: weaponRaw ? weaponRaw.toLowerCase() : null,
    weaponLabel,
    outcome,
    survivalSeconds,
    soldiersHelped,
    tookHeavyFire,
    completedAt,
    ...(missing.length ? { missing } : {}),
    ...(obj.returnedKnock === true && outcome === 'cleared' && !missing.includes('rusk')
      ? { returnedKnock: true } : {}),
  };
}

export function loadBeachRun() {
  try {
    if (typeof localStorage === 'undefined') return null;
    return parseBeachRun(localStorage.getItem(BEACH_RUN_KEY));
  } catch {
    return null;
  }
}

export function formatBeachRunDialogue(beachRun, companion = 'Ellis') {
  if (!beachRun) return '';
  const name = companion === 'Bell' ? 'Bell' : 'Ellis';
  const parts = [];

  if (beachRun.weaponLabel) {
    if (name === 'Ellis') {
      parts.push(
        `Ellis glances at the ${beachRun.weaponLabel} slung across your shoulder—still dusted with Channel salt.`,
      );
    } else {
      parts.push(
        `Bell eyes the ${beachRun.weaponLabel} at your hip, still damp from the tide.`,
      );
    }
  }

  if (beachRun.soldiersHelped !== null) {
    if (beachRun.soldiersHelped >= 2) {
      parts.push(
        `“Word came up the draw that you pulled ${beachRun.soldiersHelped} men off the sand${beachRun.tookHeavyFire ? ' under heavy fire' : ''}. Glad you’re the one walking with me.”`,
      );
    } else if (beachRun.soldiersHelped === 1) {
      parts.push(
        `“Heard you stopped to pull a wounded man off the sand${beachRun.tookHeavyFire ? ' while the seawall was hot' : ''}. That counts for something up here.”`,
      );
    } else {
      parts.push(
        `“You pushed straight off the sand and through the wire${beachRun.tookHeavyFire ? ' through the worst of the fire' : ''}. Good to see you standing.”`,
      );
    }
  } else if (beachRun.tookHeavyFire) {
    parts.push(
      `“Look like you caught the worst of the seawall fire coming up. Catch your breath—we’ve still got ground to cover.”`,
    );
  }

  return parts.join(' ');
}

export function formatBeachRunSummary(beachRun) {
  if (!beachRun) return null;
  const items = [];
  if (beachRun.weaponLabel) items.push(beachRun.weaponLabel);
  if (beachRun.soldiersHelped !== null) {
    items.push(
      beachRun.soldiersHelped === 0
        ? 'Pushed straight off the sand'
        : beachRun.soldiersHelped === 1
          ? '1 soldier pulled off the sand'
          : `${beachRun.soldiersHelped} soldiers pulled off the sand`,
    );
  }
  const dur = formatDuration(beachRun.survivalSeconds);
  if (dur) items.push(beachRun.outcome === 'fallen' ? `Fell after ${dur}` : `Crossed in ${dur}`);
  if (beachRun.tookHeavyFire) items.push('Endured heavy seawall fire');
  if (!items.length && beachRun.outcome) items.push(`Landing: ${beachRun.outcome}`);
  return items.length ? items.join(' · ') : null;
}
