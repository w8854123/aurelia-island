import * as THREE from 'three';
import { mulberry32, range, smoothstep } from '../core/noise.js';

const TAU = Math.PI * 2;
const _meteorDir = new THREE.Vector3();
const _meteorTail = new THREE.Vector3();

function createGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.32)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(7731);

  const base = ctx.createLinearGradient(0, 0, 0, 256);
  base.addColorStop(0, '#f2f6fd');
  base.addColorStop(0.55, '#dfe6f3');
  base.addColorStop(1, '#bfcade');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 256);

  // Maria (darker basaltic plains)
  for (let i = 0; i < 10; i++) {
    const x = range(rng, 40, 470);
    const y = range(rng, 50, 210);
    const r = range(rng, 26, 64);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(108,124,156,0.48)');
    g.addColorStop(0.7, 'rgba(120,136,168,0.24)');
    g.addColorStop(1, 'rgba(136,150,178,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  // Craters
  for (let i = 0; i < 38; i++) {
    const x = range(rng, 10, 502);
    const y = range(rng, 18, 238);
    const r = range(rng, 3, 16);
    const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(92,108,142,0.58)');
    g.addColorStop(0.72, 'rgba(118,134,164,0.36)');
    g.addColorStop(0.9, 'rgba(255,255,255,0.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(1907);

  function puff(cx, cy, r, alpha) {
    const g = ctx.createRadialGradient(cx, cy - r * 0.12, r * 0.05, cx, cy, r);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.45, `rgba(255,255,255,${alpha * 0.72})`);
    g.addColorStop(0.78, `rgba(255,255,255,${alpha * 0.22})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
  }

  // A wide soft base, then taller billows in the middle.
  for (let i = 0; i < 12; i++) {
    const x = 38 + (i / 11) * 180 + range(rng, -7, 7);
    const y = 82 + range(rng, -6, 5) + Math.abs(i - 5.5) * 1.1;
    puff(x, y, range(rng, 30, 44), 0.5);
  }
  for (let i = 0; i < 22; i++) {
    const t = rng();
    const x = 48 + t * 160;
    const dome = Math.sin(t * Math.PI);
    const y = 78 - dome * range(rng, 10, 32) + range(rng, -5, 5);
    puff(x, y, range(rng, 15, 30) * (0.7 + dome * 0.55), range(rng, 0.5, 0.82));
  }
  // A few high wisps.
  for (let i = 0; i < 8; i++) {
    puff(range(rng, 70, 186), range(rng, 30, 52), range(rng, 14, 24), 0.34);
  }

  // Soften the very bottom edge.
  ctx.globalCompositeOperation = 'destination-out';
  const fade = ctx.createLinearGradient(0, 92, 0, 128);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,0.9)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 92, 256, 36);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunGlowColor;
  uniform vec3 uMoonColor;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform float uSunGlow;
  uniform float uMoonGlow;

  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;

    float upMix = pow(clamp(y, 0.0, 1.0), 0.48);
    vec3 col = mix(uHorizonColor, uTopColor, upMix);

    float below = smoothstep(0.0, -0.3, y);
    col = mix(col, uBottomColor, below);

    // Luminous haze hugging the horizon.
    col += uHorizonColor * 0.09 * exp(-abs(y) * 13.0);

    // Wide warm scattering and a tight corona around the sun.
    vec3 sd = normalize(uSunDir);
    float sunDot = max(dot(d, sd), 0.0);
    float halo = pow(sunDot, 8.0) * 0.1
      + pow(sunDot, 44.0) * 0.22
      + pow(sunDot, 380.0) * 0.78;
    float band = exp(-abs(y) * 6.5) * pow(sunDot, 2.6) * 0.28;
    col += uSunGlowColor * (halo + band) * uSunGlow;

    // Cool lunar halo.
    vec3 md = normalize(uMoonDir);
    float moonDot = max(dot(d, md), 0.0);
    col += uMoonColor * (pow(moonDot, 220.0) * 0.24 + pow(moonDot, 22.0) * 0.035) * uMoonGlow;

    // Dither against gradient banding.
    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    col += dither * 0.0025;

    gl_FragColor = vec4(col, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const starVertex = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;

  uniform float uTime;
  uniform float uOpacity;
  uniform float uPixelRatio;

  varying float vTwinkle;
  varying float vWarm;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float speed = 0.65 + fract(aPhase * 2.37) * 1.75;
    float tw = 0.64 + 0.36 * sin(uTime * speed + aPhase * 11.0);
    tw *= 0.82 + 0.18 * sin(uTime * speed * 2.3 + aPhase * 5.0);
    vTwinkle = tw;
    vWarm = fract(aPhase * 7.31);

    gl_PointSize = aSize * uPixelRatio * (0.94 + 0.3 * tw);
  }
`;

const starFragment = /* glsl */ `
  uniform float uOpacity;
  varying float vTwinkle;
  varying float vWarm;

  void main() {
    vec2 pc = gl_PointCoord - 0.5;
    float d = length(pc);
    if (d > 0.5) discard;

    float core = smoothstep(0.5, 0.04, d);
    core *= core;
    float halo = exp(-d * d * 24.0) * 0.32;

    vec3 cool = vec3(0.72, 0.83, 1.0);
    vec3 warm = vec3(1.0, 0.88, 0.72);
    vec3 tint = mix(cool, warm, smoothstep(0.72, 0.98, vWarm));

    float alpha = (core + halo) * vTwinkle * uOpacity * 1.12;
    gl_FragColor = vec4(tint * (1.5 + vTwinkle * 0.9), alpha);
  }
`;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'sky';
    scene.add(this.group);

    this.rng = mulberry32(90210);
    this.glowTexture = createGlowTexture();
    this.moonTexture = createMoonTexture();
    this.cloudTexture = createCloudTexture();

    // --- Sky dome ---
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color('#1d6ed8') },
      uHorizonColor: { value: new THREE.Color('#b6ddff') },
      uBottomColor: { value: new THREE.Color('#8fbce0') },
      uSunGlowColor: { value: new THREE.Color('#ffe8cf') },
      uMoonColor: { value: new THREE.Color('#a9c2ff') },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uSunGlow: { value: 1 },
      uMoonGlow: { value: 0 },
    };

    const domeMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(650, 48, 28), domeMat);
    this.dome.renderOrder = -100;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // --- Sun ---
    this.sunGroup = new THREE.Group();
    this.group.add(this.sunGroup);

    this.sunMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false,
      depthWrite: false,
    });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(12.8, 36, 24), this.sunMaterial);
    this.sunMesh.renderOrder = -90;
    this.sunMesh.frustumCulled = false;
    this.sunGroup.add(this.sunMesh);

    this.sunGlowMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xffd9a8,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    this.sunGlow = new THREE.Sprite(this.sunGlowMaterial);
    this.sunGlow.scale.set(82, 82, 1);
    this.sunGlow.renderOrder = -80;
    this.sunGroup.add(this.sunGlow);

    this._sunDiscColor = new THREE.Color();
    this._lowSunColor = new THREE.Color('#ff6f24');

    // --- Moon ---
    this.moonGroup = new THREE.Group();
    this.group.add(this.moonGroup);

    this.moonMaterial = new THREE.MeshBasicMaterial({
      map: this.moonTexture,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 28), this.moonMaterial);
    this.moonMesh.renderOrder = -88;
    this.moonMesh.frustumCulled = false;
    this.moonGroup.add(this.moonMesh);

    this.moonGlowMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xa9c4ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    this.moonGlow = new THREE.Sprite(this.moonGlowMaterial);
    this.moonGlow.scale.set(70, 70, 1);
    this.moonGlow.renderOrder = -87;
    this.moonGroup.add(this.moonGlow);

    // --- Stars ---
    this._createStars();

    // --- Clouds ---
    this._createClouds();

    // --- Shooting stars ---
    this._createMeteor();
  }

  _createStars() {
    const count = 2600;
    const rng = mulberry32(424242);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const y = range(rng, -0.04, 1);
      const a = rng() * TAU;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const radius = 610;
      positions[i * 3] = Math.cos(a) * r * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(a) * r * radius;

      const bright = Math.pow(rng(), 2.4);
      sizes[i] = 1.0 + bright * 2.9;
      phases[i] = rng() * TAU;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.starUniforms,
      vertexShader: starVertex,
      fragmentShader: starFragment,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.stars = new THREE.Points(geometry, material);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -70;
    this.group.add(this.stars);
  }

  _createClouds() {
    const rng = mulberry32(55123);
    this.cloudMaterial = new THREE.SpriteMaterial({
      map: this.cloudTexture,
      color: 0xffffff,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });

    this.cloudClusters = [];
    const clusterCount = 10;
    const frontAngle = Math.atan2(-43.5, -33);
    const frontOffsets = [-0.82, -0.4, 0.02, 0.44, 0.84];

    for (let c = 0; c < clusterCount; c++) {
      const cluster = new THREE.Group();
      let x, y, z;

      if (c < frontOffsets.length) {
        // Bias a few clouds into the opening view over the island.
        const angle = frontAngle + frontOffsets[c] + range(rng, -0.08, 0.08);
        const dist = range(rng, 205, 335);
        x = Math.cos(angle) * dist;
        z = Math.sin(angle) * dist;
        y = range(rng, 46, 72);
      } else {
        do {
          x = range(rng, -320, 320);
          z = range(rng, -300, 300);
        } while (Math.hypot(x, z) < 150 || Math.hypot(x, z) > 380);
        y = range(rng, 48, 84);
      }

      cluster.position.set(x, y, z);
      cluster.userData.speed = range(rng, 0.5, 1.1);

      const puffs = 4 + Math.floor(rng() * 3);
      const scaleBase = range(rng, 25, 40);
      for (let p = 0; p < puffs; p++) {
        const sprite = new THREE.Sprite(this.cloudMaterial);
        const px = (p - (puffs - 1) / 2) * scaleBase * 0.46 + range(rng, -7, 7);
        const pz = range(rng, -14, 14);
        const py = range(rng, -4, 4);
        sprite.position.set(px, py, pz);
        const s = scaleBase * range(rng, 0.72, 1.16);
        sprite.scale.set(s, s * 0.5, 1);
        cluster.add(sprite);
      }

      this.group.add(cluster);
      this.cloudClusters.push(cluster);
    }
  }

  _createMeteor() {
    this.meteorPosition = new Float32Array(6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.meteorPosition, 3));

    this.meteorMaterial = new THREE.LineBasicMaterial({
      color: new THREE.Color(2.6, 3.0, 4.2),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    this.meteor = new THREE.Line(geometry, this.meteorMaterial);
    this.meteor.frustumCulled = false;
    this.meteor.visible = false;
    this.meteor.renderOrder = -60;
    this.scene.add(this.meteor);

    this._meteor = {
      active: false,
      progress: 0,
      duration: 0.95,
      cooldown: 3 + this.rng() * 5,
      start: new THREE.Vector3(),
      end: new THREE.Vector3(),
      tail: new THREE.Vector3(),
    };
  }

  _triggerMeteor() {
    const m = this._meteor;
    // Aim meteors across the sky in front of the island (the opening view).
    const frontAz = Math.atan2(-43.5, -33);
    const az = frontAz + range(this.rng, -0.85, 0.85);
    const el = range(this.rng, 0.14, 0.3);
    const ce = Math.cos(el);
    m.start.set(Math.cos(az) * ce, Math.sin(el), Math.sin(az) * ce).normalize();

    const horizontal = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az));
    if (this.rng() < 0.5) horizontal.multiplyScalar(-1);
    horizontal.y = range(this.rng, -1.3, -0.45);
    horizontal.normalize();

    m.end.copy(m.start).addScaledVector(horizontal, range(this.rng, 0.2, 0.32)).normalize();
    m.tail.copy(m.end).sub(m.start).normalize().multiplyScalar(0.09);
    m.progress = 0;
    m.active = true;
    m.duration = range(this.rng, 0.75, 1.1);
    this.meteor.visible = true;
  }

  _updateMeteor(dt, elapsed, cycle, camera) {
    const m = this._meteor;

    if (!m.active) {
      if (cycle.starOpacity > 0.75) {
        m.cooldown -= dt;
        if (m.cooldown <= 0) {
          this._triggerMeteor();
          m.cooldown = 4 + this.rng() * 8;
        }
      } else {
        return;
      }
    }

    m.progress += dt / m.duration;
    if (m.progress >= 1) {
      m.active = false;
      this.meteor.visible = false;
      return;
    }

    const p = m.progress;
    const eased = p * p * (3 - 2 * p);
    const radius = 600;
    const dir = _meteorDir.copy(m.start).lerp(m.end, eased).normalize();
    const tailDir = _meteorTail.copy(dir).sub(m.tail).normalize();

    this.meteorPosition[0] = camera.position.x + dir.x * radius;
    this.meteorPosition[1] = camera.position.y + dir.y * radius;
    this.meteorPosition[2] = camera.position.z + dir.z * radius;
    this.meteorPosition[3] = camera.position.x + tailDir.x * radius;
    this.meteorPosition[4] = camera.position.y + tailDir.y * radius;
    this.meteorPosition[5] = camera.position.z + tailDir.z * radius;

    this.meteor.geometry.attributes.position.needsUpdate = true;
    this.meteorMaterial.opacity = Math.sin(Math.PI * p) * cycle.starOpacity;
  }

  update(elapsed, dt, cycle, camera, pixelRatio) {
    this.group.position.copy(camera.position);

    const sy = cycle.sunDir.y;
    const lowSun = 1 - smoothstep(0.08, 0.32, sy);
    this._sunDiscColor.copy(cycle.palette.sunGlow).lerp(this._lowSunColor, lowSun * 0.92);

    // Sky dome colors
    const u = this.skyUniforms;
    u.uTopColor.value.copy(cycle.palette.skyTop);
    u.uHorizonColor.value.copy(cycle.palette.skyHorizon);
    u.uBottomColor.value.copy(cycle.palette.skyBottom);
    u.uSunGlowColor.value.copy(cycle.palette.sunGlow).lerp(this._lowSunColor, lowSun * 0.45);
    u.uSunDir.value.copy(cycle.sunDir);
    u.uMoonDir.value.copy(cycle.moonDir);
    u.uSunGlow.value = cycle.sunGlowStrength;
    u.uMoonGlow.value = cycle.moonVisibility * cycle.moonBrightness * 0.9;

    // Sun
    this.sunGroup.position.copy(cycle.sunDir).multiplyScalar(470);
    this.sunGroup.visible = sy > -0.07;
    this.sunMaterial.color.copy(this._sunDiscColor).multiplyScalar(2.0);
    this.sunGlowMaterial.color.copy(this._sunDiscColor).multiplyScalar(0.72);
    this.sunGlowMaterial.opacity = smoothstep(-0.05, 0.07, sy) * 0.3;

    // Moon
    this.moonGroup.position.copy(cycle.moonDir).multiplyScalar(480);
    const mv = cycle.moonVisibility;
    this.moonGroup.visible = mv > 0.005;
    this.moonMaterial.opacity = mv;
    const moonScale = 0.92 + 0.26 * cycle.moonBrightness;
    this.moonMaterial.color.setRGB(moonScale, moonScale * 1.03, moonScale * 1.1);
    this.moonGlowMaterial.opacity = mv * (0.2 + 0.16 * cycle.moonBrightness);
    this.moonGlow.scale.setScalar(42 + 14 * cycle.moonBrightness);

    // Stars
    this.starUniforms.uTime.value = elapsed;
    this.starUniforms.uOpacity.value = cycle.starOpacity;
    this.starUniforms.uPixelRatio.value = pixelRatio;
    this.stars.visible = cycle.starOpacity > 0.002;

    // Clouds
    this.cloudMaterial.color.copy(cycle.palette.cloud);
    this.cloudMaterial.opacity = cycle.cloudOpacity;
    const limit = 390;
    for (const cluster of this.cloudClusters) {
      cluster.position.x += cluster.userData.speed * dt;
      cluster.position.z += cluster.userData.speed * 0.22 * dt;
      if (cluster.position.x > limit) {
        cluster.position.x = -limit;
        cluster.position.z = range(this.rng, -300, 300);
        cluster.position.y = range(this.rng, 46, 80);
      }
    }

    this._updateMeteor(dt, elapsed, cycle, camera);
  }
}
