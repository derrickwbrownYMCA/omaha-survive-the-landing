import { installSquadBook } from '../squad-book.mjs';
import rally from './rally.mjs';
import village from './ch1.mjs';
import road from './ch2.mjs';
import roll from './ch3.mjs';
import dawn from './ch4.mjs';
import { fresh, load, save, advance } from './state.mjs';
import { loadBeachRun, parseBeachRun } from './beach-continuity.mjs';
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
  loadFieldPhoto,
  saveFieldPhoto,
} from './dispatches.mjs';

const chapters = [rally, village, road, roll, dawn];
const names = [
  'Prologue · Above the wall',
  '01 · The Missing Three',
  '02 · The Long Road',
  '03 · Roll Call',
  '04 · Dawn Departure',
];
// Coordinates are percentages of the uncropped field sketch. The labeled action list
// remains a full alternative for anyone who cannot see or select a map marker.
const landmarks = {
  '0:start': [
    [41, 56, 'Blanket roll'],
    [69, 16, 'Pennant'],
  ],
  '0:tower': [[24, 42, 'Overlook'], [81, 52, 'Village'], [64, 22, 'Two knocks']],
  '0:knock': [[41, 56, 'Webb']],
  '0:look': [[61, 56, 'Return']],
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
  '4:start': [
    [22, 66, 'Ellis'],
    [36, 70, 'Bell'],
    [50, 65, 'Lane'],
    [68, 66, 'Move out'],
  ],
};

const el = (id) => document.getElementById(id);
const audio = createCampaignAudio();
let fieldPhoto = loadFieldPhoto();
let cachedPhotoImg = null;
let useFieldPhoto = Boolean(fieldPhoto);
const stored = load();
let s = location.hash === '#rally' ? fresh(stored) : stored || fresh();
// Keep the crossing attached to this checkpoint if the player tries the beach again.
const crossing = parseBeachRun(s.beachRun) ?? loadBeachRun();
const beachRun = crossing?.outcome === 'fallen' ? null : crossing;
s.beachRun = beachRun;
if (s.chapter === 4) s = recordCompletedBranch(s);
if (location.hash === '#rally') {
  history.replaceState(null, '', location.pathname + location.search);
}

function syncPostcardCanvas() {
  const canvas = el('dispatchPostcard');
  const toggleBtn = el('togglePostcardArt');
  const sourceEl = el('postcardSource');
  if (!canvas) return;
  const hasPhoto = Boolean(fieldPhoto?.dataUrl);
  if (toggleBtn) {
    toggleBtn.hidden = !hasPhoto;
    toggleBtn.textContent = useFieldPhoto
      ? 'Use procedural sketch'
      : 'Use Field Camera photo';
  }
  const activeImg =
    hasPhoto && useFieldPhoto && cachedPhotoImg?.complete && cachedPhotoImg.naturalWidth > 0
      ? cachedPhotoImg
      : null;
  if (sourceEl) {
    sourceEl.textContent = activeImg
      ? `Photo embedded · ${fieldPhoto.caption}`
      : hasPhoto && !useFieldPhoto
        ? 'Showing procedural field sketch (Field Camera photo saved)'
        : 'Procedural wartime field sketch';
  }
  canvas.dataset.artMode = activeImg ? 'photo' : 'procedural';
  renderFrontlinePostcard(canvas, s, {
    photoImage: activeImg,
    photoCaption: fieldPhoto?.caption,
  });
}

function hydrateFieldPhoto(photo) {
  fieldPhoto = photo;
  cachedPhotoImg = null;
  if (!photo?.dataUrl) {
    useFieldPhoto = false;
    syncPostcardCanvas();
    return;
  }
  useFieldPhoto = true;
  const img = new Image();
  img.onload = () => {
    if (fieldPhoto?.dataUrl === photo.dataUrl) {
      cachedPhotoImg = img;
      if (s.chapter === 4 && s.node === 'complete') syncPostcardCanvas();
    }
  };
  img.src = photo.dataUrl;
}

if (fieldPhoto) hydrateFieldPhoto(fieldPhoto);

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
const meetSquad = el('meetSquad');
installSquadBook(meetSquad, () => s);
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
  if (open) world?.resetInput();
  document.querySelector('main').inert = open;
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
  if (!drawer || drawer.hidden) return;
  if (e.key === 'Tab') {
    e.preventDefault();
    (document.activeElement === closeDrawer ? meetSquad : closeDrawer).focus();
  } else if (e.key === 'Escape') {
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
    syncPostcardCanvas();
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
const toggleArtBtn = el('togglePostcardArt');
if (toggleArtBtn) {
  toggleArtBtn.onclick = () => {
    if (!fieldPhoto) return;
    useFieldPhoto = !useFieldPhoto;
    audio.playCue('paper');
    syncPostcardCanvas();
  };
}

function handleFieldPhoto(photo) {
  saveFieldPhoto(photo);
  hydrateFieldPhoto(photo);
  el('status').textContent = `Field Camera snapshot saved (${photo.title || 'Normandy'}). It will embed into your Chapter 4 Frontline Dispatch postcard.`;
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
    const posKeys = { 0: 'rallyPosition', 1: 'villagePosition', 2: 'roadPosition', 3: 'rollPosition', 4: 'dawnPosition' };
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
  const { rallyPosition, villagePosition, roadPosition, rollPosition, dawnPosition, ...story } = s;
  s = advance(story, a);
  render(true);
}

const squadStatus = el('squadStatus');
const retrySquad = el('retrySquad');
function showSketchStatus(failed) {
  squadStatus.hidden = false;
  retrySquad.hidden = !failed;
  el('squadMessage').textContent = failed
    ? 'The squad couldn’t load. Continue on the map or retry the 3D scene.'
    : 'Loading the squad… You can use the map while you wait.';
}
retrySquad.onclick = () => {
  if (unavailable !== 'squad') return;
  unavailable = false;
  retrySquad.hidden = true;
  el('place').focus({ preventScroll: true });
  showGreen(chapters[s.chapter](s), revision, true);
};

async function showGreen(page, version, retry = false) {
  const host = el('green');
  const modes = {
    0: {
      name: 'rally',
      posKey: 'rallyPosition',
      label: 'The bluff and the white pennant',
      mod: './bluff.mjs',
      fn: 'exploreBluff',
    },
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
    4: {
      name: 'dawn',
      posKey: 'dawnPosition',
      label: 'Normandy dawn crossroads',
      mod: './dawn.mjs',
      fn: 'exploreDawn',
    },
  };
  const cfg = s.chapter === 4 && s.node === 'complete' ? null : modes[s.chapter];
  function closeWorld() {
    world?.destroy();
    world = null;
    worldChapter = null;
    host.hidden = true;
    delete host.dataset.mode;
    document.body.classList.remove('in-village');
    audio.setScene(null);
  }
  if (!cfg || unavailable) {
    closeWorld();
    if (cfg && unavailable === 'squad') showSketchStatus(true);
    else squadStatus.hidden = true;
    if (cfg && unavailable) el('plateNo').textContent = 'Field sketch · 3D unavailable';
    renderFallbackDispatchStrip();
    return;
  }
  if (world && worldChapter === s.chapter) {
    audio.setScene(cfg.name);
    world.update(s, page, s[cfg.posKey]);
    return;
  }
  function fallback(reason = 'renderer') {
    unavailable = reason;
    closeWorld();
    if (reason === 'squad') showSketchStatus(true);
    else squadStatus.hidden = true;
    el('plateNo').textContent = 'Field sketch · 3D unavailable';
    renderFallbackDispatchStrip();
  }
  // Retire the outgoing controls synchronously. A second tap during import
  // must not advance the newly saved chapter using the old @next marker.
  const leavingBluff = worldChapter === 0 && s.chapter === 1;
  if (world) closeWorld();
  showSketchStatus(false);
  try {
    // Stay on the playable field sketch until we can mount a complete scene.
    // The player may change chapters during either await.
    const [mod, { loadSquadPrototype }] = await Promise.all([
      import(cfg.mod),
      import('./village-squad.mjs'),
    ]);
    if (version !== revision) return;
    let squad;
    try {
      [squad] = await Promise.all([loadSquadPrototype(retry), mod.prepareLandscape?.()]);
    } catch (error) {
      if (version === revision) {
        console.warn('Squad model unavailable', error);
        fallback('squad');
      }
      return;
    }
    if (version !== revision) return;
    squadStatus.hidden = true;
    host.setAttribute('aria-label', cfg.label);
    host.dataset.mode = cfg.name;
    host.classList.toggle('arrive-from-bluff', leavingBluff);
    host.hidden = false;
    document.body.classList.add('in-village');
    audio.setScene(cfg.name);
    world = mod[cfg.fn](host, {
      squad,
      crossing: s.beachRun,
      choose: select,
      checkpoint: (pos) => {
        s = { ...s, [cfg.posKey]: pos };
        save(s);
      },
      collectDispatch: handleCollectDispatch,
      onPhoto: handleFieldPhoto,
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
  const inCh4 = s.chapter === 4;
  const dispatchDone = inCh4 && s.node === 'complete';
  if (inCh4) s = recordCompletedBranch(s);
  const page = chapters[s.chapter](s);
  el('chapter').textContent = dispatchDone
    ? 'Epilogue · The morning roll'
    : names[s.chapter];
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
      if (version !== revision) return;
      audio.playCue(a.cue || 'landmark');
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
    postcardSec.hidden = !dispatchDone;
    if (dispatchDone) {
      syncPostcardCanvas();
    }
  }
  if (dispatchDone) {
    button('Return to the landing menu', () => location.assign('../index.html'));
    button('Walk the inland chapters again', () => {
      s = { ...fresh(s), beachRun };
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
