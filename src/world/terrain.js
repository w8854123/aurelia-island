import * as THREE from 'three';
import { fbm, smoothstep, clamp, lerp } from '../core/noise.js';

export const HEIGHT_MAP_HALF = 88;
export const HEIGHT_MAP_SIZE = 512;

export const LANDMARKS = {
  hut: { x: -6.8, z: 11.4, flatR: 4.2, blendR: 8.2 },
  fire: { x: 2.6, z: 12.4, flatR: 1.5, blendR: 3.3 },
  lighthouse: { x: 7.2, z: -6.8, flatR: 3.3, blendR: 6.8 },
  pierStart: { x: -1.8, z: 15.2 },
  pierEnd: { x: -1.8, z: 32.2 },
  pierDeckY: 1.75,
  boat: { x: 4.4, z: 26.8 },
  summit: { x: -4.6, z: -3.2 },
};

function rawHeight(x, z) {
  const wx = x + fbm(x * 0.045 + 3.1, z * 0.045 - 1.7, 3) * 4.6;
  const wz = z + fbm(x * 0.045 - 8.3, z * 0.045 + 6.4, 3) * 4.6;
  const r = Math.hypot(wx * 0.94, wz * 1.05);
  const ang = Math.atan2(wz, wx);
  const lobes =
    1 +
    0.085 * Math.sin(ang * 2 + 0.7) +
    0.055 * Math.cos(ang * 3 - 1.3) +
    0.03 * Math.sin(ang * 5 + 2.1);
  const radius = 23.5 * lobes;
  const d = r / radius;

  if (d >= 1) {
    const t = d - 1;
    return (
      -0.15 -
      Math.pow(t, 1.08) * 26 -
      smoothstep(0, 0.2, t) * 1.2 * fbm(x * 0.07, z * 0.07, 3)
    );
  }

  const inland = 1 - d;
  let h = 0.72 * smoothstep(0, 0.15, inland);
  h += 4.4 * Math.pow(smoothstep(0.05, 0.92, inland), 1.5);

  const reliefMask = smoothstep(0.1, 0.55, inland);
  const n = fbm(x * 0.07 + 31.4, z * 0.07 - 17.2, 4);
  h += reliefMask * (n * 1.35 + 0.55);

  const ridge = Math.abs(fbm(x * 0.035 - 12.0, z * 0.035 + 5.0, 3));
  h += smoothstep(0.15, 0.6, inland) * ridge * 1.2;

  h += 4.6 * Math.exp(-((x + 4.5) ** 2 + (z + 3.2) ** 2) / 52);
  h += 1.9 * Math.exp(-((x - 7.2) ** 2 + (z + 7.0) ** 2) / 26);

  h +=
    (1 - smoothstep(0.02, 0.16, inland)) *
    Math.sin(x * 0.8 + z * 0.6 + n * 3.0) *
    0.07;

  return h;
}

for (const key of ['hut', 'fire', 'lighthouse']) {
  const pad = LANDMARKS[key];
  pad.height = rawHeight(pad.x, pad.z);
}
LANDMARKS.hut.height = 2.08;
LANDMARKS.fire.height = 2.92;

/** Final terrain height, including flattened building pads. */
export function islandHeight(x, z) {
  let h = rawHeight(x, z);
  for (const key of ['hut', 'fire', 'lighthouse']) {
    const pad = LANDMARKS[key];
    const dist = Math.hypot(x - pad.x, z - pad.z);
    if (dist < pad.blendR) {
      const w = 1 - smoothstep(pad.flatR, pad.blendR, dist);
      h = lerp(h, pad.height, w);
    }
  }
  return h;
}

export function terrainNormal(x, z, eps = 0.4, target = new THREE.Vector3()) {
  const hx = islandHeight(x + eps, z) - islandHeight(x - eps, z);
  const hz = islandHeight(x, z + eps) - islandHeight(x, z - eps);
  return target.set(-hx, 2 * eps, -hz).normalize();
}

export function terrainSlope(x, z, eps = 0.5) {
  const hx = islandHeight(x + eps, z) - islandHeight(x - eps, z);
  const hz = islandHeight(x, z + eps) - islandHeight(x, z - eps);
  return Math.hypot(hx, hz) / (2 * eps);
}

export function createHeightMapTexture() {
  const size = HEIGHT_MAP_SIZE;
  const data = new Uint8Array(size * size);
  for (let j = 0; j < size; j++) {
    const z = ((j / (size - 1)) * 2 - 1) * HEIGHT_MAP_HALF;
    for (let i = 0; i < size; i++) {
      const x = ((i / (size - 1)) * 2 - 1) * HEIGHT_MAP_HALF;
      const h = islandHeight(x, z);
      data[j * size + i] = Math.round(clamp(h / 30 + 0.5, 0, 1) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createTerrain() {
  const size = 150;
  const segments = 210;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cWet = new THREE.Color('#9c8a66');
  const cSand = new THREE.Color('#e8cf99');
  const cSandHi = new THREE.Color('#f4e2b8');
  const cGrassA = new THREE.Color('#74a552');
  const cGrassB = new THREE.Color('#437d40');
  const cGrassC = new THREE.Color('#2c5a35');
  const cRockA = new THREE.Color('#8f8779');
  const cRockB = new THREE.Color('#615b53');
  const color = new THREE.Color();
  const grass = new THREE.Color();
  const rock = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = islandHeight(x, z);
    pos.setY(i, h);

    const slope = terrainSlope(x, z, 0.55);
    const n1 = fbm(x * 0.18 + 3.0, z * 0.18 - 7.0, 3) * 0.5 + 0.5;
    const n2 = fbm(x * 0.07 - 11.0, z * 0.07 + 4.0, 3) * 0.5 + 0.5;

    // Wet sand at the waterline, drying out up the beach.
    color.copy(cWet).lerp(cSand, smoothstep(0.05, 0.7, h));
    color.lerp(cSandHi, smoothstep(0.6, 0.9, n1) * smoothstep(0.55, 1.4, h) * 0.65);

    // Grass creeps in above the beach line with organic edges.
    grass.copy(cGrassB).lerp(cGrassA, smoothstep(0.25, 0.8, n1));
    grass.lerp(cGrassC, smoothstep(0.5, 0.92, n2) * 0.55);
    const grassEdge = 1.55 + (n1 - 0.5) * 0.8;
    const grassBlend = smoothstep(grassEdge, grassEdge + 0.8, h);
    color.lerp(grass, grassBlend);

    // Exposed rock on steep faces and high ridges.
    rock.copy(cRockB).lerp(cRockA, smoothstep(0.25, 0.8, n2));
    const rockBlend = clamp(
      smoothstep(0.72, 1.2, slope) * smoothstep(1.8, 3.2, h) +
        smoothstep(8.0, 10.4, h) * 0.7,
      0,
      1,
    );
    color.lerp(rock, rockBlend);

    const shade = 0.88 + 0.17 * n1 + (h > 1.5 ? (n2 - 0.5) * 0.08 : 0);
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.name = 'island-terrain';

  return mesh;
}
