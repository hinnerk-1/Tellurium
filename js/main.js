/**
 * Hauptsteuerung des interaktiven 3D-Telluriums (Sonne–Erde–Mond).
 * Szene, iPad-optimierter Renderer, OrbitControls, Kamera-Modi & UI-Anbindung.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import {
  MODEL,
  createCelestialSystem,
  dayOfYearToOrbitAngle,
  getSubsolarLatitudeDeg,
} from './celestialBodies.js';
import { createDidacticPanels } from './didacticPanels.js';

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
// Hintergrund: Papierverlauf aus css/praeparat.css, der Renderer zeichnet durchsichtig darüber

const getViewportSize = () => ({
  width: Math.max(1, container.clientWidth || window.innerWidth),
  height: Math.max(1, container.clientHeight || window.innerHeight),
});

const initSize = getViewportSize();
const initAspect = initSize.width / initSize.height;
// Abstand so wählen, dass die Erdbahn samt Datumsschildern links und rechts ganz sichtbar bleibt
const getOverviewFactor = (aspect) =>
  aspect < 1.6 ? Math.min(3.2, 1.6 / Math.max(aspect, 0.45)) : 1.0;
const portraitFactor = getOverviewFactor(initAspect);

const camera = new THREE.PerspectiveCamera(
  45,
  initAspect,
  0.1,
  450
);
camera.position.set(0, 20 * portraitFactor, 40 * portraitFactor);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(initSize.width, initSize.height);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// --- 2. OrbitControls (Maus + Touch, gedämpft) ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 6.5;
controls.maxDistance = 150;
// frei drehbar: rundum und bis zur senkrechten Auf- und Untersicht
controls.minPolarAngle = 0;
controls.maxPolarAngle = Math.PI;
controls.target.set(0, 0, 0);
controls.update();

// --- 3. Himmelskörper, didaktische Hilfselemente & Live-Didaktikfenster ---
const system = createCelestialSystem(scene);
const didacticPanels = createDidacticPanels();
const DELMENHORST_LON_RAD = THREE.MathUtils.degToRad(8.6496);

// --- 4. Simulationszustand ---
const urlParams = new URLSearchParams(window.location.search);
const urlDay = Number(urlParams.get('day'));
const initialDay =
  Number.isFinite(urlDay) && urlDay >= 1 && urlDay <= 365 ? Math.round(urlDay) : 172;

const state = {
  isPlaying: true,
  autoSpin: true,
  dragMode: 'camera', // 'camera' | 'earth'
  // Standard: Sommersonnenwende (21. Juni = Tag 172) bzw. übernommenes Datum aus Horizont-Ansicht
  totalDays: initialDay,
  speedDaysPerSec: 8,
  earthSpinRad: 0.4,
  cloudDriftRad: 0,
  sunSpinRad: 0,
  cameraMode: 'overview', // 'overview' | 'earth'
  fitOverview: true, // Übersicht noch nicht von Hand verändert
};

function getDelmenhorstSolarHours() {
  const orbitAngle = dayOfYearToOrbitAngle(getDayOfYear());
  const noonSpin = orbitAngle + Math.PI - DELMENHORST_LON_RAD;
  const diffRad = ((state.earthSpinRad - noonSpin) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  return (12 + (diffRad / (Math.PI * 2)) * 24) % 24;
}

function setDelmenhorstSolarHours(hours) {
  const orbitAngle = dayOfYearToOrbitAngle(getDayOfYear());
  const noonSpin = orbitAngle + Math.PI - DELMENHORST_LON_RAD;
  state.earthSpinRad = noonSpin + ((hours - 12) / 24) * Math.PI * 2;
}

function formatSolarTime(hours) {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} Uhr`;
}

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
  earthSpinSlider: document.getElementById('earth-spin-slider'),
  earthSpinValue: document.getElementById('earth-spin-value'),
  btnEarthNoon: document.getElementById('btn-earth-noon'),
  btnEarthMidnight: document.getElementById('btn-earth-midnight'),
  dragModeCamBtn: document.getElementById('drag-mode-cam'),
  dragModeEarthBtn: document.getElementById('drag-mode-earth'),
  toggleAutoSpin: document.getElementById('toggle-auto-spin'),
  camOverviewBtn: document.getElementById('cam-overview'),
  camEarthBtn: document.getElementById('cam-earth'),
  zoomSlider: document.getElementById('zoom-slider'),
  zoomValue: document.getElementById('zoom-value'),
  didacticDock: document.getElementById('didactic-dock'),
  didacticToggle: document.getElementById('didactic-toggle'),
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
  // Solange die Ansicht unberührt ist, Erdbahn nach jeder Größenänderung neu einpassen
  if (state.fitOverview && !camTransition.active) {
    const pf = getOverviewFactor(camera.aspect);
    camera.position.set(0, 20 * pf, 40 * pf);
  }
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

  const subsolarLat = getSubsolarLatitudeDeg(day);
  ui.daySlider.value = String(roundedDay);
  ui.dayValue.textContent = `${formatDayOfYear(roundedDay, true)} (Tag ${roundedDay})`;
  ui.hudDate.textContent = formatDayOfYear(roundedDay, false);
  ui.hudSeason.textContent = getSeasonDescription(roundedDay);
  ui.hudZenith.textContent = formatZenithText(subsolarLat);
  didacticPanels.update(subsolarLat);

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

function setAutoSpin(enabled) {
  state.autoSpin = Boolean(enabled);
  if (ui.toggleAutoSpin) ui.toggleAutoSpin.checked = state.autoSpin;
}

function setDragMode(mode) {
  state.dragMode = mode === 'earth' ? 'earth' : 'camera';
  if (ui.dragModeCamBtn) ui.dragModeCamBtn.classList.toggle('is-active', state.dragMode === 'camera');
  if (ui.dragModeEarthBtn) ui.dragModeEarthBtn.classList.toggle('is-active', state.dragMode === 'earth');
  controls.enableRotate = state.dragMode === 'camera';
  renderer.domElement.style.cursor = state.dragMode === 'earth' ? 'ew-resize' : '';
}

function syncEarthSpinUI() {
  const hrs = getDelmenhorstSolarHours();
  if (ui.earthSpinSlider) ui.earthSpinSlider.value = hrs.toFixed(1);
  if (ui.earthSpinValue) ui.earthSpinValue.textContent = formatSolarTime(hrs);
}

function getEarthCloseOffset(distScale = 1.0) {
  system.getEarthWorldPosition(currEarthPos);
  const radial = currEarthPos.clone().normalize();
  const tangent = new THREE.Vector3(-radial.z, 0, radial.x);
  return tangent
    .multiplyScalar(6.2 * distScale)
    .addScaledVector(radial, 2.6 * distScale)
    .add(new THREE.Vector3(0, 2.4 * distScale, 0));
}

function applyZoomSlider(pct) {
  const t = THREE.MathUtils.clamp(pct / 100, 0, 1);
  camTransition.active = false;
  state.fitOverview = t === 0;
  system.getEarthWorldPosition(currEarthPos);

  const { width, height } = getViewportSize();
  const pf = getOverviewFactor(width / height);
  const overviewPos = new THREE.Vector3(0, 20 * pf, 40 * pf);
  const earthFocusOffset = getEarthCloseOffset(1.0);
  const closePos = currEarthPos.clone().add(earthFocusOffset.clone().multiplyScalar(0.62));

  // Erde gleitet beim Hineinzoomen sanft in den exakten Mittelpunkt
  const targetBlend = THREE.MathUtils.smoothstep(t, 0.12, 0.72);
  const desiredTarget = new THREE.Vector3(0, 0, 0).lerp(currEarthPos, targetBlend);
  const posBlend = Math.pow(t, 0.85);
  const desiredPos = overviewPos.clone().lerp(closePos, posBlend);

  controls.target.copy(desiredTarget);
  camera.position.copy(desiredPos);

  const isEarthMode = t >= 0.45;
  state.cameraMode = isEarthMode ? 'earth' : 'overview';
  ui.camOverviewBtn.classList.toggle('is-active', !isEarthMode);
  ui.camEarthBtn.classList.toggle('is-active', isEarthMode);
  controls.minDistance = isEarthMode ? 2.8 : 6.5;
  controls.maxDistance = isEarthMode ? 48 : 150;
  if (ui.zoomValue) {
    ui.zoomValue.textContent = t < 0.08 ? 'Übersicht' : t > 0.75 ? 'Erde nah' : `${Math.round(pct)} %`;
  }
}

function setCameraMode(mode) {
  state.cameraMode = mode;
  state.fitOverview = mode === 'overview';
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
    const pf = getOverviewFactor(width / height);
    camTransition.endOffset.set(0, 20 * pf, 40 * pf);
    if (ui.zoomSlider) ui.zoomSlider.value = '0';
    if (ui.zoomValue) ui.zoomValue.textContent = 'Übersicht';
  } else {
    controls.minDistance = 2.8;
    controls.maxDistance = 48;
    // Gute seitliche Beobachtungsposition: zeigt Tag-/Nachtgrenze & 23,5°-Achsneigung optimal
    camTransition.endOffset.copy(getEarthCloseOffset(1.0));
    if (ui.zoomSlider) ui.zoomSlider.value = '80';
    if (ui.zoomValue) ui.zoomValue.textContent = 'Erde nah';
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

// Kamera-Perspektiven & Zoom
ui.camOverviewBtn.addEventListener('click', () => setCameraMode('overview'));
ui.camEarthBtn.addEventListener('click', () => setCameraMode('earth'));
if (ui.zoomSlider) {
  ui.zoomSlider.addEventListener('input', (e) => {
    applyZoomSlider(Number(e.target.value));
  });
}

// Manuelle Erdrotation (Slider, Schnellwahl, Zieh-Modus & Auto-Drehung)
if (ui.earthSpinSlider) {
  ui.earthSpinSlider.addEventListener('input', (e) => {
    setAutoSpin(false);
    setDelmenhorstSolarHours(Number(e.target.value));
    syncEarthSpinUI();
  });
}
if (ui.btnEarthNoon) {
  ui.btnEarthNoon.addEventListener('click', () => {
    setAutoSpin(false);
    setDelmenhorstSolarHours(12);
    syncEarthSpinUI();
  });
}
if (ui.btnEarthMidnight) {
  ui.btnEarthMidnight.addEventListener('click', () => {
    setAutoSpin(false);
    setDelmenhorstSolarHours(0);
    syncEarthSpinUI();
  });
}
if (ui.toggleAutoSpin) {
  ui.toggleAutoSpin.addEventListener('change', (e) => {
    setAutoSpin(e.target.checked);
  });
}
if (ui.dragModeCamBtn) ui.dragModeCamBtn.addEventListener('click', () => setDragMode('camera'));
if (ui.dragModeEarthBtn) ui.dragModeEarthBtn.addEventListener('click', () => setDragMode('earth'));

// Didaktik-Fenster ein-/ausblenden
if (ui.didacticToggle && ui.didacticDock) {
  ui.didacticToggle.addEventListener('click', () => {
    const collapsed = ui.didacticDock.classList.toggle('is-collapsed');
    ui.didacticToggle.setAttribute('aria-expanded', String(!collapsed));
    ui.didacticToggle.textContent = collapsed ? 'Einblenden' : 'Ausblenden';
    requestAnimationFrame(() => {
      resizeViewport();
      if (!collapsed) didacticPanels.resize();
    });
  });
}

// Direktes Ziehen zum manuellen Drehen der Erde (im Modus "Ziehen: Erde") + Klick auf Erde zum Zentrieren
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const pointerState = {
  down: false,
  startX: 0,
  startY: 0,
  lastX: 0,
  moved: false,
  activePointers: new Set(),
};

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointerState.activePointers.add(e.pointerId);
  if (pointerState.activePointers.size === 1) {
    pointerState.down = true;
    pointerState.startX = e.clientX;
    pointerState.startY = e.clientY;
    pointerState.lastX = e.clientX;
    pointerState.moved = false;
  } else {
    // Zwei Finger (Pinch-Zoom): nicht als Erd-Drehung interpretieren
    pointerState.down = false;
  }
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!pointerState.down || pointerState.activePointers.size !== 1) return;
  const dx = e.clientX - pointerState.lastX;
  const totalDist = Math.hypot(e.clientX - pointerState.startX, e.clientY - pointerState.startY);
  if (totalDist > 5) pointerState.moved = true;
  pointerState.lastX = e.clientX;

  if (state.dragMode === 'earth') {
    setAutoSpin(false);
    state.earthSpinRad += dx * 0.012;
    syncEarthSpinUI();
    if (ui.hint) ui.hint.classList.add('is-hidden');
  }
});

const handlePointerEnd = (e) => {
  const wasTap = pointerState.down && !pointerState.moved && pointerState.activePointers.size === 1;
  pointerState.activePointers.delete(e.pointerId);
  if (pointerState.activePointers.size === 0) {
    pointerState.down = false;
  }
  if (!wasTap) return;

  // Klick/Tipp direkt auf die Erde -> Erde sanft in den Mittelpunkt rücken
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  if (system.earthMesh && raycaster.intersectObject(system.earthMesh, false).length > 0) {
    setCameraMode('earth');
  }
};

renderer.domElement.addEventListener('pointerup', handlePointerEnd);
renderer.domElement.addEventListener('pointercancel', handlePointerEnd);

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
  state.fitOverview = false;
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
syncEarthSpinUI();
setDragMode('camera');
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

    // Deutlich langsamere Erdrotation (abschaltbar für manuelle Untersuchung)
    if (state.autoSpin) {
      const effectiveSpinTurnsPerSec =
        0.035 + Math.log1p(state.speedDaysPerSec * 0.45) * 0.09;
      state.earthSpinRad += effectiveSpinTurnsPerSec * Math.PI * 2 * dt;
    }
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
  } else if (state.cameraMode === 'overview' && camera.position.distanceTo(controls.target) < 25) {
    // Beim tiefen Hineinzoomen in der Übersicht rutscht die Erde automatisch in den Mittelpunkt
    setCameraMode('earth');
  }

  controls.update();
  system.updateLabelScales(camera, state.cameraMode === 'earth');
  syncDateUI(false);
  if (state.isPlaying && state.autoSpin) {
    syncEarthSpinUI();
  }
  updateMoonHUD();

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
