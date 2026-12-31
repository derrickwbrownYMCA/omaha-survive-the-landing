import { morning } from './morning.mjs';
export { prepareLandscape } from './normandy-materials.mjs';
import * as T from 'three';
import { buildGreen } from './village-art.mjs';
import { figure } from './village-squad.mjs';
import { createExplorer, stepFollower } from './explorer.mjs';
import { DISPATCH_BY_ID } from './dispatches.mjs';

function buildRadioProp(scene, x, z) {
  const g = new T.Group();
  g.position.set(x, 0, z);
  g.rotation.y = 0.42;
  const body = new T.Mesh(
    new T.BoxGeometry(0.32, 0.42, 0.18),
    new T.MeshStandardMaterial({ color: 0x4b5642, roughness: 0.88 }),
  );
  body.position.y = 0.21;
  body.castShadow = true;
  g.add(body);
  const dial = new T.Mesh(
    new T.BoxGeometry(0.18, 0.08, 0.03),
    new T.MeshStandardMaterial({ color: 0x262b24, roughness: 0.6 }),
  );
  dial.position.set(0, 0.34, 0.09);
  g.add(dial);
  const antenna = new T.Mesh(
    new T.CylinderGeometry(0.008, 0.011, 1.05, 6),
    new T.MeshStandardMaterial({ color: 0x3b3e39, metalness: 0.4, roughness: 0.5 }),
  );
  antenna.position.set(0.11, 0.92, -0.02);
  antenna.rotation.z = -0.06;
  g.add(antenna);
  const handset = new T.Mesh(
    new T.BoxGeometry(0.06, 0.24, 0.06),
    new T.MeshStandardMaterial({ color: 0x2a2d28, roughness: 0.75 }),
  );
  handset.position.set(-0.21, 0.14, 0.06);
  handset.rotation.z = 0.45;
  g.add(handset);
  scene.add(g);

  const beacon = new T.Mesh(
    new T.OctahedronGeometry(0.09, 0),
    new T.MeshStandardMaterial({
      color: 0xf4cf7b,
      emissive: 0xc28a2e,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    }),
  );
  beacon.position.set(x, 0.72, z);
  scene.add(beacon);
  return { group: g, beacon };
}

const sites = {
  farm: [-6.6, -2.9, 'Farmhouse'],
  church: [6.5, -7.9, 'Church gate'],
  pump: [0.32, 1.68, 'Old pump'],
  'village-exit': [0.3, -12, 'Village edge'],
  '@next': [0.4, -15.4, 'Old crossing'],
};
const site = (node) => sites[node.split('-after-')[0]] || [-1, 8, 'Green'];

export function explore(host, callbacks) {
  return createExplorer(host, {
    ...callbacks,
    companions: [['pike', 1.95, 6.45, -0.8], ['fenn', 2.85, 6.8, -1.5]],
    chapterLabel: 'Chapter I &nbsp; / &nbsp; The Missing Three',
    title: 'Alder Hollow',
    ariaLabel: 'Explore Alder Hollow in 3D',
    ...morning,
    cameraFar: 150,
    moveSpeed: 3.35,
    interactRadius: 2.0,
    markerHeight: 2.18,
    pitchMin: -0.06,
    pitchMax: 0.65,
    defaultPitch: 0.13,
    cameraDistance: { mobile: 4.5, desktop: 3.45 },
    cameraPitchOffset: 0.12,
    cameraLookAhead: 2.8,
    cameraLookBias: 0.23,
    cameraPitchLook: 1.9,
    cameraMinArm: 0.7,
    cameraStep: 0.25,
    setup({ scene }) {
      const time = { value: 0 };
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const valid = buildGreen(scene, time);
      const radioProp = buildRadioProp(scene, -8.55, 4.2);
      const [hero, ellis, bell] = [
        figure(scene, -1, 8),
        figure(scene, -6.6, -3.3),
        figure(scene, 6.6, -8.75),
      ];
      hero.squadId = 'rusk';
      ellis.squadId = 'ellis';
      bell.squadId = 'bell';
      hero.group.rotation.y = Math.PI;
      let follower = null,
        trail = [];

      return {
        hero,
        actors: [hero, ellis, bell],
        valid,
        dispatches: [
          {
            ...DISPATCH_BY_ID['ch1-radio'],
            x: -8.55,
            z: 4.2,
            baseY: 0,
            markerOffset: 1.2,
            label: 'Field Radio',
            beacon: radioProp.beacon,
          },
        ],
        cameraBlocked: (xx, zz) =>
          Math.abs(xx) < 10 && zz <= 11 && zz >= -16 && !valid(xx, zz),
        siteForAction: (a) => site(a.to),
        onUpdate(s, page, saved, { placeHero, setNote, setMission }) {
          const [x, z] = site(s.node);
          const restore = saved && valid(saved.x, saved.z);
          const yaw =
            restore && Number.isFinite(saved.yaw)
              ? saved.yaw
              : s.node.startsWith('farm')
                ? -1.12
                : s.node.startsWith('church')
                  ? 1.14
                  : 0;
          placeHero(
            restore ? saved.x : x,
            restore ? saved.z : z,
            yaw,
            restore ? saved.pitch : undefined,
          );
          trail = [];
          follower =
            s.companion === 'Ellis'
              ? ellis
              : s.companion === 'Bell'
                ? bell
                : null;
          const p = hero.group.position;
          for (const a of [ellis, bell]) {
            a.group.visible = !follower || a === follower;
            if (a === follower) {
              a.group.position.set(p.x + 0.85, 0, p.z + 0.7);
              a.group.rotation.y = hero.group.rotation.y;
            } else {
              a.group.rotation.y = a === ellis ? 0.68 : -0.64;
            }
          }
          setNote(
            s.node === 'start'
              ? ''
              : {
                  pump: 'A strip of blue cloth. Lane’s tracks lead to the old crossing.',
                  farm: 'Ellis joins you. Bell has gone on to the schoolhouse.',
                  church: 'Bell joins you. Ellis has gone on to the schoolhouse.',
                  'village-exit': `The prints match. You and ${s.companion} have found Lane’s trail.`,
                }[s.node] || 'The other friend has already gone to the schoolhouse.',
          );
          setMission(
            (follower ? `With ${s.companion} · ` : '') + page.objective,
          );
        },
        onTick(dt, { moved, jogging, p, clock }) {
          if (!still) time.value = clock;
          if (
            moved > 0.0001 &&
            follower &&
            (!trail.length ||
              Math.hypot(p.x - trail.at(-1).x, p.z - trail.at(-1).z) > 0.24)
          ) {
            trail.push({ x: p.x, z: p.z });
          }
          for (const a of [ellis, bell]) {
            const speed =
              a === follower
                ? stepFollower(a, trail, dt, () => 0, jogging ? 6.0 : 4.2, 0.2)
                : 0;
            if (a.group.visible)
              a.animate(dt, speed, { jogging: speed > 4.15 });
          }
        },
      };
    },
  });
}
