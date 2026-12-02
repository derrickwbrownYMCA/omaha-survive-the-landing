// Collectible field dispatches, 16-branch ledger helpers, Field Camera storage,
// and Chapter 4 Frontline Dispatch wartime postcard renderer.

import { formatBeachRunSummary } from './beach-continuity.mjs';

export const FIELD_PHOTO_KEY = 'omaha.fieldPhoto.v1';

export function loadFieldPhoto() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(FIELD_PHOTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.dataUrl !== 'string' ||
      !parsed.dataUrl.startsWith('data:image/')
    ) {
      return null;
    }
    return {
      dataUrl: parsed.dataUrl,
      caption:
        typeof parsed.caption === 'string' && parsed.caption.trim()
          ? parsed.caption.trim().slice(0, 64)
          : 'FIELD CAMERA · NORMANDY 1944',
      title: typeof parsed.title === 'string' ? parsed.title : '',
      capturedAt:
        typeof parsed.capturedAt === 'number' ? parsed.capturedAt : null,
    };
  } catch {
    return null;
  }
}

export function saveFieldPhoto(photo) {
  if (
    !photo ||
    typeof photo.dataUrl !== 'string' ||
    !photo.dataUrl.startsWith('data:image/')
  ) {
    return false;
  }
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(
      FIELD_PHOTO_KEY,
      JSON.stringify({
        dataUrl: photo.dataUrl,
        caption: photo.caption || 'FIELD CAMERA · NORMANDY 1944',
        title: photo.title || '',
        capturedAt: photo.capturedAt || Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearFieldPhoto() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(FIELD_PHOTO_KEY);
    }
  } catch {
    // Ignore storage unavailability.
  }
}

export const DISPATCHES = [
  {
    id: 'ch1-radio',
    chapter: 1,
    chapterLabel: 'Chapter I · Alder Hollow',
    title: 'SCR-300 Field Radio',
    location: 'Stone wall beside the village verge',
    hint: 'Crackling field radio near the west stone wall in Alder Hollow.',
    cue: 'radio',
    excerpt:
      'Static breaks into a clipped coastal relay: “Easy Red clear at the draw. Inland parties—mark the crossing, hold the schoolhouse.” A penciled frequency card is tucked beneath the strap.',
  },
  {
    id: 'ch2-mapcase',
    chapter: 2,
    chapterLabel: 'Chapter II · The Long Road',
    title: 'Washed-Up Map Case',
    location: 'South bank beside the flooded bridge',
    hint: 'Weathered leather map case near the washed-out bridge abutment.',
    cue: 'map',
    excerpt:
      'Water-stained Michelin sheet 54. Red grease-pencil circles the schoolhouse north of the creek, with a margin note: “Bridge gone at 0710—use the pine rise or east planks.”',
  },
  {
    id: 'ch3-roster',
    chapter: 3,
    chapterLabel: 'Chapter III · Roll Call',
    title: 'Folded Company Roster',
    location: 'Schoolhouse bench beside the stove',
    hint: 'Folded company roster resting on the east bench inside the schoolhouse.',
    cue: 'paper',
    excerpt:
      'A rain-spotted duplicate of the morning roster. Beneath Ellis, Bell, and Lane, someone has written in steady hand: “Count the voices, not the boots. Nobody left behind the bluff.”',
  },
];

export const DISPATCH_BY_ID = Object.fromEntries(
  DISPATCHES.map((d) => [d.id, d]),
);

export function dispatchForChapter(chapter) {
  return DISPATCHES.find((d) => d.chapter === chapter) || null;
}

export function branchKey(s) {
  const helped = s.helped ? 'helped' : 'direct';
  const companion = s.companion === 'Bell' ? 'Bell' : 'Ellis';
  const route = s.route === 'split' ? 'split' : 'together';
  const rollEntry = s.rollEntry === 'roll' ? 'roll' : 'orchard';
  return `${helped}:${companion}:${route}:${rollEntry}`;
}

export function allBranches() {
  const list = [];
  for (const helped of [true, false]) {
    for (const companion of ['Ellis', 'Bell']) {
      for (const route of ['together', 'split']) {
        for (const rollEntry of ['orchard', 'roll']) {
          const key = `${helped ? 'helped' : 'direct'}:${companion}:${route}:${rollEntry}`;
          list.push({
            key,
            helped,
            companion,
            route,
            rollEntry,
            label: `${helped ? 'Carried blanket' : 'Direct rally'} · ${companion} · ${route === 'together' ? 'Together' : 'Split'} · ${rollEntry === 'orchard' ? 'Orchard first' : 'Schoolhouse first'}`,
          });
        }
      }
    }
  }
  return list;
}

export function normalizeArchive(s) {
  const validDispatchIds = new Set(DISPATCHES.map((d) => d.id));
  const validBranchKeys = new Set(allBranches().map((b) => b.key));
  const dispatches = Array.isArray(s?.dispatches)
    ? [...new Set(s.dispatches.filter((id) => validDispatchIds.has(id)))]
    : [];
  const completedBranches = Array.isArray(s?.completedBranches)
    ? [...new Set(s.completedBranches.filter((k) => validBranchKeys.has(k)))]
    : [];
  return { dispatches, completedBranches };
}

export function collectDispatchInState(s, id) {
  if (!DISPATCH_BY_ID[id]) return s;
  const { dispatches, completedBranches } = normalizeArchive(s);
  if (dispatches.includes(id)) return { ...s, dispatches, completedBranches };
  return {
    ...s,
    dispatches: [...dispatches, id],
    completedBranches,
  };
}

export function recordCompletedBranch(s) {
  const { dispatches, completedBranches } = normalizeArchive(s);
  const key = branchKey(s);
  if (completedBranches.includes(key)) {
    return { ...s, dispatches, completedBranches };
  }
  return {
    ...s,
    dispatches,
    completedBranches: [...completedBranches, key],
  };
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(/\s+/);
  let line = '';
  let cy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = w;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cy);
    cy += lineHeight;
  }
  return cy;
}

// Renders a gritty sepia / Kodachrome wartime Frontline Dispatch postcard
// onto an HTML5 Canvas (1200x760). Pure 2D canvas with deterministic grain,
// optional embedded 3D Field Camera snapshot, and optional Beach-to-Bluff log.
export function renderFrontlinePostcard(canvas, state, options = {}) {
  const W = 1200;
  const H = 760;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const companion = state.companion === 'Bell' ? 'Bell' : 'Ellis';
  const other = companion === 'Bell' ? 'Ellis' : 'Bell';
  const routeText =
    state.route === 'split'
      ? 'Split along the flooded bank · valley wave signal'
      : 'Inland switchback together over the pine rise';
  const rallyText = state.helped
    ? 'Carried the wounded soldier’s blanket roll to the pennant'
    : 'Moved straight to the water-tower rally';
  const rollText =
    state.rollEntry === 'roll'
      ? 'Checked the schoolhouse slate first, then brought Lane from the orchard'
      : 'Searched the misty orchard hollow first, then called the full roll';
  const { dispatches, completedBranches } = normalizeArchive(state);
  const foundItems = DISPATCHES.filter((d) => dispatches.includes(d.id));
  const beachRun = options.beachRun ?? state.beachRun ?? null;
  const beachSummary = formatBeachRunSummary(beachRun);
  const photoImage =
    options.photoImage &&
    (options.photoImage.naturalWidth || options.photoImage.width) > 0
      ? options.photoImage
      : null;

  // Aged Kodachrome / sepia stock base.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#e8dcc0');
  bg.addColorStop(0.55, '#dfd0ae');
  bg.addColorStop(1, '#ccb992');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle deterministic paper grain & age speckles.
  let seed = 19440606;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 3600; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const a = 0.025 + rand() * 0.045;
    ctx.fillStyle = rand() > 0.45 ? `rgba(74,56,36,${a})` : `rgba(255,248,230,${a})`;
    ctx.fillRect(x, y, 1 + rand() * 2.5, 1 + rand() * 2.5);
  }

  // Outer double wartime field-post frame.
  ctx.strokeStyle = '#4e4232';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = 'rgba(78,66,50,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  // Top header band.
  ctx.fillStyle = '#332c22';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('OMAHA · FIELD BOOK · FRONTLINE DISPATCH', 58, 76);

  ctx.fillStyle = '#735737';
  ctx.font = '600 13px monospace';
  ctx.fillText('NORMANDY SECTOR  //  06 JUNE 1944  //  ALL PRESENT', 58, 100);

  // Divider rule below header.
  ctx.strokeStyle = 'rgba(78,66,50,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(54, 118);
  ctx.lineTo(W - 54, 118);
  ctx.stroke();

  // Circular A.P.O. postmark cancellation stamp in top right.
  ctx.save();
  ctx.translate(W - 146, 86);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(94,46,35,0.68)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(94,46,35,0.78)';
  ctx.textAlign = 'center';
  ctx.font = '700 10px monospace';
  ctx.fillText('A.P.O. 29', 0, -11);
  ctx.font = '700 11px monospace';
  ctx.fillText('NORMANDY', 0, 4);
  ctx.font = '600 9px monospace';
  ctx.fillText('ROLL VERIFIED', 0, 18);
  // Wavy cancellation lines to the left of the stamp.
  ctx.beginPath();
  for (let row = -14; row <= 14; row += 7) {
    ctx.moveTo(-124, row);
    ctx.bezierCurveTo(-102, row - 5, -80, row + 5, -52, row);
  }
  ctx.stroke();
  ctx.restore();

  // Left Kodachrome plate (468 x 496): live 3D Field Camera photo or procedural illustration.
  const px = 56,
    py = 144,
    pw = 468,
    ph = 496;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();

  if (photoImage) {
    const iw = photoImage.naturalWidth || photoImage.width;
    const ih = photoImage.naturalHeight || photoImage.height;
    const srcAspect = iw / Math.max(1, ih);
    const dstAspect = pw / ph;
    let sx = 0,
      sy = 0,
      sw = iw,
      sh = ih;
    if (srcAspect > dstAspect) {
      sw = ih * dstAspect;
      sx = (iw - sw) * 0.5;
    } else {
      sh = iw / dstAspect;
      sy = (ih - sh) * 0.5;
    }
    ctx.drawImage(photoImage, sx, sy, sw, sh, px, py, pw, ph);
    // Subtle aged-print edge vignette over photo.
    const vig = ctx.createRadialGradient(
      px + pw / 2,
      py + ph / 2,
      pw * 0.28,
      px + pw / 2,
      py + ph / 2,
      pw * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(34,26,18,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(px, py, pw, ph);
  } else {
    // Kodachrome muted morning sky gradient.
    const sky = ctx.createLinearGradient(px, py, px, py + ph);
    sky.addColorStop(0, '#6e817d');
    sky.addColorStop(0.42, '#b8b69b');
    sky.addColorStop(0.68, '#d9c698');
    sky.addColorStop(1, '#4c5746');
    ctx.fillStyle = sky;
    ctx.fillRect(px, py, pw, ph);

    // Pale morning sun disc.
    ctx.fillStyle = 'rgba(245,231,191,0.72)';
    ctx.beginPath();
    ctx.arc(px + 356, py + 116, 46, 0, Math.PI * 2);
    ctx.fill();

    // Distant hedgerow ridge.
    ctx.fillStyle = '#5c6b58';
    ctx.beginPath();
    ctx.moveTo(px, py + 315);
    ctx.quadraticCurveTo(px + 130, py + 245, px + 260, py + 278);
    ctx.quadraticCurveTo(px + 370, py + 298, px + pw, py + 248);
    ctx.lineTo(px + pw, py + ph);
    ctx.lineTo(px, py + ph);
    ctx.closePath();
    ctx.fill();

    // Flooded creek sheen.
    ctx.fillStyle = 'rgba(128,154,148,0.62)';
    ctx.beginPath();
    ctx.moveTo(px, py + 372);
    ctx.quadraticCurveTo(px + 220, py + 336, px + pw, py + 362);
    ctx.lineTo(px + pw, py + 402);
    ctx.quadraticCurveTo(px + 210, py + 378, px, py + 412);
    ctx.closePath();
    ctx.fill();

    // Schoolhouse silhouette with warm stove window glow.
    ctx.fillStyle = '#3c362e';
    ctx.fillRect(px + 148, py + 240, 174, 108);
    ctx.beginPath();
    ctx.moveTo(px + 128, py + 244);
    ctx.lineTo(px + 235, py + 172);
    ctx.lineTo(px + 342, py + 244);
    ctx.closePath();
    ctx.fill();
    // Bell cupola.
    ctx.fillRect(px + 226, py + 150, 18, 26);
    // Warm amber schoolhouse windows.
    ctx.fillStyle = '#e5a957';
    ctx.fillRect(px + 174, py + 268, 34, 40);
    ctx.fillRect(px + 262, py + 268, 34, 40);
    ctx.fillStyle = '#2c2721';
    ctx.fillRect(px + 222, py + 276, 26, 72);

    // Foreground silhouettes (player, Ellis, Bell, Lane).
    ctx.fillStyle = '#252a23';
    ctx.fillRect(px, py + 412, pw, 92);
    const figs = [132, 198, 268, 332];
    figs.forEach((fx, i) => {
      const fy = py + 414 + (i % 2) * 5;
      ctx.beginPath();
      ctx.arc(px + fx, fy - 42, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px + fx - 9, fy - 32, 18, 34);
    });

    // Mist bands & film vignette inside plate.
    ctx.fillStyle = 'rgba(235,227,204,0.22)';
    ctx.fillRect(px, py + 318, pw, 22);
    ctx.fillRect(px, py + 354, pw, 14);
    const vig = ctx.createRadialGradient(
      px + pw / 2,
      py + ph / 2,
      pw * 0.25,
      px + pw / 2,
      py + ph / 2,
      pw * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(34,26,18,0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(px, py, pw, ph);
  }
  ctx.restore();

  // Plate border & caption strip.
  ctx.strokeStyle = '#4e4232';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);
  const captionLabel = photoImage
    ? (options.photoCaption || 'FIELD CAMERA · NORMANDY 1944').slice(0, 38)
    : 'PLATE IV · THE MORNING ROLL';
  ctx.font = '600 12px monospace';
  const capW = Math.min(pw - 20, Math.max(232, ctx.measureText(captionLabel).width + 24));
  ctx.fillStyle = '#2e271f';
  ctx.fillRect(px + 10, py + ph - 36, capW, 26);
  ctx.fillStyle = '#f2e6c8';
  ctx.fillText(captionLabel, px + 20, py + ph - 19);

  // Vertical postcard divider between plate and dispatch ledger.
  const rx = 562;
  const rw = W - rx - 58;
  ctx.strokeStyle = 'rgba(78,66,50,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(542, 144);
  ctx.lineTo(542, 640);
  ctx.stroke();

  // Right column: structured wartime dispatch ledger.
  let y = 166;
  ctx.fillStyle = '#2c251c';
  ctx.font = '700 32px Georgia, serif';
  ctx.fillText('All present.', rx, y);
  y += 26;

  ctx.fillStyle = '#534535';
  ctx.font = 'italic 16px Georgia, serif';
  y = wrapText(
    ctx,
    `Ellis, Bell, and Lane answered the morning roll. ${companion} folded the slate tally and placed it in your hand beside ${other}.`,
    rx,
    y,
    rw,
    21,
  );
  y += 12;

  const gap = beachSummary ? 9 : 13;
  function section(label, value) {
    ctx.fillStyle = '#7c5b34';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(label, rx, y);
    y += 18;
    ctx.fillStyle = '#27221b';
    ctx.font = '600 15px Georgia, serif';
    y = wrapText(ctx, value, rx, y, rw, 20);
    y += gap;
  }

  if (beachSummary) {
    section('BEACH LANDING', beachSummary);
  }
  section('COMPANION & RALLY', `${companion} · ${rallyText}`);
  section('CROSSING ROUTE', routeText);
  section('ROLL CALL', `Ellis · Bell · Lane — Present (${rollText})`);
  section(
    `FIELD DISPATCHES (${foundItems.length} / ${DISPATCHES.length})`,
    foundItems.length
      ? foundItems.map((d) => d.title).join('  ·  ')
      : 'No optional field dispatches recovered on this march',
  );
  section(
    'FIELD BOOK LEDGER',
    `${completedBranches.length} / 16 campaign branches recorded on this device`,
  );

  // Bottom censor stamp & subtle footer rule.
  ctx.strokeStyle = 'rgba(78,66,50,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(54, H - 84);
  ctx.lineTo(W - 54, H - 84);
  ctx.stroke();

  ctx.fillStyle = '#574837';
  ctx.font = '600 12px monospace';
  ctx.fillText('PASSED BY FIELD CENSOR  //  OMAHA: SURVIVE THE LANDING', 58, H - 54);
  ctx.textAlign = 'right';
  ctx.fillText(`BRANCH KEY: ${branchKey(state).toUpperCase()}`, W - 58, H - 54);
  ctx.textAlign = 'left';

  // Subtle overall sepia edge vignette.
  const outerVig = ctx.createRadialGradient(
    W / 2,
    H / 2,
    W * 0.34,
    W / 2,
    H / 2,
    W * 0.68,
  );
  outerVig.addColorStop(0, 'rgba(0,0,0,0)');
  outerVig.addColorStop(1, 'rgba(48,34,20,0.22)');
  ctx.fillStyle = outerVig;
  ctx.fillRect(0, 0, W, H);

  return canvas;
}
