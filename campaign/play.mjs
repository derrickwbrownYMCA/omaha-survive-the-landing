import rally from './rally.mjs';
import village from './ch1.mjs';
import road from './ch2.mjs';
import roll from './ch3.mjs';
import { fresh, load, save, advance } from './state.mjs';
import { createCampaignAudio } from './audio.mjs';
import {
  DISPATCHES,
  DISPATCH_BY_ID,
  dispatchForChapter,
  allBranches,
  branchKey,
  normalizeArchive,
  collectDispatchInState,
  recordCompletedBranch,
  renderFrontlinePostcard,
} from './dispatches.mjs';

const chapters = [rally, village, road, roll];
const names = [
  'Prologue · Above the wall',
  '01 · The Missing Three',
  '02 · The Long Road',
  '03 · Roll Call',
  'Epilogue · The morning roll',
];
// Coordinates are percentages of the uncropped field sketch. The labeled action list
// remains a full alternative for anyone who cannot see or select a map marker.
const landmarks = {
  '0:start': [
    [41, 56, 'Blanket roll'],
    [69, 16, 'Pennant'],
  ],
  '1:start': [
    [22, 58, 'Farm'],
    [73, 50, 'Church'],
    [44, 78, 'Pump'],
  ],
  '1:pump': [
    [22, 58, 'Farm'],
    [73, 50, 'Church'],
  ],
  '2:start': [
    [21, 59, 'Long road'],
    [77, 69, 'Bank path'],
  ],
  '3:start': [
    [10, 71, 'Orchard'],
    [52, 68, 'Schoolhouse'],
  ],
};

const el = (id) => document.getElementById(id);
const audio = createCampaignAudio();
const stored = load();
let s = location.hash === '#rally' ? fresh(stored) : stored || fresh();
if (s.chapter === 4) s = recordCompletedBranch(s);
if (location.hash === '#rally') {
  history.replaceState(null, '', location.pathname + location.search);
}

let world = null,
  worldChapter = null,
  revision = 0,
  unavailable = false;

// Compact mute toggle synced with index.html's omahaMute / omahaVolume keys.
const soundToggle = el('soundToggle');
if (soundToggle) {
  audio.onChange(({ muted }) => {
    soundToggle.textContent = muted ? 'Sound: Muted' : 'Sound: On';
    soundToggle.setAttribute('aria-pressed', String(muted));
    soundToggle.dataset.muted = String(muted);
  });
  soundToggle.onclick = () => audio.toggleMute();
}

// Field Book Index drawer controls.
const indexToggle = el('indexToggle');
const drawer = el('fieldbookDrawer');
const closeDrawer = el('closeDrawer');

function renderIndex() {
  const { dispatches, completedBranches } = normalizeArchive(s);
  if (indexToggle) {
    indexToggle.textContent = `Field Book (${dispatches.length}/${DISPATCHES.length} · ${completedBranches.length}/16)`;
  }
  const dh = el('fbDispatchHeading');
  const dl = el('fbDispatchList');
  if (dh && dl) {
    dh.textContent = `Field Dispatches (${dispatches.length} / ${DISPATCHES.length})`;
    dl.replaceChildren();
    for (const d of DISPATCHES) {
      const found = dispatches.includes(d.id);
      const card = document.createElement('div');
      card.className = found ? 'fb-card found' : 'fb-card locked';
      card.dataset.dispatchId = d.id;
      const meta = document.createElement('small');
      meta.textContent = `${d.chapterLabel} · ${d.location}`;
      const title = document.createElement('strong');
      title.textContent = found ? d.title : `Undiscovered · ${d.title}`;
      const text = document.createElement('p');
      text.textContent = found ? d.excerpt : d.hint;
      card.append(meta, title, text);
      dl.append(card);
    }
  }
  const bh = el('fbBranchHeading');
  const bar = el('fbBranchBar');
  const bl = el('fbBranchList');
  if (bh && bar && bl) {
    bh.textContent = `Campaign Branches (${completedBranches.length} / 16)`;
    bar.style.width = `${Math.round((completedBranches.length / 16) * 100)}%`;
    const activeKey = s.chapter === 4 ? branchKey(s) : null;
    bl.replaceChildren();
    for (const b of allBranches()) {
      const done = completedBranches.includes(b.key);
      const li = document.createElement('li');
      li.className = done ? 'done' : '';
      if (b.key === activeKey) li.classList.add('current');
      li.dataset.branchKey = b.key;
      li.textContent = (done ? 'Recorded · ' : 'Unexplored · ') + b.label;
      bl.append(li);
    }
  }
}

function setDrawerOpen(open) {
  if (!drawer || !indexToggle) return;
  drawer.hidden = !open;
  indexToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    renderIndex();
    audio.playCue('paper');
    closeDrawer?.focus();
  } else {
    indexToggle.focus();
  }
}

if (indexToggle) indexToggle.onclick = () => setDrawerOpen(drawer?.hidden);
if (closeDrawer) closeDrawer.onclick = () => setDrawerOpen(false);
if (drawer) {
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) setDrawerOpen(false);
  });
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawer && !drawer.hidden) {
    e.preventDefault();
    setDrawerOpen(false);
  }
});

// Downloadable Chapter 4 Frontline Dispatch postcard.
const downloadBtn = el('downloadPostcard');
if (downloadBtn) {
  downloadBtn.onclick = () => {
    const canvas = el('dispatchPostcard');
    if (!canvas) return;
    renderFrontlinePostcard(canvas, s);
    audio.playCue('paper');
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `omaha-frontline-dispatch-${branchKey(s).replace(/:/g, '-')}.png`;
    document.body.append(link);
    link.click();
    link.remove();
  };
}

function handleCollectDispatch(id) {
  const prevCount = (s.dispatches || []).length;
  s = collectDispatchInState(s, id);
  save(s);
  renderIndex();
  renderFallbackDispatchStrip();
  const d = DISPATCH_BY_ID[id];
  if (d && (s.dispatches || []).length > prevCount) {
    el('status').textContent = `Field dispatch logged: ${d.title}. Checkpoint saved on this device.`;
  }
  if (world && worldChapter === s.chapter) {
    const page = chapters[s.chapter](s);
    const posKeys = { 1: 'villagePosition', 2: 'roadPosition', 3: 'rollPosition' };
    world.update(s, page, s[posKeys[s.chapter]]);
  }
}

function renderFallbackDispatchStrip() {
  const strip = el('dispatchStrip');
  if (!strip) return;
  const d = dispatchForChapter(s.chapter);
  const found = (s.dispatches || []).includes(d?.id);
  if (!d || found || (!unavailable && [1, 2, 3].includes(s.chapter))) {
    strip.hidden = true;
    strip.replaceChildren();
    return;
  }
  strip.hidden = false;
  strip.replaceChildren();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dispatch-btn';
  btn.textContent = `Inspect dispatch · ${d.title}`;
  btn.onclick = () => {
    audio.playCue(d.cue || 'paper');
    handleCollectDispatch(d.id);
  };
  strip.append(btn);
}

function select(a) {
  const { villagePosition, roadPosition, rollPosition, ...story } = s;
  s = advance(story, a);
  render(true);
}

async function showGreen(page, version) {
  const host = el('green');
  const modes = {
    1: {
      name: 'village',
      posKey: 'villagePosition',
      label: 'Alder Hollow village',
      mod: './village.mjs',
      fn: 'explore',
    },
    2: {
      name: 'road',
      posKey: 'roadPosition',
      label: 'The Long Road crossing',
      mod: './road.mjs',
      fn: 'exploreRoad',
    },
    3: {
      name: 'roll',
      posKey: 'rollPosition',
      label: 'The schoolhouse and misty orchard',
      mod: './roll.mjs',
      fn: 'exploreRoll',
    },
  };
  const cfg = modes[s.chapter];
  if (!cfg || unavailable) {
    world?.destroy();
    world = null;
    worldChapter = null;
    host.hidden = true;
    delete host.dataset.mode;
    document.body.classList.remove('in-village');
    audio.setScene(null);
    renderFallbackDispatchStrip();
    return;
  }
  if (world && worldChapter === s.chapter) {
    audio.setScene(cfg.name);
    world.update(s, page, s[cfg.posKey]);
    return;
  }
  function fallback() {
    unavailable = true;
    world?.destroy();
    world = null;
    worldChapter = null;
    host.hidden = true;
    delete host.dataset.mode;
    document.body.classList.remove('in-village');
    audio.setScene(null);
    el('plateNo').textContent = 'Field sketch · 3D unavailable';
    renderFallbackDispatchStrip();
  }
  try {
    const mod = await import(cfg.mod);
    if (version !== revision) return;
    if (world && worldChapter !== s.chapter) {
      world.destroy();
      world = null;
      worldChapter = null;
    }
    host.setAttribute('aria-label', cfg.label);
    host.dataset.mode = cfg.name;
    host.hidden = false;
    document.body.classList.add('in-village');
    audio.setScene(cfg.name);
    world = mod[cfg.fn](host, {
      choose: select,
      checkpoint: (pos) => {
        s = { ...s, [cfg.posKey]: pos };
        save(s);
      },
      collectDispatch: handleCollectDispatch,
      audio,
      onLost: fallback,
    });
    worldChapter = s.chapter;
    world.update(s, page, s[cfg.posKey]);
    renderFallbackDispatchStrip();
  } catch (error) {
    if (version === revision) {
      console.warn(`${cfg.name} view unavailable`, error);
      fallback();
    }
  }
}

function render(focus = false) {
  const version = ++revision;
  const finished = s.chapter === 4;
  if (finished) s = recordCompletedBranch(s);
  const page = finished
    ? {
        place: 'All present.',
        body: `Ellis. Bell. Lane. Three names in chalk, three voices in the room. ${s.companion || 'Ellis'} folds the roll and slips it into your hand. This time, nobody has to guess who made it.`,
        objective: 'The morning roll is complete.',
        art: roll({ ...s, node: 'complete' }).art,
        actions: [],
      }
    : chapters[s.chapter](s);
  el('chapter').textContent = names[s.chapter];
  el('place').textContent = page.place;
  el('body').textContent = page.body;
  el('objective').textContent = page.objective;
  el('plateNo').textContent = `FIELD SKETCH / ${String(s.chapter + 1).padStart(2, '0')}`;
  el('art').innerHTML = page.art;
  el('actions').replaceChildren();
  function button(label, act) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = act;
    el('actions').append(b);
  }
  el('pins').replaceChildren();
  for (const [i, a] of page.actions.entries()) {
    const act = () => {
      audio.playCue('landmark');
      select(a);
    };
    button(a.label, act);
    const mark = landmarks[`${s.chapter}:${s.node}`]?.[i];
    if (!mark) continue;
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'pin';
    pin.textContent = mark[2];
    pin.setAttribute('aria-label', `Map: ${a.label}`);
    pin.style.left = mark[0] + '%';
    pin.style.top = mark[1] + '%';
    pin.onclick = act;
    el('pins').append(pin);
  }
  const postcardSec = el('postcardSection');
  if (postcardSec) {
    postcardSec.hidden = !finished;
    if (finished) {
      const canvas = el('dispatchPostcard');
      if (canvas) renderFrontlinePostcard(canvas, s);
    }
  }
  if (finished) {
    button('Return to the landing menu', () => location.assign('../index.html'));
    button('Walk the inland chapters again', () => {
      s = fresh(s);
      render(true);
    });
  }
  el('status').textContent = save(s)
    ? 'Checkpoint saved on this device.'
    : 'Checkpoint unavailable. Keep this tab open to continue.';
  renderIndex();
  renderFallbackDispatchStrip();
  showGreen(page, version);
  document.title = `${page.place} · Omaha`;
  if (focus) {
    el('place').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

render();
