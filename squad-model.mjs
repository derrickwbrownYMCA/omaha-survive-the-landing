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

async function downloadModel(retry, file, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(new URL('./assets/models/' + file, import.meta.url), {
      signal: controller.signal,
      cache: retry ? 'reload' : 'default',
    });
    if (!response.ok) throw new Error('Squad download failed (HTTP ' + response.status + ')');
    return await response.arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}

async function parseModel(retry, elementId, file, timeout) {
  const embedded = document.getElementById(elementId);
  const data = embedded ? decodeEmbeddedModel(embedded.textContent) : await downloadModel(retry, file, timeout);
  // Some static hosts serve an HTML fallback with a successful HTTP status.
  if (data.byteLength < 12 || new DataView(data).getUint32(0, true) !== 0x46546c67) {
    throw new Error('Expected a binary glTF squad model');
  }
  return new GLTFLoader().parseAsync(data, '');
}

export async function loadSquadModel(retry = false) {
  // Optional close-up detail must never prevent the fully rigged intro.
  const faces = parseModel(retry, 'facesGLB', 'squad-faces.glb', 5000)
    .then(asset => asset.scene)
    .catch(() => null);
  const model = await parseModel(retry, 'squadGLB', 'gi.glb', 20000);
  model.heads = await faces;
  model.scene.traverse(node => {
    if (node.isSkinnedMesh) trimMannequin(node.geometry);
  });
  return model;
}
