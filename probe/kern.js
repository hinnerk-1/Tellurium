/**
 * Gemeinsamer Kern der beiden Oberflächen-Proben (A „Messinginstrument“, B „Ein Baum, ein Jahr“).
 * Das Himmelssystem kommt unverändert aus js/celestialBodies.js. Hier liegen Kamera, Zeit,
 * Anfassen im Modell und die Verbindung zur Oberfläche.
 */
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { MODEL, createCelestialSystem, dayOfYearToOrbitAngle, getSubsolarLatitudeDeg } from '../js/celestialBodies.js';

export { THREE, MODEL, dayOfYearToOrbitAngle };

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const LAENGEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const BREITE = 53.050478; // wie in js/solarAstronomy.js, damit beide Ansichten dieselben Werte zeigen
const LON = THREE.MathUtils.degToRad(8.6496);
const TAU = Math.PI * 2;
export const $ = (id) => document.getElementById(id);
export const komma = (n, d = 1) => n.toFixed(d).replace('.', ',');
export const mod = (n, m) => ((n % m) + m) % m;

export function datumText(tag) {
  let d = tag;
  let m = 0;
  while (d > LAENGEN[m]) d -= LAENGEN[m++];
  return `${d}. ${MONATE[m]}`;
}

/** Umkehrung von dayOfYearToOrbitAngle: Bahnwinkel -> Tag im Jahr */
export function winkelZuTag(winkel) {
  const a = mod(winkel, TAU) / (Math.PI / 2);
  const anker = [0, 90, 182, 276, 365];
  const i = Math.min(3, Math.floor(a));
  return mod(355 + anker[i] + (a - i) * (anker[i + 1] - anker[i]) - 1, 365) + 1;
}

export function uhr(h) {
  const m = mod(Math.round(h * 60), 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Mittagshöhe, Tageslänge und Einstrahlung für Delmenhorst */
export function tageswerte(tag) {
  const dek = getSubsolarLatitudeDeg(tag);
  const rad = THREE.MathUtils.degToRad;
  const hoehe = 90 - BREITE + dek;
  const halb = (Math.acos(-Math.tan(rad(BREITE)) * Math.tan(rad(dek))) * 12) / Math.PI;
  const min = Math.round(halb * 120);
  const jz = tag >= 80 && tag < 172 ? 0 : tag >= 172 && tag < 266 ? 1 : tag >= 266 && tag < 355 ? 2 : 3;
  return {
    dek, hoehe, jz,
    laenge: `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`,
    auf: uhr(12 - halb), unter: uhr(12 + halb),
    anteil: Math.sin(rad(hoehe)),
  };
}

const SAETZE = [
  'Die Tage werden länger. Jeden Mittag steigt die Sonne höher.',
  'Mittags steht die Sonne hoch über den Dächern.',
  'Die Schatten werden länger. Jeden Mittag steht die Sonne tiefer.',
  'Selbst mittags bleibt die Sonne dicht über dem Horizont.',
];

/** Beschriftung als Sprite. Die Schrift steht auf einer deckenden, schmalen Fläche. */
export function schild(text, { flaeche = '#ffffff', tinte = '#14233b', rand = '#a87b2f', schrift = 'sans-serif', breite = 5 } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = `600 60px ${schrift}`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 64;
  c.width = w;
  c.height = 104;
  ctx.font = font;
  ctx.fillStyle = flaeche;
  ctx.strokeStyle = rand;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, 96, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = tinte;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, 55);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  s.userData.verh = w / 104;
  s.userData.hoehe = breite;
  return s;
}

/** Winkelmesser und Lichtbündel in der Seitenspalte: gleich breites Bündel, wachsende Fläche */
export function zeichneLicht(hoehe) {
  $('zeiger')?.setAttribute('transform', `rotate(${hoehe} 124 116)`);
  const strahl = $('buendel');
  if (!strahl) return;
  const nacht = hoehe <= 0;
  $('zeiger').style.visibility = nacht ? 'hidden' : '';
  strahl.style.visibility = $('fleck').style.visibility = nacht ? 'hidden' : '';
  if (nacht) return;
  const a = THREE.MathUtils.degToRad(Math.max(hoehe, 4));
  const halb = 11 / Math.sin(a);
  const L = 260;
  const dx = Math.cos(a) * L;
  const dy = Math.sin(a) * L;
  strahl.setAttribute('points', `${124 - halb},74 ${124 + halb},74 ${124 + halb - dx},${74 - dy} ${124 - halb - dx},${74 - dy}`);
  $('fleck').setAttribute('x1', 124 - halb);
  $('fleck').setAttribute('x2', 124 + halb);
}

const punktA = new THREE.Vector3();
const punktB = new THREE.Vector3();
/** Schilder behalten eine lesbare Größe in Bildpunkten und rücken am Rand nach innen */
export function skaliereSchilder(schilder, camera, buehne) {
  camera.updateMatrixWorld();
  const proPixel = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, buehne.clientHeight);
  const klein = buehne.clientWidth < 520 ? 0.78 : 1;
  for (const s of schilder) {
    const px = klein * (s.userData.px ?? 28);
    s.getWorldPosition(punktA);
    const h = punktB.copy(punktA).applyMatrix4(camera.matrixWorldInverse).z * -proPixel * px;
    s.scale.set(h * s.userData.verh, h, 1);
    punktA.project(camera);
    const halb = (px * s.userData.verh) / buehne.clientWidth;
    const x = Math.abs(punktA.x) < 1.05 ? THREE.MathUtils.clamp(punktA.x, halb - 0.985, 0.985 - halb) : punktA.x;
    s.center.x = 0.5 - (x - punktA.x) / (2 * halb);
  }
}

/**
 * @param {object} k - Konfiguration der Hülle:
 *   gestalten({scene, system, renderer}) -> {schilder: [], proBild({winkel, camera, tag}), griffe: []}
 *   blick: {hoeheGrad, seiteGrad, halbeBreite, halbeHoehe, ziel: [x,y,z], fov}
 */
export function starte(k) {
  const buehne = $('buehne');
  const scene = new THREE.Scene();
  if (k.grund) scene.background = new THREE.Color(k.grund);
  const camera = new THREE.PerspectiveCamera(k.blick.fov, 1, 0.1, 600);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !k.grund, powerPreference: 'high-performance' });
  } catch {
    buehne.insertAdjacentHTML('beforeend', '<p class="fehler">Das 3D-Modell braucht WebGL. Dieser Browser stellt es gerade nicht bereit.</p>');
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = k.belichtung ?? 1.15;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Drehbares 3D-Modell aus Sonne, Erde und Mond');
  buehne.prepend(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.maxPolarAngle = k.maxPolar ?? Math.PI * 0.92;
  controls.minPolarAngle = 0.12;

  const system = createCelestialSystem(scene);
  // Gezeichnete Ersatz-Nachtlichter zurücknehmen, bis echte Texturen im Ordner liegen
  const erdstoff = system.earthMesh.material;
  const vorherCompile = erdstoff.onBeforeCompile;
  erdstoff.onBeforeCompile = (s, r) => { vorherCompile(s, r); s.uniforms.uNightIntensity = { value: 0.3 }; };
  const huelle = k.gestalten({ scene, system, renderer });

  const wunschTag = Number(new URLSearchParams(location.search).get('day'));
  const z = {
    tage: wunschTag >= 1 && wunschTag <= 365 ? wunschTag : 172,
    spielt: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    tempo: 8, drehtSelbst: true, dreh: 0, wolken: 0, sonne: 0, nah: false,
  };
  const tag = () => mod(z.tage - 1, 365) + 1;
  const winkel = () => dayOfYearToOrbitAngle(tag());
  const mittag = () => winkel() + Math.PI - LON;
  const stunde = () => mod(12 + (mod(z.dreh - mittag(), TAU) / TAU) * 24, 24);
  const setzeStunde = (h) => { z.dreh = mittag() + ((h - 12) / 24) * TAU; };
  z.dreh = mittag();

  // ---------- Kamera ----------
  const ziel = new THREE.Vector3(...k.blick.ziel);
  const erde = new THREE.Vector3();
  const vorher = new THREE.Vector3();
  let fahrt = null;

  function uebersichtPos() {
    const tanV = Math.tan(THREE.MathUtils.degToRad(k.blick.fov / 2));
    const dist = Math.max(k.blick.halbeBreite / (tanV * camera.aspect), k.blick.halbeHoehe / tanV);
    const h = THREE.MathUtils.degToRad(k.blick.hoeheGrad);
    const s = THREE.MathUtils.degToRad(k.blick.seiteGrad ?? 0);
    return new THREE.Vector3(Math.sin(s) * Math.cos(h), Math.sin(h), Math.cos(s) * Math.cos(h)).multiplyScalar(dist).add(ziel);
  }
  function nahVersatz() {
    system.getEarthWorldPosition(erde);
    const f = (MODEL.EARTH_RADIUS / 1.65) * (camera.aspect < 1 ? 1.35 : 1);
    const zurSonne = erde.clone().negate().normalize();
    const quer = new THREE.Vector3(-zurSonne.z, 0, zurSonne.x);
    if (quer.z < 0 || (Math.abs(quer.z) < 0.01 && quer.x < 0)) quer.negate();
    return quer.multiplyScalar((k.nahAbstand ?? 9.4) * f).addScaledVector(zurSonne, 3.4 * f).add(new THREE.Vector3(0, 3.2 * f, 0));
  }
  function grenzen() {
    const r = MODEL.EARTH_RADIUS;
    controls.minDistance = z.nah ? r * 2.1 : 14;
    controls.maxDistance = z.nah ? 60 : uebersichtPos().distanceTo(ziel) * 1.5;
  }
  function kamera(nah, sofort = false) {
    z.nah = nah;
    $('k-alles').setAttribute('aria-pressed', String(!nah));
    $('k-erde').setAttribute('aria-pressed', String(nah));
    fahrt = { t: sofort ? 1 : 0, vonPos: camera.position.clone(), vonZiel: controls.target.clone() };
    grenzen();
  }
  function zoome(faktor) {
    fahrt = null;
    const v = camera.position.clone().sub(controls.target);
    v.setLength(THREE.MathUtils.clamp(v.length() * faktor, controls.minDistance, controls.maxDistance));
    camera.position.copy(controls.target).add(v);
  }
  let ersteGroesse = true;
  function groesse() {
    const w = buehne.clientWidth;
    const h = buehne.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h);
    if (ersteGroesse) {
      camera.position.copy(uebersichtPos());
      controls.target.copy(ziel);
      ersteGroesse = false;
    }
    if (!z.nah && !fahrt) kamera(false, true);
    grenzen();
  }
  new ResizeObserver(groesse).observe(buehne);

  // ---------- Oberfläche ----------
  const text = (id, wert) => { const e = $(id); if (e && e.textContent !== wert) e.textContent = wert; };
  let letzterTag = -1;
  function zeigeDatum(immer = false) {
    const t = Math.floor(tag());
    if (!immer && t === letzterTag) return;
    letzterTag = t;
    const w = tageswerte(t);
    $('tag').value = t;
    $('tag').setAttribute('aria-valuetext', datumText(t));
    document.querySelectorAll('[data-feld=datum]').forEach((e) => { e.textContent = datumText(t); });
    text('hoehe', `${komma(w.hoehe)}°`);
    text('laenge', w.laenge);
    text('auf', w.auf);
    text('unter', w.unter);
    text('kraft', `${Math.round(w.anteil * 100)} %`);
    text('flaeche', `${komma(1 / w.anteil)}-fache Fläche`);
    text('satz', w.dek > 6 ? 'Die Nordhalbkugel ist zur Sonne geneigt. Das Licht trifft steil auf und der Tag ist lang.'
      : w.dek < -6 ? 'Die Nordhalbkugel ist von der Sonne weg geneigt. Das Licht trifft flach auf und der Tag ist kurz.'
        : 'Beide Halbkugeln bekommen etwa gleich viel Licht. Tag und Nacht sind fast gleich lang.');
    // Die Aussage folgt der Sonnenhöhe, nicht dem Kalendernamen der Jahreszeit
    text('kopfsatz', SAETZE[w.dek > 13 ? 1 : w.dek < -13 ? 3 : t < 172 ? 0 : 2]);
    document.body.dataset.jz = w.jz;
    document.body.style.setProperty('--pos', `${((t - 0.5) / 365) * 100}%`);
    zeichneLicht(w.hoehe);
    document.querySelectorAll('[data-tag]').forEach((b) => {
      const d = Math.abs(t - Number(b.dataset.tag));
      b.setAttribute('aria-pressed', String(Math.min(d, 365 - d) <= 2));
    });
    const link = $('schulhof');
    if (link) link.href = `${k.schulhof ?? './igs-delmenhorst.html'}?day=${t}`;
    const bisher = $('bisher');
    if (bisher) bisher.href = `./index.html?day=${t}`;
    huelle.beiDatum?.(t, w);
  }
  let mondSchluessel = '';
  function zeigeMond() {
    const m = system.getMoonPhaseInfo();
    const s = `${m.name}${Math.round(m.illumination * 50)}${m.waxing}`;
    if (s === mondSchluessel) return;
    mondSchluessel = s;
    text('mond', m.name);
    const r = 14;
    const c = Math.cos(THREE.MathUtils.degToRad(m.angleDeg));
    const rechts = m.waxing ? 1 : 0;
    const innen = m.waxing ? (c > 0 ? 0 : 1) : (c > 0 ? 1 : 0);
    $('mondlicht').setAttribute('d', `M16 ${16 - r}A${r} ${r} 0 0 ${rechts} 16 ${16 + r}A${Math.max(0.01, Math.abs(c) * r).toFixed(2)} ${r} 0 0 ${innen} 16 ${16 - r}Z`);
  }
  function zeigeStunde() {
    const h = stunde();
    if (document.activeElement !== $('stunde') || z.spielt) $('stunde').value = h.toFixed(2);
    text('stundetext', `${uhr(Math.floor(h * 4 + 0.01) / 4)} Uhr`);
  }
  function spiele(an) {
    z.spielt = an;
    $('spiel').setAttribute('aria-pressed', String(an));
    text('spieltext', an ? 'Anhalten' : 'Abspielen');
    $('spielform').setAttribute('d', an ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z');
  }
  function geheZu(ziel) {
    let d = ziel - tag();
    if (d > 182) d -= 365;
    if (d < -182) d += 365;
    const h = stunde();
    z.tage += d;
    if (!z.drehtSelbst || !z.spielt) setzeStunde(h); // Uhrzeit bleibt beim Datumswechsel erhalten
    zeigeDatum(true);
  }

  $('tag').addEventListener('input', (e) => { spiele(false); geheZu(Number(e.target.value)); });
  document.querySelectorAll('[data-tag]').forEach((b) => b.addEventListener('click', () => { spiele(false); geheZu(Number(b.dataset.tag)); setzeStunde(12); }));
  $('spiel').addEventListener('click', () => spiele(!z.spielt));
  $('tempo').addEventListener('input', (e) => { z.tempo = Number(e.target.value); text('tempotext', `${komma(z.tempo, z.tempo % 1 ? 1 : 0)} Tage/s`); });
  $('stunde').addEventListener('input', (e) => { selbst(false); setzeStunde(Number(e.target.value)); zeigeStunde(); });
  function selbst(an) { z.drehtSelbst = an; $('selbst').checked = an; }
  $('selbst').addEventListener('change', (e) => selbst(e.target.checked));
  $('k-alles').addEventListener('click', () => kamera(false));
  $('k-erde').addEventListener('click', () => kamera(true));
  $('plus').addEventListener('click', () => zoome(0.8));
  $('minus').addEventListener('click', () => zoome(1.25));
  document.querySelectorAll('[data-hilfe]').forEach((c) => {
    const setze = () => { system.setHelperVisible(c.dataset.hilfe, c.checked); huelle.beiHilfe?.(c.dataset.hilfe, c.checked); };
    c.addEventListener('change', setze);
    setze();
  });
  $('zurueck').addEventListener('click', () => {
    z.tage += 172 - tag();
    selbst(true);
    spiele(false);
    setzeStunde(12);
    zeigeDatum(true);
    kamera(false);
  });
  document.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) d.scrollIntoView({ block: 'nearest' }); }));
  const dialog = $('grenzen');
  $('grenzen-auf').addEventListener('click', () => dialog.showModal());
  $('grenzen-zu').addEventListener('click', () => dialog.close());
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.target.closest('input,button,summary,a,dialog')) { e.preventDefault(); spiele(!z.spielt); }
  });

  // ---------- Anfassen im Modell ----------
  // Übersicht: Erde ziehen = Datum. Nahansicht: Erde ziehen = Tageszeit. Daneben ziehen = Blick drehen.
  const strahl = new THREE.Raycaster();
  const punkt = new THREE.Vector2();
  const ebene = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const treffer = new THREE.Vector3();
  const kugel = new THREE.Mesh(new THREE.SphereGeometry(MODEL.EARTH_RADIUS * 1.5, 16, 12), new THREE.MeshBasicMaterial({ visible: false }));
  system.earthOrbitAnchor.add(kugel);
  let zug = null;
  const finger = new Set();
  const richte = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    punkt.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    strahl.setFromCamera(punkt, camera);
  };
  const trifft = () => strahl.intersectObjects([kugel, ...(z.nah ? [] : huelle.griffe ?? [])], false).length > 0;
  const bahnwinkel = () => (strahl.ray.intersectPlane(ebene, treffer) ? Math.atan2(-treffer.z, treffer.x) : null);

  buehne.addEventListener('pointerdown', (e) => {
    if (e.target !== renderer.domElement) return;
    finger.add(e.pointerId);
    if (finger.size > 1) { zug = null; controls.enabled = true; return; }
    richte(e);
    if (!trifft()) return;
    controls.enabled = false;
    fahrt = null;
    const w = bahnwinkel();
    zug = { id: e.pointerId, x: e.clientX, x0: e.clientX, y0: e.clientY, versatz: w === null ? 0 : winkel() - w, spielte: z.spielt, bewegt: false };
    renderer.domElement.setPointerCapture(e.pointerId);
  }, true);
  buehne.addEventListener('pointermove', (e) => {
    if (!zug) {
      if (e.pointerType === 'mouse' && !e.buttons && e.target === renderer.domElement) { richte(e); renderer.domElement.style.cursor = trifft() ? 'grab' : ''; }
      return;
    }
    if (e.pointerId !== zug.id) return;
    if (!zug.bewegt && Math.hypot(e.clientX - zug.x0, e.clientY - zug.y0) < 5) return;
    if (!zug.bewegt) { zug.bewegt = true; spiele(false); renderer.domElement.style.cursor = 'grabbing'; }
    if (z.nah) {
      selbst(false);
      z.dreh += (e.clientX - zug.x) * 0.011;
      zug.x = e.clientX;
    } else {
      richte(e);
      const w = bahnwinkel();
      if (w !== null) geheZu(winkelZuTag(w + zug.versatz));
    }
  }, true);
  const ende = (e) => {
    finger.delete(e.pointerId);
    if (zug && e.pointerId === zug.id) {
      if (!zug.bewegt && !z.nah) kamera(true); // kurzer Tipp auf die Erde holt sie heran
      zug = null;
      renderer.domElement.style.cursor = '';
    }
    if (!finger.size) controls.enabled = true;
  };
  buehne.addEventListener('pointerup', ende, true);
  buehne.addEventListener('pointercancel', ende, true);
  controls.addEventListener('start', () => { fahrt = null; });

  // ---------- Zeitschleife ----------
  const alle = huelle.schilder ?? [];
  let zuletzt = performance.now();
  function bild(jetzt) {
    requestAnimationFrame(bild);
    const dt = Math.min((jetzt - zuletzt) / 1000, 0.05);
    zuletzt = jetzt;
    system.getEarthWorldPosition(vorher);
    if (z.spielt) {
      z.tage += z.tempo * dt;
      if (z.drehtSelbst) z.dreh += (0.035 + Math.log1p(z.tempo * 0.45) * 0.09) * TAU * dt;
      z.wolken += 0.025 * dt;
      z.sonne += 0.07 * dt;
    }
    system.update({ dayOfYear: tag(), earthSpinRad: z.dreh, cloudDriftRad: z.wolken, moonPhaseDays: z.tage, sunSpinRad: z.sonne });
    system.getEarthWorldPosition(erde);

    if (fahrt) {
      fahrt.t = Math.min(1, fahrt.t + dt / 0.9);
      const e = 1 - (1 - fahrt.t) ** 3;
      const zZiel = z.nah ? erde : ziel;
      const zPos = z.nah ? erde.clone().add(fahrt.versatz ??= nahVersatz()) : uebersichtPos();
      controls.target.lerpVectors(fahrt.vonZiel, zZiel, e);
      camera.position.lerpVectors(fahrt.vonPos, zPos, e);
      if (fahrt.t >= 1) fahrt = null;
    } else if (z.nah) {
      const d = erde.clone().sub(vorher);
      camera.position.add(d);
      controls.target.add(d);
    }
    controls.update();

    skaliereSchilder(alle, camera, buehne);
    huelle.proBild?.({ winkel: winkel(), camera, tag: tag(), nah: z.nah, ziel: controls.target });
    zeigeDatum();
    zeigeStunde();
    zeigeMond();
    renderer.render(scene, camera);
  }
  spiele(z.spielt);
  zeigeDatum(true);
  requestAnimationFrame(bild);
  if (location.hostname === '127.0.0.1') window.probe = { z, camera, controls, kamera, geheZu, spiele, renderer, scene, system };
}
