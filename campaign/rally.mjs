const sky =
  '<rect width="800" height="360" fill="#adbdb9"/><circle cx="610" cy="94" r="42" fill="#e2d4a8"/><path d="M0 162Q170 139 350 161T800 145V360H0" fill="#607d80"/><path d="M0 198Q180 147 430 196T800 175V360H0" fill="#c1b998"/>';
const bluff =
  '<path d="M0 345Q130 231 320 240T800 171V360H0" fill="#65705a"/><path d="M0 360Q180 275 320 284T800 228V360" fill="#414e40"/>';
const tower =
  '<g stroke="#4b4e43" fill="none" stroke-width="6"><path d="M514 235V138H549V226M514 143L548 210M548 143L514 214"/></g><path d="M503 100L531 83L560 100V143Q531 153 503 143Z" fill="#7d5544"/><path d="M499 100L531 80L564 100Z" fill="#4a4e46"/><path d="M551 148Q573 140 585 151L581 164Q562 155 551 163" fill="#efe5bf"/>';
const men =
  '<g fill="#303c35">' +
  [0, 20, 43]
    .map(
      (x, i) =>
        `<g transform="translate(${450 + x} ${217 + (i % 2) * 3})"><circle cy="-12" r="4"/><path d="M-4 -8H4L6 8H3L2 18H0L-1 6L-3 18H-5Z"/></g>`,
    )
    .join('') +
  '</g>';
const carrier =
  '<g transform="translate(330 275)"><circle cy="-17" r="7" fill="#baa48a"/><path d="M-8-11Q0-15 7-9L12 11 5 12 3 28H-2L-3 10-10 26-15 25-8 4Z" fill="#47533e"/><rect x="5" y="-9" width="22" height="12" rx="5" fill="#9c8561" stroke="#483d32" stroke-width="2"/></g>';
const shore =
  '<g fill="#464f4b">' +
  [25, 85, 217, 303, 346].map((x, i) => `<path d="M${x} ${182 + (i % 3) * 5}h23l-6 4h-14Z"/>`).join('') +
  '</g><path d="M0 300Q148 212 322 228T800 192V360H0" fill="#67735b"/>';
export default function rally(s) {
  const answered = s.beachRun?.returnedKnock === true;
  const porter = s.beachRun?.missing?.includes('reed') ? 'A man' : 'Cal Reed';
  const helped = s.beachRun?.soldiersHelped || 0;
  const picture = sky + bluff + tower + men;
  const atTower = { title: 'Above the wall', art: picture };
  if (s.node === 'start')
    return {
      ...atTower,
      place: 'The white pennant',
      art: picture + carrier,
      objective: 'Reach the white pennant at the water tower.',
      body:
        (answered
          ? 'The cloth Ames pointed out on the boat is a torn shirt. Every few seconds its sleeve taps the tank.'
          : 'A strip of white shirt flies from the rust-red tank. The roar from the beach has faded to a low hum.') +
        ' ' + porter + ' is trying to shoulder his blanket roll with one good hand. The roll call has already started.',
      actions: [
        { label: 'Carry his blanket to the pennant', to: 'tower', set: { helped: true }, cue: 'blanket' },
        { label: 'Walk straight to the rally', to: 'tower', set: { helped: false } },
      ],
    };
  if (s.node === 'look')
    return {
      ...atTower,
      place: 'The downhill view',
      art: sky + shore,
      objective: 'Return to the squad with the beach in sight.',
      body:
        'The seawall is a pencil line. Beyond it, the boats are small dark dashes. ' +
        (helped === 1
          ? 'You remember the weight of the man you helped on the sand.'
          : helped > 1
            ? 'There are ' + helped + ' men down there you helped back onto their feet.'
            : 'From up here you can trace the whole crossing with one finger.') +
        (answered && !s.foundWebb
          ? ' Two knocks come up from below the lip of the bank.'
          : ' A gull drifts past at eye level.'),
      actions: [{ label: 'Rejoin the circle', to: 'tower' }],
    };
  if (s.node === 'knock' && answered)
    return {
      ...atTower,
      place: 'An answer from the bank',
      art: sky + shore + carrier,
      objective: 'Bring the last man up the track.',
      body: 'You strike the iron twice. Two faint taps come back. A white square rises above the bank. “Noah Webb,” the man calls. “I was in the next boat. Heard you fellows doing that all the way in.”',
      actions: [{ label: 'Walk Webb to the circle', to: 'tower', set: { foundWebb: true } }],
    };
  const waiting = answered && !s.foundWebb;
  return {
    ...atTower,
    place: 'Under the water tower',
    objective: waiting
      ? 'Try two knocks on the tank or head inland.'
      : 'Take the roll inland and find the missing three.',
    body:
      (s.helped
        ? (porter === 'Cal Reed' ? 'Reed' : 'The soldier') + ' spreads his blanket under the damp paper. The pencil finally takes. '
        : 'Someone smooths the morning roll against a tank leg. ') +
      (s.foundWebb ? 'Webb puts his name on the back. “Just so the next man knows I made it.” ' : '') +
      'Three names go unanswered: Ellis, Bell, Lane. A muddy handprint on a village sign points inland.' +
      (waiting ? ' In the quiet between names you hear a familiar rhythm from the bank.' : ''),
    actions: [
      { label: 'Look back downhill', to: 'look' },
      { label: 'Follow the sign into the village', to: '@next' },
      ...(waiting ? [{ label: 'Tap twice on the tank', to: 'knock', cue: 'knock' }] : []),
    ],
  };
}
