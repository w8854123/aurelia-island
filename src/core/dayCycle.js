import * as THREE from 'three';
import { smoothstep, lerp, clamp } from './noise.js';

const TAU = Math.PI * 2;

// Celestial paths are authored in the opening camera's view frame so that
// sunrises, sunsets and the moon all play out in front of the island.
const VIEW_FORWARD = new THREE.Vector3(-33, 0, -43.5).normalize();
const VIEW_RIGHT = new THREE.Vector3(-VIEW_FORWARD.z, 0, VIEW_FORWARD.x);
const SUN_SWING = 0.42;
const SUN_HEIGHT = 1.35;
const MOON_SWING = 0.52;
const MOON_HEIGHT = 0.32;

const COLOR_FIELDS = [
  'skyTop',
  'skyHorizon',
  'skyBottom',
  'fog',
  'oceanDeep',
  'oceanShallow',
  'oceanFoam',
  'cloud',
  'hemiSky',
  'hemiGround',
  'sunGlow',
  'sunColor',
];

// Keyframes are sorted by sun elevation (sin of the solar altitude).
const KEYS = [-0.45, -0.16, -0.01, 0.08, 0.3, 1.0];

const NIGHT = {
  skyTop: '#02040f',
  skyHorizon: '#0b1a40',
  skyBottom: '#040919',
  fog: '#08142c',
  oceanDeep: '#031428',
  oceanShallow: '#0d4660',
  oceanFoam: '#8baac8',
  cloud: '#2a3763',
  hemiSky: '#334f93',
  hemiGround: '#0c1322',
  sunGlow: '#ff8a5c',
  sunColor: '#ffb37c',
};

const TWILIGHT_DAWN = {
  skyTop: '#0a1236',
  skyHorizon: '#4c3868',
  skyBottom: '#141530',
  fog: '#2a2745',
  oceanDeep: '#06132d',
  oceanShallow: '#164663',
  oceanFoam: '#c3b5c8',
  cloud: '#4b426a',
  hemiSky: '#364b82',
  hemiGround: '#131424',
  sunGlow: '#ff7b5a',
  sunColor: '#ff9766',
};

const TWILIGHT_DUSK = {
  skyTop: '#0b1032',
  skyHorizon: '#5c3158',
  skyBottom: '#1a132d',
  fog: '#33243f',
  oceanDeep: '#07132c',
  oceanShallow: '#18465f',
  oceanFoam: '#c9aab4',
  cloud: '#50395c',
  hemiSky: '#39447c',
  hemiGround: '#17111f',
  sunGlow: '#ff6a4a',
  sunColor: '#ff8a60',
};

const HORIZON_DAWN = {
  skyTop: '#1c3182',
  skyHorizon: '#ee7d63',
  skyBottom: '#553967',
  fog: '#c57982',
  oceanDeep: '#0c2752',
  oceanShallow: '#267791',
  oceanFoam: '#ffd8cb',
  cloud: '#f2a89c',
  hemiSky: '#707cbd',
  hemiGround: '#4b384c',
  sunGlow: '#ff9764',
  sunColor: '#ff9f68',
};

const HORIZON_DUSK = {
  skyTop: '#242b86',
  skyHorizon: '#f5654d',
  skyBottom: '#653461',
  fog: '#cd6d6c',
  oceanDeep: '#0e254f',
  oceanShallow: '#28748b',
  oceanFoam: '#ffd0bd',
  cloud: '#f59c86',
  hemiSky: '#7676b6',
  hemiGround: '#52374b',
  sunGlow: '#ff8450',
  sunColor: '#ff9057',
};

const GOLDEN_DAWN = {
  skyTop: '#2b6bd8',
  skyHorizon: '#ffbb86',
  skyBottom: '#8f8ec4',
  fog: '#e6b5a2',
  oceanDeep: '#0b407f',
  oceanShallow: '#30a8b8',
  oceanFoam: '#fff0df',
  cloud: '#ffd7c0',
  hemiSky: '#a2bce9',
  hemiGround: '#7a6058',
  sunGlow: '#ffb47c',
  sunColor: '#ffb980',
};

const GOLDEN_DUSK = {
  skyTop: '#2f46ad',
  skyHorizon: '#ff9a60',
  skyBottom: '#946797',
  fog: '#e19f86',
  oceanDeep: '#0d3b78',
  oceanShallow: '#2fa0ae',
  oceanFoam: '#ffe8d6',
  cloud: '#ffc4a3',
  hemiSky: '#a7b1e1',
  hemiGround: '#7c5b52',
  sunGlow: '#ff9f62',
  sunColor: '#ffa46b',
};

const MIDDAY = {
  skyTop: '#1967e0',
  skyHorizon: '#8fd0ff',
  skyBottom: '#6db7e8',
  fog: '#9bd4fa',
  oceanDeep: '#05509a',
  oceanShallow: '#28d6cc',
  oceanFoam: '#ffffff',
  cloud: '#e2edf8',
  hemiSky: '#b0daff',
  hemiGround: '#948367',
  sunGlow: '#ffe8cf',
  sunColor: '#ffe8d2',
};

const NOON = {
  skyTop: '#0d58d8',
  skyHorizon: '#7cc9ff',
  skyBottom: '#5faee3',
  fog: '#8fd0f6',
  oceanDeep: '#03488f',
  oceanShallow: '#2ddccf',
  oceanFoam: '#ffffff',
  cloud: '#e4eff9',
  hemiSky: '#b8e0ff',
  hemiGround: '#9f8a6b',
  sunGlow: '#fff3dd',
  sunColor: '#fff8ec',
};

function compileTable(sources) {
  return sources.map((source) => {
    const entry = {};
    for (const field of COLOR_FIELDS) entry[field] = new THREE.Color(source[field]);
    return entry;
  });
}

const DAWN_TABLE = compileTable([
  NIGHT,
  TWILIGHT_DAWN,
  HORIZON_DAWN,
  GOLDEN_DAWN,
  MIDDAY,
  NOON,
]);

const DUSK_TABLE = compileTable([
  NIGHT,
  TWILIGHT_DUSK,
  HORIZON_DUSK,
  GOLDEN_DUSK,
  MIDDAY,
  NOON,
]);

const PHASES = [
  { start: 5.0, zh: '破晓', en: 'DAWN' },
  { start: 6.6, zh: '清晨', en: 'MORNING' },
  { start: 10.6, zh: '正午', en: 'NOON' },
  { start: 14.0, zh: '午后', en: 'AFTERNOON' },
  { start: 17.0, zh: '黄昏', en: 'DUSK' },
  { start: 18.6, zh: '入夜', en: 'NIGHTFALL' },
  { start: 21.5, zh: '星夜', en: 'STARRY NIGHT' },
];

export function phaseForTime(time) {
  const h = ((time % 24) + 24) % 24;
  if (h < 5.0) return PHASES[PHASES.length - 1];
  let phase = PHASES[0];
  for (const p of PHASES) {
    if (h >= p.start) phase = p;
  }
  return phase;
}

export class DayCycle {
  constructor(initialTime = 16.6) {
    this.time = ((initialTime % 24) + 24) % 24;
    this.theta = 0;
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.sunColor = new THREE.Color();
    this.moonColor = new THREE.Color('#b9ccff');
    this.palette = {};
    for (const field of COLOR_FIELDS) this.palette[field] = new THREE.Color();

    this._dawn = {};
    this._dusk = {};
    for (const field of COLOR_FIELDS) {
      this._dawn[field] = new THREE.Color();
      this._dusk[field] = new THREE.Color();
    }

    this._tmpA = new THREE.Color();
    this._tmpB = new THREE.Color();

    this.update(0);
  }

  update(dt) {
    this.time = (this.time + dt) % 24;

    const theta = ((this.time - 6) / 24) * TAU;
    this.theta = theta;

    const c = Math.cos(theta);
    const s = Math.sin(theta);

    const sunSwing = -c * SUN_SWING;
    this.sunDir
      .set(
        VIEW_RIGHT.x * sunSwing + VIEW_FORWARD.x,
        s * SUN_HEIGHT,
        VIEW_RIGHT.z * sunSwing + VIEW_FORWARD.z,
      )
      .normalize();

    // The moon follows its own lower arc across the night sky (18:00 → 06:00).
    const moonPhase = (((this.time - 18 + 24) % 24) / 24) * TAU;
    const moonSwing = -Math.cos(moonPhase) * MOON_SWING;
    this.moonDir
      .set(
        VIEW_RIGHT.x * moonSwing + VIEW_FORWARD.x,
        Math.sin(moonPhase) * MOON_HEIGHT,
        VIEW_RIGHT.z * moonSwing + VIEW_FORWARD.z,
      )
      .normalize();

    const sy = this.sunDir.y;
    const cosTheta = c;

    // Locate the palette segment for the current sun elevation.
    let seg = 0;
    while (seg < KEYS.length - 2 && sy > KEYS[seg + 1]) seg++;
    const span = KEYS[seg + 1] - KEYS[seg];
    const rawT = clamp((sy - KEYS[seg]) / span, 0, 1);
    const t = rawT * rawT * (3 - 2 * rawT);
    const warmBlend = smoothstep(-0.3, 0.3, cosTheta);

    for (const field of COLOR_FIELDS) {
      this._dawn[field].copy(DAWN_TABLE[seg][field]).lerp(DAWN_TABLE[seg + 1][field], t);
      this._dusk[field].copy(DUSK_TABLE[seg][field]).lerp(DUSK_TABLE[seg + 1][field], t);
      this.palette[field].copy(this._dusk[field]).lerp(this._dawn[field], warmBlend);
    }

    const dayF = smoothstep(-0.06, 0.28, sy);
    const nightF = 1 - smoothstep(-0.22, 0.02, sy);
    const twilightBell = Math.exp(-Math.pow(sy / 0.12, 2));

    this.dayFactor = dayF;
    this.nightFactor = nightF;
    this.twilightFactor = twilightBell;

    // Lights
    this.sunColor.copy(this.palette.sunColor);
    this.sunIntensity =
      3.3 * smoothstep(-0.055, 0.22, sy) * (0.84 + 0.16 * smoothstep(0.15, 0.6, sy));
    this.moonIntensity = 0.95 * (1 - smoothstep(-0.16, 0.02, sy));
    this.hemiIntensity = lerp(0.52, 1.08, dayF) + 0.06 * twilightBell;
    this.exposure = lerp(1.13, 0.99, dayF);

    // Atmosphere
    this.fogDensity = lerp(0.002, 0.0015, dayF) + 0.0003 * twilightBell;
    this.bloomStrength = 0.25 + 0.28 * nightF + 0.05 * twilightBell;
    this.bloomThreshold = 0.9;
    this.cloudOpacity = 0.38 + 0.3 * dayF;
    this.starOpacity = 1 - smoothstep(-0.16, -0.02, sy);
    this.fireflyOpacity = 1 - smoothstep(-0.2, -0.05, sy);
    this.sunGlowStrength =
      smoothstep(-0.38, -0.12, sy) * (1 - 0.3 * smoothstep(0.2, 0.85, sy));

    // Practical lights around the island
    this.lampFactor = 1 - smoothstep(-0.03, 0.14, sy);
    this.beamOpacity = 1 - smoothstep(-0.15, 0.06, sy);
    this.fireFactor = 0.55 + 0.45 * nightF;
    this.moonVisibility = smoothstep(-0.012, 0.055, this.moonDir.y);
    this.moonBrightness = 0.5 + 0.5 * nightF;

    // Water glints
    this.oceanSunSpec = smoothstep(-0.06, 0.09, sy);
    this.oceanMoonSpec = this.moonVisibility * (0.35 + 0.65 * nightF);
    this.moonColor.set('#b9ccff');
  }
}
