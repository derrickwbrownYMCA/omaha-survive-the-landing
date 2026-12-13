import { people } from '../squad-cast.mjs';

// The greeting is heard on approach. Waiting to check in gets a more personal
// answer. Nobody speaks for a partner who has yet to reach the bluff.
const lines = {
  ames: ['“Breakfast tomorrow. What’ll it be?”', '“I was up at three to put the bread in. Now I can’t sleep past it.”'],
  fenn: ['“One L in Bell or two? I want it right.”', '“Two. Right. Somebody will be looking for that name.”'],
  pike: ['“See that little gate? That’s our road.”', '“Postmen always go round the back. The dogs know you there.”'],
  ives: ['“Save that pencil stub for me.”', '“My boy’s just learning his letters. I keep meaning to write mine bigger.”'],
  soto: ['“Sun’s up. I keep reaching for the reins.”', '“Ben made my little girl a crib. Took it apart twice to stop a squeak.”'],
  lyle: ['“Give me a corner to hold.”', '“Five flights with that piano. At the top, the lady asked us to move it back.”'],
  reed: ['“There. The paper’s dry now.”', '“I was afraid you’d ask about the hand. You just took the other end.”'],
  porter: ['“That’ll keep the paper dry.”', '“Thanks for the lift. Nobody’s going to lose a name to the mud.”'],
  webb: ['“Noah Webb. They’ve got me down now.”', '“I’d stopped calling. But two taps? I could manage that.”'],
};

export function bluffLine(id, state, checked = false) {
  if (!lines[id] || state.beachRun?.missing?.includes(id)) return '';
  const missing = state.beachRun?.missing ?? [];
  const partner = people[id]?.partner;
  let words = lines[id][Number(checked)];
  if (partner && missing.includes(partner)) {
    words = checked
      ? '“If you see ' + people[partner].name + ', tell him I waited up here.”'
      : '“One more minute. He might still come up.”';
  } else if (id === 'lyle' && state.beachRun?.returnedKnock) {
    words = state.foundWebb
      ? (checked ? '“I thought the last two taps were an echo. Then I heard his name.”' : '“That’s one more we can count.”')
      : (checked ? '“Try the tank. He’ll hear it from the bank.”' : '“There. Hear him? Two, just like ours.”');
  } else if (id === 'fenn' && state.foundWebb) {
    words = checked ? '“Webb’s on the back. I’ll copy him in proper when we stop.”' : '“Webb. Two Bs.”';
  }
  const name = people[id]?.name ?? (id === 'webb' ? 'Noah Webb' : 'Blanket carrier');
  return name + '  ·  ' + words;
}
