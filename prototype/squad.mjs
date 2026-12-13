import { roster } from '../squad-cast.mjs';
export { roster, people } from '../squad-cast.mjs';

export const morale = ['Shaken', 'Uneasy', 'Steady', 'Resolute'];
export function newSquad() {
  return Object.fromEntries(
    roster.map((p) => [
      p.id,
      {
        morale: p.initial,
        status: 'present',
        trust: 1,
        bond: 1,
        memory: '',
      },
    ]),
  );
}

export function confidence(m) {
  if (m.status === 'evacuated') return 'Evacuated';
  if (m.status === 'resting') return 'Resting';
  return morale[m.morale];
}

export function adjust(s, id, change) {
  const member = s.squad[id];
  for (const field of ['morale', 'trust', 'bond']) {
    member[field] = Math.min(3, Math.max(0, member[field] + (change[field] ?? 0)));
  }
  if (change.status) member.status = change.status;
  if (change.memory) member.memory = change.memory;
}
