// Playwright fixture for the local game and the locked Three.js dependency.
import assert from 'node:assert/strict';
import { extname, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const three = resolve(import.meta.dirname, 'node_modules/three');
const mime = {
  '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.css': 'text/css', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.webp': 'image/webp',
};

async function serve(route, dir, pathname) {
  const file = resolve(dir, '.' + decodeURIComponent(pathname));
  assert(file.startsWith(dir + sep), 'path outside checkout fixture');
  try { await route.fulfill({ path: file, contentType: mime[extname(file)] || 'application/octet-stream' }); }
  catch { await route.fulfill({ status: 404, body: 'not found' }); }
}

export async function checkout(page, subject = root) {
  await page.route('http://checkout.test/**', route => {
    const path = new URL(route.request().url()).pathname;
    return serve(route, subject, path.endsWith('/') ? path + 'index.html' : path);
  });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.165.0/**', route => {
    const asset = new URL(route.request().url()).pathname.split('three@0.165.0')[1];
    return serve(route, three, asset);
  });
}
