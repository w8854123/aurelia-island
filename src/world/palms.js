import * as THREE from 'three';
import { mulberry32, range } from '../core/noise.js';
import { islandHeight, terrainNormal, LANDMARKS } from './terrain.js';

const TAU = Math.PI * 2;

function makeTaperedTube(curve, tubularSegments, radialSegments, radiusAt, colorAt) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const colors = [];
  const indices = [];
  const ring = radialSegments + 1;
  const normal = new THREE.Vector3();
  const color = new THREE.Color();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const radius = radiusAt(t);

    for (let j = 0; j <= radialSegments; j++) {
      const angle = (j / radialSegments) * TAU;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const n = frames.normals[i];
      const b = frames.binormals[i];
      normal.set(
        n.x * cos + b.x * sin,
        n.y * cos + b.y * sin,
        n.z * cos + b.z * sin,
      );
      positions.push(
        center.x + normal.x * radius,
        center.y + normal.y * radius,
        center.z + normal.z * radius,
      );
      colorAt(t, i, angle, color);
      colors.push(color.r, color.g, color.b);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ring + j;
      const b = a + ring;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createFrondGeometry(length, width, arch, droop, segments = 11) {
  const positions = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = length * t;
    const y = arch * Math.sin(t * Math.PI * 0.72) - droop * Math.pow(t, 2.6);
    const w =
      width * (0.16 + 0.84 * Math.pow(t, 0.42)) * Math.pow(Math.max(0, 1 - t), 0.52) * 1.35;
    const edgeDrop = 0.24 * w;

    // center, left, right
    positions.push(x, y + 0.03, 0);
    positions.push(x - 0.03, y - edgeDrop, w);
    positions.push(x - 0.03, y - edgeDrop, -w);

    // Slightly brighter midrib, darker edges for fake leaf shading.
    colors.push(1.0, 1.0, 0.9);
    colors.push(0.8, 0.88, 0.78);
    colors.push(0.8, 0.88, 0.78);
  }

  for (let i = 0; i < segments; i++) {
    const c0 = i * 3;
    const l0 = c0 + 1;
    const r0 = c0 + 2;
    const c1 = c0 + 3;
    const l1 = c0 + 4;
    const r1 = c0 + 5;

    indices.push(l0, c0, c1, l0, c1, l1);
    indices.push(c0, r0, r1, c0, r1, c1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const FROND_VARIANTS = [
  { length: 4.9, width: 0.92, arch: 1.08, droop: 2.15 },
  { length: 4.3, width: 0.82, arch: 0.86, droop: 1.78 },
  { length: 3.9, width: 0.76, arch: 1.24, droop: 2.32 },
];

const trunkMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.96,
  metalness: 0,
});

const leafMaterials = ['#3d7f3e', '#4d9447', '#62a653', '#76b25a'].map(
  (hex) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      vertexColors: true,
      roughness: 0.74,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
);

const coconutMaterial = new THREE.MeshStandardMaterial({
  color: '#5a3c25',
  roughness: 0.9,
});

export function createPalm(rng, options = {}) {
  const height = options.height ?? range(rng, 6.4, 9.4);
  const lean = options.lean ?? range(rng, 1.0, 2.8);
  const leanAngle = options.leanAngle ?? rng() * TAU;
  const lx = Math.cos(leanAngle) * lean;
  const lz = Math.sin(leanAngle) * lean;

  const sideX = -Math.sin(leanAngle);
  const sideZ = Math.cos(leanAngle);
  const wiggle = range(rng, -0.45, 0.45);

  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, -0.6, 0),
      new THREE.Vector3(lx * 0.1, height * 0.28, lz * 0.1),
      new THREE.Vector3(
        lx * 0.38 + sideX * wiggle,
        height * 0.62,
        lz * 0.38 + sideZ * wiggle,
      ),
      new THREE.Vector3(lx, height, lz),
    ],
    false,
    'centripetal',
  );

  const group = new THREE.Group();

  const cA = new THREE.Color('#96754c');
  const cB = new THREE.Color('#6d5135');
  const cC = new THREE.Color('#7f6342');
  const trunkGeometry = makeTaperedTube(
    curve,
    18,
    7,
    (t) => (0.34 - 0.17 * t) * (1 + 0.5 * Math.pow(1 - t, 8)),
    (t, i, angle, color) => {
      const stripe = 0.5 + 0.5 * Math.sin(i * 2.35 + angle * 0.5);
      color.copy(cB).lerp(cA, 0.35 + stripe * 0.45).lerp(cC, 0.2 * (1 - t));
    },
  );

  const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const endPoint = curve.getPointAt(1);
  const canopy = new THREE.Group();
  canopy.position.copy(endPoint);
  canopy.rotation.x = -lz * 0.035;
  canopy.rotation.z = lx * 0.035;
  group.add(canopy);

  const fronds = [];
  const lowerCount = options.lowerCount ?? 6;
  const upperCount = options.upperCount ?? 5;
  const basePhase = rng() * TAU;

  function addFrond(index, total, tierOffset, baseTilt, scale) {
    const variant = FROND_VARIANTS[Math.floor(rng() * FROND_VARIANTS.length)];
    if (!variant.geometry) {
      variant.geometry = createFrondGeometry(
        variant.length,
        variant.width,
        variant.arch,
        variant.droop,
      );
    }
    const material = leafMaterials[Math.floor(rng() * leafMaterials.length)];
    const mesh = new THREE.Mesh(variant.geometry, material);
    mesh.rotation.order = 'YXZ';
    const yaw = (index / total) * TAU + tierOffset + range(rng, -0.16, 0.16);
    const tilt = baseTilt + range(rng, -0.12, 0.12);
    mesh.rotation.y = yaw;
    mesh.rotation.z = tilt;
    mesh.scale.setScalar(scale * range(rng, 0.88, 1.08));
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    canopy.add(mesh);

    fronds.push({
      mesh,
      baseYaw: yaw,
      baseTilt: tilt,
      phase: rng() * TAU,
      speed: range(rng, 0.85, 1.35),
      amount: range(rng, 0.045, 0.085),
    });
  }

  for (let i = 0; i < lowerCount; i++) {
    addFrond(i, lowerCount, 0, range(rng, 0.02, 0.18), range(rng, 0.86, 1.02));
  }
  for (let i = 0; i < upperCount; i++) {
    addFrond(i, upperCount, 0.5, range(rng, 0.36, 0.56), range(rng, 0.9, 1.12));
  }

  // A small cluster of coconuts under the crown.
  const coconutGeo = new THREE.SphereGeometry(0.24, 9, 7);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + rng() * 0.8;
    const coconut = new THREE.Mesh(coconutGeo, coconutMaterial);
    coconut.position.set(Math.cos(a) * 0.42, -0.18 - rng() * 0.12, Math.sin(a) * 0.42);
    coconut.castShadow = true;
    canopy.add(coconut);
  }

  return {
    group,
    canopy,
    fronds,
    basePhase,
    canopyTiltX: canopy.rotation.x,
    canopyTiltZ: canopy.rotation.z,
  };
}

const PALM_SPOTS = [
  [-12.8, 7.0, 8.6, 2.2],
  [-14.8, 12.2, 7.4, 2.7],
  [-10.0, 16.0, 6.8, 2.6],
  [-2.4, 8.0, 8.8, 1.8],
  [4.6, 5.6, 9.2, 1.9],
  [9.8, 9.6, 7.8, 2.4],
  [13.4, 13.4, 7.2, 2.4],
  [15.8, 8.0, 8.2, 2.0],
  [12.2, 2.8, 8.6, 1.7],
  [12.4, -2.4, 7.6, 2.1],
  [0.6, -10.8, 7.8, 2.4],
  [-8.8, -10.0, 8.4, 2.1],
  [-14.4, -3.2, 7.8, 2.3],
  [-16.4, 3.4, 7.0, 2.5],
  [4.4, -13.6, 7.2, 2.3],
  [-2.8, -3.6, 6.6, 1.4],
];

function spotIsFree(x, z) {
  const pads = [
    { p: LANDMARKS.hut, r: 5.4 },
    { p: LANDMARKS.fire, r: 3.2 },
    { p: LANDMARKS.lighthouse, r: 4.6 },
    { p: { x: LANDMARKS.pierStart.x, z: LANDMARKS.pierStart.z - 1 }, r: 3.0 },
  ];
  for (const { p, r } of pads) {
    if (Math.hypot(x - p.x, z - p.z) < r) return false;
  }
  return true;
}

export function createPalmGrove() {
  const rng = mulberry32(202601);
  const group = new THREE.Group();
  group.name = 'palm-grove';
  const palms = [];
  const normal = new THREE.Vector3();

  for (const [x, z, height, lean] of PALM_SPOTS) {
    if (!spotIsFree(x, z)) continue;
    const y = islandHeight(x, z);
    if (y < 0.55) continue;

    const outward = Math.atan2(z, x) + range(rng, -0.55, 0.55);
    const palm = createPalm(rng, {
      height,
      lean,
      leanAngle: outward,
    });
    palm.group.position.set(x, y - 0.15, z);
    palm.group.rotation.y = rng() * TAU;
    terrainNormal(x, z, 0.6, normal);
    palm.group.rotation.x = normal.z * 0.18;
    palm.group.rotation.z = -normal.x * 0.18;

    group.add(palm.group);
    palms.push(palm);
  }

  // A couple of extra background palms to thicken the upper canopy.
  const extra = [
    [-11.2, 1.4, 8.0, 1.6],
    [7.0, 16.2, 6.6, 2.2],
    [16.6, 13.6, 6.8, 2.3],
    [-6.2, -12.6, 7.4, 2.0],
  ];
  for (const [x, z, height, lean] of extra) {
    const y = islandHeight(x, z);
    if (y < 0.55 || !spotIsFree(x, z)) continue;
    const palm = createPalm(rng, {
      height,
      lean,
      leanAngle: Math.atan2(z, x) + range(rng, -0.6, 0.6),
    });
    palm.group.position.set(x, y - 0.15, z);
    palm.group.rotation.y = rng() * TAU;
    group.add(palm.group);
    palms.push(palm);
  }

  function update(elapsed) {
    const gustA = Math.sin(elapsed * 0.31) * 0.5 + 0.5;
    const gustB = Math.sin(elapsed * 0.73 + 1.7) * 0.5 + 0.5;
    const gust = 0.35 + 0.4 * gustA + 0.25 * gustB;

    for (const palm of palms) {
      const phase = palm.basePhase;
      const sway = Math.sin(elapsed * 0.55 + phase) * 0.018 + Math.sin(elapsed * 0.27 + phase * 0.6) * 0.02;
      palm.canopy.rotation.z = palm.canopyTiltZ + sway + gust * 0.025;
      palm.canopy.rotation.x = palm.canopyTiltX + Math.cos(elapsed * 0.43 + phase * 1.3) * 0.022;

      for (const frond of palm.fronds) {
        const wave = Math.sin(elapsed * frond.speed + frond.phase + phase * 0.3);
        const flutter = Math.sin(elapsed * frond.speed * 2.3 + frond.phase * 1.7) * 0.35;
        frond.mesh.rotation.z =
          frond.baseTilt + (wave * 0.55 + flutter * 0.45 + (gust - 0.5) * 0.9) * frond.amount;
        frond.mesh.rotation.y =
          frond.baseYaw + Math.sin(elapsed * 0.6 + frond.phase) * 0.03 * (0.4 + gust);
      }
    }
  }

  return { group, palms, update };
}
