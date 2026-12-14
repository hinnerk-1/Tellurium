/**
 * Interaktive Vorschau für das 3D-Architekturmodell der IGS Delmenhorst
 * (Test-Beleuchtung, Echtzeit-Schatten, Kamera-Ansichten & Einblendungen).
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { createIGSDelmenhorstCampus } from './igsDelmenhorst.js';

const container = document.getElementById('canvas-container');

// --- 1. Szene & Tageslicht-Atmosphäre ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1b2a);
scene.fog = new THREE.FogExp2(0x13263d, 0.00095);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  2.0,
  1100
);
camera.position.set(-165, 135, 195);

// --- 2. iPad-optimierter Renderer mit weichen Echtzeit-Schatten ---
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// --- 3. OrbitControls ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 16;
controls.maxDistance = 540;
controls.maxPolarAngle = Math.PI * 0.485;
controls.target.set(0, 4, 8);
controls.update();

// --- 4. Beleuchtung (Himmelslicht + gerichtete Test-Sonne mit scharfen Schatten) ---
const hemiLight = new THREE.HemisphereLight(0xcbe6ff, 0x3b4d37, 0.42);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4dc, 2.65);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 620;
const d = 175;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0002;
sunLight.shadow.normalBias = 0.08;
sunLight.target.position.set(-10, 0, 20);
scene.add(sunLight);
scene.add(sunLight.target);

// Kleine Test-Sonnenkugel am Himmel, damit die Lichtrichtung sichtbar ist
const sunOrb = new THREE.Mesh(
  new THREE.SphereGeometry(7, 24, 24),
  new THREE.MeshBasicMaterial({ color: 0xfde047 })
);
scene.add(sunOrb);

function updateTestSun(azimuthDeg, elevationDeg) {
  // Azimut: 0° = Nord (-Z), 90° = Ost (+X), 180° = Süd (+Z), 270° = West (-X)
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const dist = 290;

  const horiz = Math.cos(el) * dist;
  const x = Math.sin(az) * horiz;
  const y = Math.sin(el) * dist;
  const z = -Math.cos(az) * horiz;

  sunLight.position.set(x - 10, y, z + 20);
  sunOrb.position.set(x * 0.92, y * 0.92, z * 0.92);

  // Lichtfarbe wärmer bei tiefem Sonnenstand
  const lowFactor = THREE.MathUtils.clamp((elevationDeg - 10) / 35, 0, 1);
  sunLight.color.setRGB(1.0, 0.78 + 0.18 * lowFactor, 0.52 + 0.34 * lowFactor);
  sunLight.intensity = 1.95 + 0.85 * lowFactor;
}

// --- 5. IGS Delmenhorst 3D-Campus einbinden ---
const campus = createIGSDelmenhorstCampus({
  scale: 1.0,
  showLabels: true,
  showGnomon: true,
  showCompass: true,
});
scene.add(campus.group);

// --- 6. Kamera-Presets ---
const VIEWS = {
  iso: { pos: new THREE.Vector3(-165, 135, 195), target: new THREE.Vector3(0, 4, 8) },
  top: { pos: new THREE.Vector3(0, 395, 12), target: new THREE.Vector3(0, 0, 12) },
  yard: { pos: new THREE.Vector3(-42, 22, 62), target: new THREE.Vector3(-12, 3, 20) },
  south: { pos: new THREE.Vector3(145, 95, 225), target: new THREE.Vector3(35, 4, 45) },
};

const camAnim = {
  active: false,
  progress: 0,
  duration: 0.7,
  startPos: new THREE.Vector3(),
  startTarget: new THREE.Vector3(),
  endPos: new THREE.Vector3(),
  endTarget: new THREE.Vector3(),
};

function goToView(key) {
  const v = VIEWS[key];
  if (!v) return;
  camAnim.active = true;
  camAnim.progress = 0;
  camAnim.startPos.copy(camera.position);
  camAnim.startTarget.copy(controls.target);
  camAnim.endPos.copy(v.pos);
  camAnim.endTarget.copy(v.target);
}

// --- 7. UI-Anbindung ---
const ui = {
  panel: document.getElementById('control-panel'),
  panelToggle: document.getElementById('panel-toggle'),
  viewButtons: Array.from(document.querySelectorAll('.season-btn')),
  azSlider: document.getElementById('light-azimuth'),
  azVal: document.getElementById('light-azimuth-val'),
  elSlider: document.getElementById('light-elev'),
  elVal: document.getElementById('light-elev-val'),
  shadowLenVal: document.getElementById('shadow-len-val'),
  toggleLabels: document.getElementById('toggle-labels'),
  toggleCompass: document.getElementById('toggle-compass'),
  toggleGnomon: document.getElementById('toggle-gnomon'),
  critiqueTrigger: document.getElementById('critique-trigger'),
  critiqueCard: document.getElementById('critique-card'),
  critiqueClose: document.getElementById('critique-close'),
  hint: document.getElementById('interaction-hint'),
};

if (window.innerWidth < 680) {
  ui.panel.classList.add('is-collapsed');
  ui.panelToggle.setAttribute('aria-expanded', 'false');
}

function compassName(deg) {
  if (deg < 112) return 'Ost';
  if (deg < 158) return 'Süd-Ost';
  if (deg < 203) return 'Süd';
  if (deg < 248) return 'Süd-West';
  return 'West';
}

function syncLightFromUI() {
  const az = Number(ui.azSlider.value);
  const el = Number(ui.elSlider.value);
  ui.azVal.textContent = `${compassName(az)} (${az}°)`;
  ui.elVal.textContent = `${el}°`;
  updateTestSun(az, el);
  const shadowLen = campus.updateGnomonShadow(az, el);
  if (ui.shadowLenVal) {
    ui.shadowLenVal.textContent =
      shadowLen != null ? `${shadowLen.toFixed(1).replace('.', ',')} m` : '–';
  }
}

ui.panelToggle.addEventListener('click', () => {
  const collapsed = ui.panel.classList.toggle('is-collapsed');
  ui.panelToggle.setAttribute('aria-expanded', String(!collapsed));
});

for (const btn of ui.viewButtons) {
  btn.addEventListener('click', () => {
    ui.viewButtons.forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    goToView(btn.dataset.view);
  });
}

ui.azSlider.addEventListener('input', syncLightFromUI);
ui.elSlider.addEventListener('input', syncLightFromUI);

ui.toggleLabels.addEventListener('change', (e) => campus.setLabelsVisible(e.target.checked));
ui.toggleCompass.addEventListener('change', (e) => campus.setCompassVisible(e.target.checked));
ui.toggleGnomon.addEventListener('change', (e) => campus.setGnomonVisible(e.target.checked));

function setInfoOpen(open) {
  ui.critiqueCard.classList.toggle('hidden', !open);
  ui.critiqueTrigger.setAttribute('aria-expanded', String(open));
}
ui.critiqueTrigger.addEventListener('click', () =>
  setInfoOpen(ui.critiqueCard.classList.contains('hidden'))
);
ui.critiqueClose.addEventListener('click', () => setInfoOpen(false));

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') setInfoOpen(false);
});

controls.addEventListener('start', () => {
  camAnim.active = false;
  if (ui.hint) ui.hint.classList.add('is-hidden');
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

syncLightFromUI();

// --- 8. Render-Loop ---
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (camAnim.active) {
    camAnim.progress = Math.min(camAnim.progress + dt / camAnim.duration, 1);
    const ease = 1 - Math.pow(1 - camAnim.progress, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.progress >= 1) camAnim.active = false;
  }

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
