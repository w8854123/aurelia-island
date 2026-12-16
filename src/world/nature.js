import * as THREE from 'three';
import { mulberry32, range } from '../core/noise.js';
import { islandHeight, terrainSlope, LANDMARKS } from './terrain.js';

const TAU = Math.PI * 2;

function blocked(x, z, margins = {}) {
  const checks = [
    [LANDMARKS.hut.x, LANDMARKS.hut.z, margins.hut ?? 5.2],
    [LANDMARKS.fire.x, LANDMARKS.fire.z, margins.fire ?? 2.6],
    [LANDMARKS.lighthouse.x, LANDMARKS.lighthouse.z, margins.lighthouse ?? 4.6],
    [LANDMARKS.pierStart.x, LANDMARKS.pierStart.z, margins.pier ?? 2.6],
    [LANDMARKS.boat.x, LANDMARKS.boat.z, margins.boat ?? 4.2],
  ];
  for (const [cx, cz, r] of checks) {
    if (Math.hypot(x - cx, z - cz) < r) return true;
  }
  // Keep the pier walkway and the area in front of the hut steps clear.
  if (z > LANDMARKS.pierStart.z - 2 && Math.abs(x - LANDMARKS.pierStart.x) < (margins.pierWidth ?? 2.6)) {
    return true;
  }
  if (Math.abs(x - LANDMARKS.hut.x) < 4.6 && z > LANDMARKS.hut.z && z < LANDMARKS.hut.z + 7.5) {
    return true;
  }
  return false;
}

function createGrassTuftGeometry() {
  const positions = [];
  const indices = [];
  const blades = 5;

  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * TAU + 0.35 + (b % 2) * 0.3;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const px = -dz * 0.075;
    const pz = dx * 0.075;
    const h = 0.8 + (b % 3) * 0.14;
    const bend = 0.34;
    const base = positions.length / 3;

    positions.push(
      px, 0, pz,
      -px, 0, -pz,
      px * 0.62 + dx * bend * 0.25, h * 0.56, pz * 0.62 + dz * bend * 0.25,
      -px * 0.62 + dx * bend * 0.25, h * 0.56, -pz * 0.62 + dz * bend * 0.25,
      dx * bend, h, dz * bend,
    );
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createWingGeometry(side) {
  // side = 1 (right wing, +X) or -1 (left wing, -X)
  const s = side;
  const positions = new Float32Array([
    0, 0, 0.26,
    0, 0, -0.2,
    s * 0.82, 0.07, 0.14,
    s * 0.8, 0.07, -0.26,
    s * 1.95, 0.02, -0.2,
  ]);
  const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createBirds() {
  const rng = mulberry32(8128);
  const group = new THREE.Group();
  group.name = 'seagulls';

  const birdMaterial = new THREE.MeshStandardMaterial({
    color: '#f7f2e6',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const wingMaterial = new THREE.MeshStandardMaterial({
    color: '#f3eee2',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const tipMaterial = new THREE.MeshStandardMaterial({
    color: '#c8ccd2',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });

  const bodyGeo = new THREE.ConeGeometry(0.115, 0.82, 6);
  bodyGeo.rotateX(Math.PI / 2);
  const wingR = createWingGeometry(1);
  const wingL = createWingGeometry(-1);

  const birds = [];
  const count = 7;

  for (let i = 0; i < count; i++) {
    const bird = new THREE.Group();
    bird.rotation.order = 'YXZ';

    const body = new THREE.Mesh(bodyGeo, birdMaterial);
    body.castShadow = true;
    bird.add(body);

    // Dark tail tip
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.36, 5), tipMaterial);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 0.01, -0.5);
    bird.add(tail);

    const right = new THREE.Mesh(wingR, wingMaterial);
    right.castShadow = true;
    const left = new THREE.Mesh(wingL, wingMaterial);
    left.castShadow = true;
    bird.add(right, left);

    bird.scale.setScalar(range(rng, 0.72, 0.95));

    const sign = i % 2 === 0 ? 1 : -1;
    const radius = range(rng, 25, 44);
    const speed = sign * range(rng, 0.13, 0.22);
    birds.push({
      group: bird,
      left,
      right,
      cx: range(rng, -7, 7),
      cz: range(rng, -6, 6),
      radius,
      height: range(rng, 17, 29),
      angle: rng() * TAU,
      speed,
      phase: rng() * TAU,
      flapSpeed: range(rng, 4.6, 6.4),
      bob: range(rng, 0.8, 1.9),
    });
    group.add(bird);
  }

  function step(elapsed, dt) {
    for (const b of birds) {
      b.angle += b.speed * dt;
      const x = b.cx + Math.cos(b.angle) * b.radius;
      const z = b.cz + Math.sin(b.angle) * b.radius;
      const y = b.height + Math.sin(elapsed * 0.45 + b.phase) * b.bob;
      b.group.position.set(x, y, z);

      // Tangent of the circular path (+Z faces forward).
      const dir = Math.sign(b.speed);
      const tx = -Math.sin(b.angle) * dir;
      const tz = Math.cos(b.angle) * dir;
      b.group.rotation.y = Math.atan2(tx, tz);
      b.group.rotation.x = Math.sin(elapsed * 0.6 + b.phase) * 0.07;
      b.group.rotation.z = -0.26 * dir + Math.sin(elapsed * 0.8 + b.phase) * 0.06;

      const flap = Math.sin(elapsed * b.flapSpeed + b.phase);
      const flap2 = Math.sin(elapsed * b.flapSpeed * 0.5 + b.phase + 0.7);
      const lift = flap * 0.62 + flap2 * 0.12;
      b.right.rotation.z = 0.1 + lift;
      b.left.rotation.z = -0.1 - lift;
    }
  }

  return { group, step };
}

export function createNature() {
  const rng = mulberry32(31337);
  const group = new THREE.Group();
  group.name = 'nature';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  /* ---------------- Rocks ---------------- */
  const rockCount = 30;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.97,
    flatShading: true,
  });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;

  const rockPalette = ['#8b8377', '#766f65', '#9a9183', '#69635b', '#81796d'];
  let placedRocks = 0;
  let guard = 0;

  while (placedRocks < rockCount && guard++ < 4000) {
    let x, z, h, big;
    if (placedRocks < 17) {
      // Coastal rocks, some lapped by the surf.
      const a = rng() * TAU;
      const r = range(rng, 15, 29);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      h = islandHeight(x, z);
      if (h < -0.35 || h > 0.95) continue;
      big = range(rng, 0.45, 1.15);
    } else {
      // Inland boulders.
      x = range(rng, -20, 20);
      z = range(rng, -20, 20);
      h = islandHeight(x, z);
      if (h < 2.2) continue;
      if (terrainSlope(x, z) > 1.0) continue;
      big = range(rng, 0.5, 1.35);
    }
    if (blocked(x, z, { hut: 6.5, fire: 3.2, lighthouse: 4.8, pier: 3.5, boat: 4.8 })) continue;
    if (Math.hypot(x - LANDMARKS.summit.x, z - LANDMARKS.summit.z) < 2.2) continue;

    const sx = big * range(rng, 0.82, 1.35);
    const sy = big * range(rng, 0.48, 0.85);
    const sz = big * range(rng, 0.82, 1.35);
    dummy.position.set(x, h + sy * 0.22 - 0.12, z);
    dummy.rotation.set(range(rng, -0.4, 0.4), rng() * TAU, range(rng, -0.35, 0.35));
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);
    color.set(rockPalette[Math.floor(rng() * rockPalette.length)]);
    rocks.setColorAt(placedRocks, color);
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  group.add(rocks);

  // A small summit cairn-style rock cluster
  const cairnMat = new THREE.MeshStandardMaterial({
    color: '#817a6f',
    roughness: 0.97,
    flatShading: true,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    const x = LANDMARKS.summit.x + Math.cos(a) * range(rng, 0.5, 1.4);
    const z = LANDMARKS.summit.z + Math.sin(a) * range(rng, 0.5, 1.4);
    const h = islandHeight(x, z);
    const s = range(rng, 0.55, 1.05);
    dummy.position.set(x, h + s * 0.25, z);
    dummy.rotation.set(range(rng, -0.3, 0.3), rng() * TAU, range(rng, -0.3, 0.3));
    dummy.scale.set(s * 1.2, s * 0.75, s * 1.05);
    dummy.updateMatrix();
    const rock = new THREE.Mesh(rockGeo, cairnMat);
    rock.position.copy(dummy.position);
    rock.rotation.copy(dummy.rotation);
    rock.scale.copy(dummy.scale);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  /* ---------------- Bushes ---------------- */
  const bushCount = 72;
  const bushGeo = new THREE.IcosahedronGeometry(1, 1);
  const bushMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    flatShading: true,
  });
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
  bushes.castShadow = true;
  bushes.receiveShadow = true;
  const bushPalette = ['#3f7a3f', '#4b8946', '#5c9a4d', '#346b3a', '#69a354'];

  let placedBushes = 0;
  guard = 0;
  while (placedBushes < bushCount && guard++ < 3000) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 21.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = islandHeight(x, z);
    if (h < 1.8) continue;
    if (terrainSlope(x, z) > 0.82) continue;
    if (blocked(x, z, { hut: 5.2, fire: 2.3, lighthouse: 4.2, pier: 2.6, boat: 6 })) continue;

    const s = range(rng, 0.42, 1.08);
    const sy = s * range(rng, 0.65, 0.9);
    dummy.position.set(x, h + sy * 0.55, z);
    dummy.rotation.set(range(rng, -0.15, 0.15), rng() * TAU, range(rng, -0.15, 0.15));
    dummy.scale.set(s * range(rng, 0.9, 1.25), sy, s * range(rng, 0.9, 1.25));
    dummy.updateMatrix();
    bushes.setMatrixAt(placedBushes, dummy.matrix);
    color.set(bushPalette[Math.floor(rng() * bushPalette.length)]);
    color.multiplyScalar(range(rng, 0.85, 1.1));
    bushes.setColorAt(placedBushes, color);
    placedBushes++;
  }
  bushes.count = placedBushes;
  bushes.instanceMatrix.needsUpdate = true;
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  group.add(bushes);

  /* ---------------- Grass tufts ---------------- */
  const grassCount = 520;
  const grassGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grass.receiveShadow = true;
  const grassPalette = ['#5b8d45', '#6a9c4d', '#4e8040', '#7ea654', '#8cab5a', '#467a3f'];

  let placedGrass = 0;
  guard = 0;
  while (placedGrass < grassCount && guard++ < 8000) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 22.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = islandHeight(x, z);
    if (h < 1.72) continue;
    if (terrainSlope(x, z) > 0.95) continue;
    if (blocked(x, z, { hut: 4.6, fire: 2.0, lighthouse: 4.0, pier: 2.3, boat: 6 })) continue;

    const s = range(rng, 0.42, 0.95);
    dummy.position.set(x, h - 0.04, z);
    dummy.rotation.set(0, rng() * TAU, 0);
    dummy.scale.set(s * range(rng, 0.8, 1.15), s * range(rng, 0.75, 1.25), s);
    dummy.updateMatrix();
    grass.setMatrixAt(placedGrass, dummy.matrix);
    color.set(grassPalette[Math.floor(rng() * grassPalette.length)]);
    color.multiplyScalar(range(rng, 0.86, 1.08));
    grass.setColorAt(placedGrass, color);
    placedGrass++;
  }
  grass.count = placedGrass;
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  group.add(grass);

  /* ---------------- Wildflowers ---------------- */
  const flowerCount = 150;
  const flowerGeo = new THREE.OctahedronGeometry(0.17, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.72,
    flatShading: true,
  });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const flowerPalette = ['#fff2cf', '#ffd66e', '#ff9ab5', '#d3b2ff', '#ffb27a', '#fff7ea'];

  let placedFlowers = 0;
  guard = 0;
  while (placedFlowers < flowerCount && guard++ < 6000) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 20.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = islandHeight(x, z);
    if (h < 1.95) continue;
    if (terrainSlope(x, z) > 0.7) continue;
    if (blocked(x, z, { hut: 4.6, fire: 2.0, lighthouse: 4.0, pier: 2.3, boat: 6 })) continue;

    const s = range(rng, 0.62, 1.15);
    dummy.position.set(x, h + range(rng, 0.32, 0.58), z);
    dummy.rotation.set(rng() * 0.6, rng() * TAU, rng() * 0.6);
    dummy.scale.set(s, s * 0.52, s);
    dummy.updateMatrix();
    flowers.setMatrixAt(placedFlowers, dummy.matrix);
    color.set(flowerPalette[Math.floor(rng() * flowerPalette.length)]);
    flowers.setColorAt(placedFlowers, color);
    placedFlowers++;
  }
  flowers.count = placedFlowers;
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  group.add(flowers);

  /* ---------------- Birds ---------------- */
  const birds = createBirds();
  group.add(birds.group);

  function update(elapsed, dt, cycle) {
    birds.step(elapsed, dt);
    birds.group.visible = cycle.nightFactor < 0.55;
  }

  return { group, update };
}
