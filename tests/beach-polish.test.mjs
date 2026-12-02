import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const indexHtml = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'index.html'), 'utf8');

test('version labels are unified from a single APP_VERSION constant', () => {
  const m = indexHtml.match(/const APP_VERSION='([^']+)'/);
  assert.ok(m, 'APP_VERSION constant should exist');
  const version = m[1];
  assert.match(indexHtml, new RegExp(`<title>OMAHA — Survive the Landing \\| Prototype ${version.replace('.', '\\.')}</title>`));
  assert.match(indexHtml, new RegExp(`id="hudVersion">SURVIVE THE LANDING · PROTOTYPE ${version.replace('.', '\\.')}<`));
  assert.match(indexHtml, new RegExp(`id="footerVersion">V${version.replace('.', '\\.')}<`));
  assert.doesNotMatch(indexHtml, /Prototype 4\.2/);
  assert.doesNotMatch(indexHtml, />V4\.1:/);
});

test('WebGLRenderer initialization has a graceful fallback banner and highlights Start at the bluff', () => {
  assert.match(indexHtml, /try\{renderer=new THREE\.WebGLRenderer\(/);
  assert.match(indexHtml, /catch\(err\)\{renderer=null;webglAvailable=false;showWebGLFallback\(err\);return\}/);
  assert.match(indexHtml, /id="webglBanner"[^>]*role="alert"/);
  assert.match(indexHtml, /inland\.id='inlandLink'/);
  assert.match(indexHtml, /inland\.classList\.add\('webgl-highlight'\)/);
  assert.match(indexHtml, /function startGame\(\)\{if\(!webglAvailable\)\{showWebGLFallback\(\);return\}/);
});

test('mobile HUD includes contextual BANDAGE button and touch-appropriate bleed prompt', () => {
  assert.match(indexHtml, /<button id="mobBandage" type="button" hidden>BANDAGE<\/button>/);
  assert.match(indexHtml, /mobBandage[\s\S]*?bandage\(\)/);
  assert.match(indexHtml, /BLEEDING: TAP BANDAGE/);
  assert.doesNotMatch(indexHtml, /bandage when you can \(R on keyboard\)/);
  assert.match(indexHtml, /bleed:mobile\?'You are bleeding — tap BANDAGE to apply a field dressing'/);
});

test('Service Record UI surfaces saved omahaRuns in the start overlay', () => {
  assert.match(indexHtml, /id="serviceRecord"/);
  assert.match(indexHtml, /function renderServiceRecord\(\)/);
  assert.match(indexHtml, /renderServiceRecord\(\)/);
  assert.match(indexHtml, /localStorage\.setItem\('omahaRuns',JSON\.stringify\(allRuns\)\)\}catch\(e\)\{\}renderServiceRecord\(\)/);
});
