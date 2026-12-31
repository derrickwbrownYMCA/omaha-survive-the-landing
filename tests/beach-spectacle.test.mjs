import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { rollAtShore, seats } from '../squad-cast.mjs';
import { parseBeachRun, formatBeachRunSummary, formatBeachRunDialogue } from '../campaign/beach-continuity.mjs';

const indexHtml = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'index.html'), 'utf8');

function extractFunc(name) {
  const i = indexHtml.indexOf('function ' + name + '(');
  assert.ok(i >= 0, `missing function ${name}`);
  let j = indexHtml.indexOf('{', i), depth = 1;
  while (depth && ++j < indexHtml.length) {
    if (indexHtml[j] === '{') depth++;
    else if (indexHtml[j] === '}') depth--;
  }
  return indexHtml.slice(i, j + 1);
}

test('Zero-friction instant drop-in ("JUMP INTO THE SURF") and camera/weapon customization are wired', () => {
  assert.match(indexHtml, /id="instantDrop"[^>]*>JUMP INTO THE SURF/);
  assert.match(indexHtml, /id="start"[^>]*>PLAY FULL INTRO/);
  assert.match(indexHtml, /id="camPicker"[^>]*aria-label="Camera View"/);
  assert.match(indexHtml, /data-cam="first"/);
  assert.match(indexHtml, /data-cam="third"/);
  assert.match(indexHtml, /function instantDropIn\(\)/);
  assert.match(indexHtml, /time=landing\.lowerAt;openStage=2;/);
  assert.match(indexHtml, /dropBtnEl\.addEventListener\('click',instantDropIn\)/);
});

test('Unavailable WebGL disables both landing actions without lengthening their labels', () => {
  const button = textContent => ({
    textContent,
    setAttribute(key, value) { this[key] = value; },
  });
  const ui = {
    start: button('PLAY FULL INTRO'),
    instantDrop: button('JUMP INTO THE SURF'),
    webglBanner: { id: 'webglBanner', hidden: true },
    inlandLink: { classList: new Set() },
  };
  vm.runInNewContext(extractFunc('showWebGLFallback') + '\nshowWebGLFallback()', { $: id => ui[id] });
  assert.equal(ui.webglBanner.hidden, false);
  assert.equal(ui.start.textContent, 'PLAY FULL INTRO');
  assert.equal(ui.instantDrop.textContent, 'JUMP INTO THE SURF');
  for (const action of [ui.start, ui.instantDrop]) {
    assert.equal(action.disabled, true);
    assert.equal(action['aria-describedby'], ui.webglBanner.id);
  }
  assert.ok(ui.inlandLink.classList.has('webgl-highlight'));
});

test('D-Day Horizon Spectacle defines naval armada salvoes, flybys, audio, quality scaling, and zero hitbox impact', () => {
  const start = indexHtml.indexOf('const HORIZON_SPECTACLE={');
  assert.ok(start >= 0, 'HORIZON_SPECTACLE should be defined');
  let end = indexHtml.indexOf('{', start), depth = 1;
  while (depth && ++end < indexHtml.length) {
    if (indexHtml[end] === '{') depth++;
    else if (indexHtml[end] === '}') depth--;
  }
  const block = indexHtml.slice(start, end + 1);

  assert.match(block, /type:'battleship'/);
  assert.match(block, /type:'destroyer'/);
  assert.match(block, /AdditiveBlending/);
  assert.match(block, /soundNavalThunder\(/);
  assert.match(block, /soundFlybyDoppler\(/);
  assert.match(block, /low:\{ships:4/);
  assert.match(block, /balanced:\{ships:6/);
  assert.match(block, /sharp:\{ships:8/);
  assert.match(block, /ultra:\{ships:8/);
  assert.doesNotMatch(block, /props\.push/, 'horizon spectacle must never add collision obstacles or hitboxes');

  assert.match(indexHtml, /function soundNavalThunder\(/);
  assert.match(indexHtml, /function soundFlybyDoppler\(/);
  assert.match(indexHtml, /HORIZON_SPECTACLE\.init\(\)/);
  assert.match(indexHtml, /HORIZON_SPECTACLE\.applyQuality\(mode\)/);
  assert.match(indexHtml, /HORIZON_SPECTACLE\.update\(dt/);
});

test('Frontline Dispatch Postcard (1200x630 PNG) is wired for both Survived and Fallen screens', () => {
  assert.match(indexHtml, /id="downloadDispatch"[^>]*>DOWNLOAD DISPATCH CARD</);
  assert.match(indexHtml, /if\(dlBtn\)dlBtn\.hidden=!\(mode==='dead'\|\|mode==='won'\)/);
  assert.match(indexHtml, /'OMAHA BEACH · EASY RED · 6 JUNE 1944'/);
  assert.match(indexHtml, /'REACHED THE BLUFF':'FALLEN ON THE SAND'/);
  assert.match(indexHtml, /const Wc=1200,Hc=630/);
  assert.match(indexHtml, /https:\/\/derrickwbrownymca\.github\.io\/omaha-survive-the-landing\//);
  assert.match(indexHtml, /cv\.toDataURL\('image\/png'\)/);
  assert.match(indexHtml, /a\.download=`omaha-dispatch-1944-/);

  const ctx = vm.createContext({
    WEAPONS: {
      garand: { name: 'M1 GARAND' },
      bar: { name: 'BAR' },
      thompson: { name: 'THOMPSON' },
    },
  });
  vm.runInContext(
    extractFunc('formatDuration') + '\n' +
    extractFunc('weaponLabel') + '\n' +
    extractFunc('generateFieldCitation'),
    ctx
  );

  const c1 = ctx.generateFieldCitation({ survived: true, timeSec: 95, helped: 2, weapon: 'garand', bandaged: false });
  assert.match(c1, /M1 GARAND/);
  assert.match(c1, /2 wounded/);

  const c2 = ctx.generateFieldCitation({ survived: true, timeSec: 112, helped: 0, weapon: 'bar', bandaged: true });
  assert.match(c2, /BAR/);
  assert.match(c2, /field wound/);

  const c3 = ctx.generateFieldCitation({ survived: false, timeSec: 42, helped: 1, weapon: 'thompson', bandaged: false });
  assert.match(c3, /THOMPSON/);
  assert.match(c3, /1 wounded soldier/);
});

test('Beach-to-bluff continuity export saves omaha.beachRun.v1 with exact required fields', () => {
  const store = new Map();
  const ctx = vm.createContext({
    rollAtShore, deathCount: 0,
    soldiers: seats.map(squadId => ({ squadId, alive: true })),
    time: 145.6,
    runStartedAt: 10.2,
    helped: 3,
    runShots: 44,
    runHits: 5,
    runCoverTime: 28.4,
    qualityMode: 'balanced',
    gunKey: 'bar',
    runBandaged: true,
    TP: { third: true },
    lastBeachRun: null,
    allRuns: [],
    localStorage: {
      setItem: (k, v) => store.set(k, v),
      getItem: k => store.get(k) ?? null,
    },
    renderServiceRecord: () => {},
  });

  vm.runInContext(extractFunc('recordRun'), ctx);
  const saved = ctx.recordRun(true);

  const raw = store.get('omaha.beachRun.v1');
  assert.ok(raw, 'omaha.beachRun.v1 should be written to localStorage');
  const parsed = JSON.parse(raw);

  assert.deepEqual(Object.keys(parsed).sort(), [
    'bandaged',
    'cameraMode',
    'helped',
    'survived',
    'timeSec',
    'timestamp',
    'weapon',
  ]);
  assert.equal(parsed.survived, true);
  assert.equal(parsed.timeSec, 135);
  assert.equal(parsed.helped, 3);
  assert.equal(parsed.weapon, 'bar');
  assert.equal(parsed.bandaged, true);
  assert.equal(parsed.cameraMode, 'third');
  assert.ok(!Number.isNaN(Date.parse(parsed.timestamp)), 'timestamp should be a valid ISO date');
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), parsed);
  const crossing = parseBeachRun(raw);
  assert.equal(crossing.outcome, 'cleared');
  assert.equal(crossing.completedAt, parsed.timestamp);
  assert.match(formatBeachRunDialogue(crossing), /pulled 3 men/);
  assert.match(formatBeachRunSummary(crossing), /Crossed in 2m 15s/);

  // Also test fallen first-person unbandaged run
  ctx.runBandaged = false;
  ctx.TP.third = false;
  ctx.gunKey = 'garand';
  ctx.helped = 0;
  ctx.recordRun(false);
  const fallen = JSON.parse(store.get('omaha.beachRun.v1'));
  assert.equal(fallen.survived, false);
  assert.equal(fallen.bandaged, false);
  assert.equal(fallen.cameraMode, 'first');
  assert.equal(fallen.weapon, 'garand');
  assert.equal(fallen.helped, 0);
  assert.equal(parseBeachRun(fallen).soldiersHelped, 0);
  assert.doesNotMatch(formatBeachRunSummary(parseBeachRun(fallen)), /Crossed/);
});
