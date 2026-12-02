import { buildRollScene } from './roll-art.mjs';
import { figure } from './village-squad.mjs';
import { createExplorer, stepFollower } from './explorer.mjs';

const nodeSpawns = {
  start: [0, 7.6, 0],
  orchard: [-9.6, 0.8, 0.58],
  roll: [0, 1.4, 0],
  complete: [0, 0.8, 0],
};

function actionSite(a, s) {
  if (a.set?.rollCall) {
    const prev = s.rollCall || {};
    if (a.set.rollCall.Ellis && !prev.Ellis) return [-2.2, -3.1, 'Ellis'];
    if (a.set.rollCall.Bell && !prev.Bell) return [2.3, -2.8, 'Bell'];
    if (a.set.rollCall.Lane && !prev.Lane) return [0.1, -3.5, 'Lane'];
  }
  if (a.to === 'orchard') return [-8.2, 2.2, 'Orchard gate'];
  if (a.to === 'roll' && a.set?.laneFound)
    return [-15.6, -6.6, 'Lane in hollow'];
  if (a.to === 'roll') return [0, -0.15, 'Schoolhouse'];
  if (a.to === 'complete') return [0, -4.4, 'Roll slate'];
  if (a.to === '@next') return [0, 4.8, 'Morning roll'];
  return [0, 7.6, 'Schoolhouse yard'];
}

export function exploreRoll(host, callbacks) {
  return createExplorer(host, {
    ...callbacks,
    chapterLabel: 'Chapter III &nbsp; / &nbsp; Roll Call',
    title: 'The Schoolhouse',
    ariaLabel: 'Explore the schoolhouse and misty orchard in 3D',
    fogColor: 0xc2cdc8,
    fogDensity: 0.022,
    cameraFar: 140,
    hemiLight: [0xedf2ee, 0x798071, 1.52],
    sunLight: {
      color: 0xf6e8cf,
      intensity: 1.75,
      pos: [-16, 26, 18],
      target: [-3, 0, -3],
      range: 25,
      top: 25,
      far: 80,
      bias: 0.024,
    },
    moveSpeed: 3.4,
    interactRadius: 2.35,
    markerHeight: 2.2,
    pitchMin: -0.08,
    pitchMax: 0.62,
    defaultPitch: 0.13,
    cameraDistance: { mobile: 4.3, desktop: 3.35 },
    cameraPitchOffset: 0.12,
    cameraLookAhead: 2.8,
    cameraLookBias: 0.22,
    cameraPitchLook: 1.8,
    cameraMinArm: 0.85,
    cameraStep: 0.25,
    setup({ scene }) {
      const { valid, groundY, updateSlate, updateProps, updateAtmosphere } =
        buildRollScene(scene);

      // Five squad figures: player, Ellis, Bell, Lane, and the blanket-roll soldier.
      const [hero, ellis, bell, lane, straggler] = [
        figure(scene, 0, 7.6, 0x938976),
        figure(scene, -2.6, -2.5, 0x878574),
        figure(scene, 2.4, -2.5, 0x777961),
        figure(scene, -16.2, -7.2, 0x80796a),
        figure(scene, 3.0, -0.7, 0x736f5c),
      ];
      hero.group.rotation.y = Math.PI;

      let follower = null,
        trail = [],
        laneInHollow = true;

      function placeOnGround(actor, x, z, rotY) {
        actor.group.position.set(x, groundY(x, z), z);
        if (rotY !== undefined) actor.group.rotation.y = rotY;
      }

      return {
        hero,
        actors: [hero, ellis, bell, lane, straggler],
        valid,
        groundY,
        datasetKeys: ['companion', 'route', 'lane', 'checked', 'helped'],
        cameraBlocked: (xx, zz) =>
          xx > -22.2 && xx < 12.2 && zz <= 13.2 && zz >= -15.4 && !valid(xx, zz),
        siteForAction: actionSite,
        onUpdate(s, page, saved, { placeHero, setNote, setMission }) {
          const companionName = s.companion === 'Bell' ? 'Bell' : 'Ellis';
          const otherName = companionName === 'Bell' ? 'Ellis' : 'Bell';
          const companionActor = companionName === 'Bell' ? bell : ellis;
          const checked = s.rollCall || {};
          const laneFound = Boolean(s.laneFound);
          const together = s.route === 'together';
          const helped = Boolean(s.helped);

          host.dataset.companion = companionName;
          host.dataset.route = together ? 'together' : 'split';
          host.dataset.lane = laneFound ? 'found' : 'missing';
          host.dataset.checked = ['Ellis', 'Bell', 'Lane']
            .filter((n) => checked[n])
            .join(',');
          host.dataset.helped = String(helped);

          updateSlate(checked, laneFound);
          updateProps({ route: together ? 'together' : 'split', helped });

          const [sx, sz, syaw] = nodeSpawns[s.node] || nodeSpawns.start;
          const restore = saved && valid(saved.x, saved.z);
          const px = restore ? saved.x : sx,
            pz = restore ? saved.z : sz;
          const yaw =
            restore && Number.isFinite(saved.yaw) ? saved.yaw : syaw;
          placeHero(px, pz, yaw, restore ? saved.pitch : undefined);

          trail = [];
          laneInHollow = !laneFound;

          // Blanket-roll soldier rests near the warm stove inside the schoolhouse.
          placeOnGround(straggler, 3.0, -0.7, -1.85);

          if (s.node === 'start' || s.node === 'orchard') {
            follower = companionActor;
            const ox = valid(px + 1.0, pz + 0.75) ? px + 1.0 : px - 1.0;
            const oz = valid(ox, pz + 0.75) ? pz + 0.75 : pz;
            placeOnGround(companionActor, ox, oz, hero.group.rotation.y);
            // The other friend waits by the stove inside the schoolhouse.
            if (otherName === 'Ellis') placeOnGround(ellis, -2.2, -3.1, 0.55);
            else placeOnGround(bell, 2.3, -2.8, -0.55);
          } else {
            follower = null;
            if (s.node === 'complete') {
              placeOnGround(ellis, -2.1, -3.1, 0.45);
              placeOnGround(bell, 2.2, -2.9, -0.48);
            } else {
              placeOnGround(ellis, -2.2, -3.1, 0.55);
              placeOnGround(bell, 2.3, -2.8, -0.55);
            }
          }

          if (laneFound) {
            placeOnGround(
              lane,
              0.1,
              s.node === 'complete' ? -3.4 : -3.5,
              0.05,
            );
          } else {
            placeOnGround(lane, -16.2, -7.2, 0.75);
          }

          const checkedCount = ['Ellis', 'Bell', 'Lane'].filter(
            (n) => checked[n],
          ).length;
          const notes = {
            start: together
              ? `${otherName} has lit the stove inside. Lane is still missing beyond the orchard gate.`
              : `You and ${companionName} beat the rain to the schoolhouse; ${otherName} is inside by the stove.`,
            orchard:
              'A voice answers from the drainage hollow ahead in the mist. Walk to Lane.',
            roll:
              checkedCount === 3
                ? 'All three names are checked on the slate. Close the completed roll call.'
                : laneFound
                  ? `Ellis, Bell, and Lane are gathered by the stove. Call each name (${checkedCount}/3 checked).`
                  : `Ellis and Bell wait by the stove. Check their names or head out the orchard gate for Lane.`,
            complete:
              'Ellis, Bell, and Lane stand together by the warm stove. All present.',
          };
          setNote(notes[s.node] || '');
          setMission(
            (laneFound ? 'All three here · ' : 'Lane missing · ') +
              page.objective,
          );
        },
        onTick(dt, { moved, p }) {
          updateAtmosphere(dt);
          if (
            moved > 0.0001 &&
            follower &&
            (!trail.length ||
              Math.hypot(p.x - trail.at(-1).x, p.z - trail.at(-1).z) > 0.24)
          ) {
            trail.push({ x: p.x, z: p.z });
          }

          for (const a of [ellis, bell, lane, straggler]) {
            let speed = 0;
            if (a === follower) {
              speed = stepFollower(a, trail, dt, groundY, 4.0, 0.22);
            } else if (a === lane && laneInHollow) {
              // Lane turns toward the approaching player in the orchard hollow.
              const lv = lane.group.position;
              lane.group.rotation.y = Math.atan2(p.x - lv.x, p.z - lv.z);
            }
            a.animate(dt, speed);
          }
        },
      };
    },
  });
}
