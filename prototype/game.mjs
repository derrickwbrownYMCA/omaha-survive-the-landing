import { start, act, choices, restore, encode, KEY, outcome, TOTAL } from './mission.mjs';
import { people, roster, confidence } from './squad.mjs';
import { sites, orderText, replies, memory, why, briefing, epilogue, register } from './story.mjs';
import { chart } from './map.mjs';

const $ = (id) => document.getElementById(id);
const panel = $('panel'),
  view = $('view');
const held = new Set();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let state = start(),
  playing = false,
  mapOnly = false,
  scene,
  goal,
  places,
  selected,
  suggested,
  dialogKind;
let warning = '',
  subtitleUntil = 0;
const pos = { x: 0, z: 6 };
const icons = '<svg><use href="#arrow"/></svg>';
const close = '<button class="close" aria-label="Close" data-op="close">×</button>';
const btn = (op, label, primary = false) =>
  '<button class="' +
  (primary ? 'primary' : 'secondary') +
  '" data-op="' +
  op +
  '">' +
  label +
  (primary ? icons : '') +
  '</button>';
const dist = (p) => Math.hypot(p.x - pos.x, p.z - pos.z);
const distance = (id) => dist(sites[id]);
const land = () => state.history.includes('lane') || state.history.includes('list');

function notice() {
  $('notice').textContent = [warning, mapOnly ? 'Field map' : ''].filter(Boolean).join(' / ');
}
function read() {
  try {
    return restore(localStorage.getItem(KEY));
  } catch {
    warning = 'Session only · storage unavailable';
    notice();
    return null;
  }
}
function save() {
  try {
    localStorage.setItem(KEY, encode(state));
  } catch {
    warning = 'Session only · save unavailable';
    notice();
  }
}
let saved = read();
function title() {
  playing = false;
  document.body.classList.add('cover');
  $('title').hidden = $('caption').hidden = false;
  $('play').hidden = true;
  $('begin').firstElementChild.textContent = saved
    ? outcome(saved)
      ? 'View report'
      : 'Resume mission'
    : 'Begin mission';
  $('resume').textContent = saved
    ? outcome(saved)
      ? 'Mission complete'
      : briefing(saved)[0] + ' / ' + saved.minutes + ' min left'
    : '';
  $('headcount').textContent = saved?.cart ? '7' : '8';
  scene?.set(start(), false, true);
}
function begin(reset = false) {
  state = reset ? start() : saved || start();
  saved = state;
  playing = true;
  stop();
  Object.assign(
    pos,
    sites[state.at]
      ? { x: sites[state.at].x, z: sites[state.at].z }
      : state.at === 'gate'
        ? { x: 0, z: 5 }
        : { x: 0, z: 6 },
  );
  document.body.classList.remove('cover');
  $('play').hidden = false;
  $('title').hidden = $('caption').hidden = true;
  save();
  update(true);
}
function stop() {
  goal = null;
  held.clear();
}
function tell() {
  const [who, line] =
    replies[state.reply === 'copy' && state.names === TOTAL ? 'lastPage' : state.reply];
  $('subtitles').innerHTML = '<b>' + who + '</b>' + line;
  subtitleUntil = performance.now() + 5700;
}
function update(snap = false) {
  const [place, goalLine] = briefing(state);
  $('place').textContent = place;
  $('goal').textContent = goalLine;
  $('headcount').textContent = state.cart ? '7' : '8';
  $('minutes').textContent = state.minutes + ' min';
  $('stats').classList.toggle('urgent', state.minutes < 3);
  $('counts').textContent = land() ? state.safe + '/6 safe · ' + state.names + '/6 names' : '';
  scene.set(state, land(), false, snap);
  const orders = choices(state);
  places = [...new Set(orders.map((o) => o.place))];
  const possible = orders.filter((o) => !o.blocked);
  suggested = (
    possible.find((o) => o.place === 'ward') ||
    possible.find((o) => o.place === 'desk') ||
    possible[0]
  )?.place;
  $('markers').replaceChildren();
  for (const id of places) {
    const b = document.createElement('button');
    b.id = 'site-' + id;
    b.innerHTML = '<span>' + sites[id].title + '</span>';
    b.onclick = () => walk(id);
    $('markers').append(b);
  }
  selected = null;
  if (state.phase === 'end') return report();
  tell();
  positionHUD();
}

function walk(id) {
  if (!places.includes(id) || panel.open) return;
  if (distance(id) < 1.65) return inspect(id);
  if (reduced.matches) {
    Object.assign(pos, { x: sites[id].x, z: sites[id].z });
    scene.set(state, land(), false, true);
    positionHUD();
    return inspect(id);
  }
  goal = { ...sites[id], id };
  $('subtitles').replaceChildren();
}
function move(dt) {
  let dx =
    Number(held.has('KeyD') || held.has('ArrowRight')) -
    Number(held.has('KeyA') || held.has('ArrowLeft'));
  let dz =
    Number(held.has('KeyS') || held.has('ArrowDown')) - Number(held.has('KeyW') || held.has('ArrowUp'));
  if (dx || dz) goal = null;
  if (goal) {
    if (dist(goal) <= (goal.id ? 1.08 : 0.08)) {
      const { id } = goal;
      goal = null;
      if (id) inspect(id);
      return;
    }
    dx = goal.x - pos.x;
    dz = goal.z - pos.z;
  }
  const len = Math.hypot(dx, dz);
  if (!len) return;
  const ratio = Math.min(1, (dt * (state.load ? 3.5 : 4.6)) / len);
  pos.x = Math.max(-7.3, Math.min(7.3, pos.x + dx * ratio));
  pos.z = Math.max(-6, Math.min(7.2, pos.z + dz * ratio));
}
function positionHUD() {
  if (!places.length) return;
  const nearest = places.reduce((a, b) => (distance(a) < distance(b) ? a : b));
  const near = distance(nearest) < 1.65;
  // Once a trip is delivered, suggest the next job. The loft marker still offers early closure.
  const justDelivered = nearest === 'loft' && !state.load && state.at === 'loft';
  selected = goal?.id || (near && !justDelivered ? nearest : suggested);
  for (const id of places) {
    const button = $('site-' + id);
    button.classList.toggle('near', distance(id) < 1.65);
    const p = scene.screen(sites[id], 0.55);
    const pad = button.offsetWidth / 2 + 5;
    button.style.left = Math.min(innerWidth - pad, Math.max(pad, p.x)) + 'px';
    const top = innerHeight <= 540 ? 135 : 183;
    button.style.top = Math.max(top, Math.min(innerHeight - (innerHeight <= 540 ? 54 : 95), p.y)) + 'px';
  }
  const you = document.querySelector('.you'),
    here = scene.screen(pos, 2.1);
  you.style.left = here.x + 'px';
  you.style.top = here.y + 'px';
  you.hidden = places.some((id) => distance(id) < 2.4);
  const hint = goal?.id ? 'Walking to ' : distance(selected) < 1.65 ? 'Inspect ' : 'Go to ';
  const label = hint + sites[selected].title;
  const span = $('interact').querySelector('span');
  if (label !== span.textContent) span.textContent = label;
}

function display(kind, label, heading, content, canClose = true) {
  stop();
  dialogKind = kind;
  panel.className = kind;
  $('inside').innerHTML =
    '<div class="row"><div class="label">' +
    label +
    '</div>' +
    (canClose ? close : '') +
    '</div><h2 id="heading">' +
    heading +
    '</h2>' +
    content;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  panel.querySelector('button:enabled')?.focus({ preventScroll: true });
}
function dismiss() {
  if (dialogKind === 'report') return;
  panel.close();
  if (playing && state.phase === 'end') report();
}

function inspect(id) {
  const site = sites[id];
  const cards = choices(state, id)
    .map((o) => {
      const [label, description] = orderText[o.id];
      let text = why[o.blocked] || description;
      if (o.id === 'list' && !state.cart)
        text += ' Without the cart you can only move four of the six by this route.';
      if (o.id === 'unload')
        text = 'Bring ' + state.load.count + ' inside. The trip is already paid for.';
      if (!o.blocked && o.id === 'porters' && state.trips)
        text = 'Lyle has his count back. He and Reed can take one group together.';
      const cost =
        (o.count ? o.count + (o.count === 1 ? ' man / ' : ' men / ') : '') +
        (o.time ? o.time + ' min' : 'No time cost');
      return (
        '<button class="order" data-order="' +
        o.id +
        '" ' +
        (o.blocked ? 'disabled' : '') +
        '><strong>' +
        label +
        '<span class="cost">' +
        cost +
        '</span></strong><span class="effect">' +
        text +
        '</span></button>'
      );
    })
    .join('');
  display(
    'orders',
    briefing(state)[0] + ' / ' + state.minutes + ' min to tide',
    site.title,
    '<blockquote>' +
      site.line +
      '</blockquote><p class="speaker">' +
      site.speaker +
      '</p><p>' +
      site.detail +
      '</p>' +
      cards,
  );
}
function commit(id) {
  if (id === 'leave' && dialogKind !== 'confirm') {
    display(
      'confirm',
      'End this run',
      'Close the lane?',
      '<p>' +
        state.safe +
        ' of six men are at the loft. You have ' +
        state.names +
        ' names. Closing the lane leaves the rest of the job to Odile.</p>' +
        '<div class="actions">' +
        btn('back', 'Keep going', true) +
        btn('end', 'Close the lane') +
        '</div>',
    );
    return;
  }
  panel.close();
  state = act(state, id);
  saved = state;
  if (state.at === 'gate') Object.assign(pos, { x: 0, z: 5 });
  save();
  update(state.at === 'gate');
}

function book(who = 'rusk') {
  const s = playing ? state : saved || state;
  const names = roster
    .map((p) => {
      const m = s.squad[p.id];
      const status = m.status !== 'present' ? 'missing' : m.morale < 2 ? 'low' : '';
      return (
        '<button class="soldier" data-person="' +
        p.id +
        '" aria-pressed="' +
        (who === p.id) +
        '">' +
        p.name +
        '<span class="reason ' +
        status +
        '">' +
        confidence(m) +
        '</span></button>'
      );
    })
    .join('');
  const m = s.squad[who],
    p = people[who],
    pal = people[p.partner];
  const tie = ['Strained', 'Familiar', 'Close', 'Devoted'][m.bond];
  const trust = ['Guarded', 'Open', 'Confident', 'Unreserved'][m.trust];
  display(
    'book',
    'Omaha / 6 June 1944',
    'Shore detail',
    '<div class="bookGrid"><div class="soldiers">' +
      names +
      '</div><section class="profile"><div class="label">' +
      p.role +
      '</div><h3>' +
      p.name +
      '</h3><p>' +
      p.bio +
      '</p><blockquote>' +
      p.voice +
      '</blockquote><div class="bond">Morale &nbsp; ' +
      m.morale +
      ' / 3 &nbsp; ' +
      confidence(m) +
      '</div><div class="bond">' +
      tie +
      ' with ' +
      pal.name +
      '</div>' +
      (who !== 'rusk' ? '<div class="bond">Trust in Rusk &nbsp; ' + trust + '</div>' : '') +
      '<p class="memory">' +
      (memory[m.memory] || '') +
      '</p></section></div>',
  );
}
function report() {
  const titles = {
    accounted: 'Six names, six men',
    unknown: 'The brass numbers',
    divided: 'Two lamps',
    cutoff: 'Across the cut',
  };
  const stats = [
    ['At the loft', state.safe + ' / 6'],
    ['Names kept', state.names + ' / 6'],
    ['Squad here', state.cart ? '7 / 8' : '8 / 8'],
  ];
  display(
    'report',
    'After action / Les Prés Creux',
    titles[outcome(state)],
    '<dl class="report">' +
      stats.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') +
      '</dl>' +
      epilogue(state)
        .map((line) => '<p>' + line + '</p>')
        .join('') +
      '<table class="ledger"><caption>Odile’s laundry book</caption><thead><tr><th>Brass</th><th>Name</th><th>Last seen</th></tr></thead><tbody>' +
      register(state)
        .map(
          (r) => '<tr><td>' + r.number + '</td><td>' + r.name + '</td><td>' + r.location + '</td></tr>',
        )
        .join('') +
      '</tbody></table>' +
      '<div class="actions">' +
      btn('retry', 'New run', true) +
      btn('squad', 'Squad') +
      btn('home', 'Title') +
      '</div>',
    false,
  );
}
function guide() {
  display(
    'guide',
    'Field notes',
    'How to play',
    '<p><b>Walk to a marker.</b> Tap its name to walk there and interact. You can also click the ground, move with WASD or the arrows, and press E to approach the suggested site.</p>' +
      '<p><b>Watch the tide.</b> Ten minutes of mission time are yours to spend. Only orders advance the tide. Walking, reading and talking through choices take no real-time toll.</p>' +
      '<p><b>Lead each group.</b> Walk them from the washhouse to the cider loft. Copy the laundry book to keep their names. Close the lane at the loft to finish early.</p>' +
      '<p><b>Check your squad.</b> Press Q to see relationships and morale. Help shaken men at the pear tree. Your last order is saved on this device when storage is available.</p>' +
      '<div class="actions">' +
      btn('back', 'Understood', true) +
      '</div>',
  );
}
function menu() {
  display(
    'menu',
    'Omaha / High Water',
    'Field menu',
    '<div class="actions">' +
      btn('back', playing ? 'Resume' : 'Back', true) +
      btn('guide', 'How to play') +
      (saved ? btn('retry', 'New run') : '') +
      (playing ? btn('home', 'Title') : '') +
      '</div>' +
      '<p class="note">' +
      (warning || 'The last confirmed decision is saved in this browser.') +
      '</p>',
  );
}
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.person) {
    book(b.dataset.person);
    panel.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    return;
  }
  if (b.dataset.order) return commit(b.dataset.order);
  switch (b.dataset.op) {
    case 'end':
      commit('leave');
      break;
    case 'home':
      panel.close();
      title();
      break;
    case 'squad':
      book();
      break;
    case 'guide':
      guide();
      break;
    case 'retry':
      if (saved && !outcome(saved))
        display(
          'confirm',
          'Replace the checkpoint',
          'Start over?',
          '<p>This replaces your High Water run. The other Omaha saves are separate.</p><div class="actions">' +
            btn('new', 'Start over', true) +
            btn('back', 'Cancel') +
            '</div>',
        );
      else {
        panel.close();
        begin(true);
      }
      break;
    case 'new':
      panel.close();
      begin(true);
      break;
    default:
      dismiss();
  }
});
panel.addEventListener('cancel', (e) => {
  e.preventDefault();
  dismiss();
});
$('begin').onclick = () => begin();
$('guide').onclick = guide;
$('roster').onclick = () => book();
$('menu').onclick = menu;
$('interact').onclick = () => walk(selected);
view.addEventListener('pointerdown', (e) => {
  if (!playing || panel.open || e.button !== 0) return;
  const p = scene.point(e.clientX, e.clientY);
  if (p) goal = { x: Math.max(-7.3, Math.min(7.3, p.x)), z: Math.max(-6, Math.min(7.2, p.z)) };
});
const movement = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  if (panel.open) {
    if (e.code === 'KeyQ' && dialogKind === 'book') dismiss();
    return;
  }
  if (e.code === 'Escape') menu();
  else if (e.code === 'KeyQ') book();
  else if (playing && e.code === 'KeyE') walk(selected);
  else if (playing && movement.includes(e.code)) {
    e.preventDefault();
    held.add(e.code);
    $('subtitles').replaceChildren();
  }
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', stop);
let surf;
$('sound').onclick = async () => {
  if (!surf) {
    surf = new Audio('../assets/audio/wave_02.flac');
    surf.loop = true;
    surf.volume = 0.26;
  }
  if (surf.paused) {
    try {
      await surf.play();
    } catch {
      $('notice').textContent = 'Surf audio unavailable';
    }
  } else surf.pause();
  $('sound').setAttribute('aria-pressed', String(!surf.paused));
};

scene = chart(view, pos);
title();
function fallback() {
  mapOnly = true;
  scene = chart(view, pos);
  scene.set(playing ? state : start(), playing && land(), !playing, true);
  notice();
}
import('./world.mjs')
  .then(({ world }) => {
    scene = world(view, pos, reduced.matches, fallback);
    scene.set(playing ? state : start(), playing && land(), !playing, true);
  })
  .catch(fallback);
let last = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!document.hidden && !panel.open) {
    if (playing) move(dt);
    scene.draw(dt);
    if (playing) positionHUD();
    if (now > subtitleUntil && $('subtitles').hasChildNodes()) $('subtitles').replaceChildren();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
