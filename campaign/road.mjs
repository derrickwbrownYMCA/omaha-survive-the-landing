import * as T from 'three';
import { buildRoad, streamCenterZ } from './road-art.mjs';
import { figure } from './village-squad.mjs';
import { createExplorer, stepFollower } from './explorer.mjs';

const sites = {
  start: [0, 11.2, 'Flooded lane'],
  'long-road': [-7.5, 4.5, 'Inland road'],
  ridge: [-15.5, -8.5, 'Pine rise'],
  orchard: [-8.0, -19.0, 'Far orchard'],
  'split-path': [7.5, 4.5, 'Bank path'],
  'meeting-place': [5.5, -17.5, 'Old gate'],
  signal: [1.2, -14.5, 'Open clearing'],
  lookout: [12.5, -16.0, 'Lookout rise'],
  reunited: [0, -22.5, 'Old gate'],
  '@next': [0, -29.5, 'Schoolhouse road'],
};

const defaultYaw = {
  start: 0,
  'long-road': 0.38,
  ridge: -0.65,
  orchard: -1.15,
  'split-path': 0.12,
  'meeting-place': 1.15,
  signal: 1.84,
  lookout: 1.77,
  reunited: 0,
};

const site = (node) => sites[node] || sites.start;

export function exploreRoad(host, callbacks) {
  return createExplorer(host, {
    ...callbacks,
    chapterLabel: 'Chapter II &nbsp; / &nbsp; The Long Road',
    title: 'The Long Road',
    ariaLabel: 'Explore The Long Road in 3D',
    fogColor: 0xd3ceba,
    fogDensity: 0.0145,
    cameraFar: 170,
    hemiLight: [0xfff4da, 0x8a7e63, 1.72],
    sunLight: {
      color: 0xffe2ba,
      intensity: 2.25,
      pos: [-22, 32, 16],
      target: [0, 0, -10],
      range: 30,
      top: 30,
      far: 90,
      bias: 0.025,
    },
    moveSpeed: 3.55,
    interactRadius: 2.65,
    markerHeight: 2.25,
    pitchMin: -0.08,
    pitchMax: 0.65,
    defaultPitch: 0.14,
    cameraDistance: { mobile: 4.6, desktop: 3.6 },
    cameraPitchOffset: 0.14,
    cameraLookAhead: 3.0,
    cameraLookBias: 0.22,
    cameraPitchLook: 1.85,
    cameraMinArm: 0.85,
    cameraStep: 0.3,
    setup({ scene }) {
      const { valid, groundY, updateWater } = buildRoad(scene);
      const [hero, ellis, bell] = [
        figure(scene, 0, 10.2, 0x938976),
        figure(scene, -1.0, 9.6, 0x878574),
        figure(scene, 1.0, 9.6, 0x777961),
      ];
      hero.group.rotation.y = Math.PI;

      // Signal cloth held up by the companion when answering across the flooded valley.
      const waveCloth = new T.Mesh(
        new T.BoxGeometry(0.1, 0.42, 0.32),
        new T.MeshStandardMaterial({
          color: 0xf4ebd2,
          emissive: 0x3b3526,
          roughness: 0.9,
        }),
      );
      waveCloth.visible = false;
      scene.add(waveCloth);

      let companionActor = ellis,
        companionMode = 'follow',
        trail = [];

      function placeOnGround(actor, x, z, rotY) {
        actor.group.position.set(x, groundY(x, z), z);
        if (rotY !== undefined) actor.group.rotation.y = rotY;
      }

      return {
        hero,
        actors: [hero, ellis, bell],
        valid,
        groundY,
        datasetKeys: ['companion', 'route'],
        cameraBlocked: (xx, zz) =>
          xx > -21 &&
          xx < 19 &&
          zz <= 14.5 &&
          zz >= -33 &&
          !valid(xx, zz) &&
          Math.abs(zz - streamCenterZ(xx)) >= 2.65,
        siteForAction: (a) => site(a.to),
        onUpdate(s, page, saved, { placeHero, setNote, setMission }) {
          const companionName = s.companion === 'Bell' ? 'Bell' : 'Ellis';
          companionActor = companionName === 'Bell' ? bell : ellis;
          ellis.group.visible = companionActor === ellis;
          bell.group.visible = companionActor === bell;
          host.dataset.companion = companionName;
          host.dataset.route = s.route || 'choosing';

          const [sx0, sz0] = site(s.node);
          const restore = saved && valid(saved.x, saved.z);
          const px = restore ? saved.x : sx0,
            pz = restore ? saved.z : sz0;
          const yaw =
            restore && Number.isFinite(saved.yaw)
              ? saved.yaw
              : (defaultYaw[s.node] ?? 0);
          placeHero(px, pz, yaw, restore ? saved.pitch : undefined);

          trail = [];
          waveCloth.visible = false;

          const splitAlone = ['split-path', 'meeting-place'].includes(s.node);
          const splitAnswering = ['signal', 'lookout'].includes(s.node);
          if (splitAlone) {
            companionMode = s.node === 'split-path' ? 'far-walk' : 'far-wait';
            const cx = s.node === 'split-path' ? -13.2 : -15.4,
              cz = s.node === 'split-path' ? -1.5 : -10.8;
            placeOnGround(companionActor, cx, cz, 1.35);
          } else if (splitAnswering) {
            companionMode = 'far-wave';
            const cx = -10.8,
              cz = -11.2;
            const face = Math.atan2(px - cx, pz - cz);
            placeOnGround(companionActor, cx, cz, face);
            waveCloth.visible = true;
          } else {
            companionMode = 'follow';
            const ox = valid(px + 1.05, pz + 0.85) ? px + 1.05 : px - 1.05;
            const oz = valid(ox, pz + 0.85) ? pz + 0.85 : pz;
            placeOnGround(companionActor, ox, oz, hero.group.rotation.y);
          }

          const notes = {
            start: `The bridge is washed out. ${companionName} waits for your call: inland together or split to the far gate.`,
            'long-road': `${companionName} keeps pace beside you up the wide inland switchback.`,
            ridge: `Wind-bent pines crown the rise. ${companionName} checks the old stone marker before the descent.`,
            orchard: `Rain-heavy apple trees shelter the far bank. The old gate stands just ahead.`,
            'split-path': `You part ways at the washout. Across the water, ${companionName} works along the opposite slope.`,
            'meeting-place': `You reach the old gate first. Raise a signal in the clearing or climb the lookout rise.`,
            signal: `${companionName} steps from the far pines and waves back across the water.`,
            lookout: `From the rise above the gate, you spot ${companionName} emerging on the far slope and waving.`,
            reunited:
              s.route === 'split'
                ? `${companionName} reaches you at the old gate. Together again, follow the lane north.`
                : `You and ${companionName} pass through the old gate side by side. The schoolhouse road lies ahead.`,
          };
          setNote(notes[s.node] || '');

          const statusPrefix =
            splitAlone || splitAnswering
              ? `Split route · Meet ${companionName} · `
              : `With ${companionName} · `;
          setMission(statusPrefix + page.objective);
        },
        onTick(dt, { moved, p, clock }) {
          updateWater(dt);
          if (
            moved > 0.0001 &&
            companionMode === 'follow' &&
            (!trail.length ||
              Math.hypot(p.x - trail.at(-1).x, p.z - trail.at(-1).z) > 0.25)
          ) {
            trail.push({ x: p.x, z: p.z });
          }

          let cSpeed = 0;
          const cv = companionActor.group.position;
          if (companionMode === 'follow') {
            cSpeed = stepFollower(companionActor, trail, dt, groundY, 4.1, 0.22);
          } else if (companionMode === 'far-walk') {
            const t = 0.5 - 0.5 * Math.cos(clock * 0.22);
            const nx = T.MathUtils.lerp(-13.2, -14.8, t),
              nz = T.MathUtils.lerp(-1.2, -9.2, t);
            const step = Math.hypot(nx - cv.x, nz - cv.z);
            if (step > 0.0001) {
              companionActor.group.rotation.y = Math.atan2(
                nx - cv.x,
                nz - cv.z,
              );
              cSpeed = dt ? Math.min(2.2, step / dt) : 0;
            }
            cv.set(nx, groundY(nx, nz), nz);
          } else if (companionMode === 'far-wave') {
            companionActor.group.rotation.y = Math.atan2(
              p.x - cv.x,
              p.z - cv.z,
            );
            const sway = Math.sin(clock * 4.4);
            waveCloth.position.set(
              cv.x +
                Math.cos(companionActor.group.rotation.y) * 0.42 +
                sway * 0.16,
              cv.y + 2.02 + Math.abs(sway) * 0.14,
              cv.z - Math.sin(companionActor.group.rotation.y) * 0.42,
            );
            waveCloth.rotation.set(
              0,
              companionActor.group.rotation.y,
              sway * 0.55,
            );
          }
          companionActor.animate(dt, cSpeed);
        },
      };
    },
  });
}
