import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = join(import.meta.dirname, '..');
const core = 'build/three.module.min.js';
const addons = 'examples/jsm/';

test('Landing and field book resolve the same local engine under a project subpath', () => {
  const base = new URL('https://preview.test/omaha/');
  for (const page of ['index.html', 'campaign/index.html']) {
    const html = readFileSync(join(root, page), 'utf8');
    const map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
    assert.ok(map, 'Import map missing in ' + page);
    const { imports } = JSON.parse(map[1]);
    const url = new URL(page, base);
    assert.equal(new URL(imports.three, url).href, new URL('vendor/three/' + core, base).href);
    assert.equal(new URL(imports['three/addons/'], url).href, new URL('vendor/three/' + addons, base).href);
  }
});

test('Shipped Three.js runtime and license match the locked package', () => {
  for (const file of [
    'LICENSE',
    core,
    addons + 'loaders/GLTFLoader.js',
    addons + 'utils/BufferGeometryUtils.js',
    addons + 'utils/SkeletonUtils.js',
  ]) {
    const installed = readFileSync(join(import.meta.dirname, 'node_modules/three', file));
    const shipped = readFileSync(join(root, 'vendor/three', file));
    assert.ok(installed.equals(shipped), 'Copy the locked Three.js file into vendor/three/' + file);
  }
});
