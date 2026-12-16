import * as THREE from 'three';
import { mulberry32, range } from '../core/noise.js';
import { LANDMARKS, islandHeight } from './terrain.js';

const TAU = Math.PI * 2;

function makePointsGeometry(count, extras) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  for (const [name, size] of Object.entries(extras)) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
  }
  return geometry;
}

const flameVertex = /* glsl */ `
  uniform float uTime;
  uniform float uScale;

  attribute float aSeed;
  attribute float aSpeed;

  varying float vLife;
  varying float vSeed;

  void main() {
    float life = fract(uTime * aSpeed * 0.62 + aSeed * 7.13);
    float ang = aSeed * 31.4 + life * 5.2;
    float radius = mix(0.37, 0.025, pow(life, 0.72)) * (0.4 + 0.6 * fract(aSeed * 13.7));

    vec3 p = position;
    p.x += cos(ang) * radius + sin(life * 7.0 + aSeed * 20.0) * 0.07 * life;
    p.z += sin(ang) * radius + cos(life * 6.2 + aSeed * 17.0) * 0.07 * life;
    p.y += 0.1 + life * (1.15 + 0.55 * fract(aSeed * 7.9));

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float size = mix(0.86, 0.18, life) * (0.55 + 0.56 * fract(aSeed * 5.3));
    gl_PointSize = size * uScale / max(-mv.z, 0.1);

    vLife = life;
    vSeed = aSeed;
  }
`;

const flameFragment = /* glsl */ `
  uniform float uOpacity;

  varying float vLife;
  varying float vSeed;

  void main() {
    vec2 pc = gl_PointCoord - 0.5;
    float d = length(vec2(pc.x * 1.3, (pc.y + 0.03) * 1.0));
    float soft = smoothstep(0.5, 0.08, d);

    vec3 hot = vec3(1.0, 0.7, 0.3);
    vec3 mid = vec3(1.0, 0.36, 0.06);
    vec3 cool = vec3(0.68, 0.09, 0.015);
    vec3 col = mix(hot, mid, smoothstep(0.04, 0.46, vLife));
    col = mix(col, cool, smoothstep(0.42, 0.88, vLife));

    float fade = smoothstep(0.0, 0.07, vLife) * (1.0 - smoothstep(0.62, 1.0, vLife));
    float alpha = soft * fade * uOpacity * 0.82;

    gl_FragColor = vec4(col * (0.85 + 1.05 * (1.0 - vLife)), alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const sparkVertex = /* glsl */ `
  uniform float uTime;
  uniform float uScale;

  attribute float aSeed;

  varying float vLife;

  void main() {
    float life = fract(uTime * (0.36 + 0.28 * aSeed) + aSeed * 3.71);
    float ang = aSeed * 40.0 + life * 5.5;

    vec3 p = position;
    p.x += cos(ang) * (0.12 + life * 0.55) + sin(life * 15.0 + aSeed * 30.0) * 0.16;
    p.z += sin(ang) * (0.12 + life * 0.55) + cos(life * 13.0 + aSeed * 20.0) * 0.16;
    p.y += 0.35 + life * (3.1 + 1.9 * fract(aSeed * 9.1)) + sin(life * 9.0 + aSeed * 10.0) * 0.1;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float size = mix(0.15, 0.05, life) * (0.65 + 0.6 * fract(aSeed * 6.7));
    gl_PointSize = size * uScale / max(-mv.z, 0.1);
    vLife = life;
  }
`;

const sparkFragment = /* glsl */ `
  uniform float uOpacity;
  varying float vLife;

  void main() {
    vec2 pc = gl_PointCoord - 0.5;
    float d = length(pc) * 2.0;
    float glow = exp(-d * d * 4.5);
    float fade = smoothstep(0.0, 0.05, vLife) * (1.0 - smoothstep(0.45, 0.98, vLife));

    vec3 col = mix(vec3(1.0, 0.55, 0.16), vec3(1.0, 0.9, 0.6), 1.0 - vLife);
    float alpha = glow * fade * uOpacity;
    gl_FragColor = vec4(col * 2.6, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const smokeVertex = /* glsl */ `
  uniform float uTime;
  uniform float uScale;

  attribute float aSeed;

  varying float vLife;
  varying float vSeed;

  void main() {
    float life = fract(uTime * (0.075 + 0.055 * aSeed) + aSeed * 5.33);
    float ang = aSeed * 19.0 + life * 1.8;

    vec3 p = position;
    p.x += cos(ang) * (0.1 + life * 0.65) + life * life * 2.2;
    p.z += sin(ang) * (0.1 + life * 0.6) + sin(life * 4.0 + aSeed * 16.0) * 0.4;
    p.y += 1.25 + life * 4.6;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float size = mix(0.62, 2.05, pow(life, 0.8)) * (0.75 + 0.5 * fract(aSeed * 3.1));
    gl_PointSize = size * uScale / max(-mv.z, 0.1);

    vLife = life;
    vSeed = aSeed;
  }
`;

const smokeFragment = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;

  varying float vLife;
  varying float vSeed;

  void main() {
    vec2 pc = gl_PointCoord - 0.5;
    float d = length(pc) * 2.0;
    float soft = exp(-d * d * 3.0) * smoothstep(1.0, 0.35, d);
    float wisp = 0.72 + 0.28 * sin(pc.x * 11.0 + vSeed * 30.0) * sin(pc.y * 9.0 - vSeed * 21.0);
    float fade = smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.5, 1.0, vLife));
    float alpha = soft * wisp * fade * uOpacity;

    gl_FragColor = vec4(uColor, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const fireflyVertex = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uOpacity;

  attribute float aSeed;
  attribute float aPhase;
  attribute float aSize;

  varying float vBlink;

  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.3 + aSeed * 31.0) * 1.4 + sin(uTime * 0.67 + aSeed * 11.0) * 0.4;
    p.y += sin(uTime * 0.52 + aSeed * 17.0) * 0.42 + sin(uTime * 0.91 + aSeed * 5.0) * 0.14;
    p.z += cos(uTime * 0.26 + aSeed * 23.0) * 1.4 + cos(uTime * 0.61 + aSeed * 13.0) * 0.4;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    gl_PointSize = aSize * 0.3 * uScale / max(-mv.z, 0.1);

    float pulse = 0.5 + 0.5 * sin(uTime * (1.0 + aSeed * 1.7) + aPhase * 6.283);
    vBlink = smoothstep(0.28, 1.0, pulse) * uOpacity;
  }
`;

const fireflyFragment = /* glsl */ `
  varying float vBlink;

  void main() {
    vec2 pc = gl_PointCoord - 0.5;
    float d = length(pc) * 2.0;
    float halo = exp(-d * d * 3.6) * 0.55;
    float core = smoothstep(0.42, 0.0, d);
    float alpha = clamp(halo + core, 0.0, 1.0) * vBlink;

    vec3 col = mix(vec3(0.72, 0.96, 0.32), vec3(1.0, 0.93, 0.58), core);
    gl_FragColor = vec4(col * (1.1 + core * 2.0), alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCampfire() {
  const group = new THREE.Group();
  group.name = 'campfire';
  group.position.set(LANDMARKS.fire.x, LANDMARKS.fire.height, LANDMARKS.fire.z);

  const rng = mulberry32(7777);

  // Stone ring
  const stoneGeo = new THREE.DodecahedronGeometry(0.23, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#6f6a62',
    roughness: 0.96,
    flatShading: true,
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + range(rng, -0.12, 0.12);
    const r = range(rng, 0.82, 0.98);
    const stone = new THREE.Mesh(stoneGeo, stoneMat);
    stone.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
    stone.scale.set(range(rng, 0.9, 1.35), range(rng, 0.65, 0.95), range(rng, 0.9, 1.25));
    stone.rotation.set(rng() * 2, rng() * TAU, rng() * 2);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Ash bed
  const ashMat = new THREE.MeshStandardMaterial({ color: '#2a2521', roughness: 1 });
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.72, 20), ashMat);
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.035;
  ash.receiveShadow = true;
  group.add(ash);

  // Ember glow under the logs
  const emberMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 0.42, 0.08),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const embers = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), emberMat);
  embers.rotation.x = -Math.PI / 2;
  embers.position.y = 0.045;
  group.add(embers);

  // Logs
  const logMat = new THREE.MeshStandardMaterial({
    color: '#4a3324',
    roughness: 0.96,
    flatShading: false,
  });
  const logConfigs = [
    [0.0, 0.22, 0.0, 1.45, 0.3, 0.15, 1.45, 0.0],
    [0.05, 0.27, 0.05, 1.4, 1.2, 0.1, 1.35, 0.22],
    [-0.05, 0.24, 0.02, 1.25, 2.1, 0.2, 1.2, -0.18],
    [0.1, 0.55, 0.05, 1.05, 0.7, 0.35, 0.62, 0.55],
    [-0.08, 0.55, -0.06, 1.0, 2.5, -0.3, 0.6, -0.6],
  ];
  for (const [x, y, z, len, yaw, tiltX, tiltZ, ...rest] of logConfigs) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, len, 7), logMat);
    log.position.set(x, y, z);
    log.rotation.order = 'YXZ';
    log.rotation.y = yaw;
    log.rotation.x = tiltZ;
    log.rotation.z = tiltX;
    log.castShadow = true;
    log.receiveShadow = true;
    group.add(log);
  }

  // --- Particles ---
  const flamesGeo = makePointsGeometry(72, { aSpeed: 1 });
  {
    const seeds = flamesGeo.attributes.aSeed.array;
    const speeds = flamesGeo.attributes.aSpeed.array;
    for (let i = 0; i < seeds.length; i++) {
      seeds[i] = rng();
      speeds[i] = 0.75 + rng() * 0.55;
    }
  }

  const flameUniforms = {
    uTime: { value: 0 },
    uScale: { value: 1000 },
    uOpacity: { value: 1 },
  };
  const flameMaterial = new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    vertexShader: flameVertex,
    fragmentShader: flameFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const flames = new THREE.Points(flamesGeo, flameMaterial);
  flames.frustumCulled = false;
  flames.renderOrder = 3;
  group.add(flames);

  const sparksGeo = makePointsGeometry(30, {});
  {
    const seeds = sparksGeo.attributes.aSeed.array;
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng();
  }
  const sparkUniforms = {
    uTime: { value: 0 },
    uScale: { value: 1000 },
    uOpacity: { value: 1 },
  };
  const sparkMaterial = new THREE.ShaderMaterial({
    uniforms: sparkUniforms,
    vertexShader: sparkVertex,
    fragmentShader: sparkFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const sparks = new THREE.Points(sparksGeo, sparkMaterial);
  sparks.frustumCulled = false;
  sparks.renderOrder = 4;
  group.add(sparks);

  const smokeGeo = makePointsGeometry(26, {});
  {
    const seeds = smokeGeo.attributes.aSeed.array;
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng();
  }
  const smokeUniforms = {
    uTime: { value: 0 },
    uScale: { value: 1000 },
    uOpacity: { value: 0.3 },
    uColor: { value: new THREE.Color('#8c8580') },
  };
  const smokeMaterial = new THREE.ShaderMaterial({
    uniforms: smokeUniforms,
    vertexShader: smokeVertex,
    fragmentShader: smokeFragment,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const smoke = new THREE.Points(smokeGeo, smokeMaterial);
  smoke.frustumCulled = false;
  smoke.renderOrder = 2;
  group.add(smoke);

  const light = new THREE.PointLight('#ff8a3a', 0, 26, 2);
  light.position.set(0, 1.15, 0);
  group.add(light);

  let viewportScale = 1000;
  const smokeDay = new THREE.Color('#958f89');
  const smokeNight = new THREE.Color('#465066');

  function update(elapsed, cycle) {
    flameUniforms.uTime.value = elapsed;
    sparkUniforms.uTime.value = elapsed;
    smokeUniforms.uTime.value = elapsed;
    flameUniforms.uScale.value = viewportScale;
    sparkUniforms.uScale.value = viewportScale;
    smokeUniforms.uScale.value = viewportScale;

    const firePower = cycle.fireFactor;
    flameUniforms.uOpacity.value = 0.76 + 0.24 * firePower;
    sparkUniforms.uOpacity.value = 0.55 + 0.45 * firePower;
    smokeUniforms.uOpacity.value = 0.12 + 0.07 * firePower;
    smokeUniforms.uColor.value.copy(smokeDay).lerp(smokeNight, cycle.nightFactor);

    emberMat.opacity = 0.5 + 0.35 * firePower;

    const flicker =
      0.86 +
      0.1 * Math.sin(elapsed * 11.3) +
      0.06 * Math.sin(elapsed * 17.7 + 1.3) +
      0.05 * Math.sin(elapsed * 7.1 + 0.6);
    light.intensity = (7 + 38 * cycle.nightFactor) * flicker;
    light.position.x = Math.sin(elapsed * 9.1) * 0.05;
    light.position.z = Math.cos(elapsed * 8.3) * 0.05;
  }

  return {
    group,
    light,
    update,
    setViewportScale(scale) {
      viewportScale = scale;
    },
  };
}

export function createFireflies() {
  const count = 170;
  const rng = mulberry32(24680);

  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);

  let i = 0;
  let guard = 0;
  while (i < count && guard++ < 5000) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 25.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = islandHeight(x, z);
    const base = h > 0.2 ? h : 0.3;
    positions[i * 3] = x;
    positions[i * 3 + 1] = base + range(rng, 0.5, 4.2) + (h < 0.2 ? range(rng, 0, 1.5) : 0);
    positions[i * 3 + 2] = z;
    seeds[i] = rng();
    phases[i] = rng();
    sizes[i] = range(rng, 0.75, 1.5);
    i++;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const uniforms = {
    uTime: { value: 0 },
    uScale: { value: 1000 },
    uOpacity: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: fireflyVertex,
    fragmentShader: fireflyFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'fireflies';
  points.frustumCulled = false;
  points.renderOrder = 5;

  function update(elapsed, cycle) {
    uniforms.uTime.value = elapsed;
    uniforms.uOpacity.value = cycle.fireflyOpacity;
    points.visible = cycle.fireflyOpacity > 0.003;
  }

  return {
    points,
    update,
    setViewportScale(scale) {
      uniforms.uScale.value = scale;
    },
  };
}
