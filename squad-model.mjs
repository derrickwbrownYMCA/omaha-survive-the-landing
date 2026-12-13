import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { trimMannequin } from './soldier-portrait.mjs';

// The standalone review file carries the same self-contained GLB as the website.
// Decode it locally so the preview never has to fetch a multi-megabyte data URL.
function decodeEmbeddedModel(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text).buffer;
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

async function downloadModel(retry) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(new URL('./assets/models/gi.glb', import.meta.url), {
      signal: controller.signal,
      cache: retry ? 'reload' : 'default',
    });
    if (!response.ok) throw new Error('Squad download failed (HTTP ' + response.status + ')');
    return await response.arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}

export async function loadSquadModel(retry = false) {
  const embedded = document.getElementById('squadGLB');
  const data = embedded ? decodeEmbeddedModel(embedded.textContent) : await downloadModel(retry);
  // Some static hosts serve an HTML fallback with a successful HTTP status.
  if (data.byteLength < 12 || new DataView(data).getUint32(0, true) !== 0x46546c67) {
    throw new Error('Expected a binary glTF squad model');
  }
  const model = await new GLTFLoader().parseAsync(data, '');
  model.scene.traverse(node => {
    if (node.isSkinnedMesh) trimMannequin(node.geometry);
  });
  return model;
}
