import * as THREE from 'three';
import { HEIGHT_MAP_HALF } from './terrain.js';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uHeightMap;
  uniform float uMapHalf;
  uniform float uWaveScale;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vWaveHeight;
  varying float vBaseDepth;

  const float TAU = 6.28318530718;

  float sampleTerrainHeight(vec2 xz) {
    vec2 uv = xz / (2.0 * uMapHalf) + 0.5;
    float enc = texture2D(uHeightMap, clamp(uv, 0.0, 1.0)).r;
    return (enc - 0.5) * 30.0;
  }

  void addWave(
    vec2 p, vec2 dir, float steepness, float wavelength, float speed, float t,
    inout vec3 disp, inout vec3 nrm
  ) {
    float k = TAU / wavelength;
    float c = sqrt(9.81 / k) * speed;
    vec2 d = normalize(dir);
    float f = k * (dot(d, p) - c * t);
    float a = steepness / k;
    float cosf = cos(f);
    float sinf = sin(f);

    disp.x += d.x * a * cosf;
    disp.z += d.y * a * cosf;
    disp.y += a * sinf;

    nrm.x -= d.x * steepness * cosf;
    nrm.z -= d.y * steepness * cosf;
  }

  void main() {
    vec3 p = position;

    float landH = sampleTerrainHeight(p.xz);
    float baseDepth = max(0.0, -landH);
    float shoreDamp = mix(0.2, 1.0, smoothstep(0.15, 4.5, baseDepth));

    vec3 disp = vec3(0.0);
    vec3 nrm = vec3(0.0, 1.0, 0.0);
    float t = uTime;

    addWave(p.xz, vec2(0.86, 0.51), 0.115, 47.0, 1.0, t, disp, nrm);
    addWave(p.xz, vec2(-0.42, 0.91), 0.135, 29.0, 1.04, t, disp, nrm);
    addWave(p.xz, vec2(0.72, -0.69), 0.155, 18.0, 1.09, t, disp, nrm);
    addWave(p.xz, vec2(-0.88, -0.47), 0.17, 11.0, 1.14, t, disp, nrm);

    float amp = uWaveScale * shoreDamp;
    disp *= amp;

    vec3 finalPos = p + disp;
    vNormalW = normalize(vec3(nrm.x * amp, 1.0, nrm.z * amp));
    vWorldPos = finalPos;
    vWaveHeight = disp.y / max(uWaveScale, 0.0001);
    vBaseDepth = baseDepth;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(finalPos, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uHeightMap;
  uniform float uMapHalf;

  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSkyTopColor;
  uniform vec3 uSkyHorizonColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunSpec;
  uniform vec3 uMoonDir;
  uniform vec3 uMoonColor;
  uniform float uMoonSpec;
  uniform float uSparkle;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vWaveHeight;
  varying float vBaseDepth;

  float sampleTerrainHeight(vec2 xz) {
    vec2 uv = xz / (2.0 * uMapHalf) + 0.5;
    float enc = texture2D(uHeightMap, clamp(uv, 0.0, 1.0)).r;
    return (enc - 0.5) * 30.0;
  }

  float detailHeight(vec2 p, float t) {
    return sin(p.x * 1.15 + p.y * 0.55 + t * 1.7) * 0.10
      + sin(p.y * 1.55 - p.x * 0.65 - t * 1.35 + 1.7) * 0.08
      + sin((p.x + p.y) * 2.3 + t * 2.1) * 0.045
      + sin(p.x * 2.1 - p.y * 1.7 + t * 2.6) * 0.03;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float camDist = length(cameraPosition - vWorldPos);
    float detailFade = 1.0 - smoothstep(34.0, 140.0, camDist);

    // Distant waves flatten toward a calm horizon mirror to avoid moire bands.
    vec3 baseN = normalize(
      mix(normalize(vNormalW), vec3(0.0, 1.0, 0.0), smoothstep(42.0, 185.0, camDist) * 0.55)
    );

    // Fine ripples: perturb the geometric wave normal with analytic detail waves.
    // They fade out toward the horizon to avoid aliasing into banded patterns.
    float e = 0.16;
    float h0 = detailHeight(p, uTime);
    float hx = detailHeight(p + vec2(e, 0.0), uTime);
    float hz = detailHeight(p + vec2(0.0, e), uTime);
    vec3 n = normalize(
      baseN + vec3(-(hx - h0) / e, 0.0, -(hz - h0) / e) * uSparkle * detailFade
    );

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(n, viewDir), 0.0);

    // Water depth below the (displaced) surface, with a small refraction offset.
    float terrainH = sampleTerrainHeight(p + n.xz * 0.8);
    float depth = max(0.0, -terrainH);
    float shallowT = exp(-depth * 0.36);
    vec3 waterColor = mix(uDeepColor, uShallowColor, shallowT);

    // Fresnel sky reflection, capped so the water keeps its tropical blue.
    float fresnel = 0.025 + 0.975 * pow(1.0 - NdotV, 5.0);
    vec3 reflectDir = reflect(-viewDir, n);
    float upR = clamp(reflectDir.y, 0.0, 1.0);
    vec3 skyReflect = mix(uSkyHorizonColor, uSkyTopColor, pow(upR, 0.55));
    vec3 col = mix(waterColor, skyReflect, clamp(fresnel * 0.96, 0.0, 0.8));

    // Warm sun glitter and cool moon glitter.
    vec3 sunH = normalize(viewDir + uSunDir);
    float sunNH = max(dot(n, sunH), 0.0);
    float sunSpec = (pow(sunNH, 560.0) * 3.4 + pow(sunNH, 110.0) * 0.09 + pow(sunNH, 24.0) * 0.009) * uSunSpec;
    col += uSunColor * sunSpec;

    vec3 moonH = normalize(viewDir + uMoonDir);
    float moonNH = max(dot(n, moonH), 0.0);
    float moonSpec = (pow(moonNH, 520.0) * 3.1 + pow(moonNH, 95.0) * 0.12 + pow(moonNH, 18.0) * 0.012) * uMoonSpec;
    col += uMoonColor * moonSpec;

    // Shore foam: a solid edge that dissolves into lapping bands drifting shoreward.
    float warp = sin(p.x * 0.27 + p.y * 0.31 + 1.3) * 1.35
      + sin(p.x * 0.59 - p.y * 0.47 + 0.4) * 0.65;
    float wavePhase = depth * 3.35 + uTime * 1.32 + warp;
    float lineSharp = pow(0.5 + 0.5 * sin(wavePhase), 5.0);
    float lineSoft = pow(0.5 + 0.5 * sin(wavePhase - 0.65), 3.0);

    float shoreMask = 1.0 - smoothstep(0.1, 2.35, depth);
    float edgeStain = 1.0 - smoothstep(0.0, 0.5, depth);
    float breakup = 0.62 + 0.38 * sin(p.x * 2.35 + uTime * 0.85) * sin(p.y * 2.7 - uTime * 0.75 + 1.0);

    float foam = edgeStain * 0.96;
    foam += lineSharp * shoreMask * 0.9 * (0.7 + 0.3 * breakup);
    foam += lineSoft * shoreMask * 0.22 * breakup;

    // Sparse whitecaps on the tallest open-water crests.
    float crest = smoothstep(1.25, 2.05, vWaveHeight) * smoothstep(1.8, 4.5, vBaseDepth);
    foam += crest * 0.42 * (0.55 + 0.45 * breakup);

    // Gentle sparkle in very shallow sunlit water.
    float caustic = sin(p.x * 1.3 + uTime * 0.7 + sin(p.y * 0.9 + uTime * 0.5)) *
                    sin(p.y * 1.5 - uTime * 0.6 + 0.8);
    float causticFade = 1.0 - smoothstep(26.0, 100.0, camDist);
    col += uShallowColor * 0.07 * smoothstep(0.35, 0.95, caustic) * causticFade *
           (1.0 - smoothstep(0.1, 3.2, depth));

    foam = clamp(foam, 0.0, 1.0);
    col = mix(col, uFoamColor * (0.92 + 0.08 * breakup), foam);

    // Exponential-squared fog matched to the scene's FogExp2.
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    // Tiny dither to avoid banding in the sky reflection gradient.
    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    col += dither * 0.002;

    gl_FragColor = vec4(col, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createOceanGeometry(radialSegments, angularSegments, outerRadius) {
  const positions = [];
  const indices = [];
  const ring = angularSegments + 1;

  for (let i = 0; i <= radialSegments; i++) {
    const t = i / radialSegments;
    const r = 0.04 + (outerRadius - 0.04) * Math.pow(t, 3.2);
    for (let j = 0; j <= angularSegments; j++) {
      const angle = (j / angularSegments) * Math.PI * 2;
      positions.push(Math.cos(angle) * r, 0, Math.sin(angle) * r);
    }
  }

  for (let i = 0; i < radialSegments; i++) {
    for (let j = 0; j < angularSegments; j++) {
      const a = i * ring + j;
      const b = a + ring;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), outerRadius * 1.2);
  return geometry;
}

export function createOcean(heightMap) {
  const geometry = createOceanGeometry(230, 180, 1100);

  const uniforms = {
    uTime: { value: 0 },
    uHeightMap: { value: heightMap },
    uMapHalf: { value: HEIGHT_MAP_HALF },
    uWaveScale: { value: 0.45 },
    uDeepColor: { value: new THREE.Color('#04458a') },
    uShallowColor: { value: new THREE.Color('#2ed8c8') },
    uFoamColor: { value: new THREE.Color('#ffffff') },
    uSkyTopColor: { value: new THREE.Color('#1268df') },
    uSkyHorizonColor: { value: new THREE.Color('#b8e4ff') },
    uFogColor: { value: new THREE.Color('#c2e3fa') },
    uFogDensity: { value: 0.0019 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color('#fff3dc') },
    uSunSpec: { value: 1 },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uMoonColor: { value: new THREE.Color('#b7ccff') },
    uMoonSpec: { value: 0 },
    uSparkle: { value: 0.42 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.FrontSide,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ocean';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  function update(elapsed, cycle) {
    const u = uniforms;
    u.uTime.value = elapsed;
    u.uDeepColor.value.copy(cycle.palette.oceanDeep);
    u.uShallowColor.value.copy(cycle.palette.oceanShallow);
    u.uFoamColor.value.copy(cycle.palette.oceanFoam);
    u.uSkyTopColor.value.copy(cycle.palette.skyTop);
    u.uSkyHorizonColor.value.copy(cycle.palette.skyHorizon);
    u.uFogColor.value.copy(cycle.palette.fog);
    u.uFogDensity.value = cycle.fogDensity;
    u.uSunDir.value.copy(cycle.sunDir);
    u.uSunColor.value.copy(cycle.sunColor);
    u.uSunSpec.value = cycle.oceanSunSpec;
    u.uMoonDir.value.copy(cycle.moonDir);
    u.uMoonColor.value.copy(cycle.moonColor);
    u.uMoonSpec.value = cycle.oceanMoonSpec;
  }

  return { mesh, uniforms, update };
}
