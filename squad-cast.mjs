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

// The player occupies the camera. The first two seats are the blanket and net.
// Faces 8–11 belong to the shore party, never to a missing member of the eight.
export const seats = ['reed', 'lyle', 'ames', 'fenn', 'pike', 'ives', null, 'soto'];
export const cast = {
  rusk: { face: 0, scale: 1.00, habit: 'Counts twice' },
  reed: { face: 1, scale: 0.98, habit: 'Carries the blanket' },
  lyle: { face: 2, scale: 1.04, habit: 'Always asks for a corner' },
  ames: { face: 3, scale: 0.96, habit: 'Asks about breakfast' },
  soto: { face: 4, scale: 1.01, habit: 'Watches the wheels' },
  ives: { face: 5, scale: 0.97, habit: 'Keeps every scrap of wood' },
  pike: { face: 6, scale: 1.03, habit: 'Counts the gates' },
  fenn: { face: 7, scale: 1.00, habit: 'Checks the spelling twice' },
  ellis: { face: 8, scale: 0.98 },
  bell: { face: 9, scale: 1.04 },
  lane: { face: 10, scale: 0.96 },
  webb: { face: 11, scale: 1.01 },
  porter: { face: 12, scale: 0.98 },
  replacement: { face: 13, scale: 1.00 },
};

// A crossing remembers only what the player can know. Never infer a death
// from a missed rendezvous. Older checkpoints have no missing list.
export function missingFromCrossing(ids) {
  return Array.isArray(ids) ? roster.filter(p => ids.includes(p.id)).map(p => p.id) : [];
}

export function rollAtShore(soldiers, replacement) {
  const present = new Set(soldiers.filter(s => s.squadId && s.alive && !s.down &&
    (!s.wounded || s.aided)).map(s => s.squadId));
  if (!replacement) present.add('rusk');
  return roster.filter(p => !present.has(p.id)).map(p => p.id);
}

export function inlandIdentity(id, crossing) {
  if (!crossing?.missing?.includes(id)) return id;
  if (id === 'rusk') return 'replacement';
  // A separate bearer can still ask for help when Reed is unaccounted for.
  return id === 'reed' ? 'porter' : null;
}

export function recollection(id, state) {
  if (!state) return people[id].bio;
  const crossing = state.beachRun;
  if (crossing?.missing?.includes(id)) return 'Last seen on the crossing. No answer at the pennant.';
  const reply = crossing?.returnedKnock === true;
  if (id === 'rusk' && reply) return 'You answered the two knocks on the rail.';
  if (id === 'ames' && state.foundWebb) return 'He took Webb’s elbow for the last few yards to the tank.';
  if (id === 'reed' && state.helped) return 'You took the heavy end when his hand wouldn’t close. He kept count all the way up.';
  if (id === 'lyle' && reply) return state.foundWebb
    ? 'The signal he taught you brought a man from the next boat up the bank.'
    : 'He heard your answer over the engine. He’s still listening for the next one.';
  if (id === 'fenn' && state.foundWebb) return 'He made room for Noah Webb on the back of the roll.';
  if (state.chapter > 0 || state.node !== 'start') {
    if (id === 'reed') return 'The blanket was still on his shoulder when you walked on.';
    if (id === 'pike') return 'He found the village road past the tank. He’s watching for a dry way through.';
    if (id === 'soto' && !crossing?.missing?.includes('ives')) return 'He walked the bank at Ben’s pace, a hand on the back of his coat.';
    const partner = people[id].partner;
    if (crossing?.missing?.includes(partner)) return 'He keeps looking downhill for ' + people[partner].name + '.';
  }
  return people[id].bio;
}
