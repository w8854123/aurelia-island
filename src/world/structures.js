import * as THREE from 'three';
import { LANDMARKS } from './terrain.js';

const TAU = Math.PI * 2;

function std(hex, options = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: options.roughness ?? 0.9,
    metalness: options.metalness ?? 0,
    flatShading: options.flatShading ?? false,
    side: options.side ?? THREE.FrontSide,
    vertexColors: options.vertexColors ?? false,
  });
}

const M = {
  woodDark: std('#5a3f2b', { roughness: 0.92 }),
  woodMid: std('#87613f', { roughness: 0.9 }),
  woodLight: std('#b08252', { roughness: 0.86 }),
  deckA: std('#9a7550', { roughness: 0.94 }),
  deckB: std('#8a6644', { roughness: 0.94 }),
  deckC: std('#aa8359', { roughness: 0.94 }),
  plaster: std('#e7c795', { roughness: 0.93 }),
  thatch: std('#c08f4f', { roughness: 1.0, flatShading: true }),
  thatchDark: std('#96703c', { roughness: 1.0, flatShading: true }),
  brass: std('#cba24c', { roughness: 0.35, metalness: 0.8 }),
  stone: std('#7b756c', { roughness: 0.97, flatShading: true }),
  stoneDark: std('#5f5a53', { roughness: 0.97, flatShading: true }),
  towerWhite: std('#f1ece2', { roughness: 0.82 }),
  towerRed: std('#c55343', { roughness: 0.85 }),
  metal: std('#333b45', { roughness: 0.55, metalness: 0.55 }),
  roofRed: std('#813832', { roughness: 0.85, flatShading: true }),
  sail: std('#f3ead9', { roughness: 0.86, side: THREE.DoubleSide }),
  flag: std('#d24c3e', { roughness: 0.8, side: THREE.DoubleSide }),
};

function addMesh(parent, geometry, material, x, y, z, opts = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (opts.rotation) mesh.rotation.set(...opts.rotation);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

function addBox(parent, material, w, h, d, x, y, z, opts) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z, opts);
}

function addCylinder(parent, material, rTop, rBottom, h, radial, x, y, z, opts) {
  return addMesh(parent, new THREE.CylinderGeometry(rTop, rBottom, h, radial), material, x, y, z, opts);
}

/* ------------------------------------------------------------------ */
/*  Hut                                                                */
/* ------------------------------------------------------------------ */

function createHut() {
  const group = new THREE.Group();
  group.name = 'beach-hut';
  group.position.set(LANDMARKS.hut.x, LANDMARKS.hut.height, LANDMARKS.hut.z);
  group.rotation.y = 0.16;

  const windowMaterial = new THREE.MeshStandardMaterial({
    color: '#344650',
    roughness: 0.25,
    metalness: 0.15,
    emissive: new THREE.Color('#ffad55'),
    emissiveIntensity: 0.1,
  });

  // Stilts
  const stiltPositions = [
    [-3.3, -2.7],
    [0, -2.7],
    [3.3, -2.7],
    [-3.3, 2.7],
    [0, 2.7],
    [3.3, 2.7],
    [-3.3, 0],
    [3.3, 0],
  ];
  for (const [x, z] of stiltPositions) {
    addBox(group, M.woodDark, 0.26, 2.3, 0.26, x, 0.0, z);
  }

  // Deck planks
  for (let i = 0; i < 9; i++) {
    const z = -2.8 + i * 0.7;
    const mat = i % 2 === 0 ? M.deckA : M.deckB;
    addBox(group, mat, 7.8, 0.26, 0.64, 0, 0.87, z);
  }

  // Walls + timber frame
  addBox(group, M.plaster, 5.4, 3.1, 4.4, 0, 2.55, 0);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(group, M.woodDark, 0.24, 3.2, 0.24, sx * 2.73, 2.55, sz * 2.23);
    }
  }
  addBox(group, M.woodDark, 5.9, 0.24, 0.24, 0, 4.06, 2.23);
  addBox(group, M.woodDark, 5.9, 0.24, 0.24, 0, 4.06, -2.23);
  addBox(group, M.woodDark, 0.24, 0.24, 4.9, 2.73, 4.06, 0);
  addBox(group, M.woodDark, 0.24, 0.24, 4.9, -2.73, 4.06, 0);
  addBox(group, M.woodDark, 5.7, 0.16, 0.14, 0, 1.16, 2.25);
  addBox(group, M.woodDark, 0.14, 0.16, 4.7, 2.75, 1.16, 0);
  addBox(group, M.woodDark, 0.14, 0.16, 4.7, -2.75, 1.16, 0);

  // Roof: layered thatch pyramid
  const lowerRoofGeo = new THREE.ConeGeometry(1, 1, 4);
  lowerRoofGeo.rotateY(Math.PI / 4);
  lowerRoofGeo.translate(0, 0.5, 0);
  const lowerRoof = addMesh(group, lowerRoofGeo, M.thatchDark, 0, 3.8, 0);
  lowerRoof.scale.set(6.9, 1.05, 6.1);

  const mainRoofGeo = new THREE.ConeGeometry(1, 1, 4);
  mainRoofGeo.rotateY(Math.PI / 4);
  mainRoofGeo.translate(0, 0.5, 0);
  const mainRoof = addMesh(group, mainRoofGeo, M.thatch, 0, 4.16, 0);
  mainRoof.scale.set(6.25, 2.9, 5.5);

  const finial = addMesh(
    group,
    new THREE.SphereGeometry(0.2, 12, 8),
    M.woodDark,
    0,
    7.12,
    0,
  );
  finial.scale.y = 1.3;

  // Door
  addBox(group, M.woodDark, 1.08, 2.08, 0.14, -0.9, 2.04, 2.26);
  addBox(group, M.woodLight, 0.12, 2.2, 0.18, -1.5, 2.1, 2.29);
  addBox(group, M.woodLight, 0.12, 2.2, 0.18, -0.3, 2.1, 2.29);
  addBox(group, M.woodLight, 1.34, 0.14, 0.2, -0.9, 3.2, 2.29);
  addBox(group, M.woodMid, 0.86, 0.55, 0.05, -0.9, 1.65, 2.34);
  addBox(group, M.woodMid, 0.86, 0.55, 0.05, -0.9, 2.4, 2.34);
  addMesh(group, new THREE.SphereGeometry(0.06, 10, 8), M.brass, -0.5, 2.05, 2.37);

  // Windows
  function addWindow(x, y, z, rotationY, width = 1.35, height = 1.15) {
    const win = new THREE.Group();
    win.position.set(x, y, z);
    win.rotation.y = rotationY;
    addBox(win, M.woodDark, width, height, 0.14, 0, 0, 0);
    addBox(win, windowMaterial, width - 0.26, height - 0.26, 0.08, 0, 0, 0.05, {
      castShadow: false,
    });
    addBox(win, M.woodDark, 0.06, height - 0.24, 0.06, 0, 0, 0.09, { castShadow: false });
    addBox(win, M.woodDark, width - 0.24, 0.06, 0.06, 0, 0, 0.09, { castShadow: false });
    addBox(win, M.woodLight, width + 0.2, 0.1, 0.24, 0, -height / 2 - 0.06, 0.07);
    group.add(win);
    return win;
  }

  addWindow(1.15, 2.78, 2.23, 0);
  addWindow(2.73, 2.78, 0.25, Math.PI / 2, 1.3, 1.05);
  addWindow(-2.73, 2.78, 0.15, -Math.PI / 2, 1.3, 1.05);
  addWindow(0.2, 2.82, -2.23, Math.PI, 1.2, 1.0);

  // Porch railings (opening around the steps)
  const railY = 1.9;
  const postY = 1.48;
  for (const [x0, x1] of [
    [-3.65, -1.55],
    [-0.25, 3.65],
  ]) {
    const len = x1 - x0;
    const cx = (x0 + x1) / 2;
    addBox(group, M.woodMid, len, 0.1, 0.12, cx, railY, 3.05);
    addBox(group, M.woodMid, len, 0.08, 0.1, cx, 1.5, 3.05);
    addBox(group, M.woodDark, 0.14, 1.02, 0.14, x0, postY, 3.05);
    addBox(group, M.woodDark, 0.14, 1.02, 0.14, x1, postY, 3.05);
  }
  // Side porch posts
  addBox(group, M.woodDark, 0.14, 1.02, 0.14, -3.65, postY, -2.85);
  addBox(group, M.woodDark, 0.14, 1.02, 0.14, 3.65, postY, -2.85);
  addBox(group, M.woodMid, 0.12, 0.1, 6.0, -3.65, railY, 0);
  addBox(group, M.woodMid, 0.12, 0.1, 6.0, 3.65, railY, 0);

  // Steps
  for (let i = 0; i < 3; i++) {
    const top = 0.77 - i * 0.23;
    addBox(group, i % 2 ? M.woodMid : M.woodLight, 1.28, 0.2, 0.42, -0.9, top - 0.1, 3.48 + i * 0.4);
  }

  // Hanging porch lantern
  addBox(group, M.metal, 0.05, 0.05, 0.42, 0.05, 3.58, 2.44);
  addBox(group, M.metal, 0.05, 0.34, 0.05, 0.05, 3.42, 2.64);
  const lantern = addMesh(
    group,
    new THREE.SphereGeometry(0.16, 12, 10),
    windowMaterial,
    0.05,
    3.18,
    2.64,
    { castShadow: false },
  );
  lantern.scale.y = 1.25;
  addCylinder(group, M.metal, 0.08, 0.14, 0.1, 8, 0.05, 3.41, 2.64);

  const light = new THREE.PointLight('#ffb45f', 0, 20, 2);
  light.position.set(1.2, 2.9, 3.6);
  group.add(light);

  return {
    group,
    light,
    update(elapsed, cycle) {
      const flicker = 1 + Math.sin(elapsed * 7.1) * 0.025 + Math.sin(elapsed * 13.7) * 0.015;
      windowMaterial.emissiveIntensity = 0.08 + 2.15 * cycle.lampFactor * flicker;
      light.intensity = 18 * cycle.lampFactor * flicker;
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Lighthouse                                                         */
/* ------------------------------------------------------------------ */

const beamVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const beamFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    float along = clamp(vUv.y, 0.0, 1.0); // 1 near lantern, 0 at far end

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 n = normalize(vNormalW);
    float facing = abs(dot(n, viewDir));
    float soft = pow(clamp(facing, 0.0, 1.0), 1.15);

    float fade = pow(along, 3.3);
    float nearBoost = 1.0 + pow(along, 9.0) * 1.8;
    float alpha = soft * fade * nearBoost * uOpacity;

    vec3 col = mix(uColor * 0.78, uColor * 1.22, along);
    gl_FragColor = vec4(col, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createLighthouse() {
  const group = new THREE.Group();
  group.name = 'lighthouse';
  group.position.set(LANDMARKS.lighthouse.x, LANDMARKS.lighthouse.height, LANDMARKS.lighthouse.z);

  const glassMaterial = new THREE.MeshStandardMaterial({
    color: '#ffdd9e',
    roughness: 0.24,
    metalness: 0.1,
    emissive: new THREE.Color('#ffb246'),
    emissiveIntensity: 0.2,
  });

  // Plinth + boulders
  addCylinder(group, M.stoneDark, 3.45, 3.75, 1.4, 10, 0, 0.7, 0);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockSpots = [
    [3.3, 0.55, 1.2, 1.15, 0.85, 1.0, 0.4],
    [-2.9, 0.5, 2.1, 1.0, 0.7, 0.9, 1.3],
    [1.6, 0.45, -3.2, 0.95, 0.65, 1.1, 2.1],
    [-2.4, 0.5, -2.6, 1.15, 0.8, 0.95, 0.9],
    [3.9, 0.3, -0.8, 0.8, 0.55, 0.85, 2.7],
  ];
  for (const [x, y, z, sx, sy, sz, ry] of rockSpots) {
    const rock = addMesh(group, rockGeo, M.stone, x, y, z, { rotation: [0.2, ry, 0.1] });
    rock.scale.set(sx, sy, sz);
  }

  // Tower bands
  const bands = [
    [2.1, 1.82, 3.0, 2.9, M.towerWhite],
    [1.82, 1.66, 1.5, 5.15, M.towerRed],
    [1.66, 1.42, 3.0, 7.4, M.towerWhite],
    [1.42, 1.28, 1.35, 9.575, M.towerRed],
    [1.28, 1.22, 0.7, 10.6, M.towerWhite],
  ];
  for (const [rTop, rBottom, h, y, mat] of bands) {
    addCylinder(group, mat, rTop, rBottom, h, 28, 0, y, 0);
  }

  // Base door
  addBox(group, M.woodDark, 0.95, 1.75, 0.24, 0, 2.32, 2.02);
  addBox(group, M.woodLight, 1.2, 0.16, 0.3, 0, 3.26, 2.03);
  addBox(group, M.woodLight, 0.16, 1.9, 0.28, -0.56, 2.36, 2.03);
  addBox(group, M.woodLight, 0.16, 1.9, 0.28, 0.56, 2.36, 2.03);

  // Tower slit windows
  const slitMat = glassMaterial;
  const slits = [
    [0.0, 3.55, 1.98, 0.4],
    [0.75, 7.1, 1.52, 0.36],
    [-0.65, 7.55, 1.49, 0.36],
    [2.5, 4.95, 1.66, 0.34],
  ];
  for (const [angle, y, radius, w] of slits) {
    const slit = new THREE.Group();
    const r = radius + 0.02;
    slit.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    slit.rotation.y = angle;
    addBox(slit, M.woodDark, w + 0.16, 0.92, 0.1, 0, 0, -0.02);
    addBox(slit, slitMat, w, 0.72, 0.05, 0, 0, 0.04, { castShadow: false });
    group.add(slit);
  }

  // Gallery deck + railing
  addCylinder(group, M.metal, 1.95, 1.8, 0.26, 24, 0, 11.08, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    addCylinder(
      group,
      M.metal,
      0.04,
      0.04,
      0.76,
      6,
      Math.cos(a) * 1.76,
      11.58,
      Math.sin(a) * 1.76,
    );
  }
  const rail = addMesh(group, new THREE.TorusGeometry(1.76, 0.055, 6, 36), M.metal, 0, 11.95, 0, {
    rotation: [Math.PI / 2, 0, 0],
  });
  rail.castShadow = false;

  // Lantern room
  addCylinder(group, M.metal, 1.08, 1.04, 0.22, 20, 0, 11.32, 0);
  addCylinder(group, glassMaterial, 0.85, 0.92, 1.62, 20, 0, 12.25, 0, { castShadow: false });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    addBox(group, M.metal, 0.075, 1.64, 0.075, Math.cos(a) * 0.92, 12.25, Math.sin(a) * 0.92, {
      rotation: [0, -a, 0],
    });
  }
  addCylinder(group, M.metal, 1.12, 1.12, 0.16, 20, 0, 13.13, 0);
  addMesh(group, new THREE.ConeGeometry(1.28, 1.32, 20), M.roofRed, 0, 13.86, 0);
  addMesh(group, new THREE.SphereGeometry(0.17, 12, 10), M.metal, 0, 14.62, 0);

  // Point light
  const light = new THREE.PointLight('#ffd18a', 0, 58, 2);
  light.position.set(0, 12.25, 0);
  group.add(light);

  // Rotating beams
  const beamGeometry = new THREE.ConeGeometry(4.1, 72, 26, 1, true);
  beamGeometry.translate(0, -36, 0);
  beamGeometry.rotateZ(Math.PI / 2);

  const beamUniforms = {
    uColor: { value: new THREE.Color('#ffd28e') },
    uOpacity: { value: 0 },
  };
  const beamMaterial = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    vertexShader: beamVertex,
    fragmentShader: beamFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const beamPivot = new THREE.Group();
  beamPivot.position.set(0, 12.25, 0);
  const beamA = new THREE.Mesh(beamGeometry, beamMaterial);
  beamA.renderOrder = 4;
  beamA.frustumCulled = false;
  beamPivot.add(beamA);
  const beamB = new THREE.Mesh(beamGeometry, beamMaterial);
  beamB.rotation.y = Math.PI;
  beamB.renderOrder = 4;
  beamB.frustumCulled = false;
  beamPivot.add(beamB);
  group.add(beamPivot);

  return {
    group,
    light,
    beamPivot,
    beamUniforms,
    update(elapsed, dt, cycle) {
      const beam = cycle.beamOpacity;
      glassMaterial.emissiveIntensity = 0.2 + 1.65 * beam;
      light.intensity = 85 * beam;
      beamUniforms.uOpacity.value = beam * 0.42;
      beamPivot.rotation.y += dt * 0.52;
      beamPivot.visible = beam > 0.004;
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Pier                                                               */
/* ------------------------------------------------------------------ */

function createPier() {
  const group = new THREE.Group();
  group.name = 'pier';
  const start = LANDMARKS.pierStart;
  const length = LANDMARKS.pierEnd.z - start.z;
  group.position.set(start.x, 0, start.z);

  const deckY = LANDMARKS.pierDeckY;
  const plankCount = 21;
  const spacing = length / plankCount;

  for (let i = 0; i < plankCount; i++) {
    const mat = i % 3 === 0 ? M.deckB : i % 3 === 1 ? M.deckA : M.deckC;
    const plank = addBox(
      group,
      mat,
      3.15 + (i % 4 === 0 ? 0.08 : -0.04),
      0.16,
      0.76,
      (i % 2 === 0 ? 0.03 : -0.03),
      deckY - 0.08,
      0.45 + i * spacing,
      { rotation: [0, (i % 3 - 1) * 0.012, 0] },
    );
    plank.receiveShadow = true;
  }

  // Longitudinal beams
  addBox(group, M.woodDark, 0.2, 0.24, length + 0.5, -1.25, deckY - 0.28, length / 2);
  addBox(group, M.woodDark, 0.2, 0.24, length + 0.5, 1.25, deckY - 0.28, length / 2);

  // Support piles and mooring posts
  const postCount = 7;
  for (let i = 0; i < postCount; i++) {
    const z = 0.8 + (i / (postCount - 1)) * (length - 1.4);
    const isEnd = i === postCount - 1;
    const topY = deckY + (isEnd ? 0.85 : 0.42);
    for (const x of [-1.48, 1.48]) {
      const h = topY + 3.8;
      addCylinder(group, M.woodDark, 0.13, 0.16, h, 7, x, topY - h / 2, z);
    }
    addBox(group, M.woodDark, 3.3, 0.14, 0.16, 0, deckY - 0.4, z);
  }

  // Lamp post at the end of the pier
  const lampMaterial = new THREE.MeshStandardMaterial({
    color: '#ffe6af',
    roughness: 0.3,
    emissive: new THREE.Color('#ffbd5e'),
    emissiveIntensity: 0.15,
  });
  const lampZ = length - 0.7;
  addBox(group, M.woodDark, 0.18, 2.5, 0.18, 1.18, deckY + 1.25, lampZ);
  addBox(group, M.woodDark, 0.72, 0.12, 0.12, 0.86, deckY + 2.46, lampZ);
  addBox(group, M.metal, 0.04, 0.22, 0.04, 0.58, deckY + 2.32, lampZ);
  addMesh(group, new THREE.SphereGeometry(0.19, 12, 10), lampMaterial, 0.58, deckY + 2.08, lampZ, {
    castShadow: false,
  });
  addCylinder(group, M.metal, 0.06, 0.16, 0.12, 8, 0.58, deckY + 2.28, lampZ);

  const light = new THREE.PointLight('#ffbc63', 0, 20, 2);
  light.position.set(0.58, deckY + 2.08, lampZ);
  group.add(light);

  return {
    group,
    light,
    update(elapsed, cycle) {
      const flicker = 1 + Math.sin(elapsed * 6.3 + 1.2) * 0.03;
      lampMaterial.emissiveIntensity = 0.12 + 2.1 * cycle.lampFactor * flicker;
      light.intensity = 16 * cycle.lampFactor * flicker;
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Sailboat                                                           */
/* ------------------------------------------------------------------ */

function createHullGeometry() {
  const stations = 22;
  const positions = [];
  const colors = [];
  const indices = [];

  const cTop = new THREE.Color('#f0e1c6');
  const cMid = new THREE.Color('#bf6845');
  const cBottom = new THREE.Color('#7b3f30');

  for (let s = 0; s <= stations; s++) {
    const t = s / stations;
    const z = -2.35 + t * 4.8;
    const width = 1.02 * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * t)), 0.72);
    const gunY = 0.58 + 0.16 * Math.sin(Math.PI * Math.pow(t, 0.8));
    const botY = -0.38 + 0.34 * Math.pow(t, 2.2);
    const edgeY = botY + (gunY - botY) * 0.52;
    const w = Math.max(0.035, width);

    const row = [
      [-w, gunY, cTop],
      [-w * 0.78, edgeY, cMid],
      [0, botY, cBottom],
      [w * 0.78, edgeY, cMid],
      [w, gunY, cTop],
    ];

    for (const [x, y, color] of row) {
      positions.push(x, y, z);
      colors.push(color.r, color.g, color.b);
    }
  }

  for (let s = 0; s < stations; s++) {
    for (let k = 0; k < 4; k++) {
      const a = s * 5 + k;
      const b = (s + 1) * 5 + k;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createSailGeometry(A, B, C, belly, segments = 10) {
  const positions = [];
  const indices = [];
  const stride = segments + 1;
  const ab = new THREE.Vector3().subVectors(B, A);
  const ac = new THREE.Vector3().subVectors(C, A);
  const point = new THREE.Vector3();

  for (let iu = 0; iu <= segments; iu++) {
    for (let iv = 0; iv <= segments; iv++) {
      const base = (iu * stride + iv) * 3;
      if (iu + iv > segments) {
        positions.push(0, 0, 0);
        continue;
      }
      const u = iu / segments;
      const v = iv / segments;
      point.copy(A).addScaledVector(ab, u).addScaledVector(ac, v);
      const lift = 27 * belly * u * v * Math.max(0, 1 - u - v);
      positions[base] = point.x + lift;
      positions[base + 1] = point.y;
      positions[base + 2] = point.z;
    }
  }

  for (let iu = 0; iu < segments; iu++) {
    for (let iv = 0; iv < segments; iv++) {
      if (iu + iv >= segments) continue;
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = iu * stride + iv + 1;
      const d = (iu + 1) * stride + iv + 1;
      indices.push(a, b, c);
      if (iu + iv + 1 < segments) indices.push(b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createBoat() {
  const group = new THREE.Group();
  group.name = 'sailboat';
  group.position.set(LANDMARKS.boat.x, 0.3, LANDMARKS.boat.z);
  group.scale.setScalar(1.06);

  const hullMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide,
    flatShading: true,
  });

  const hull = new THREE.Mesh(createHullGeometry(), hullMaterial);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Benches
  addBox(group, M.woodLight, 1.7, 0.08, 0.32, 0, 0.12, -1.05);
  addBox(group, M.woodLight, 1.6, 0.08, 0.32, 0, 0.16, 0.45);

  // Mast + boom
  addCylinder(group, M.woodDark, 0.05, 0.075, 4.9, 8, 0, 2.5, 0.24);
  const boom = addCylinder(group, M.woodDark, 0.045, 0.045, 2.25, 8, 0, 1.38, -0.86, {
    rotation: [Math.PI / 2, 0, 0],
  });
  boom.castShadow = true;

  // Sails
  const mainSail = new THREE.Mesh(
    createSailGeometry(
      new THREE.Vector3(0, 1.42, 0.22),
      new THREE.Vector3(0, 4.86, 0.22),
      new THREE.Vector3(0, 1.42, -1.98),
      0.62,
    ),
    M.sail,
  );
  mainSail.castShadow = true;
  group.add(mainSail);

  const jib = new THREE.Mesh(
    createSailGeometry(
      new THREE.Vector3(0, 0.82, 0.38),
      new THREE.Vector3(0, 4.18, 0.28),
      new THREE.Vector3(0, 0.72, 2.3),
      -0.42,
    ),
    M.sail,
  );
  jib.castShadow = true;
  group.add(jib);

  // Pennant at the masthead
  const pennant = new THREE.Group();
  pennant.position.set(0, 4.98, 0.24);
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0.1, 0, 0, -0.22, 0, 0, -0.05, -0.66], 3),
  );
  flagGeo.computeVertexNormals();
  const flagMesh = new THREE.Mesh(flagGeo, M.flag);
  flagMesh.castShadow = true;
  pennant.add(flagMesh);
  group.add(pennant);

  const baseYaw = 0.52;

  return {
    group,
    update(elapsed) {
      const bob = Math.sin(elapsed * 1.05 + 0.6) * 0.14 + Math.sin(elapsed * 0.53) * 0.06;
      group.position.y = 0.34 + bob;
      group.rotation.z = Math.sin(elapsed * 0.88 + 0.2) * 0.042;
      group.rotation.x = Math.sin(elapsed * 0.71 + 1.1) * 0.026;
      group.rotation.y = baseYaw + Math.sin(elapsed * 0.31) * 0.035;
      pennant.rotation.y = Math.sin(elapsed * 4.1) * 0.28 + Math.sin(elapsed * 6.7) * 0.1;
      mainSail.scale.x = 1 + Math.sin(elapsed * 1.4) * 0.03;
    },
  };
}

export function createStructures() {
  const hut = createHut();
  const lighthouse = createLighthouse();
  const pier = createPier();
  const boat = createBoat();

  return {
    hut,
    lighthouse,
    pier,
    boat,
    update(elapsed, dt, cycle) {
      hut.update(elapsed, cycle);
      lighthouse.update(elapsed, dt, cycle);
      pier.update(elapsed, cycle);
      boat.update(elapsed);
    },
  };
}
