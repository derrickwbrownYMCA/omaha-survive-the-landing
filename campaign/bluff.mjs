import * as T from 'three';
import { createExplorer } from './explorer.mjs';
import { figure } from './village-squad.mjs';
import { buildBluff } from './bluff-art.mjs';
import { tankX, tankZ, bluffY, surfaceAt, smooth } from './bluff-ground.mjs';
import { inlandIdentity } from '../squad-cast.mjs';
import { bluffLine } from './bluff-dialogue.mjs';

function valid(x, z) {
  return (
    Number.isFinite(x) &&
    Number.isFinite(z) &&
    Math.abs(x) < 7.7 &&
    z > -11.2 &&
    z < 13.36 &&
    !(Math.abs(x - tankX) < 2.04 && Math.abs(z - tankZ) < 2.12) &&
    !(Math.abs(x + 4.9) < 0.48 && (Math.abs(z + 0.35) < 0.48 || Math.abs(z - 7.4) < 0.48))
  );
}

function siteForAction(a, state) {
  if (state.node === 'start')
    return a.set.helped ? [-3.32, 6.35, 'Carry blanket'] : [1.65, -2.58, 'White pennant'];
  if (a.to === 'look') return [-5.94, 5.2, 'Overlook'];
  if (a.to === '@next') return [-3.15, -9.9, 'Village road'];
  if (a.to === 'knock') return [3.65, -3.83, 'Tap twice'];
  if (state.node === 'knock') return [-1.45, 7.85, 'Bring Webb'];
  return [1.65, -2.58, 'Rejoin squad'];
}

function blanket(scene) {
  const bundle = new T.Group();
  for (const [width, radius, color, y] of [
    [0.69, 0.128, 0xa28350, 0],
    [0.048, 0.132, 0x574534, -0.22],
    [0.048, 0.132, 0x574534, 0.22],
  ]) {
    const tube = new T.Mesh(
      new T.CylinderGeometry(radius, radius, width, 16),
      new T.MeshStandardMaterial({ color }),
    );
    tube.position.y = y;
    bundle.add(tube);
  }
  const rug = new T.Mesh(
    new T.BoxGeometry(1.94, 0.065, 1.23),
    new T.MeshStandardMaterial({ color: 0x927546 }),
  );
  rug.position.set(0.46, bluffY(0.46, -2.25) + 0.036, -2.25);
  rug.rotation.y = -0.17;
  const sheet = new T.Mesh(
    new T.BoxGeometry(0.46, 0.018, 0.33),
    new T.MeshStandardMaterial({ color: 0xf5e9b8 }),
  );
  sheet.position.y = 0.048;
  rug.add(sheet);
  scene.add(bundle, rug);
  // Two faded woven stripes and the edge of the morning roll.
  for (const x of [-0.86, -0.79, 0.79, 0.86]) {
    const stripe = new T.Mesh(new T.BoxGeometry(0.034, 0.007, 1.23),
      new T.MeshStandardMaterial({ color: 0x645039 }));
    stripe.position.set(x, 0.033, 0);
    rug.add(stripe);
  }
  return { bundle, rug, sheet };
}

const angles = {
  start: [-0.82, 12.12, 0, 0.012],
  tower: [-0.78, 1.7, -0.12, 0.082],
  look: [-2.55, 12.21, Math.PI, 0.47],
  knock: [-0.85, -0.58, Math.PI, 0.08],
};

export function exploreBluff(host, callbacks) {
  return createExplorer(host, {
    ...callbacks,
    chapterLabel: 'Level 00 &nbsp; / &nbsp; Above the wall',
    title: 'The white pennant',
    ariaLabel: 'Explore the bluff above Omaha Beach',
    fogColor: 0xf2e2cb,
    fogDensity: 0.0118,
    cameraFar: 235,
    hemiLight: [0xdfeaf2, 0xa69983, 1.82],
    sunLight: {
      color: 0xffdb9d,
      intensity: 3.14,
      pos: [-9, 12, -21],
      target: [0, 0, -1],
      range: 22,
      top: 23,
      far: 70,
    },
    cameraDistance: { desktop: 4.2, mobile: 5.6 },
    cameraLookBias: 0.32,
    defaultPitch: 0.012,
    markerInset: 66,
    setup({ scene }) {
      const animate = buildBluff(scene);
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const hero = figure(scene, 0, 0),
        porter = figure(scene, -3.32, 6.35);
      hero.squadId = 'rusk';
      porter.squadId = 'reed';
      const circle = [
        ['lyle', 1.72, -2.12],
        ['ames', -0.34, -3.55],
        ['fenn', 1.07, -3.64],
        ['pike', -1.48, -4.18],
        ['soto', -3.35, -2.6],
        ['ives', -4.45, -2],
      ].filter(([id]) => inlandIdentity(id, callbacks.crossing))
        .map(([id, x, z]) => Object.assign(figure(scene, x, z), { squadId: id }));
      const webb = figure(scene, -1.42, 12.7);
      webb.squadId = 'webb';
      const { bundle, rug, sheet } = blanket(scene);
      porter.bundle = bundle;
      const note = host.querySelector('.field-note');
      const title = host.querySelector('.land-caption b');
      const ask = document.createElement('button');
      ask.type = 'button';
      ask.className = 'bluff-check';
      ask.textContent = 'Check in';
      ask.setAttribute('aria-keyshortcuts', 'C');
      const listeners = [...circle, porter, webb];
      let state,
        defaultNote,
        nearby = null,
        checkedAt = null,
        spread = false,
        elapsed = 0,
        echoed = false;
      function checkIn() {
        if (!nearby || checkedAt !== null || !ask.isConnected) return;
        checkedAt = elapsed;
        note.textContent = bluffLine(nearby, state, true);
      }
      ask.onclick = checkIn;
      return {
        hero,
        actors: [hero, porter, ...circle, webb],
        valid,
        groundY: bluffY,
        surfaceAt,
        onCheckIn: checkIn,
        dissolve: !reduced,
        siteForAction,
        datasetKeys: ['signal', 'view'],
        cameraBlocked: (x, z) => Math.abs(x - tankX) < 1.99 && Math.abs(z - tankZ) < 2.16,
        onUpdate(s, page, saved, { placeHero, setMission, setNote }) {
          spread = !reduced && state?.node === 'start' && s.node === 'tower' && s.helped;
          nearby = null;
          checkedAt = null;
          state = s;
          host.dataset.view = s.node;
          elapsed = 0;
          echoed = false;
          title.textContent = page.place;
          const [x, z, yaw, pitch] = angles[s.node] || angles.start;
          if (saved && valid(saved.x, saved.z) && Number.isFinite(saved.yaw))
            placeHero(saved.x, saved.z, saved.yaw, saved.pitch);
          else placeHero(x, z, yaw, pitch);
          const first = s.node === 'start',
            answer = s.node === 'knock';
          const waiting = s.beachRun?.returnedKnock && !s.foundWebb;
          host.dataset.signal = s.foundWebb
            ? 'reunited'
            : answer
              ? 'answer'
              : waiting
                ? 'heard'
                : 'quiet';
          // Leave the line of sight down the bank clear as Webb comes up.
          porter.group.position.set(...(first || !s.helped ? [-3.32, 0, 6.35]
            : answer ? [-2.38, 0, -1.58] : [-0.82, 0, -2.15]));
          porter.group.rotation.y = first || !s.helped ? 0.25 : answer ? 0.12 : 1.32;
          const pos = porter.group.position;
          pos.y = bluffY(pos.x, pos.z);
          bundle.visible = first || !s.helped;
          rug.visible = !first && s.helped;
          rug.scale.x = 1;
          rug.position.x = 0.46;
          sheet.visible = true;
          for (const a of circle) {
            const p = a.group.position;
            p.y = bluffY(p.x, p.z);
            a.group.lookAt(0.41, p.y, -1.53);
          }
          webb.group.visible = answer || Boolean(s.foundWebb);
          webb.group.position.set(...(answer ? [-1.45, 0, 12.95] : [0.52, 0, -0.97]));
          const w = webb.group.position;
          w.y = bluffY(w.x, w.z);
          webb.group.rotation.y = Math.PI;
          setMission(page.objective);
          const count = s.beachRun?.soldiersHelped;
          const atLook = count
            ? 'You helped ' + count + (count === 1 ? ' man' : ' men') + ' on the way here.'
            : 'You can see the whole crossing from here.';
          setNote(
            first
              ? (porter.squadId === 'reed' ? 'Cal Reed  ·  ' : '') + '“Could you take this end? My hand won’t close.”'
              : answer
                ? 'You tap the tank twice. Listen.'
                : s.node === 'look'
                  ? atLook
                  : s.foundWebb
                    ? 'Webb signs the roll. Three names are still missing.'
                    : waiting
                      ? 'Two faint taps come from below the bank.'
                      : (s.helped ? 'The blanket makes a dry place to write. ' : '') +
                        'No answer from Ellis, Bell or Lane.',
          );
          defaultNote = note.textContent;
        },
        onTick(dt, { clock }) {
          animate(clock);
          elapsed += dt;
          const origin = porter.group.position,
            player = hero.group.position;
          // The first visit shows Reed laying the blanket out. Restoring the
          // checkpoint shows the finished action, never a second handoff.
          let stoop = 0;
          if (spread) {
            const width = 0.08 + 0.92 * smooth(0.3, 1.34, elapsed);
            rug.scale.x = width;
            rug.position.x = 0.46 - (1 - width) * 0.94;
            sheet.visible = elapsed > 1.32;
            stoop = smooth(0, 0.47, elapsed) * (1 - smooth(1.03, 1.98, elapsed));
            if (elapsed > 2) spread = false;
          }
          let speaker = null, nearest = 2.15;
          if (state.node === 'tower' && elapsed > 0.8) {
            for (const a of listeners) {
              if (!a.group.visible || (a === porter && !state.helped)) continue;
              const { x, z } = a.group.position;
              const d = Math.hypot(player.x - x, player.z - z);
              if (d < nearest) {
                speaker = a.squadId;
                nearest = d;
              }
            }
          }
          if (nearby !== speaker) {
            nearby = speaker;
            checkedAt = null;
            note.textContent = nearby ? bluffLine(nearby, state) : defaultNote;
            if (nearby) note.append(ask);
          }
          // Moving dismisses the objective caption. A nearby conversation
          // stays readable even if the player took another step toward it.
          if (nearby && note.hidden) note.hidden = false;
          const nod = checkedAt === null || reduced ? 0 : Math.sin(Math.PI * smooth(0.05, 0.91, elapsed - checkedAt));
          for (const a of circle) {
            const { x, z } = a.group.position;
            const distance = Math.hypot(player.x - x, player.z - z);
            const angle = Math.atan2(player.x - x, player.z - z) - a.group.rotation.y;
            a.animate(dt, 0, {
              look: distance < 4 && Math.cos(angle) > 0 ? Math.sin(angle) * 0.65 : 0,
              nod: nearby === a.squadId ? nod : 0,
            });
          }
          const angle = Math.atan2(player.x - origin.x, player.z - origin.z) - porter.group.rotation.y;
          const look = Math.atan2(Math.sin(angle), Math.cos(angle));
          porter.animate(dt, 0, {
            look: Math.abs(look) < 1.5 ? look * 0.66 : 0, stoop,
            nod: nearby === porter.squadId ? nod : 0,
          });
          if (!webb.group.visible) return;
          const arriving = state.node === 'knock';
          if (arriving && !echoed && elapsed >= 1.16) {
            echoed = true;
            callbacks.audio?.playCue('echo');
            note.textContent = 'Two knocks in reply. “Noah Webb! I was in the next boat.”';
            note.hidden = false;
          }
          const p = webb.group.position;
          const speed = arriving && echoed && p.z > 7.85 ? 1.56 : 0;
          if (arriving) p.z = Math.max(7.85, p.z - speed * dt);
          p.y = bluffY(p.x, p.z);
          webb.setWaving?.(arriving && echoed);
          webb.animate(dt, speed, { nod: nearby === 'webb' ? nod : 0 });
        },
      };
    },
  });
}
