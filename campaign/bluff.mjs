import * as T from 'three';
import { createExplorer } from './explorer.mjs';
import { figure } from './village-squad.mjs';
import { buildBluff, tankX, tankZ } from './bluff-art.mjs';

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
  rug.position.set(0.46, 0.052, -2.25);
  rug.rotation.y = -0.17;
  const sheet = new T.Mesh(
    new T.BoxGeometry(0.46, 0.018, 0.33),
    new T.MeshStandardMaterial({ color: 0xf5e9b8 }),
  );
  sheet.position.y = 0.048;
  rug.add(sheet);
  scene.add(bundle, rug);
  return { bundle, rug };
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
    fogColor: 0xefdbb9,
    fogDensity: 0.009,
    cameraFar: 235,
    hemiLight: [0xfff2ce, 0x9e8a6f, 1.75],
    sunLight: {
      color: 0xffda9b,
      intensity: 2.8,
      pos: [-14, 18, -16],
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
      const hero = figure(scene, 0, 0),
        porter = figure(scene, -3.32, 6.35);
      const circle = [
        [1.72, -2.12],
        [-0.34, -3.55],
        [1.07, -3.64],
      ].map(([x, z]) => figure(scene, x, z));
      const webb = figure(scene, -1.42, 12.7);
      const { bundle, rug } = blanket(scene);
      porter.bundle = bundle;
      const note = host.querySelector('.field-note');
      const title = host.querySelector('.land-caption b');
      let state,
        elapsed = 0,
        echoed = false;
      return {
        hero,
        actors: [hero, porter, ...circle, webb],
        valid,
        siteForAction,
        datasetKeys: ['signal', 'view'],
        cameraBlocked: (x, z) => Math.abs(x - tankX) < 1.99 && Math.abs(z - tankZ) < 2.16,
        onUpdate(s, page, saved, { placeHero, setMission, setNote }) {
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
          porter.group.position.set(...(first || !s.helped ? [-3.32, 0, 6.35] : [-0.82, 0, -2.15]));
          porter.group.rotation.y = first || !s.helped ? 0.25 : 1.32;
          bundle.visible = first || !s.helped;
          rug.visible = !first && s.helped;
          for (const a of circle) a.group.lookAt(0.41, 0, -1.53);
          webb.group.visible = answer || Boolean(s.foundWebb);
          webb.group.position.set(...(answer ? [-1.45, 0, 12.95] : [0.52, 0, -0.97]));
          webb.group.rotation.y = Math.PI;
          setMission(page.objective);
          const count = s.beachRun?.soldiersHelped;
          const atLook = count
            ? 'You helped ' + count + (count === 1 ? ' man' : ' men') + ' on the way here.'
            : 'You can see the whole crossing from here.';
          setNote(
            first
              ? '“Could you take this end? My hand won’t close.”'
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
        },
        onTick(dt, { clock }) {
          animate(clock);
          elapsed += dt;
          for (const a of circle) a.animate(dt, 0);
          const origin = porter.group.position,
            player = hero.group.position;
          const angle = Math.atan2(player.x - origin.x, player.z - origin.z) - porter.group.rotation.y;
          const look = Math.atan2(Math.sin(angle), Math.cos(angle));
          porter.animate(dt, 0, { look: Math.abs(look) < 1.5 ? look * 0.66 : 0 });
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
          webb.setWaving?.(arriving && echoed);
          webb.animate(dt, speed);
        },
      };
    },
  });
}
