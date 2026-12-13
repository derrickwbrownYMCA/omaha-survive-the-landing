// Playable 3D Chapter 4: Dawn Departure (Normandy crossroads courtyard).
// Uses the shared 3D explorer (`explorer.mjs`) and cached `gi.glb` squad loader
// (`village-squad.mjs`) with branch-specific squad dialogue and idling Jeep audio.

import { buildDawnScene } from './dawn-art.mjs';
import { figure } from './village-squad.mjs';
import { createExplorer, lerpAngle } from './explorer.mjs';
import { getBranchDialogue } from './ch4.mjs';

const nodeSpawns = {
  start: [-0.2, 4.6, 0],
  ellis: [-4.6, 0.8, 1.35],
  bell: [2.1, 3.4, -1.25],
  lane: [-0.6, -4.6, 0.15],
};

function actionSite(a) {
  if (a.to === 'ellis') return [-6.3, 0.6, 'Ellis · Stone wall'];
  if (a.to === 'bell') return [3.2, 3.2, 'Bell · Supply crates'];
  if (a.to === 'lane') return [-0.9, -6.2, 'Lane · Signpost'];
  if (a.to === 'complete') return [2.5, -3.5, 'Move Out · Jeep'];
  return [-0.2, 4.6, 'Courtyard'];
}

export function exploreDawn(host, callbacks) {
  return createExplorer(host, {
    ...callbacks,
    companions: [['fenn', -2.1, 2.45, 0.6], ['pike', -2.95, 2.92, 1.28]],
    chapterLabel: 'Chapter IV &nbsp; / &nbsp; Dawn Departure',
    title: 'Normandy Crossroads',
    ariaLabel: 'Explore the Normandy dawn crossroads courtyard in 3D',
    fogColor: 0xe6cda6,
    fogDensity: 0.017,
    cameraFar: 145,
    hemiLight: [0xffe7bd, 0x806f58, 1.58],
    sunLight: {
      color: 0xffc97a,
      intensity: 2.35,
      pos: [24, 14, -18],
      target: [0, 0, -2],
      range: 24,
      top: 24,
      far: 80,
      bias: 0.022,
    },
    moveSpeed: 3.45,
    interactRadius: 2.35,
    markerHeight: 2.2,
    pitchMin: -0.08,
    pitchMax: 0.62,
    defaultPitch: 0.12,
    cameraDistance: { mobile: 4.4, desktop: 3.4 },
    cameraPitchOffset: 0.11,
    cameraLookAhead: 2.8,
    cameraLookBias: 0.24,
    cameraPitchLook: 1.85,
    cameraMinArm: 0.85,
    cameraStep: 0.25,
    setup({ scene }) {
      const { valid, groundY, updateProps, updateAtmosphere } =
        buildDawnScene(scene);

      // All 5 squad figures present at the dawn crossroads:
      // player, Ellis (stone wall), Bell (supply crates), Lane (signpost), straggler (Jeep).
      const [hero, ellis, bell, lane, straggler] = [
        figure(scene, -0.2, 4.6),
        figure(scene, -6.5, 0.5),
        figure(scene, 2.75, 2.15),
        figure(scene, -0.9, -6.5),
        figure(scene, 3.1, -3.5),
      ];
      hero.squadId = 'rusk';
      ellis.squadId = 'ellis';
      bell.squadId = 'bell';
      lane.squadId = 'lane';
      straggler.squadId = 'reed';
      hero.group.rotation.y = Math.PI;

      function placeOnGround(actor, x, z, rotY) {
        actor.group.position.set(x, groundY(x, z), z);
        if (rotY !== undefined) actor.group.rotation.y = rotY;
      }

      placeOnGround(ellis, -6.5, 0.5, 1.45);
      placeOnGround(bell, 3.35, 3.25, -1.75);
      placeOnGround(lane, -0.9, -6.5, 0.12);
      placeOnGround(straggler, 2.8, -3.6, -0.82);

      return {
        hero,
        actors: [hero, ellis, bell, lane, straggler],
        valid,
        groundY,
        datasetKeys: [
          'companion',
          'route',
          'helped',
          'rollEntry',
          'spoke',
          'beachWeapon',
        ],
        cameraBlocked: (xx, zz) =>
          xx > -10.5 && xx < 10.5 && zz <= 10.5 && zz >= -11.8 && !valid(xx, zz),
        siteForAction: actionSite,
        onUpdate(s, page, saved, { placeHero, setNote, setMission }) {
          const companionName = s.companion === 'Bell' ? 'Bell' : 'Ellis';
          const route = s.route === 'split' ? 'split' : 'together';
          const helped = Boolean(s.helped);
          const rollEntry = s.rollEntry === 'roll' ? 'roll' : 'orchard';
          const spoke = s.dawnSpoke || {};

          host.dataset.companion = companionName;
          host.dataset.route = route;
          host.dataset.helped = String(helped);
          host.dataset.rollEntry = rollEntry;
          host.dataset.spoke = ['Ellis', 'Bell', 'Lane']
            .filter((n) => spoke[n])
            .join(',');
          if (s.beachRun?.weapon) host.dataset.beachWeapon = s.beachRun.weapon;
          else delete host.dataset.beachWeapon;

          updateProps({ helped, route, companion: companionName });

          const [sx, sz, syaw] = nodeSpawns[s.node] || nodeSpawns.start;
          const restore = saved && valid(saved.x, saved.z);
          const px = restore ? saved.x : sx,
            pz = restore ? saved.z : sz;
          const yaw =
            restore && Number.isFinite(saved.yaw) ? saved.yaw : syaw;
          placeHero(px, pz, yaw, restore ? saved.pitch : undefined);

          if (s.node === 'ellis') {
            setNote(getBranchDialogue(s, 'Ellis'));
          } else if (s.node === 'bell') {
            setNote(getBranchDialogue(s, 'Bell'));
          } else if (s.node === 'lane') {
            setNote(getBranchDialogue(s, 'Lane'));
          } else {
            setNote(
              'Golden mist lifts over the courtyard. Speak with Ellis, Bell, and Lane—or head to the Jeep to move out.',
            );
          }

          const spokeCount = ['Ellis', 'Bell', 'Lane'].filter(
            (n) => spoke[n],
          ).length;
          setMission(
            `All present (${spokeCount}/3 spoken) · ${page.objective}`,
          );
        },
        onTick(dt, { p, yaw }) {
          updateAtmosphere(dt);
          if (callbacks.audio) {
            // Parked idling Jeep sits at (4.9, -2.4).
            const dxJeep = 4.9 - p.x;
            const dzJeep = -2.4 - p.z;
            const jeepDist = Math.hypot(dxJeep, dzJeep);
            const jeepPan =
              jeepDist > 0.01
                ? (dxJeep * Math.cos(yaw) - dzJeep * Math.sin(yaw)) / jeepDist
                : 0;
            callbacks.audio.updateSpatial({ jeepDist, jeepPan });
          }

          for (const a of [ellis, bell, lane, straggler]) {
            const av = a.group.position;
            const dist = Math.hypot(p.x - av.x, p.z - av.z);
            if (dist < 5.5) {
              const targetYaw = Math.atan2(p.x - av.x, p.z - av.z);
              a.group.rotation.y = lerpAngle(
                a.group.rotation.y,
                targetYaw,
                1 - Math.exp(-5 * Math.max(dt, 0.001)),
              );
            }
            a.animate(dt, 0, {});
          }
        },
      };
    },
  });
}
