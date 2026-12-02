// Chapter 4: Dawn Departure / Crossroads Finale.
// Provides the 2D SVG field-book fallback and branch-specific final dialogue
// for all 16 rally × companion × route × roll-entry combinations, plus optional
// Beach-to-Bluff continuity from `omaha.beachRun.v1`.

import { formatBeachRunSummary } from './beach-continuity.mjs';

const courtyardArt = `
<defs><linearGradient id="dsky" x2="0" y2="1"><stop stop-color="#7c8ea0"/><stop offset=".48" stop-color="#e3b67c"/><stop offset="1" stop-color="#f6dba2"/></linearGradient></defs>
<rect width="800" height="360" fill="url(#dsky)"/>
<circle cx="628" cy="112" r="46" fill="#fff0be" opacity=".9"/>
<path d="M0 210Q170 164 340 202T800 178V360H0Z" fill="#6f7b5b"/>
<path d="M0 264Q210 226 420 258T800 236V360H0Z" fill="#897b5c"/>
<path d="M350 360Q410 280 510 245T800 220" fill="none" stroke="#cfb687" stroke-width="44"/>
<path d="M40 265V185H225V265Z" fill="#b7a482" stroke="#53493d" stroke-width="4"/>
<path d="M225 225H325V265H225Z" fill="#a29273" stroke="#53493d" stroke-width="3"/>
<g transform="translate(472 222)"><rect x="0" y="18" width="94" height="34" rx="5" fill="#4f5944" stroke="#2d3326" stroke-width="3"/><rect x="18" y="4" width="44" height="18" fill="#5e6851" stroke="#2d3326" stroke-width="3"/><circle cx="22" cy="52" r="14" fill="#282b24"/><circle cx="74" cy="52" r="14" fill="#282b24"/><circle cx="94" cy="28" r="5" fill="#ffe6a0"/></g>
<g transform="translate(362 178)"><path d="M0 78V0M-26 12H24M-20 30H28" stroke="#534739" stroke-width="6"/></g>
<g fill="#353f34"><circle cx="170" cy="240" r="9"/><path d="M161 251H179L184 294H156Z"/><circle cx="290" cy="248" r="9"/><path d="M281 259H299L304 300H276Z"/><circle cx="398" cy="242" r="9"/><path d="M389 253H407L412 296H384Z"/></g>
<path d="M0 242Q190 212 390 238T800 222" fill="none" stroke="#f7e8c6" stroke-width="14" opacity=".42"/>`;

const dialogueArt = `
<defs><linearGradient id="dsky2" x2="0" y2="1"><stop stop-color="#8594a1"/><stop offset=".52" stop-color="#e5bd86"/><stop offset="1" stop-color="#f7dfb0"/></linearGradient></defs>
<rect width="800" height="360" fill="url(#dsky2)"/>
<circle cx="654" cy="96" r="40" fill="#fff2c6" opacity=".88"/>
<path d="M0 222Q180 176 370 214T800 186V360H0Z" fill="#6b7858"/>
<path d="M0 278Q220 248 440 276T800 254V360H0Z" fill="#9a8b69"/>
<rect x="88" y="196" width="200" height="92" fill="#b4a280" stroke="#50463a" stroke-width="4"/>
<rect x="530" y="236" width="110" height="58" fill="#6d5d43" stroke="#3f3629" stroke-width="4"/>
<g fill="#323b32"><circle cx="344" cy="222" r="14"/><path d="M328 238H360L368 308H320Z"/><circle cx="446" cy="224" r="14"/><path d="M430 240H462L470 308H422Z"/></g>
<path d="M0 256Q210 224 420 250T800 236" fill="none" stroke="#faf0d4" stroke-width="12" opacity=".38"/>`;

const completeArt = `
<defs><linearGradient id="dsky3" x2="0" y2="1"><stop stop-color="#7c91a4"/><stop offset=".45" stop-color="#e6be83"/><stop offset="1" stop-color="#f8e1b2"/></linearGradient></defs>
<rect width="800" height="360" fill="url(#dsky3)"/>
<circle cx="620" cy="100" r="48" fill="#fff3c8" opacity=".92"/>
<path d="M0 218Q180 170 360 208T800 184V360H0Z" fill="#6a7859"/>
<path d="M0 272Q220 238 430 268T800 248V360H0Z" fill="#8f7f5f"/>
<path d="M220 360Q360 282 510 248T800 218" fill="none" stroke="#d5be8f" stroke-width="50"/>
<g fill="#2e3830"><circle cx="255" cy="236" r="12"/><path d="M242 250H268L274 308H236Z"/><circle cx="335" cy="230" r="12"/><path d="M322 244H348L354 308H316Z"/><circle cx="415" cy="234" r="12"/><path d="M402 248H428L434 308H396Z"/><circle cx="495" cy="238" r="12"/><path d="M482 252H508L514 308H476Z"/></g>`;

export function getBranchDialogue(s, speaker) {
  const companion = s.companion === 'Bell' ? 'Bell' : 'Ellis';
  const together = s.route === 'together';
  const helped = Boolean(s.helped);
  const orchardFirst = s.rollEntry !== 'roll';
  const beach = s.beachRun || null;

  if (speaker === 'Ellis') {
    const lead =
      companion === 'Ellis'
        ? together
          ? 'Ellis leans against the sunlit limestone wall, folding the creased road map. “Taking the pine rise together cost us an hour, but I’d pick that muddy climb again over losing sight of you.”'
          : 'Ellis rests his rifle against the stone wall and smiles crookedly. “Splitting at the flooded bank still makes my knees ache, though seeing your wave across the valley was the best sight all morning.”'
        : 'Ellis adjusts his pack beside the stone wall. “Bell told me you two kept a steady pace out of Alder Hollow. Reaching the schoolhouse ahead of the rain gave me time to get that stove going.”';
    const tail = helped
      ? ' He nods toward the soldier stowing his dry blanket roll in the Jeep. “Good thing you carried his gear up from the bluff—he’s back on his feet now.”'
      : ' He glances toward the soldier lacing his boots by the Jeep. “We all made it past the wall in one piece. That’s enough for one morning.”';
    const beachNote = beach?.weaponLabel
      ? ` “Keep that ${beach.weaponLabel} dry—the hedgerows ahead won’t be any quieter.”`
      : '';
    return lead + tail + beachNote;
  }

  if (speaker === 'Bell') {
    const lead =
      companion === 'Bell'
        ? together
          ? 'Bell taps a wooden supply crate with the back of his hand. “That long inland switchback wasn’t pretty, partner, but nobody had to guess where the other one went.”'
          : 'Bell checks the straps on a ration box by the crates. “Crossing the creek on separate banks was a gamble. Next time we hit a washed-out bridge, we stick shoulder to shoulder.”'
        : 'Bell leans over the supply crates, chalk dust still on his sleeve. “Ellis beat me to the farmhouse, so I walked straight for the schoolhouse. Glad you brought him in without a scratch.”';
    const rollNote = orchardFirst
      ? ' “Heading straight into the orchard mist for Lane before even opening the slate—that’s how a squad stays whole.”'
      : ' “Marking the slate first kept our heads straight before we went looking for Lane in that fog.”';
    return lead + rollNote;
  }

  // Lane
  const lead = orchardFirst
    ? 'Lane stands by the crossroads signpost, squinting east into the lifting gold mist. “I heard your voice in the apple trees before I even saw the schoolhouse roof. You came straight for me.”'
    : 'Lane steadies a hand on the weathered signpost pointing toward Saint-Lô. “Bell and Ellis kept the stove hot while you checked the roster and came out to fetch me. I won’t forget that.”';
  const routeNote = together
    ? ` “${companion} said you two took the long ridge road together. Looks like the extra miles paid off.”`
    : ` “${companion} told me about that signal across the flooded creek. Clever work.”`;
  const helpNote =
    beach?.soldiersHelped > 0
      ? ` “And word from the draw says you pulled ${beach.soldiersHelped === 1 ? 'a man' : `${beach.soldiersHelped} men`} off the sand before you even climbed the bluff. Ready to move out whenever you give the word.”`
      : helped
        ? ' “Even the wounded man from the water tower is loaded up and smiling. Ready to move out whenever you give the word.”'
        : ' “All four of us are on the same road again. Ready to move out whenever you give the word.”';
  return lead + routeNote + helpNote;
}

export default function scene(s) {
  const node = typeof s?.node === 'string' ? s.node : 'start';
  const companion = s.companion === 'Bell' ? 'Bell' : 'Ellis';
  const other = companion === 'Bell' ? 'Ellis' : 'Bell';
  const spoke = s.dawnSpoke || {};
  const beachSummary = formatBeachRunSummary(s.beachRun);

  function talkActions(currentSpeaker = null) {
    const list = [];
    if (currentSpeaker !== 'Ellis') {
      list.push({
        label: spoke.Ellis
          ? 'Speak again with Ellis by the stone wall'
          : 'Speak with Ellis by the stone wall',
        to: 'ellis',
        set: { dawnSpoke: { ...spoke, Ellis: true } },
      });
    }
    if (currentSpeaker !== 'Bell') {
      list.push({
        label: spoke.Bell
          ? 'Speak again with Bell by the supply crates'
          : 'Speak with Bell by the supply crates',
        to: 'bell',
        set: { dawnSpoke: { ...spoke, Bell: true } },
      });
    }
    if (currentSpeaker !== 'Lane') {
      list.push({
        label: spoke.Lane
          ? 'Speak again with Lane at the signpost'
          : 'Speak with Lane at the signpost',
        to: 'lane',
        set: { dawnSpoke: { ...spoke, Lane: true } },
      });
    }
    list.push({
      label: 'Move Out · Complete Dispatch',
      to: 'complete',
    });
    return list;
  }

  if (node === 'ellis') {
    return {
      title: 'Dawn Departure',
      place: 'The stone wall · Ellis',
      objective: 'Speak with the squad or move out from the crossroads.',
      body: getBranchDialogue(s, 'Ellis'),
      art: dialogueArt,
      actions: talkActions('Ellis'),
    };
  }

  if (node === 'bell') {
    return {
      title: 'Dawn Departure',
      place: 'The supply crates · Bell',
      objective: 'Speak with the squad or move out from the crossroads.',
      body: getBranchDialogue(s, 'Bell'),
      art: dialogueArt,
      actions: talkActions('Bell'),
    };
  }

  if (node === 'lane') {
    return {
      title: 'Dawn Departure',
      place: 'The crossroads signpost · Lane',
      objective: 'Speak with the squad or move out from the crossroads.',
      body: getBranchDialogue(s, 'Lane'),
      art: dialogueArt,
      actions: talkActions('Lane'),
    };
  }

  if (node === 'complete') {
    const beachLine = beachSummary
      ? ` Beach landing log: ${beachSummary}.`
      : '';
    return {
      title: 'The Morning Roll',
      place: 'All present.',
      objective: 'The morning roll is complete and the Frontline Dispatch is ready.',
      body: `Ellis. Bell. Lane. Three names in chalk, three voices at the dawn crossroads. ${companion} folds the roll beside ${other} and slips it into your hand as the Jeep rolls toward the Saint-Lô lane. This time, nobody has to guess who made it.${beachLine}`,
      art: completeArt,
      actions: [
        { label: 'Step back into the dawn courtyard', to: 'start' },
      ],
    };
  }

  // Default: 'start' — the playable 3D dawn crossroads courtyard.
  return {
    title: 'Dawn Departure',
    place: 'The dawn crossroads',
    objective: 'Speak with Ellis, Bell, and Lane in the courtyard, or move out to complete the dispatch.',
    body: `Golden light breaks over the Normandy hedgerows as the morning mist lifts off the stone courtyard. A mud-spattered Jeep idles beside the supply crates and crossroads signpost. Ellis, Bell, and Lane are all here—accounted for and ready to move inland.${beachSummary ? ` Your beach log (${beachSummary}) is tucked inside the field book.` : ''}`,
    art: courtyardArt,
    actions: talkActions(null),
  };
}
