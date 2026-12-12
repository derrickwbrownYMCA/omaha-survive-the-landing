// Presentation strings are separate from the portable rules and the saved command IDs.
// The blankets go up the hill in number order, independently of the pages Fenn saves.
const laundry = [
  [19, 'Otis Lowe'],
  [22, 'Hugh March'],
  [27, 'Arthur Pell'],
  [31, 'Leo Busch'],
  [36, 'Emil Price'],
  [40, 'Paul Víctor'],
];
export function register(s) {
  return laundry.map(([number, name], i) => ({
    number,
    name: i < s.names ? name : 'Name missing',
    location: i < s.safe ? 'Loft' : 'Washhouse',
  }));
}

export const sites = {
  cart: {
    x: -5,
    z: 1,
    title: 'Overturned cart',
    speaker: 'Nico Soto',
    line: '“Ben can walk if one of us stays with him. Those two from the shore party will take him, but they’re going back to the boats.”',
    detail: 'A wheel is caught in the wash. You have time to save the cart or keep Ives with the squad.',
  },
  wall: {
    x: 5,
    z: -4,
    title: 'Seawall steps',
    speaker: 'Odile Coste · Laundry owner',
    line: '“Six men in my washhouse. I wrote their names in the laundry book. See that blue mark on the door? That’s where the sea gets to.”',
    detail:
      'Send one man ahead. The orchard path saves a minute on every trip. Each page of the register holds three names.',
  },
  ward: {
    x: -6,
    z: 1,
    title: 'Washhouse',
    speaker: 'Kit Ames',
    line: '“We’ll take them up to the cider loft. You lead us there. We’ll match your pace.”',
    detail:
      'Pick a team, then walk the group to the loft. The tide cost covers the whole trip. Each pair can lead once. Rusk can go again at a slower pace.',
  },
  desk: {
    x: -5,
    z: -5,
    title: 'Laundry book',
    speaker: 'Mack Fenn',
    line: '“They put a brass check on each blanket. There’s a name for every number in this book. Give me a minute a page.”',
    detail:
      'Copy names before the salt water reaches the ink. The records travel separately from the men.',
  },
  tree: {
    x: 6,
    z: 5,
    title: 'Pear tree',
    speaker: 'Cal Reed',
    line: '“Give him a minute with somebody he knows. I can spare that much.”',
    detail: 'A shaken man needs a person he can trust before he can help.',
  },
  loft: {
    x: 6,
    z: -5,
    title: 'Cider loft',
    speaker: 'Odile Coste',
    line: '“There’s clean straw in the loft. Come up on the dry side and tell me how many.”',
    detail: 'The loft stays above the water. Closing the lane ends this run.',
  },
};

export const orderText = {
  stay: [
    'Stay with Ives',
    'Keep all eight together. The sea takes the cart. Ives and Soto can lead one trip together.',
  ],
  salvage: [
    'Keep the cart',
    'Ives leaves with the shore party. Soto will need a conversation before he can move three at a time.',
  ],
  lane: [
    'Send Pike to find a path',
    'Each trip takes two minutes. Both pages of names stay in the washhouse.',
  ],
  list: [
    'Send Fenn to copy names',
    'Save three names and a fading note to a family. The long way takes three minutes per trip.',
  ],
  reassure: [
    'Sit with Soto',
    'You spotted Ben’s launch at the steps. Tell Soto where it went so he can lead two trips with the cart.',
  ],
  count: ['Have Reed count with Lyle', 'Reunite the pair for one trip.'],
  copy: ['Copy the next page', 'Keep three more names with their laundry numbers.'],
  wheels: ['Soto and the cart', 'Move up to three. Each trip costs Soto one point of morale.'],
  partners: ['Ives and Soto', 'They take two, then stay at the loft to rest.'],
  porters: [
    'Reed and Lyle',
    'Give Lyle a job on the first trip. If he waits, Reed will need to steady him at the pear tree.',
  ],
  carry: ['Take a turn with Ames', 'Costs you one morale. Your next trip takes an extra minute.'],
  unload: ['Bring them inside', 'Settle this group above the tide.'],
  leave: [
    'Close the lane',
    'End the mission here. Anyone still below must wait upstairs at the washhouse.',
  ],
};

export const why = {
  soto: 'Soto is shaken. Speak to him under the pear tree.',
  lyle: 'Lyle has frozen. Bring Reed to the pear tree.',
  rested: 'This pair is resting at the loft.',
  spent: 'You have no strength left for another trip.',
  late: 'The water will reach the lane first.',
  absent: 'Ives has been evacuated.',
  lostCart: 'The cart was washed away.',
};

export const replies = {
  arrival: ['Ben Ives', '“Nico? I’ve got my foot out. I can’t feel it yet.”'],
  stay: ['Nico Soto', '“There goes the wheel. Come on, Ben. Other arm round me.”'],
  salvage: ['Nico Soto', '“Which boat, Len? You didn’t even ask which boat.”'],
  lane: [
    'Gil Pike',
    '“Pear trees to the loft. Half the yard’s under water and that path’s dry as dust.”',
  ],
  list: [
    'Mack Fenn',
    '“Three names in my pocket. There’s a note in the margin. Pell wants it sent home.”',
  ],
  reassure: [
    'Nico Soto',
    '“That striped launch? I know the fellow on it. All right. Give me the handles.”',
  ],
  count: ['Will Lyle', '“Five flights, Cal. You said the piano was going on the ground floor.”'],
  waiting: ['Cal Reed', '“Will’s gone quiet by the pear tree. I should’ve put him on the first trip.”'],
  copy: ['Mack Fenn', '“Twenty-seven. Arthur Pell. Look at that. We’ve got his name.”'],
  lastPage: ['Mack Fenn', '“Paul Víctor. Odile put the accent in for him. See? Right over the i.”'],
  wheels: ['Nico Soto', '“Easy over the stones. I’ve got them.”'],
  partners: ['Ben Ives', '“You said a mile, Nico. You didn’t say uphill.”'],
  porters: ['Will Lyle', '“Same as the piano. You count it, Cal.”'],
  carry: ['Kit Ames', '“Look at me, Len. You’re trying to take both ends.”'],
  unload: ['Odile Coste', '“Set them by the window. They’ve had enough of the dark.”'],
  leave: ['Odile Coste', '“I have the latch.”'],
};

export const memory = {
  stay: 'Rusk stayed with Ives in the surf.',
  salvage: 'Ives went back to the boats. The cart stayed with Rusk.',
  lane: 'Found a shorter path to the loft.',
  list: 'Saved three names and Arthur Pell’s note before the ink ran.',
  reassure: 'Rusk took time to tell Soto which launch carried Ives.',
  count: 'Reed got Lyle counting again.',
  waiting: 'The first group left without Lyle. He stopped answering Reed.',
  copy: 'Saved names from the laundry book.',
  unload: 'Helped a group reach the cider loft.',
};

export function briefing(s) {
  if (s.phase === 'shore') return ['Omaha Beach', 'Reach the overturned cart'];
  if (s.phase === 'wall') return ['Omaha Beach', 'Meet Odile at the seawall'];
  if (s.load) return ['Les Prés Creux', 'Lead the group to the cider loft'];
  if (s.safe === 6) return ['Les Prés Creux', 'Save the remaining names or close the lane'];
  return ['Les Prés Creux', 'Move six men above the tide'];
}

export function epilogue(s) {
  const lines = [];
  if (s.safe === 6) lines.push('All six blankets hang over the loft rail in the sun.');
  else if (s.safe === 0)
    lines.push('The loft is empty. Odile goes back to wait with the six men on the washhouse stairs.');
  else
    lines.push(
      'Odile sets a lamp in the loft window. Across the cut, someone lights another for the ' +
        (6 - s.safe === 1 ? 'man' : 6 - s.safe + ' men') +
        ' still waiting upstairs.',
    );
  if (s.names === 6)
    lines.push('Fenn reads the list twice. The second time he leaves the brass numbers out.');
  else
    lines.push(
      'For ' + (6 - s.names) + ' of them, the shore party gets a laundry number where a name should be.',
    );
  if (!s.shortcut)
    lines.push(
      'Inside Fenn’s cap is Arthur Pell’s note. “May, it was light here before you went to bed. We saw the same moon.”',
    );
  if (!s.cart)
    lines.push('Ives sits down beside Soto. They watch a loose cartwheel turn in the current.');
  else if (s.history.includes('reassure'))
    lines.push('Soto asks Fenn for a scrap of paper. He writes the name of Ben’s launch on it.');
  else lines.push('Soto leaves the cart outside. He’s still looking for the launch that took Ben.');
  if (s.history.includes('count')) lines.push('On the way down, Lyle starts counting for Reed.');
  else if (!s.squad.lyle.morale)
    lines.push('Reed stays under the pear tree with Lyle until the water stops rising.');
  return lines;
}
