import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DECK_Y = 1.55;
const DECK_WIDTH = 7.2;
const DECK_LENGTH = 14.2;

function randomStream(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function texture(context, color = false, repeat = false) {
  const map = new T.CanvasTexture(context.canvas);
  if (color) map.colorSpace = T.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

function stipple(ctx, random, alpha) {
  const { width, height } = ctx.canvas;
  const pixels = ctx.createImageData(width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = random() < 0.5 ? 16 : 242;
    pixels.data[i] = value;
    pixels.data[i + 1] = value;
    pixels.data[i + 2] = value;
    pixels.data[i + 3] = random() * alpha;
  }
  const grain = surface(width, height);
  grain.putImageData(pixels, 0, 0);
  ctx.drawImage(grain.canvas, 0, 0);
}

function steelTexture() {
  const ctx = surface(512, 512);
  const random = randomStream(0xd58de426);
  ctx.fillStyle = '#c7cacc';
  ctx.fillRect(0, 0, 512, 512);

  // Broad variations in the paint, then salt deposits beneath damaged spots.
  for (let i = 0; i < 115; i++) {
    const x = random() * 512;
    const y = random() * 512;
    const radius = 8 + random() * 58;
    const tint = random() > .52 ? '246,247,237' : '48,48,41';
    const stain = ctx.createRadialGradient(x, y, 0, x, y, radius);
    stain.addColorStop(0, 'rgba(' + tint + ',.18)');
    stain.addColorStop(1, 'rgba(' + tint + ',0)');
    ctx.fillStyle = stain;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < 200; i++) {
    const x = random() * 512;
    const y = random() * 512;
    const length = 4 + random() * 42;
    const w = 1 + random() * 3;
    const stain = ctx.createLinearGradient(x, y, x, y + length);
    stain.addColorStop(0, i % 3 ? 'rgba(91,70,48,.21)' : 'rgba(250,235,208,.22)');
    stain.addColorStop(1, 'rgba(91,70,48,0)');
    ctx.fillStyle = stain;
    ctx.fillRect(x, y, w, length);
    if (i % 4 === 0) {
      ctx.fillStyle = '#716351';
      ctx.fillRect(x, y, w + 2, 1.5);
      ctx.fillStyle = '#dee0d5';
      ctx.fillRect(x + 1, y + 1.5, w + 1, 1);
    }
  }
  for (let i = 0; i < 560; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(56,59,61,.18)' : 'rgba(255,250,228,.36)';
    ctx.fillRect(random() * 512, random() * 512, 1 + random() * 3, .6 + random());
  }
  stipple(ctx, random, 35);
  return texture(ctx, true, true);
}

function deckMaterials() {
  const width = 768;
  const height = 1536;
  const deck = surface(width, height);
  const rough = surface(width, height);
  const random = randomStream(0xca761bf8);
  const plankWidth = width / 20;
  deck.fillStyle = '#241e17';
  deck.fillRect(0, 0, width, height);
  rough.fillStyle = '#bdbdbd';
  rough.fillRect(0, 0, width, height);

  for (let p = 0; p < 20; p++) {
    const x = plankWidth * p + 1;
    const tone = Math.floor(77 + random() * 40);
    deck.fillStyle = `rgb(${tone} ${Math.round(tone * .86)} ${Math.round(tone * .66)})`;
    deck.fillRect(x, 0, plankWidth - 2, height);
    deck.fillStyle = 'rgba(203,175,126,.22)';
    deck.fillRect(x + 1, 0, 1.3, height);
    for (let i = 0; i < 105; i++) {
      const gx = x + 1 + random() * (plankWidth - 4);
      const gy = random() * height;
      const length = 9 + random() * 218;
      deck.beginPath();
      deck.moveTo(gx, gy);
      deck.bezierCurveTo(gx - 2, gy + length * .3, gx + 2, gy + length * .7, gx, gy + length);
      deck.lineWidth = .4 + random() * 1.1;
      deck.strokeStyle = i % 3 ? 'rgba(35,26,19,.24)' : 'rgba(207,181,131,.19)';
      deck.stroke();
    }
    for (let y = 211 + (p % 4) * 127; y < height - 80; y += 497) {
      const seam = y + (random() - .5) * 16;
      deck.fillStyle = '#352b22';
      deck.fillRect(x, seam, plankWidth - 2, 2);
      deck.fillStyle = '#ab9877';
      deck.globalAlpha = .38;
      deck.fillRect(x + 1, seam + 2, plankWidth - 3, 1);
      deck.globalAlpha = 1;
    }
    for (let y = 51; y < height - 10; y += 204) {
      for (const offset of [5, plankWidth - 7]) {
        deck.fillStyle = '#443a2e';
        deck.fillRect(x + offset, y, 2.7, 2.8);
        deck.fillStyle = '#8e8170';
        deck.fillRect(x + offset, y, 2, 1);
      }
    }
  }

  // A darker wet border against the bilges, plus standing water in low patches.
  const border = deck.createLinearGradient(0, 0, width, 0);
  border.addColorStop(0, 'rgba(19,22,19,.74)');
  border.addColorStop(.12, 'rgba(27,29,24,0)');
  border.addColorStop(.88, 'rgba(27,29,24,0)');
  border.addColorStop(1, 'rgba(19,22,19,.74)');
  deck.fillStyle = border;
  deck.fillRect(0, 0, width, height);
  for (let i = 0; i < 31; i++) {
    const y = 34 + random() * (height - 68);
    const x = i % 3 ? (i % 2 ? 80 : width - 80) + (random() - .5) * 130 : 160 + random() * (width - 320);
    const rx = 7 + random() * 39;
    const ry = 15 + random() * 103;
    const outline = Array.from({ length: 20 }, () => .62 + random() * .43);
    for (const [ctx, fill] of [[deck, 'rgba(22,27,24,.29)'], [rough, '#505050']]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(.11 * Math.sin(i * 4));
      ctx.scale(rx, ry);
      ctx.beginPath();
      outline.forEach((r, n) => {
        const a = n * Math.PI * 2 / outline.length;
        if (n === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    }
  }
  stipple(deck, random, 32);
  return {
    map: texture(deck, true),
    roughnessMap: texture(rough),
  };
}

function projectUV(mesh, projector) {
  const positions = mesh.geometry.attributes.position;
  const normals = mesh.geometry.attributes.normal;
  const uv = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    const [u, v] = projector(positions.getX(i), positions.getY(i), positions.getZ(i), normals.getZ(i));
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
}

function metalBatch() {
  const parts = [];
  const axis = new T.Vector3(0, 1, 0);
  const orientation = new T.Quaternion();

  function add(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geometry.toNonIndexed();
    geometry.dispose();
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    const colors = new Float32Array(g.attributes.position.count * 3);
    const paint = new T.Color(color);
    for (let i = 0; i < colors.length; i += 3) paint.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }

  function box(w, h, d, color, x, y, z, rz = 0) {
    add(new T.BoxGeometry(w, h, d), color, x, y, z, 0, 0, rz);
  }

  function pin(r, length, color, x, y, z, rx = 0, rz = 0) {
    add(new T.CylinderGeometry(r, r * 1.06, length, 6), color, x, y, z, rx, 0, rz);
  }

  function tube(points, thick, color) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    add(new T.TubeGeometry(curve, points.length * 4, thick, 6), color, 0, 0, 0);
  }

  function beam(start, end, thickness, color) {
    const a = new T.Vector3(...start);
    const b = new T.Vector3(...end);
    const d = b.clone().sub(a);
    const geometry = new T.CylinderGeometry(thickness, thickness, d.length(), 6);
    geometry.applyQuaternion(orientation.setFromUnitVectors(axis, d.normalize()));
    a.lerp(b, .5);
    add(geometry, color, a.x, a.y, a.z);
  }

  function finish(parent, name) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .69, metalness: .28 });
    const detail = new T.Mesh(geometry, material);
    detail.name = name;
    detail.receiveShadow = true;
    parent.add(detail);
  }

  return { box, pin, tube, beam, finish };
}

function fitHardware(boat, ramp) {
  const lining = metalBatch();
  const gate = metalBatch();
  const dark = 0x353d3c;
  const iron = 0x596568;
  const worn = 0x899292;
  const oxidation = 0x6b5141;
  const random = randomStream(0x141e37a7);

  for (const side of [-1, 1]) {
    for (const [x, z] of [[3.56, -6.64], [3.61, -4.85], [3.64, -2.48], [3.65, -.02], [3.61, 2.43], [3.52, 4.62]]) {
      const inset = side * (x - .035);
      lining.box(.065, 1.47, .12, iron, inset, 2.27, z);
      lining.box(.012, 1.47, .022, worn, inset - side * .037, 2.27, z + .051);
      for (let i = 0; i < 6; i++) lining.pin(.031, .028, i % 4 ? iron : worn, inset - side * .043, 1.65 + i * .25, z, 0, Math.PI / 2);
    }
    for (const z of [-5.67, -1.88, 1.89, 5.68]) {
      const x = side * 3.48;
      lining.box(.38, .035, .24, dark, x, DECK_Y + .027, z);
      lining.pin(.059, .11, iron, x, 1.64, z - .062);
      lining.pin(.059, .11, iron, x, 1.64, z + .062);
      lining.beam([x, 1.69, z - .15], [x, 1.69, z + .15], .048, worn);
    }

    // Bare chips cluster on the handrail where hands and webbing rub.
    for (let i = 0; i < 70; i++) {
      const z = -5.89 + random() * 12.65;
      const w = .012 + random() * .034;
      lining.box(w, .002, .012 + random() * .09, i % 4 ? worn : oxidation, side * 3.5 + (random() - .5) * .038, 3.091 + random() * .001, z);
    }
    lining.tube([
      [side * 3.53, 2.9, -6.55], [side * 3.54, 2.92, -6.32],
      [side * 3.46, 2.78, -6.11], [side * 3.46, 2.34, -5.83],
    ], .027, dark);
    lining.pin(.135, .105, dark, side * 3.48, 2.9, -6.55, 0, Math.PI / 2);
    lining.pin(.101, .139, worn, side * 3.48, 2.9, -6.55, 0, Math.PI / 2);

    gate.box(.115, 2.13, .05, dark, side * 3.63, .85, .167);
    gate.box(.028, 2.12, .035, worn, side * 3.60, .85, .19);
    for (let i = 0; i < 10; i++) gate.pin(.033, .027, i % 3 ? iron : worn, side * 3.52, -.09 + i * .21, .181, Math.PI / 2);
    const eye = side * 3.43;
    gate.box(.29, .27, .048, dark, eye, 1.46, .174);
    gate.tube([[eye, 1.35, .194], [eye, 1.38, .26], [eye, 1.47, .288], [eye, 1.55, .25], [eye, 1.57, .194]], .028, worn);
  }

  for (const x of [-2.81, -1.40, 0, 1.40, 2.81]) {
    gate.box(.23, .20, .075, dark, x, .048, .177);
    gate.pin(.077, .36, iron, x, -.102, .201, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      gate.pin(.082, .04, worn, x + s * .16, -.102, .201, 0, Math.PI / 2);
      gate.pin(.024, .031, worn, x + s * .068, .097, .213, Math.PI / 2);
    }
  }
  for (const y of [.36, .79, 1.22, 1.69]) {
    gate.box(6.72, .061, .051, iron, 0, y, .17);
    gate.box(6.72, .013, .021, worn, 0, y + .025, .194);
    for (let i = 0; i < 16; i++) {
      gate.pin(.019, .022, i % 4 ? iron : worn, -3.23 + i * .43, y, .199, Math.PI / 2);
    }
  }
  for (let i = 0; i < 68; i++) {
    const x = (random() - .5) * 7.28;
    const y = i < 29 ? .03 + random() * .1 : 1.86 + random() * .082;
    gate.box(.019 + random() * .10, .004 + random() * .012, .003, i % 3 ? worn : oxidation, x, y, .152 + random() * .001, (random() - .5) * .38);
  }
  lining.finish(boat, 'LCVP plating, cleats and fairleads');
  gate.finish(ramp, 'LCVP gate hinges and stiffeners');
}

function fitCables(boat, ramp) {
  const core = new T.CylinderGeometry(.019, .019, 1, 7);
  const cableMaterial = new T.MeshStandardMaterial({ color: 0x404640, metalness: .44, roughness: .62 });
  const up = new T.Vector3(0, 1, 0);
  const anchor = new T.Vector3();
  const end = new T.Vector3();
  const direction = new T.Vector3();
  const cables = [-1, 1].map(side => {
    const line = new T.Mesh(core, cableMaterial);
    line.name = 'LCVP ramp hoist cable';
    boat.add(line);
    return { side, line };
  });
  function update() {
    ramp.updateMatrix();
    for (const { side, line } of cables) {
      anchor.set(side * 3.49, 2.9, -6.55);
      end.set(side * 3.43, 1.46, .274).applyMatrix4(ramp.matrix);
      direction.subVectors(end, anchor);
      line.position.copy(anchor).lerp(end, .5);
      line.scale.y = direction.length();
      line.quaternion.setFromUnitVectors(up, direction.normalize());
    }
  }
  update();
  return update;
}

function installDeck(boat, clock) {
  const material = new T.MeshStandardMaterial({
    ...deckMaterials(),
    roughness: .91,
    metalness: .04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  // Standing water catches a cool band of sky at grazing angles. Fine ripples
  // break that band as the hull rolls, while the dry planks keep their diffuse finish.
  material.onBeforeCompile = shader => {
    shader.uniforms.craftTime = clock;
    shader.fragmentShader = 'uniform float craftTime;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float wet = 1.0 - smoothstep(.32, .63, roughnessFactor);
       float ripple = sin(vRoughnessMapUv.y * 740.0 + vRoughnessMapUv.x * 92.0 - craftTime * 4.8);
       float facing = abs(dot(normal, normalize(vViewPosition)));
       float sheen = pow(1.0 - facing, 3.8) * (.65 + .15 * ripple);
       outgoingLight = mix(outgoingLight, vec3(.25, .32, .36), wet * sheen);
       #include <opaque_fragment>`,
    );
  };
  const deck = new T.Mesh(new T.PlaneGeometry(DECK_WIDTH, DECK_LENGTH).rotateX(-Math.PI / 2), material);
  deck.name = 'LCVP wet plank deck';
  deck.position.y = DECK_Y + .002;
  deck.receiveShadow = true;
  boat.add(deck);
}

function markRamp(ramp) {
  const ctx = surface(512, 64);
  ctx.font = 'bold 41px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8debe';
  ctx.fillText('KEEP CLEAR', 256, 32);
  const random = randomStream(0x71dfc2cb);
  for (let i = 0; i < 160; i++) ctx.clearRect(100 + 312 * random(), 16 + 34 * random(), 2.8 * random(), 2 * random());
  const stencil = new T.Mesh(
    new T.PlaneGeometry(2.12, .265),
    new T.MeshStandardMaterial({ map: texture(ctx, true), transparent: true, opacity: .67, depthWrite: false, roughness: .9 }),
  );
  stencil.name = 'LCVP ramp stencil';
  stencil.position.set(0, 1.48, .153);
  ramp.add(stencil);
}

function castContact(boat) {
  // One instanced sheet for the body occlusion and both boots of each passenger.
  // Its shader clips the soft edges at the actual deck boundary as men disembark.
  const max = 96;
  const geometry = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const opacity = new T.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('shadowOpacity', opacity);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float shadowOpacity;
      varying vec2 shadeUV;
      varying vec2 deckPoint;
      varying float strength;
      void main() {
        vec4 p = instanceMatrix * vec4(position, 1.0);
        shadeUV = uv * 2.0 - 1.0;
        deckPoint = p.xz;
        strength = shadowOpacity;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 shadeUV;
      varying vec2 deckPoint;
      varying float strength;
      void main() {
        vec2 edge = vec2(3.6, 7.1) - abs(deckPoint);
        float deckClip = smoothstep(0.0, .07, min(edge.x, edge.y));
        float falloff = 1.0 - smoothstep(.04, 1.0, length(shadeUV));
        gl_FragColor = vec4(.017, .022, .023, falloff * falloff * strength * deckClip);
        #include <colorspace_fragment>
      }`,
  });
  const shadows = new T.InstancedMesh(geometry, material, max);
  shadows.name = 'LCVP passenger boot contact';
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shadows.count = 0;
  shadows.frustumCulled = false;
  boat.add(shadows);
  const inverse = new T.Matrix4();
  const matrix = new T.Matrix4();
  const actor = new T.Vector3();
  const foot = new T.Vector3();
  const toe = new T.Vector3();
  const point = new T.Vector3();
  const scale = new T.Vector3();
  const orientation = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0);
  const rigs = new WeakMap();

  return soldiers => {
    if (soldiers.length === 0) {
      shadows.count = 0;
      return;
    }
    boat.updateWorldMatrix(true, false);
    inverse.copy(boat.matrixWorld).invert();
    let count = 0;

    function place(x, z, width, length, alpha) {
      if (count >= max || alpha < .01) return;
      matrix.compose(point.set(x, DECK_Y + .006, z), orientation, scale.set(width, 1, length));
      shadows.setMatrixAt(count, matrix);
      opacity.setX(count++, alpha);
    }

    for (const s of soldiers) {
      if (!s.boat || !s.g?.visible) continue;
      s.g.getWorldPosition(actor).applyMatrix4(inverse);
      if (Math.abs(actor.x) > 4 || Math.abs(actor.z) > 7.8) continue;
      orientation.setFromAxisAngle(up, s.g.rotation.y - boat.rotation.y);
      place(actor.x + .12, actor.z + .16, .54, .75, .37);

      let rig = rigs.get(s);
      if (s.model && rig?.model !== s.model) {
        rig = {
          model: s.model,
          feet: ['L', 'R'].map(side => s.model.getObjectByName('DEF-foot' + side)),
          toes: ['L', 'R'].map(side => s.model.getObjectByName('DEF-toe' + side)),
        };
        rigs.set(s, rig);
      }
      for (let i = 0; i < 2; i++) {
        if (rig?.feet[i]) {
          rig.feet[i].getWorldPosition(foot).applyMatrix4(inverse);
          if (rig.toes[i]) {
            rig.toes[i].getWorldPosition(toe).applyMatrix4(inverse);
            foot.lerp(toe, .44);
          }
        } else if (s.knees?.[i]) {
          s.knees[i].localToWorld(foot.set(0, -.48, -.09)).applyMatrix4(inverse);
        } else {
          foot.set(actor.x + (i === 0 ? -.15 : .15), actor.y, actor.z - .04);
        }
        const lift = Math.max(foot.y - DECK_Y - .06, 0);
        place(foot.x, foot.z, .20 + lift * .3, .29 + lift * .4, .70 * Math.max(0, 1 - lift * 4));
      }
    }
    shadows.count = count;
    shadows.instanceMatrix.needsUpdate = true;
    opacity.needsUpdate = true;
  };
}

export function finishCraft(boat, ramp) {
  const clock = { value: 0 };
  const paint = steelTexture();
  const hull = boat.children.find(mesh => mesh.isMesh && mesh.geometry.hasAttribute('color'));
  if (hull) {
    // landingHull clones the same geometry for the rest of the flotilla.
    hull.geometry = hull.geometry.clone();
    projectUV(hull, (x, y, z, nz) => [Math.abs(nz) > .65 ? x / 2.85 : z / 2.85, y / 2.3]);
    hull.material = hull.material.clone();
    hull.material.map = paint;
    hull.material.roughness = .76;
    hull.material.metalness = .10;
    hull.receiveShadow = true;
  }
  const face = ramp.children.find(mesh => mesh.isMesh);
  if (face) {
    projectUV(face, (x, y) => [x / 2.63, y / 2.19]);
    face.material = face.material.clone();
    face.material.map = paint;
    face.material.roughness = .7;
    face.material.metalness = .16;
  }
  installDeck(boat, clock);
  fitHardware(boat, ramp);
  markRamp(ramp);
  const updateCables = fitCables(boat, ramp);
  const updateContact = castContact(boat);

  return (t, soldiers = []) => {
    clock.value = t;
    updateCables();
    updateContact(soldiers);
  };
}
