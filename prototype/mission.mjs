// Simulation only. Command IDs, integer minutes and stable person IDs form the save contract.
// No DOM, Three.js objects, frame times or random rolls are part of a decision.
import { adjust, newSquad } from './squad.mjs';

export const VERSION = 1;
export const TOTAL = 6;
export const MINUTES = 10;
export const KEY = 'omaha.highWater.v1';

export function start() {
  return {
    version: VERSION,
    history: [],
    phase: 'shore',
    at: 'start',
    minutes: MINUTES,
    squad: newSquad(),
    cart: false,
    shortcut: false,
    names: 0,
    safe: 0,
    load: null,
    trips: 0,
    playerTrips: 0,
    cartTrips: 0,
    reply: 'arrival',
  };
}

const orders = {
  stay: { place: 'cart', time: 1 },
  salvage: { place: 'cart', time: 1 },
  lane: { place: 'wall', time: 1 },
  list: { place: 'wall', time: 1 },
  reassure: { place: 'tree', time: 1 },
  count: { place: 'tree', time: 1 },
  copy: { place: 'desk', time: 1 },
  partners: { place: 'ward', team: ['ives', 'soto'], count: 2 },
  wheels: { place: 'ward', team: ['soto'], count: 3 },
  porters: { place: 'ward', team: ['reed', 'lyle'], count: 2 },
  carry: { place: 'ward', team: ['rusk', 'ames'], count: 2 },
  unload: { place: 'loft', time: 0 },
  leave: { place: 'loft', time: 0 },
};

// A disabled order carries a reason code so the player can learn how to recover.
function restriction(s, id) {
  const q = s.squad;
  switch (id) {
    case 'partners':
      if (q.ives.status === 'evacuated') return 'absent';
      if (q.ives.status === 'resting') return 'rested';
      break;
    case 'wheels':
      if (!s.cart) return 'lostCart';
      if (!q.soto.trust || !q.soto.morale) return 'soto';
      break;
    case 'porters':
      if (!q.lyle.morale || !q.lyle.bond) return 'lyle';
      if (q.reed.status === 'resting') return 'rested';
      break;
    case 'carry':
      if (!q.rusk.morale) return 'spent';
      break;
  }
  return '';
}

export function available(s) {
  if (s.phase === 'end') return [];
  if (s.phase === 'shore') return ['stay', 'salvage'];
  if (s.phase === 'wall') return ['lane', 'list'];
  if (s.load) return ['unload'];
  const ids = [];
  if (!s.squad.soto.trust) ids.push('reassure');
  if (!s.squad.lyle.morale && s.squad.reed.status === 'present') ids.push('count');
  if (s.names < TOTAL) ids.push('copy');
  if (s.safe < TOTAL) ids.push(s.cart ? 'wheels' : 'partners', 'porters', 'carry');
  ids.push('leave');
  return ids;
}

export function choices(s, place) {
  return available(s)
    .filter((id) => !place || orders[id].place === place)
    .map((id) => {
      const spec = orders[id];
      const time = spec.time ?? (s.shortcut ? 2 : 3) + (id === 'carry' && s.playerTrips ? 1 : 0);
      const count = Math.min(TOTAL - s.safe, spec.count || 0);
      const blocked = restriction(s, id) || (time > s.minutes ? 'late' : '');
      return { id, place: spec.place, time, count, blocked };
    });
}

export function act(prev, id) {
  const order = choices(prev).find((o) => o.id === id && !o.blocked);
  if (!order) throw new RangeError('Unavailable order ' + id);
  const s = {
    ...prev,
    history: [...prev.history, id],
    at: order.place,
    reply: id,
    squad: Object.fromEntries(Object.entries(prev.squad).map(([k, v]) => [k, { ...v }])),
  };
  s.minutes -= order.time;
  const change = (who, data) => adjust(s, who, { memory: id, ...data });
  switch (id) {
    case 'stay':
      s.phase = 'wall';
      change('ives', { morale: 1, trust: 1, bond: 1 });
      change('soto', { trust: 1, bond: 1 });
      break;
    case 'salvage':
      s.phase = 'wall';
      s.cart = true;
      change('ives', { status: 'evacuated', morale: -1 });
      change('soto', { morale: -3, trust: -1 });
      change('rusk', { morale: -1 });
      break;
    case 'lane':
    case 'list':
      s.phase = 'inland';
      s.at = 'gate';
      s.shortcut = id === 'lane';
      s.names = id === 'list' ? 3 : 0;
      change(id === 'lane' ? 'pike' : 'fenn', { morale: 1, trust: 1 });
      break;
    case 'reassure':
      change('soto', { morale: 2, trust: 1, bond: 1 });
      change('rusk', { morale: 1 });
      break;
    case 'count':
      change('lyle', { morale: 2, bond: 1, trust: 1 });
      change('reed', { bond: 1 });
      break;
    case 'copy':
      s.names = Math.min(TOTAL, s.names + 3);
      change('fenn', { trust: 1, bond: 1 });
      change('pike', { bond: 1 });
      break;
    case 'leave':
      s.phase = 'end';
      break;
    case 'unload': {
      const { lead, count } = s.load;
      s.safe += count;
      s.trips++;
      s.load = null;
      if (lead === 'carry') {
        s.playerTrips++;
        change('rusk', { morale: -1, bond: 1 });
        change('ames', { trust: 1, bond: 1 });
      } else if (lead === 'wheels') {
        s.cartTrips++;
        change('soto', { morale: -1, trust: 1 });
      } else {
        for (const who of orders[lead].team) change(who, { status: 'resting', trust: 1, bond: 1 });
      }
      if (s.trips === 1 && lead !== 'porters' && s.safe < TOTAL) {
        adjust(s, 'lyle', { morale: -2, bond: -1, memory: 'waiting' });
        adjust(s, 'reed', { morale: -1, bond: -1, memory: 'waiting' });
        s.reply = 'waiting';
      }
      break;
    }
    default:
      s.load = { lead: id, count: order.count, team: [...orders[id].team] };
      break;
  }
  // A paid trip can always be delivered, even when the tide reaches zero.
  if (!s.load && (!s.minutes || (s.names === TOTAL && s.safe === TOTAL))) s.phase = 'end';
  return s;
}

export function outcome(s) {
  if (s.phase !== 'end') return null;
  if (s.safe === TOTAL) return s.names === TOTAL ? 'accounted' : 'unknown';
  return s.safe ? 'divided' : 'cutoff';
}

export function encode(s) {
  return JSON.stringify({ version: VERSION, history: s.history });
}

export function restore(raw) {
  try {
    const data = JSON.parse(raw);
    if (
      data.version !== VERSION ||
      !Array.isArray(data.history) ||
      data.history.length > MINUTES * 2 + 1
    )
      return null;
    return data.history.reduce(act, start());
  } catch {
    return null;
  }
}
