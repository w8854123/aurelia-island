import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import './style.css';
import { DayCycle, phaseForTime } from './core/dayCycle.js';
import { createTerrain, createHeightMapTexture } from './world/terrain.js';
import { createOcean } from './world/ocean.js';
import { Sky } from './world/sky.js';
import { createPalmGrove } from './world/palms.js';
import { createStructures } from './world/structures.js';
import { createNature } from './world/nature.js';
import { createCampfire, createFireflies } from './world/fire.js';
import { UI } from './ui.js';

const PRESETS = {
  dawn: 6.25,
  noon: 12.5,
  dusk: 17.75,
  night: 22.5,
};

// Simulated hours per real second.
const SPEEDS = [1 / 60, 4 / 60, 20 / 60];

const INITIAL_TIME = 15.75;
const INITIAL_SPEED = 1;
const AUTO_ROTATE_SPEED = 0.32;

function moodForCycle(cycle) {
  const sy = cycle.sunDir.y;
  if (sy < -0.16) return 'night';
  if (sy < 0.24) return Math.cos(cycle.theta) >= 0 ? 'dawn' : 'dusk';
  return 'day';
}

function init() {
  const canvas = document.getElementById('scene');
  if (!canvas) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
  } catch (error) {
    console.error('WebGL initialization failed', error);
    const fallbackUI = new UI({
      onTogglePlay() {},
      onTimeInput() {},
      onSpeedChange() {},
      onPreset() {},
      onToggleAutoRotate() {},
    });
    fallbackUI.showError();
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#9bd4fa', 0.0015);

  const BASE_FOV = 48;
  const aspect0 = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(BASE_FOV, aspect0, 0.5, 2600);
  const startDistanceScale = THREE.MathUtils.clamp(1.15 / aspect0, 1, 2.15);
  camera.position.set(
    38.5 * startDistanceScale,
    10.5 + (startDistanceScale - 1) * 10,
    50.8 * startDistanceScale,
  );

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 7.0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.enablePan = false;
  controls.minDistance = 26;
  controls.maxDistance = 190;
  controls.minPolarAngle = 0.28;
  controls.maxPolarAngle = Math.PI * 0.486;
  controls.autoRotate = true;
  controls.autoRotateSpeed = AUTO_ROTATE_SPEED;
  controls.update();

  /* ----------------------------- Lights ----------------------------- */

  const lightTarget = new THREE.Vector3(0, 2.5, 0);

  const sunLight = new THREE.DirectionalLight('#fff5e5', 3.0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -44;
  sunLight.shadow.camera.right = 44;
  sunLight.shadow.camera.top = 44;
  sunLight.shadow.camera.bottom = -44;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 290;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.target.position.copy(lightTarget);
  scene.add(sunLight, sunLight.target);

  const moonLight = new THREE.DirectionalLight('#b9ccff', 0);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.left = -44;
  moonLight.shadow.camera.right = 44;
  moonLight.shadow.camera.top = 44;
  moonLight.shadow.camera.bottom = -44;
  moonLight.shadow.camera.near = 20;
  moonLight.shadow.camera.far = 290;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.05;
  moonLight.shadow.camera.updateProjectionMatrix();
  moonLight.target.position.copy(lightTarget);
  scene.add(moonLight, moonLight.target);

  const hemiLight = new THREE.HemisphereLight('#b6ddff', '#9b8769', 1.0);
  scene.add(hemiLight);

  /* ----------------------------- World ------------------------------ */

  const heightMap = createHeightMapTexture();
  const terrain = createTerrain();
  scene.add(terrain);

  const ocean = createOcean(heightMap);
  scene.add(ocean.mesh);

  const sky = new Sky(scene);

  const palms = createPalmGrove();
  scene.add(palms.group);

  const structures = createStructures();
  scene.add(
    structures.hut.group,
    structures.lighthouse.group,
    structures.pier.group,
    structures.boat.group,
  );

  const nature = createNature();
  scene.add(nature.group);

  const campfire = createCampfire();
  scene.add(campfire.group);

  const fireflies = createFireflies();
  scene.add(fireflies.points);

  /* --------------------------- Postprocess -------------------------- */

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.45,
    0.56,
    0.86,
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  /* ------------------------------ State ----------------------------- */

  const dayCycle = new DayCycle(INITIAL_TIME);
  let playing = true;
  let speedIndex = INITIAL_SPEED;
  let activePreset = null;
  let autoRotateWanted = true;
  let resumeTimer = null;
  let pixelRatio = 1;

  let ui;

  function clearPreset() {
    if (activePreset === null) return;
    activePreset = null;
    ui.setPresetActive(null);
  }

  function jumpToPreset(key) {
    if (!(key in PRESETS)) return;
    dayCycle.time = PRESETS[key];
    dayCycle.update(0);
    activePreset = key;
    ui.setPresetActive(key);
  }

  function nudgeTime(delta) {
    dayCycle.time = (dayCycle.time + delta + 24) % 24;
    dayCycle.update(0);
    clearPreset();
  }

  function setAutoRotate(next) {
    autoRotateWanted = next;
    controls.autoRotate = next;
    ui.setAutoRotate(next);
    if (resumeTimer) {
      window.clearTimeout(resumeTimer);
      resumeTimer = null;
    }
  }

  ui = new UI({
    onTogglePlay() {
      playing = !playing;
      ui.setPlaying(playing);
    },
    onTimeInput(value) {
      dayCycle.time = ((value % 24) + 24) % 24;
      dayCycle.update(0);
      clearPreset();
    },
    onSpeedChange(index) {
      if (index < 0 || index >= SPEEDS.length) return;
      speedIndex = index;
      ui.setSpeed(index);
    },
    onPreset(key) {
      jumpToPreset(key);
    },
    onToggleAutoRotate(next) {
      setAutoRotate(next);
    },
  });
  ui.setSpeed(INITIAL_SPEED);

  controls.addEventListener('start', () => {
    if (resumeTimer) {
      window.clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    controls.autoRotate = false;
  });
  controls.addEventListener('end', () => {
    if (!autoRotateWanted) return;
    if (resumeTimer) window.clearTimeout(resumeTimer);
    resumeTimer = window.setTimeout(() => {
      resumeTimer = null;
      if (autoRotateWanted) controls.autoRotate = true;
    }, 3200);
  });

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    const isRange = target instanceof HTMLInputElement && target.type === 'range';

    if (event.code === 'Space') {
      // Keyboard-focused buttons handle Space natively; elsewhere it controls playback.
      if (target instanceof HTMLButtonElement) return;
      event.preventDefault();
      playing = !playing;
      ui.setPlaying(playing);
      return;
    }

    if (event.key === 'h' || event.key === 'H') {
      event.preventDefault();
      ui.toggleUIHidden();
      return;
    }

    if (event.key === 'r' || event.key === 'R') {
      setAutoRotate(!autoRotateWanted);
      return;
    }

    if (event.key === '1' || event.key === '2' || event.key === '3' || event.key === '4') {
      jumpToPreset(['dawn', 'noon', 'dusk', 'night'][Number(event.key) - 1]);
      return;
    }

    if (isRange) return;

    if (event.key === 'ArrowLeft' || event.key === '[') {
      event.preventDefault();
      nudgeTime(event.shiftKey ? -1 : -0.25);
    } else if (event.key === 'ArrowRight' || event.key === ']') {
      event.preventDefault();
      nudgeTime(event.shiftKey ? 1 : 0.25);
    }
  });

  /* ----------------------------- Resize ----------------------------- */

  const drawingSize = new THREE.Vector2();

  function handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);

    const aspect = width / height;
    camera.aspect = aspect;
    camera.fov =
      aspect < 0.9
        ? THREE.MathUtils.lerp(54, BASE_FOV, THREE.MathUtils.clamp((aspect - 0.45) / 0.45, 0, 1))
        : BASE_FOV;
    camera.updateProjectionMatrix();

    renderer.getDrawingBufferSize(drawingSize);
    const viewportScale = drawingSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
    campfire.setViewportScale(viewportScale);
    fireflies.setViewportScale(viewportScale);
  }

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  handleResize();

  /* --------------------------- Per-frame ---------------------------- */

  function applyCycle(cycle) {
    const p = cycle.palette;

    if (cycle.sunIntensity > 0.002) {
      sunLight.visible = true;
      sunLight.position.copy(cycle.sunDir).multiplyScalar(130).add(lightTarget);
      sunLight.color.copy(cycle.sunColor);
      sunLight.intensity = cycle.sunIntensity;
    } else {
      sunLight.visible = false;
    }

    if (cycle.moonIntensity > 0.002) {
      moonLight.visible = true;
      moonLight.position.copy(cycle.moonDir).multiplyScalar(130).add(lightTarget);
      moonLight.color.copy(cycle.moonColor);
      moonLight.intensity = cycle.moonIntensity;
    } else {
      moonLight.visible = false;
    }

    hemiLight.color.copy(p.hemiSky);
    hemiLight.groundColor.copy(p.hemiGround);
    hemiLight.intensity = cycle.hemiIntensity;

    scene.fog.color.copy(p.fog);
    scene.fog.density = cycle.fogDensity;

    renderer.toneMappingExposure = cycle.exposure;
    bloomPass.strength = cycle.bloomStrength;
    bloomPass.threshold = cycle.bloomThreshold;
  }

  let lastFrameTime = performance.now();
  let elapsed = 0;
  let readyScheduled = false;
  let dayNumber = 1;

  function animate(now) {
    window.requestAnimationFrame(animate);

    const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.05);
    lastFrameTime = now;
    elapsed += dt;

    if (playing) {
      const previousTime = dayCycle.time;
      dayCycle.update(dt * SPEEDS[speedIndex]);
      if (dayCycle.time < previousTime - 12) {
        dayNumber += 1;
        ui.setDay(dayNumber);
      }
      if (activePreset !== null) {
        let diff = Math.abs(dayCycle.time - PRESETS[activePreset]);
        diff = Math.min(diff, 24 - diff);
        if (diff > 1.5) clearPreset();
      }
    } else {
      dayCycle.update(0);
    }

    applyCycle(dayCycle);

    const mood = moodForCycle(dayCycle);
    const phase = phaseForTime(dayCycle.time);

    controls.update(dt);
    ocean.update(elapsed, dayCycle);
    sky.update(elapsed, dt, dayCycle, camera, pixelRatio);
    palms.update(elapsed);
    structures.update(elapsed, dt, dayCycle);
    nature.update(elapsed, dt, dayCycle);
    campfire.update(elapsed, dayCycle);
    fireflies.update(elapsed, dayCycle);
    ui.updateTime(dayCycle.time, phase, mood);

    composer.render(dt);

    if (!readyScheduled) {
      readyScheduled = true;
      window.setTimeout(() => ui.setReady(), 550);
    }
  }

  window.requestAnimationFrame(animate);
}

init();
