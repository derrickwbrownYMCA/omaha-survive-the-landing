import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { exitZ } from '../opening/landing.mjs';

const indexHtml = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'index.html'), 'utf8');

test('FP_VM defines procedural 3D viewmodels and per-weapon sight SVGs for all 4 weapons', () => {
  for (const weapon of ['garand', 'carbine', 'bar', 'thompson']) {
    assert.match(indexHtml, new RegExp(`${weapon}:'<svg viewBox="-100 -100 200 200">`), `sight SVG for ${weapon}`);
    assert.match(indexHtml, new RegExp(`${weapon}:\\{hip:\\[`), `FP_VM hip/ads config for ${weapon}`);
  }
  assert.match(indexHtml, /scene\.add\(camera\)/, 'camera must be attached to scene for FP viewmodel rendering');
  assert.match(indexHtml, /if\(camera\)skip\.add\(camera\)/, 'TP collision grid must skip camera viewmodel');
  assert.match(indexHtml, /FP_VM\.init\(\)/, 'FP_VM initializes during buildAssault');
  assert.match(indexHtml, /FP_VM\.kick\(\)/, 'FP_VM triggers recoil & muzzle flash on fireRifle');
  assert.match(indexHtml, /FP_VM\.root\.visible=false/, 'FP_VM hides in third-person and aerial views');
});

test('distinct weapon audio, M1 Garand en-bloc ping, and reload clicks are wired', () => {
  assert.match(indexHtml, /function soundWeaponFire\(key\)/);
  assert.match(indexHtml, /key==='garand'/);
  assert.match(indexHtml, /key==='carbine'/);
  assert.match(indexHtml, /key==='bar'/);
  assert.match(indexHtml, /key==='thompson'/);
  assert.match(indexHtml, /function soundGarandPing\(\)/);
  assert.match(indexHtml, /if\(W\.ping\)soundGarandPing\(\)/);
  assert.match(indexHtml, /function soundReloadClicks\(key,dur\)/);
  assert.match(indexHtml, /soundReloadClicks\(gunKey,W\.reload\)/);
});

test('thrown grenade uses a visible 3D parabolic arc and explosions are layered', () => {
  assert.match(indexHtml, /const GRENADE_ARC=\{/);
  assert.match(indexHtml, /GRENADE_ARC\.launch\(A\.target\)/);
  assert.match(indexHtml, /GRENADE_ARC\.update\(dt\)/);
  assert.match(indexHtml, /soundGrenadeThrow\(\)/);
  assert.match(indexHtml, /soundGrenadeBounce\(/);
  assert.match(indexHtml, /new THREE\.PointLight\(0xffa448/);
  assert.match(indexHtml, /core=sphere\(r\*\.58/);
});

test('audio and quality controls are tucked into the Pause/Menu overlay, not the active combat HUD', () => {
  const hudMatch = indexHtml.match(/<div id="hud" inert>[\s\S]*?<\/div>\s*<div id="mobile" inert>/);
  assert.ok(hudMatch, 'hud block should exist');
  assert.doesNotMatch(hudMatch[0], /id="soundControls"/, 'soundControls should not clutter active combat HUD');
  assert.doesNotMatch(hudMatch[0], /id="qualityControls"/, 'qualityControls should not clutter active combat HUD');

  const overlayMatch = indexHtml.match(/<div id="overlay"[^>]*>[\s\S]*?<script type="importmap">/);
  assert.ok(overlayMatch, 'overlay block should exist');
  assert.match(overlayMatch[0], /id="menuSettings"/);
  assert.match(overlayMatch[0], /id="soundControls"/);
  assert.match(overlayMatch[0], /id="qualityControls"/);
});

test('directional hit feedback maps enemy bearing relative to player yaw and decays over time', () => {
  assert.match(indexHtml, /id="hitDir"/);
  function extractFunc(name) {
    const i = indexHtml.indexOf('function ' + name + '(');
    assert.ok(i >= 0, `missing ${name}`);
    let j = indexHtml.indexOf('{', i), depth = 1;
    while (depth && ++j < indexHtml.length) {
      if (indexHtml[j] === '{') depth++;
      if (indexHtml[j] === '}') depth--;
    }
    return indexHtml.slice(i, j + 1);
  }
  const elements = {
    hdTop: { style: {} },
    hdBottom: { style: {} },
    hdLeft: { style: {} },
    hdRight: { style: {} },
  };
  const ctx = vm.createContext({
    player: { x: 0, z: 0 },
    yaw: 0, // facing -Z
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    $: id => elements[id],
    hitDir: { top: 0, bottom: 0, left: 0, right: 0 },
  });
  vm.runInContext(extractFunc('showDirectionalHit') + '\n' + extractFunc('updateHitDir'), ctx);

  // Hit from directly ahead (-Z) -> top edge lights up
  ctx.showDirectionalHit(0, -50);
  assert.ok(ctx.hitDir.top > 0.9, 'front hit lights top edge');
  assert.equal(ctx.hitDir.bottom, 0, 'front hit leaves bottom edge dark');

  // Hit from right (+X when yaw=0) -> right edge lights up
  ctx.hitDir.top = ctx.hitDir.bottom = ctx.hitDir.left = ctx.hitDir.right = 0;
  ctx.showDirectionalHit(40, 0);
  assert.ok(ctx.hitDir.right > 0.9, 'right hit lights right edge');
  assert.equal(ctx.hitDir.left, 0, 'right hit leaves left edge dark');

  // Decay reduces opacity smoothly
  ctx.updateHitDir(0.5);
  assert.ok(ctx.hitDir.right < 0.4, 'hit indicator decays over time');
  assert.ok(Number(elements.hdRight.style.opacity) > 0);
});

test('coastal fog lifts progressively as the player advances from surf to bluff', () => {
  function extractFunc(name) {
    const i = indexHtml.indexOf('function ' + name + '(');
    assert.ok(i >= 0, `missing ${name}`);
    let j = indexHtml.indexOf('{', i), depth = 1;
    while (depth && ++j < indexHtml.length) {
      if (indexHtml[j] === '{') depth++;
      if (indexHtml[j] === '}') depth--;
    }
    return indexHtml.slice(i, j + 1);
  }
  const ctx = vm.createContext({
    player: { z: exitZ },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    scene: { fog: { density: 0.00145, color: { r: 0.58, g: 0.65, b: 0.66 } } },
    THREE: { Color: class {} },
  });
  vm.runInContext(extractFunc('updateCoastalFog'), ctx);
  ctx.updateCoastalFog(2);
  const surfFog = ctx.scene.fog.density;

  ctx.player.z = -225; // atop the bluff
  for (let i = 0; i < 20; i++) ctx.updateCoastalFog(0.2);
  const bluffFog = ctx.scene.fog.density;

  assert.ok(surfFog > 0.0013, `surf fog should be misty (${surfFog})`);
  assert.ok(Math.abs(bluffFog - 0.00088) < 0.000002, `bluff fog should settle at the current lighting target (${bluffFog})`);
  assert.ok(bluffFog < surfFog * 0.6, 'bluff fog should be noticeably clearer than surf');
});
