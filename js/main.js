/**
 * Hauptsteuerung des interaktiven 3D-Telluriums (Sonne–Erde–Mond).
 * Szene, iPad-optimierter Renderer, OrbitControls, Kamera-Modi & UI-Anbindung.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import {
  MODEL,
  createCelestialSystem,
  getSubsolarLatitudeDeg,
} from './celestialBodies.js';

// --- Kalender-Hilfsfunktionen (365-Tage-Jahr) ---
const MONTHS = [
  { name: 'Januar', short: 'Jan.', days: 31 },
  { name: 'Februar', short: 'Feb.', days: 28 },
  { name: 'März', short: 'März', days: 31 },
  { name: 'April', short: 'Apr.', days: 30 },
  { name: 'Mai', short: 'Mai', days: 31 },
  { name: 'Juni', short: 'Juni', days: 30 },
  { name: 'Juli', short: 'Juli', days: 31 },
  { name: 'August', short: 'Aug.', days: 31 },
  { name: 'September', short: 'Sept.', days: 30 },
  { name: 'Oktober', short: 'Okt.', days: 31 },
  { name: 'November', short: 'Nov.', days: 30 },
  { name: 'Dezember', short: 'Dez.', days: 31 },
];

function formatDayOfYear(dayFloat, shortMonth = false) {
  let d = Math.floor(((dayFloat - 1) % 365 + 365) % 365) + 1;
  for (const m of MONTHS) {
    if (d <= m.days) {
      return `${d}. ${shortMonth ? m.short : m.name}`;
    }
    d -= m.days;
  }
  return '31. Dez.';
}

function getSeasonDescription(dayFloat) {
  const d = Math.round(((dayFloat - 1) % 365 + 365) % 365) + 1;
  if (Math.abs(d - 80) <= 2) return 'Frühlings-Tagundnachtgleiche';
  if (Math.abs(d - 172) <= 2) return 'Sommersonnenwende (Nord)';
  if (Math.abs(d - 266) <= 2) return 'Herbst-Tagundnachtgleiche';
  if (Math.abs(d - 355) <= 2) return 'Wintersonnenwende (Nord)';

  if (d >= 80 && d < 172) return 'Frühling (Nordhalbkugel)';
  if (d >= 172 && d < 266) return 'Sommer (Nordhalbkugel)';
  if (d >= 266 && d < 355) return 'Herbst (Nordhalbkugel)';
  return 'Winter (Nordhalbkugel)';
}

function formatZenithText(latDeg) {
  const absVal = Math.abs(latDeg).toFixed(1).replace('.', ',');
  if (Math.abs(latDeg) < 0.8) {
    return `Zenit: 0,0° (Äquator)`;
  }
  const hemi = latDeg > 0 ? 'N' : 'S';
  let landmark = '';
  if (latDeg > 22.8) landmark = ' (Nördl. Wendekreis)';
  else if (latDeg < -22.8) landmark = ' (Südl. Wendekreis)';
  return `Zenit: ${absVal}° ${hemi}${landmark}`;
}

// --- 1. Szene, Kamera & iPad-optimierter Renderer ---
const container = document.getElementById('canvas-container');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1830);

const getViewportSize = () => ({
  width: Math.max(1, container.clientWidth || window.innerWidth),
  height: Math.max(1, container.clientHeight || window.innerHeight),
});

const initSize = getViewportSize();
const initAspect = initSize.width / initSize.height;
const portraitFactor = initAspect < 1.0 ? Math.min(2.6, 1.45 / Math.max(initAspect, 0.45)) : 1.0;

const camera = new THREE.PerspectiveCamera(
  45,
  initAspect,
  0.1,
  450
);
camera.position.set(0, 20 * portraitFactor, 40 * portraitFactor);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(initSize.width, initSize.height);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

// --- 2. OrbitControls (Maus + Touch, gedämpft) ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 6.5;
controls.maxDistance = 150;
controls.maxPolarAngle = Math.PI * 0.92;
controls.minPolarAngle = Math.PI * 0.06;
controls.target.set(0, 0, 0);
controls.update();

// --- 3. Himmelskörper & didaktische Hilfselemente ---
const system = createCelestialSystem(scene);

// --- 4. Simulationszustand ---
const urlParams = new URLSearchParams(window.location.search);
const urlDay = Number(urlParams.get('day'));
const initialDay =
  Number.isFinite(urlDay) && urlDay >= 1 && urlDay <= 365 ? Math.round(urlDay) : 172;

const state = {
  isPlaying: true,
  // Standard: Sommersonnenwende (21. Juni = Tag 172) bzw. übernommenes Datum aus Horizont-Ansicht
  totalDays: initialDay,
  speedDaysPerSec: 8,
  earthSpinRad: 0.4,
  cloudDriftRad: 0,
  sunSpinRad: 0,
  cameraMode: 'overview', // 'overview' | 'earth'
};

// Kamera-Übergangs- und Verfolgungszustand
const prevEarthPos = new THREE.Vector3();
const currEarthPos = new THREE.Vector3();
const earthDelta = new THREE.Vector3();
const camTransition = {
  active: false,
  progress: 0,
  duration: 0.65,
  startPos: new THREE.Vector3(),
  startTarget: new THREE.Vector3(),
  endOffset: new THREE.Vector3(),
};

function getDayOfYear() {
  return ((state.totalDays - 1) % MODEL.YEAR_DAYS + MODEL.YEAR_DAYS) % MODEL.YEAR_DAYS + 1;
}

// Initiale Position setzen
system.update({
  dayOfYear: getDayOfYear(),
  earthSpinRad: state.earthSpinRad,
  cloudDriftRad: state.cloudDriftRad,
  moonPhaseDays: state.totalDays,
  sunSpinRad: state.sunSpinRad,
});
system.getEarthWorldPosition(prevEarthPos);

// --- 5. UI-Elemente & Bindings ---
const ui = {
  hudDate: document.getElementById('hud-date'),
  hudSeason: document.getElementById('hud-season'),
  hudZenith: document.getElementById('hud-zenith'),
  hudMoonLabel: document.getElementById('hud-moon-label'),
  moonLitPath: document.getElementById('moon-lit-path'),
  panel: document.getElementById('control-panel'),
  panelToggle: document.getElementById('panel-toggle'),
  daySlider: document.getElementById('day-slider'),
  dayValue: document.getElementById('day-value'),
  seasonButtons: Array.from(document.querySelectorAll('.season-btn')),
  playPauseBtn: document.getElementById('play-pause-btn'),
  playPauseLabel: document.getElementById('play-pause-label'),
  iconPlay: document.getElementById('icon-play'),
  iconPause: document.getElementById('icon-pause'),
  speedSlider: document.getElementById('speed-slider'),
  speedValue: document.getElementById('speed-value'),
  camOverviewBtn: document.getElementById('cam-overview'),
  camEarthBtn: document.getElementById('cam-earth'),
  toggleAxis: document.getElementById('toggle-axis'),
  toggleEquator: document.getElementById('toggle-equator'),
  toggleTropics: document.getElementById('toggle-tropics'),
  toggleSunRays: document.getElementById('toggle-sunrays'),
  toggleSeasons: document.getElementById('toggle-seasons'),
  toggleDelmenhorst: document.getElementById('toggle-delmenhorst'),
  horizonLink: document.getElementById('horizon-link'),
  critiqueTrigger: document.getElementById('critique-trigger'),
  critiqueCard: document.getElementById('critique-card'),
  critiqueClose: document.getElementById('critique-close'),
  hint: document.getElementById('interaction-hint'),
};

function resizeViewport() {
  const { width, height } = getViewportSize();
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
}

function setPanelCollapsed(collapsed) {
  ui.panel.classList.toggle('is-collapsed', collapsed);
  ui.panelToggle.setAttribute('aria-expanded', String(!collapsed));
  document.body.classList.toggle('panel-open', !collapsed);
  requestAnimationFrame(resizeViewport);
}

// Auf Mobilgeräten / Querformat-Smartphones Steuerungs-Panel standardmäßig einklappen
setPanelCollapsed(window.innerWidth < 680 || window.innerHeight < 520);

let lastDisplayedDay = -1;
let lastMoonKey = '';

function updateMoonHUD() {
  if (!ui.hudMoonLabel || !ui.moonLitPath) return;
  const mp = system.getMoonPhaseInfo();
  const pct = Math.round(mp.illumination * 100);
  const key = `${mp.name}_${pct}`;
  if (key === lastMoonKey) return;
  lastMoonKey = key;

  ui.hudMoonLabel.textContent = `${mp.name} (${pct} %)`;

  // Exakte SVG-Beleuchtungsfläche des Mondes (Kreis r = 9.4 um (12, 12))
  const r = 9.4;
  if (pct <= 1) {
    ui.moonLitPath.setAttribute('d', '');
    return;
  }
  if (pct >= 99) {
    ui.moonLitPath.setAttribute(
      'd',
      `M 12 ${12 - r} A ${r} ${r} 0 1 1 12 ${12 + r} A ${r} ${r} 0 1 1 12 ${12 - r} Z`
    );
    return;
  }
  const cosP = Math.cos(THREE.MathUtils.degToRad(mp.angleDeg));
  const rx = Math.max(0.01, Math.abs(cosP) * r);
  const rightLit = mp.waxing; // Zunehmend = rechte Seite beleuchtet (Nordhalbkugel)
  const outerSweep = rightLit ? 1 : 0;
  // Terminator-Krümmung: Sichel (cosP > 0) nach außen gewölbt, Gibbous (cosP < 0) nach innen gewölbt
  const innerSweep = rightLit ? (cosP > 0 ? 0 : 1) : (cosP > 0 ? 1 : 0);
  ui.moonLitPath.setAttribute(
    'd',
    `M 12 ${12 - r} A ${r} ${r} 0 0 ${outerSweep} 12 ${12 + r} A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} 12 ${12 - r} Z`
  );
}

function syncDateUI(force = false) {
  const day = getDayOfYear();
  const roundedDay = Math.floor(day);
  if (!force && roundedDay === lastDisplayedDay) return;
  lastDisplayedDay = roundedDay;

  ui.daySlider.value = String(roundedDay);
  ui.dayValue.textContent = `${formatDayOfYear(roundedDay, true)} (Tag ${roundedDay})`;
  ui.hudDate.textContent = formatDayOfYear(roundedDay, false);
  ui.hudSeason.textContent = getSeasonDescription(roundedDay);
  ui.hudZenith.textContent = formatZenithText(getSubsolarLatitudeDeg(day));

  // Aktiven Jahreszeiten-Schnellwahlbutton markieren (innerhalb ±4 Tage)
  for (const btn of ui.seasonButtons) {
    const targetDay = Number(btn.dataset.day);
    const diff = Math.min(
      Math.abs(roundedDay - targetDay),
      365 - Math.abs(roundedDay - targetDay)
    );
    btn.classList.toggle('is-active', diff <= 4);
  }

  if (ui.horizonLink) {
    ui.horizonLink.href = `./igs-delmenhorst.html?day=${roundedDay}`;
  }
}

function setPlaying(playing) {
  state.isPlaying = playing;
  ui.playPauseBtn.setAttribute('aria-pressed', String(playing));
  ui.playPauseLabel.textContent = playing ? 'Pause' : 'Start';
  ui.iconPause.classList.toggle('hidden', !playing);
  ui.iconPlay.classList.toggle('hidden', playing);
}

function jumpToDay(targetDay) {
  // Behält die kontinuierliche Mond-Phase relativ zum neuen Datum konsistent
  const currentMod = getDayOfYear();
  let diff = targetDay - currentMod;
  if (diff < -182) diff += MODEL.YEAR_DAYS;
  if (diff > 182) diff -= MODEL.YEAR_DAYS;
  state.totalDays += diff;
  syncDateUI(true);
}

function setCameraMode(mode) {
  state.cameraMode = mode;
  ui.camOverviewBtn.classList.toggle('is-active', mode === 'overview');
  ui.camEarthBtn.classList.toggle('is-active', mode === 'earth');

  camTransition.active = true;
  camTransition.progress = 0;
  camTransition.startPos.copy(camera.position);
  camTransition.startTarget.copy(controls.target);

  if (mode === 'overview') {
    controls.minDistance = 6.5;
    controls.maxDistance = 150;
    const { width, height } = getViewportSize();
    const aspect = width / height;
    const pf = aspect < 1.0 ? Math.min(2.6, 1.45 / Math.max(aspect, 0.45)) : 1.0;
    camTransition.endOffset.set(0, 20 * pf, 40 * pf);
  } else {
    controls.minDistance = 3.2;
    controls.maxDistance = 26;
    // Gute seitliche Beobachtungsposition: zeigt Tag-/Nachtgrenze & 23,5°-Achsneigung optimal
    system.getEarthWorldPosition(currEarthPos);
    const radial = currEarthPos.clone().normalize();
    const tangent = new THREE.Vector3(-radial.z, 0, radial.x);
    camTransition.endOffset
      .copy(tangent)
      .multiplyScalar(6.2)
      .addScaledVector(radial, 2.6)
      .add(new THREE.Vector3(0, 2.4, 0));
  }
}

// Panel ein-/ausklappen
ui.panelToggle.addEventListener('click', () => {
  setPanelCollapsed(!ui.panel.classList.contains('is-collapsed'));
});

// Auf Mobilgeräten schließt ein Tipp außerhalb (auf die 3D-Szene) das geöffnete Menü sofort
renderer.domElement.addEventListener('pointerdown', () => {
  if (window.innerWidth <= 600 && !ui.panel.classList.contains('is-collapsed')) {
    setPanelCollapsed(true);
  }
});

// Datum-Slider
ui.daySlider.addEventListener('input', (e) => {
  const targetDay = Number(e.target.value);
  jumpToDay(targetDay);
});

// 4 Jahreszeiten-Schnellwahl-Buttons
for (const btn of ui.seasonButtons) {
  btn.addEventListener('click', () => {
    const targetDay = Number(btn.dataset.day);
    jumpToDay(targetDay);
  });
}

// Play / Pause
ui.playPauseBtn.addEventListener('click', () => {
  setPlaying(!state.isPlaying);
});

// Geschwindigkeit
ui.speedSlider.addEventListener('input', (e) => {
  state.speedDaysPerSec = Number(e.target.value);
  const formatted = Number.isInteger(state.speedDaysPerSec)
    ? String(state.speedDaysPerSec)
    : state.speedDaysPerSec.toFixed(1).replace('.', ',');
  ui.speedValue.textContent = `${formatted} Tage/s`;
});

// Kamera-Perspektiven
ui.camOverviewBtn.addEventListener('click', () => setCameraMode('overview'));
ui.camEarthBtn.addEventListener('click', () => setCameraMode('earth'));

// Didaktische Hilfslinien einzeln zuschaltbar
ui.toggleAxis.addEventListener('change', (e) => system.setHelperVisible('axis', e.target.checked));
ui.toggleEquator.addEventListener('change', (e) => system.setHelperVisible('equator', e.target.checked));
ui.toggleTropics.addEventListener('change', (e) => system.setHelperVisible('tropics', e.target.checked));
ui.toggleSunRays.addEventListener('change', (e) => system.setHelperVisible('sunRays', e.target.checked));
ui.toggleSeasons.addEventListener('change', (e) => system.setHelperVisible('seasons', e.target.checked));
ui.toggleDelmenhorst.addEventListener('change', (e) => system.setHelperVisible('delmenhorst', e.target.checked));

// Modellkritik-Overlay
function setCritiqueOpen(open) {
  ui.critiqueCard.classList.toggle('hidden', !open);
  ui.critiqueTrigger.setAttribute('aria-expanded', String(open));
}

ui.critiqueTrigger.addEventListener('click', () => {
  const isHidden = ui.critiqueCard.classList.contains('hidden');
  setCritiqueOpen(isHidden);
});
ui.critiqueClose.addEventListener('click', () => setCritiqueOpen(false));

// Tastenkürzel (Leertaste = Play/Pause, Escape = Modellkritik schließen)
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    setCritiqueOpen(false);
    if (window.innerWidth <= 600) setPanelCollapsed(true);
  } else if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    setPlaying(!state.isPlaying);
  }
});

// Bei Nutzer-Interaktion mit OrbitControls laufende Kamera-Animation abbrechen & Hinweis ausblenden
controls.addEventListener('start', () => {
  camTransition.active = false;
  if (ui.hint) ui.hint.classList.add('is-hidden');
});

// Resize-Handler (reagiert auf Fenstergröße UND angedockte Steuerung / Statusleiste)
window.addEventListener('resize', resizeViewport);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeViewport).observe(container);
}

// Initiale UI-Synchronisierung
syncDateUI(true);
setPlaying(true);

// --- 6. Render-Loop ---
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Aktuelle Erdposition merken (für ruckelfreies Kamera-Tracking)
  system.getEarthWorldPosition(prevEarthPos);

  if (state.isPlaying) {
    const deltaDays = state.speedDaysPerSec * dt;
    state.totalDays += deltaDays;

    // Deutlich langsamere Erdrotation, damit Kontinente, Delmenhorst und Tag-/Nachtgrenze
    // bei jedem Tempo ruhig ablesbar bleiben (~1 Umdrehung alle 5,8 s bei Standardtempo).
    const effectiveSpinTurnsPerSec =
      0.035 + Math.log1p(state.speedDaysPerSec * 0.45) * 0.09;
    state.earthSpinRad += effectiveSpinTurnsPerSec * Math.PI * 2 * dt;
    state.cloudDriftRad += 0.025 * dt;
    state.sunSpinRad += 0.07 * dt;
  }

  // Himmelskörper aktualisieren
  system.update({
    dayOfYear: getDayOfYear(),
    earthSpinRad: state.earthSpinRad,
    cloudDriftRad: state.cloudDriftRad,
    moonPhaseDays: state.totalDays,
    sunSpinRad: state.sunSpinRad,
  });

  // Neue Erdposition abfragen
  system.getEarthWorldPosition(currEarthPos);

  // Kamera-Übergang oder Verfolgung der Erde im Orbit
  if (camTransition.active) {
    camTransition.progress = Math.min(camTransition.progress + dt / camTransition.duration, 1);
    const ease = 1 - Math.pow(1 - camTransition.progress, 3); // cubic ease-out

    const desiredTarget =
      state.cameraMode === 'earth' ? currEarthPos : new THREE.Vector3(0, 0, 0);
    const desiredPos = desiredTarget.clone().add(camTransition.endOffset);

    controls.target.lerpVectors(camTransition.startTarget, desiredTarget, ease);
    camera.position.lerpVectors(camTransition.startPos, desiredPos, ease);

    if (camTransition.progress >= 1) {
      camTransition.active = false;
    }
  } else if (state.cameraMode === 'earth') {
    earthDelta.subVectors(currEarthPos, prevEarthPos);
    camera.position.add(earthDelta);
    controls.target.add(earthDelta);
  }

  controls.update();
  syncDateUI(false);
  updateMoonHUD();

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
