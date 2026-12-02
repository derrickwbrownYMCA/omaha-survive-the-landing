import { buildGreen } from './village-art.mjs';
import { figure } from './village-squad.mjs';
import { createExplorer, stepFollower } from './explorer.mjs';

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
    chapterLabel: 'Chapter I &nbsp; / &nbsp; The Missing Three',
    title: 'Alder Hollow',
    ariaLabel: 'Explore Alder Hollow in 3D',
    fogColor: 0xd3ceba,
    fogDensity: 0.019,
    cameraFar: 150,
    hemiLight: [0xfff4da, 0x918468, 1.68],
    sunLight: {
      color: 0xffe2ba,
      intensity: 2.25,
      pos: [-18, 27, 14],
      target: [0, 0, -5],
      range: 21,
      top: 23,
      far: 70,
      bias: 0.023,
    },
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
      const valid = buildGreen(scene);
      const [hero, ellis, bell] = [
        figure(scene, -1, 8, 0x938976),
        figure(scene, -6.6, -3.3, 0x878574),
        figure(scene, 6.6, -8.75, 0x777961),
      ];
      hero.group.rotation.y = Math.PI;
      let follower = null,
        trail = [];

      return {
        hero,
        actors: [hero, ellis, bell],
        valid,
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
        onTick(dt, { moved, p }) {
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
              a === follower ? stepFollower(a, trail, dt, () => 0, 4.0, 0.2) : 0;
            if (a.group.visible) a.animate(dt, speed);
          }
        },
      };
    },
  });
}
