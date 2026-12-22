/**
 * Hauptanwendung für die Horizontperspektive an der IGS Delmenhorst
 * (KC Niedersachsen IGS NW 5/6 – Themenfeld „Leben im Wechsel der Jahreszeiten“).
 *
 * Verbindet:
 *  - Reales 3D-Architekturmodell der IGS Delmenhorst (js/igsDelmenhorst.js)
 *  - Exakte Sonnenstands- & Tageslängen-Astronomie (js/solarAstronomy.js)
 *  - 3D-Himmelskuppel, Jahreszeiten-Vergleichsbögen & Lichtbündel (js/skyDome.js)
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { createIGSDelmenhorstCampus, IGS_LOCATION } from './igsDelmenhorst.js';
import { createSkyDomeSystem } from './skyDome.js';
import {
  LATITUDE_PRESETS,
  computeDaySummary,
  formatDayOfYearDE,
  formatHoursHHMM,
  formatDurationHM,
  compassLabelDE,
} from './solarAstronomy.js';

// Datum aus URL-Parameter übernehmen (für nahtlosen Perspektivwechsel Tellurium <-> IGS)
const params = new URLSearchParams(window.location.search);
const initialDayParam = Number(params.get('day'));
const initialDay =
  Number.isFinite(initialDayParam) && initialDayParam >= 1 && initialDayParam <= 365
    ? Math.round(initialDayParam)
    : 172; // Standard: 21. Juni (Sommersonnenwende)

// --- 1. Szene, Kamera & iPad-optimierter Renderer ---
const container = document.getElementById('canvas-container');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1728);

const getViewportSize = () => ({
  width: Math.max(1, container.clientWidth || window.innerWidth),
  height: Math.max(1, container.clientHeight || window.innerHeight),
});

const getPortraitBoost = () => {
  const { width, height } = getViewportSize();
  return width / height < 0.9 ? 1.35 : 1.0;
};

const initSize = getViewportSize();
const initAspect = initSize.width / initSize.height;
const portraitBoost = getPortraitBoost();

const camera = new THREE.PerspectiveCamera(
  46,
  initAspect,
  2.0,
  2200
);
camera.position.set(-210 * portraitBoost, 155 * portraitBoost, 250 * portraitBoost);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(initSize.width, initSize.height);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// --- 2. OrbitControls ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 18;
controls.maxDistance = 680;
controls.maxPolarAngle = Math.PI * 0.488;
controls.target.set(-8, 8, 12);
controls.update();

// --- 3. Beleuchtung (Himmelslicht + dynamische Sonne mit Echtzeit-Schatten) ---
const hemiLight = new THREE.HemisphereLight(0xc8e4ff, 0x3b4d37, 0.45);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4dc, 2.6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 640;
const shadowBound = 175;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = shadowBound;
sunLight.shadow.bias = -0.0002;
sunLight.shadow.normalBias = 0.08;
sunLight.shadow.radius = 2.5;
sunLight.target.position.set(-10, 0, 20);
scene.add(sunLight);
scene.add(sunLight.target);

// --- 4. 3D-Campus der IGS Delmenhorst & Himmelskuppel ---
const campus = createIGSDelmenhorstCampus({
  scale: 1.0,
  showLabels: true,
  showGnomon: true,
  showCompass: true,
});
scene.add(campus.group);

const skySystem = createSkyDomeSystem(scene, {
  domeRadius: IGS_LOCATION.horizonRadius - 1,
  beamTarget: { x: -34, z: 32 },
});

// --- 5. Simulationszustand ---
const state = {
  latId: LATITUDE_PRESETS[0].id,
  latDeg: LATITUDE_PRESETS[0].lat,
  locationName: LATITUDE_PRESETS[0].label,
  dayOfYear: initialDay,
  solarTimeHours: 12.0, // Wahre Sonnenzeit (12:00 = Mittag)
  isPlaying: false,
  animMode: 'day', // 'day' (Tageslauf 0..24h) | 'year' (Jahreslauf bei fester Uhrzeit, z. B. 12:00)
  speedFactor: 1.0,
};

// --- 6. Kamera-Presets ---
const VIEWS = {
  iso: {
    pos: new THREE.Vector3(-210 * portraitBoost, 155 * portraitBoost, 250 * portraitBoost),
    target: new THREE.Vector3(-8, 8, 12),
  },
  yard: { pos: new THREE.Vector3(-64, 28, 76), target: new THREE.Vector3(-22, 4, 26) },
  south: { pos: new THREE.Vector3(0, 72, -265), target: new THREE.Vector3(0, 46, 80) },
  top: { pos: new THREE.Vector3(0, 440 * portraitBoost, 14), target: new THREE.Vector3(0, 0, 14) },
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

function getViewConfig(key) {
  const pb = getPortraitBoost();
  if (key === 'iso') {
    return {
      pos: new THREE.Vector3(-210 * pb, 155 * pb, 250 * pb),
      target: new THREE.Vector3(-8, 8, 12),
    };
  }
  if (key === 'top') {
    return {
      pos: new THREE.Vector3(0, 440 * pb, 14),
      target: new THREE.Vector3(0, 0, 14),
    };
  }
  return VIEWS[key] || null;
}

function goToView(key) {
  const v = getViewConfig(key);
  if (!v) return;
  camAnim.active = true;
  camAnim.progress = 0;
  camAnim.startPos.copy(camera.position);
  camAnim.startTarget.copy(controls.target);
  camAnim.endPos.copy(v.pos);
  camAnim.endTarget.copy(v.target);
}

// --- 7. UI-Elemente ---
const ui = {
  hudDateTime: document.getElementById('hud-datetime'),
  hudLocation: document.getElementById('hud-location'),
  hudLatNote: document.getElementById('hud-lat-note'),
  metricElev: document.getElementById('metric-elev'),
  metricDaylen: document.getElementById('metric-daylen'),
  metricShadow: document.getElementById('metric-shadow'),
  metricEnergy: document.getElementById('metric-energy'),
  metricEnergyBar: document.getElementById('metric-energy-bar'),
  hudRiseSet: document.getElementById('hud-riseset'),

  panel: document.getElementById('control-panel'),
  panelToggle: document.getElementById('panel-toggle'),

  daySlider: document.getElementById('day-slider'),
  dayValue: document.getElementById('day-value'),
  seasonButtons: Array.from(document.querySelectorAll('.season-btn[data-day]')),

  timeSlider: document.getElementById('time-slider'),
  timeValue: document.getElementById('time-value'),
  playPauseBtn: document.getElementById('play-pause-btn'),
  playPauseLabel: document.getElementById('play-pause-label'),
  iconPlay: document.getElementById('icon-play'),
  iconPause: document.getElementById('icon-pause'),
  noonBtn: document.getElementById('btn-noon'),
  modeDayBtn: document.getElementById('mode-day'),
  modeYearBtn: document.getElementById('mode-year'),
  speedSlider: document.getElementById('speed-slider'),
  speedValue: document.getElementById('speed-value'),

  latSelect: document.getElementById('lat-select'),
  viewButtons: Array.from(document.querySelectorAll('.view-btn')),
  resetViewBtn: document.getElementById('btn-reset-view'),

  toggleCompare: document.getElementById('toggle-compare'),
  toggleBeam: document.getElementById('toggle-beam'),
  toggleGrid: document.getElementById('toggle-grid'),
  toggleGnomon: document.getElementById('toggle-gnomon'),
  toggleTrail: document.getElementById('toggle-trail'),
  toggleLabels: document.getElementById('toggle-labels'),
  toggleCompass: document.getElementById('toggle-compass'),

  telluriumLink: document.getElementById('tellurium-link'),
  previewLink: document.getElementById('preview-link'),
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

setPanelCollapsed(window.innerWidth < 680 || window.innerHeight < 520);

function setPlaying(playing) {
  state.isPlaying = playing;
  ui.playPauseBtn.setAttribute('aria-pressed', String(playing));
  ui.playPauseLabel.textContent = playing ? 'Pause' : 'Start';
  ui.iconPause.classList.toggle('hidden', !playing);
  ui.iconPlay.classList.toggle('hidden', playing);
}

function setAnimMode(mode) {
  state.animMode = mode;
  ui.modeDayBtn.classList.toggle('is-active', mode === 'day');
  ui.modeYearBtn.classList.toggle('is-active', mode === 'year');
  if (mode === 'year') {
    state.solarTimeHours = 12.0;
  }
}

let lastSummaryKey = '';
let cachedSummary = null;

/** Synchronisiert 3D-Szene, Sonnenlicht, Schatten und alle Messwerte im HUD */
function syncSimulation() {
  const roundedDay = Math.floor(((state.dayOfYear - 1) % 365 + 365) % 365) + 1;
  const sunPos = skySystem.update(state.latDeg, state.dayOfYear, state.solarTimeHours);

  // Sonnenlicht & Echtzeit-Schatten an echte astronomische Richtung koppeln
  const dist = 290;
  if (sunPos.elevationDeg > 0.2) {
    sunLight.position.set(
      sunPos.dir.x * dist - 10,
      sunPos.dir.y * dist,
      sunPos.dir.z * dist + 20
    );
    const low = THREE.MathUtils.clamp((sunPos.elevationDeg - 2) / 28, 0, 1);
    sunLight.color.setRGB(1.0, 0.72 + 0.25 * low, 0.44 + 0.45 * low);
    sunLight.intensity = 0.55 + 2.25 * low;
    sunLight.castShadow = true;

    hemiLight.intensity = 0.2 + 0.28 * low;
    hemiLight.color.setRGB(0.65 + 0.2 * low, 0.78 + 0.14 * low, 0.95);
  } else {
    // Nachtmodus: schwaches Mond-/Himmelsrestlicht, kein direkter Sonnenschatten
    sunLight.intensity = 0.0;
    sunLight.castShadow = false;
    const twilight = THREE.MathUtils.clamp((sunPos.elevationDeg + 12) / 12, 0, 1);
    hemiLight.intensity = 0.12 + 0.1 * twilight;
    hemiLight.color.setRGB(0.28, 0.38, 0.62);
  }

  // Gnomon-Schatten & Tages-Schattenspur aktualisieren
  const shadowLen = campus.updateGnomonShadow(sunPos.azimuthDeg, sunPos.elevationDeg);
  campus.updateShadowTrail(state.latDeg, roundedDay);

  // Tages-Zusammenfassung nur bei Änderung von Tag/Breite neu berechnen
  const summaryKey = `${state.latDeg.toFixed(3)}_${roundedDay}`;
  if (summaryKey !== lastSummaryKey) {
    lastSummaryKey = summaryKey;
    cachedSummary = computeDaySummary(state.latDeg, roundedDay);

    ui.daySlider.value = String(roundedDay);
    ui.dayValue.textContent = `${formatDayOfYearDE(roundedDay, true)} (Tag ${roundedDay})`;

    // Aktiven Jahreszeiten-Button markieren
    for (const btn of ui.seasonButtons) {
      const targetDay = Number(btn.dataset.day);
      const diff = Math.min(
        Math.abs(roundedDay - targetDay),
        365 - Math.abs(roundedDay - targetDay)
      );
      btn.classList.toggle('is-active', diff <= 4);
    }

    // Tellurium-Link mit aktuellem Datum aktuell halten!
    if (ui.telluriumLink) {
      ui.telluriumLink.href = `./index.html?day=${roundedDay}`;
    }
    if (ui.previewLink) {
      ui.previewLink.href = `./probe/a-schulhof.html?day=${roundedDay}`;
    }

    // Tageslänge & Auf-/Untergang
    ui.metricDaylen.textContent = formatDurationHM(cachedSummary.dayLengthHours);
    if (cachedSummary.status === 'normal') {
      const rTime = formatHoursHHMM(cachedSummary.sunriseHour);
      const sTime = formatHoursHHMM(cachedSummary.sunsetHour);
      const rDir = compassLabelDE(cachedSummary.sunriseAzimuthDeg);
      const sDir = compassLabelDE(cachedSummary.sunsetAzimuthDeg);
      ui.hudRiseSet.textContent = `Aufgang ${rTime} (${rDir}) · Untergang ${sTime} (${sDir})`;
    } else if (cachedSummary.status === 'polar_day') {
      ui.hudRiseSet.textContent = 'Polartag: Sonne geht 24 h nicht unter';
    } else {
      ui.hudRiseSet.textContent = 'Polarnacht: Sonne steigt nicht über den Horizont';
    }
  }

  // Uhrzeit & Live-Messwerte
  const timeStr = formatHoursHHMM(state.solarTimeHours);
  ui.timeSlider.value = state.solarTimeHours.toFixed(2);
  ui.timeValue.textContent = `${timeStr} Uhr`;
  ui.hudDateTime.textContent = `${formatDayOfYearDE(roundedDay, false)} · ${timeStr} Uhr`;
  ui.hudLocation.textContent = state.locationName;
  if (ui.hudLatNote) {
    const isRef = state.latId !== 'delmenhorst';
    ui.hudLatNote.classList.toggle('hidden', !isRef);
    if (isRef) {
      ui.hudLatNote.textContent = `Hinweis: IGS-Gebäude dient als Referenzmodell bei ${state.locationName}`;
    }
  }

  if (sunPos.elevationDeg > 0) {
    const elevStr = sunPos.elevationDeg.toFixed(1).replace('.', ',');
    ui.metricElev.textContent = `${elevStr}° (${compassLabelDE(sunPos.azimuthDeg)})`;
    ui.metricShadow.textContent =
      shadowLen != null && shadowLen < 99
        ? `${shadowLen.toFixed(1).replace('.', ',')} m`
        : '> 99 m';
    const pct = Math.round(sunPos.intensity * 100);
    const areaText =
      sunPos.areaFactor != null && sunPos.areaFactor < 20
        ? ` (${sunPos.areaFactor.toFixed(1).replace('.', ',')}× Fläche)`
        : '';
    ui.metricEnergy.textContent = `${pct} %${areaText}`;
    ui.metricEnergyBar.style.width = `${pct}%`;
  } else {
    ui.metricElev.textContent = 'Nacht (< 0°)';
    ui.metricShadow.textContent = '–';
    ui.metricEnergy.textContent = '0 %';
    ui.metricEnergyBar.style.width = '0%';
  }
}

// --- 8. Event-Bindings ---
ui.panelToggle.addEventListener('click', () => {
  setPanelCollapsed(!ui.panel.classList.contains('is-collapsed'));
});

// Auf Mobilgeräten schließt ein Tipp auf die 3D-Szene das geöffnete Menü sofort
renderer.domElement.addEventListener('pointerdown', () => {
  if (window.innerWidth <= 600 && !ui.panel.classList.contains('is-collapsed')) {
    setPanelCollapsed(true);
  }
});

ui.daySlider.addEventListener('input', (e) => {
  state.dayOfYear = Number(e.target.value);
  syncSimulation();
});

for (const btn of ui.seasonButtons) {
  btn.addEventListener('click', () => {
    state.dayOfYear = Number(btn.dataset.day);
    syncSimulation();
  });
}

ui.timeSlider.addEventListener('input', (e) => {
  state.solarTimeHours = Number(e.target.value);
  syncSimulation();
});

ui.playPauseBtn.addEventListener('click', () => setPlaying(!state.isPlaying));

ui.noonBtn.addEventListener('click', () => {
  state.solarTimeHours = 12.0;
  syncSimulation();
});

ui.modeDayBtn.addEventListener('click', () => setAnimMode('day'));
ui.modeYearBtn.addEventListener('click', () => {
  setAnimMode('year');
  syncSimulation();
});

ui.speedSlider.addEventListener('input', (e) => {
  state.speedFactor = Number(e.target.value);
  ui.speedValue.textContent = `${state.speedFactor.toFixed(2).replace(/0$/, '').replace('.', ',')}×`;
});

ui.latSelect.addEventListener('change', (e) => {
  const preset = LATITUDE_PRESETS.find((p) => p.id === e.target.value);
  if (!preset) return;
  state.latId = preset.id;
  state.latDeg = preset.lat;
  state.locationName = preset.label;
  lastSummaryKey = '';
  syncSimulation();
});

for (const btn of ui.viewButtons) {
  btn.addEventListener('click', () => {
    ui.viewButtons.forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    goToView(btn.dataset.view);
  });
}

if (ui.resetViewBtn) {
  ui.resetViewBtn.addEventListener('click', () => {
    ui.viewButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.view === 'iso'));
    goToView('iso');
  });
}

ui.toggleCompare.addEventListener('change', (e) => skySystem.setComparisonArcsVisible(e.target.checked));
ui.toggleBeam.addEventListener('change', (e) => {
  skySystem.setBeamVisible(e.target.checked);
  syncSimulation();
});
ui.toggleGrid.addEventListener('change', (e) => skySystem.setGridVisible(e.target.checked));
ui.toggleGnomon.addEventListener('change', (e) => campus.setGnomonVisible(e.target.checked));
ui.toggleTrail.addEventListener('change', (e) => campus.setShadowTrailVisible(e.target.checked));
ui.toggleLabels.addEventListener('change', (e) => campus.setLabelsVisible(e.target.checked));
ui.toggleCompass.addEventListener('change', (e) => campus.setCompassVisible(e.target.checked));

function setInfoOpen(open) {
  ui.critiqueCard.classList.toggle('hidden', !open);
  ui.critiqueTrigger.setAttribute('aria-expanded', String(open));
}
ui.critiqueTrigger.addEventListener('click', () =>
  setInfoOpen(ui.critiqueCard.classList.contains('hidden'))
);
ui.critiqueClose.addEventListener('click', () => setInfoOpen(false));

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    setInfoOpen(false);
    if (window.innerWidth <= 600) setPanelCollapsed(true);
  } else if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') {
    e.preventDefault();
    setPlaying(!state.isPlaying);
  }
});

controls.addEventListener('start', () => {
  camAnim.active = false;
  if (ui.hint) ui.hint.classList.add('is-hidden');
});

window.addEventListener('resize', resizeViewport);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeViewport).observe(container);
}

// Initialzustand setzen
setPlaying(false);
setAnimMode('day');
syncSimulation();

// --- 9. Render-Loop ---
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (state.isPlaying) {
    if (state.animMode === 'day') {
      // Sanfter Tageslauf, skaliert über Tempo-Regler (Nachtphase etwas zügiger)
      const baseRate = state.solarTimeHours < 3 || state.solarTimeHours > 21 ? 6.0 : 2.8;
      state.solarTimeHours = (state.solarTimeHours + baseRate * state.speedFactor * dt) % 24;
    } else {
      // Jahreslauf bei fester Uhrzeit (z. B. immer 12:00 Mittag!)
      state.dayOfYear = ((state.dayOfYear - 1 + 42 * state.speedFactor * dt) % 365) + 1;
    }
    syncSimulation();
  }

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
