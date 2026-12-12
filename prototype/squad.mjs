// IDs and the order of the roster are stable across scenes. Strings never drive rules.
export const roster = [
  {
    id: 'rusk',
    name: 'Len Rusk',
    role: 'Corporal · You',
    initial: 3,
    partner: 'ames',
    bio: 'A streetcar conductor from Cleveland. He counts people twice and has a bad habit of saying he’ll be right back.',
    voice: '“I’ll take the heavy end. You call the steps.”',
  },
  {
    id: 'ives',
    name: 'Ben Ives',
    role: 'Joiner',
    initial: 2,
    partner: 'soto',
    bio: 'Never throws a piece of wood away. He made a crib for Soto’s daughter from the box their boots came in.',
    voice: '“That wheel’s still got a mile in it.”',
  },
  {
    id: 'soto',
    name: 'Nico Soto',
    role: 'Cart driver',
    initial: 3,
    partner: 'ives',
    bio: 'Worked a produce run before dawn for nine years. Goes very quiet when somebody else decides what a man is worth.',
    voice: '“I can take three. Don’t ask me to take four.”',
  },
  {
    id: 'reed',
    name: 'Cal Reed',
    role: 'Porter',
    initial: 3,
    partner: 'lyle',
    bio: 'A hotel porter with an enormous laugh. Counts out loud so nobody can tell when his own breath runs short.',
    voice: '“On three, Will. Same as the piano.”',
  },
  {
    id: 'lyle',
    name: 'Will Lyle',
    role: 'Bearer',
    initial: 2,
    partner: 'reed',
    bio: 'He and Reed once carried a piano up five flights. Waiting for bad news wears on him more than a long climb.',
    voice: '“Give me a corner to hold.”',
  },
  {
    id: 'pike',
    name: 'Gil Pike',
    role: 'Route finder',
    initial: 3,
    partner: 'fenn',
    bio: 'Delivered mail on foot through two spring floods. He remembers every back gate he’s ever used.',
    voice: '“There’s a dry strip along the pear trees.”',
  },
  {
    id: 'fenn',
    name: 'Mack Fenn',
    role: 'Company clerk',
    initial: 2,
    partner: 'pike',
    bio: 'Set type for a weekly paper. Once printed the wrong name below a wedding picture. Still checks every spelling.',
    voice: '“Read me the last one again. Slowly.”',
  },
  {
    id: 'ames',
    name: 'Kit Ames',
    role: 'Orderly',
    initial: 3,
    partner: 'rusk',
    bio: 'A night baker who asks strangers what they had for breakfast. Knows when Rusk is taking too much on.',
    voice: '“Tell me what you’ll have when you get home. I’ve got all day.”',
  },
];

export const people = Object.fromEntries(roster.map((p) => [p.id, p]));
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
