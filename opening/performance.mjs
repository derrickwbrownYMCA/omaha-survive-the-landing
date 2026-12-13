// The cast shares the simulation clock with the rail and captions. All values
// are absolute pose weights so a pause, a seek and a replay give the same face.
import { FIRST_KNOCK, GAP } from './rail.mjs';

function ease(x) {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
}
function pulse(t, start, end, fade = 0.24) {
  return ease((t - start) / fade) * ease((end - t) / fade);
}

// Hand-timed stresses and rests in the opening lines. Leave the lips closed
// on the two beats. The intake of breath starts before the head turns.
const question = [0.94, 1.4, 1.69, 1.94, 2.25, 2.48, 2.84, 3.2];
const answer = [4.09, 4.37, 4.95, 5.22, 5.54, 5.85, 6.28];
const heard = [0.12, 0.41, 0.9, 1.17, 1.43, 1.79, 2.08];
function speak(time, beats) {
  let weight = 0;
  for (let i = 0; i < beats.length; i++) {
    weight += (i % 3 === 0 ? 1 : 0.7) * pulse(time, beats[i] - 0.09, beats[i] + 0.14, 0.1);
  }
  return Math.min(1, weight);
}

export function performanceAt(id, time, reply, out) {
  const reed = id === 'reed', lyle = id === 'lyle';
  out.set(0, 0, 0, 0);
  if (time >= 10 || (!reed && !lyle)) return;
  const since = reply == null ? -1 : time - reply;
  const heardYou = since >= 0;
  const relief = heardYou ? pulse(since, 0.12, 4, 0.55) : 0;
  // brow furrow, lip separation, lift at the corners, lateral eye movement
  out.x = (lyle ? pulse(time, 0.05, 8.7, 0.7) : 0.7 * pulse(time, 1.8, 7.3)) * (1 - 0.9 * relief);
  out.y = lyle ? speak(time, question) : heardYou ? speak(since, heard) : speak(time, answer);
  out.z = lyle ? relief * 0.86 : relief + 0.28 * pulse(time, 1.9, 3.15);
  const lead = lyle ? FIRST_KNOCK - GAP : 1.86;
  out.w = (lyle ? 1 : -1) * pulse(time, lead, lead + 0.86, 0.19)
    + (lyle ? -0.84 : 0.58) * pulse(since, 0.03, 1.02, 0.18);
  out.y *= ease((10 - time) / 0.3);
  out.z *= ease((10 - time) / 0.3);
  out.w *= ease((10 - time) / 0.3);
}

// Deform the fitted skin in its local millimetre-scale envelope, before the
// skeleton transforms it. Never modify the shared source geometry.
export const expressionShader = `
if (rzPart == 5. && position.z > .048 && position.y > 1.55) {
  float x = abs(position.x);
  float y = position.y;
  float brow = (1. - smoothstep(.003,.011,abs(y - 1.685)))
             * (1. - smoothstep(.022,.056,x));
  transformed.y -= .0036 * rzFace.x * brow;
  transformed.x -= sign(position.x) * .0014 * rzFace.x * brow;
  float eye = (1. - smoothstep(.004,.008,abs(y - 1.669)))
            * (1. - smoothstep(.004,.015,abs(x - .032)));
  transformed.x += .0028 * rzFace.w * eye * (1. - rzBlink);
  float corner = smoothstep(.004,.025,x) * (1. - smoothstep(.025,.046,x));
  transformed.y += .0036 * rzFace.z * corner * (1. - smoothstep(.004,.018,abs(y - 1.605)));
  float jaw = (1. - smoothstep(1.604,1.607,y)) * smoothstep(1.55,1.577,y)
            * (1. - smoothstep(.012,.045,x));
  transformed.y -= .0048 * rzFace.y * jaw;
  transformed.z -= .0016 * rzFace.y * jaw;
}`;
