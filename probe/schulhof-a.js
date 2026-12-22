/**
 * Schulhof in Variante A: das reale 3D-Schulgelände als helles Architekturmodell auf einer
 * Messingplatte unter einer Glaskuppel. Geometrie, Sonnenstand, Lichtbündel und Schattenstab
 * kommen unverändert aus js/. Hier liegen nur Material, Licht, Bögen und Bedienung.
 */
import { THREE, $, mod, komma, datumText, schild, zeichneLicht, skaliereSchilder } from './kern.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { createIGSDelmenhorstCampus, IGS_LOCATION } from '../js/igsDelmenhorst.js';
import { createSkyDomeSystem } from '../js/skyDome.js';
import { LATITUDE_PRESETS, computeDaySummary, computeSunPosition, sampleSunArcPoints, formatHoursHHMM, formatDurationHM, compassLabelDE } from '../js/solarAstronomy.js';
import { SCHRIFT, studio, buersten, metallAus, drehteil } from './material-a.js';

const RAND = IGS_LOCATION.horizonRadius;
const KUPPEL = RAND - 1;
const RICHTUNG = { N: 'Norden', NO: 'Nordosten', O: 'Osten', SO: 'Südosten', S: 'Süden', SW: 'Südwesten', W: 'Westen', NW: 'Nordwesten' };
const VERGLEICH = [
  [172, '21. Juni', '#e39a1c'],
  [80, '21. März · 23. Sept.', '#4c9a43'],
  [355, '21. Dezember', '#2f5f9f'],
];
const buehne = $('buehne');

// ---------- Szene ----------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 2, 3200);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.domElement.setAttribute('role', 'img');
renderer.domElement.setAttribute('aria-label', 'Drehbares 3D-Modell der IGS Delmenhorst mit Sonnenbahn und Schatten');
buehne.prepend(renderer.domElement);

const himmelslicht = new THREE.HemisphereLight(0xffffff, 0xd9d2c4, 1);
const sonnenlicht = new THREE.DirectionalLight(0xffffff, 2);
sonnenlicht.castShadow = true;
sonnenlicht.shadow.mapSize.set(2048, 2048);
Object.assign(sonnenlicht.shadow.camera, { near: 20, far: 640, left: -175, right: 175, top: 175, bottom: -175 });
sonnenlicht.shadow.bias = -0.0002;
sonnenlicht.shadow.normalBias = 0.08;
sonnenlicht.shadow.radius = 2.5;
sonnenlicht.target.position.set(-10, 0, 20);
scene.add(himmelslicht, sonnenlicht, sonnenlicht.target);

const campus = createIGSDelmenhorstCampus({ showLabels: true, showGnomon: true, showCompass: false });
scene.add(campus.group);
const himmel = createSkyDomeSystem(scene, { domeRadius: KUPPEL, beamTarget: { x: -34, z: 32 } });
const [himmelsbild, sterne, gradnetz, altVergleich, altBogen, sonne, buendel] = himmel.root.children;
himmelsbild.visible = sterne.visible = altVergleich.visible = altBogen.visible = false;

// ---------- Material: Gips, Stein, zartes Grün ----------
/** Nimmt die Zeichnung einer vorhandenen Textur (Fenster, Fugen, Halme) und legt sie in ruhiger Farbe neu an */
function umfaerben(map, farbe, kontrast) {
  const q = map.image;
  const c = document.createElement('canvas');
  c.width = q.width;
  c.height = q.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(q, 0, 0);
  const bild = x.getImageData(0, 0, c.width, c.height);
  const d = bild.data;
  let summe = 0;
  for (let i = 0; i < d.length; i += 4) summe += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  const mittel = summe / (d.length / 4);
  const f = [1, 3, 5].map((i) => parseInt(farbe.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) {
    const h = 1 + ((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 - mittel) / 255) * kontrast;
    for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, f[k] * h);
  }
  x.putImageData(bild, 0, 0);
  const t = map.clone();
  t.image = c;
  t.needsUpdate = true;
  return t;
}
const FLAECHEN = {
  wiese: ['#b9ca9b', 0.5], rasen: ['#c3d2a6', 0.5], platz: ['#f1ebdf', 0.4], strasse: ['#cdd2d6', 0.4],
  bahn: ['#d9a183', 0.4], feld: ['#a9c98f', 0.6], spielfeld: ['#9fbcc4', 0], gips: ['#fbf8f1', 0.7], dach: ['#fbf8f1', 0.2],
};
const fertig = new Map();
function gestalte(mesh, art) {
  const alt = mesh.material;
  const schluessel = `${alt.uuid}${art}`;
  if (!fertig.has(schluessel)) {
    const [farbe, kontrast] = FLAECHEN[art];
    const m = alt.clone();
    m.color.set(alt.map ? '#ffffff' : farbe);
    if (alt.map) m.map = umfaerben(alt.map, farbe, kontrast);
    m.metalness = 0;
    m.roughness = 0.92;
    m.roughnessMap = null;
    if (art === 'rasen') {
      // Die reale Rasenfläche reicht im Süden über die runde Platte hinaus: am Rand abschneiden
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = (modelMatrix * vec4(position, 1.)).xz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vOrt;').replace('void main() {', `void main() {\n  if (length(vOrt) > ${RAND.toFixed(1)}) discard;`);
      };
    }
    fertig.set(schluessel, m);
  }
  mesh.material = fertig.get(schluessel);
}
const teile = campus.group.children;
const [wiese] = teile;
wiese.material = wiese.material.map((m) => m.clone());
wiese.material[1].map = umfaerben(wiese.material[1].map, ...FLAECHEN.wiese);
wiese.material[0].color.set('#a87b2f');
['platz', 'rasen', 'platz', 'strasse', 'spielfeld', 'bahn', 'feld', 'bahn'].forEach((art, i) => gestalte(teile[i + 1], art));
const ersteStrasse = teile.findIndex((o) => o.isLine) + 1;
const erstesHaus = teile.indexOf(campus.buildings.hauptgebaeude);
for (let i = ersteStrasse; i < erstesHaus; i++) teile[i].children.forEach((m) => gestalte(m, i === ersteStrasse ? 'strasse' : 'platz'));
for (const haus of Object.values(campus.buildings)) {
  const [dach, wand, rand] = haus.children;
  gestalte(dach, 'dach');
  gestalte(wand, 'gips');
  rand?.children.forEach((m) => gestalte(m, 'dach'));
}

// Bäume: das Laub folgt dem Datum
const baeume = teile.find((o) => o.isGroup && o.children.length === 2 && o.children.every((m) => m.isInstancedMesh));
const [staemme, kronen] = baeume.children;
staemme.material.color.set('#9a7b58');
const ton = new THREE.Color();
for (let i = 0; i < kronen.count; i++) kronen.setColorAt(i, ton.setScalar(0.88 + ((i * 37) % 24) / 100));
kronen.instanceColor.needsUpdate = true;
const LAUB = ['#b8a894', '#b8a894', '#bcc79a', '#a9d08a', '#7fbd68', '#6bb05f', '#66a95b', '#74a657', '#b3a548', '#dd8442', '#b9724f', '#b8a894'].map((f) => new THREE.Color(f));
function laub(tag) {
  const m = mod((tag / 365) * 12 - 0.5, 12);
  const i = Math.floor(m);
  kronen.material.color.copy(LAUB[i]).lerp(LAUB[(i + 1) % 12], m - i);
}

// ---------- Messingplatte und Gradring ----------
const env = studio(renderer);
const metall = metallAus(env);
const messing = metall(0xc9994a, 0.42, { roughnessMap: buersten() });
const poliert = metall(0xd9ae5f, 0.2);
scene.add(drehteil([[RAND, 0.4], [RAND + 1, 2], [RAND + 3, 2], [RAND + 3, 1.6], [RAND + 17, 1.6], [RAND + 17, 2.4], [RAND + 21, 2.4], [RAND + 23, 0.6], [RAND + 23, -12], [RAND + 20, -15], [0, -15]], messing));
{
  const aussen = RAND + 17;
  const N = 2048;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  const f = N / 2 / aussen;
  x.fillStyle = '#f4efe1';
  x.fillRect(0, 0, N, N);
  x.translate(N / 2, N / 2);
  x.strokeStyle = '#14233b';
  for (let g = 0; g < 360; g += 2) {
    const a = THREE.MathUtils.degToRad(g);
    const lang = g % 90 === 0 ? 14 : g % 45 === 0 ? 11 : g % 10 === 0 ? 7 : 3.5;
    x.lineWidth = g % 45 === 0 ? 7 : 2.4;
    x.beginPath();
    x.moveTo(Math.sin(a) * (RAND + 3) * f, -Math.cos(a) * (RAND + 3) * f);
    x.lineTo(Math.sin(a) * (RAND + 3 + lang) * f, -Math.cos(a) * (RAND + 3 + lang) * f);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const ring = new THREE.Mesh(new THREE.RingGeometry(RAND + 3, aussen, 160).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  ring.position.y = 1.7;
  scene.add(ring);

  const sc = document.createElement('canvas');
  sc.width = sc.height = 256;
  const sx = sc.getContext('2d');
  const v = sx.createRadialGradient(128, 128, 76, 128, 128, 128);
  v.addColorStop(0, 'rgba(32,48,70,.45)');
  v.addColorStop(0.45, 'rgba(32,48,70,.16)');
  v.addColorStop(1, 'rgba(32,48,70,0)');
  sx.fillStyle = v;
  sx.fillRect(0, 0, 256, 256);
  const schatten = new THREE.Mesh(new THREE.PlaneGeometry(780, 780).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false }));
  schatten.position.set(12, -16, 12);
  schatten.renderOrder = -20;
  scene.add(schatten);
}

// ---------- Glaskuppel: hinten Himmelston, vorn feine Lichtkante ----------
const kuppelForm = new THREE.SphereGeometry(KUPPEL + 1.5, 72, 36, 0, Math.PI * 2, 0, Math.PI / 2);
const glas = { uTag: { value: 1 }, uDaemmer: { value: 0 }, uSonne: { value: new THREE.Vector3(0, 1, 0) } };
const vertex = 'varying vec3 vN; varying vec3 vB; void main(){ vN = normalize(position); vec4 w = modelMatrix * vec4(position,1.); vB = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }';
const hinten = new THREE.Mesh(kuppelForm, new THREE.ShaderMaterial({
  uniforms: glas, side: THREE.BackSide, transparent: true, depthWrite: false, vertexShader: vertex,
  fragmentShader: `uniform float uTag; uniform float uDaemmer; uniform vec3 uSonne; varying vec3 vN;
    void main(){
      float h = clamp(vN.y, 0., 1.);
      vec3 tag = mix(vec3(.86,.93,.97), vec3(.60,.79,.92), pow(h,.6));
      vec3 nacht = mix(vec3(.19,.27,.43), vec3(.07,.12,.24), pow(h,.6));
      vec3 f = mix(nacht, tag, uTag);
      float nah = max(dot(normalize(vec3(vN.x,.001,vN.z)), normalize(vec3(uSonne.x,.001,uSonne.z))), 0.);
      f = mix(f, vec3(.97,.66,.40), uDaemmer * exp(-h*4.5) * (.2 + .8*nah*nah));
      gl_FragColor = vec4(f, mix(.92, .62, uTag));
    }`,
}));
hinten.renderOrder = -10;
const vorn = new THREE.Mesh(kuppelForm, new THREE.ShaderMaterial({
  side: THREE.FrontSide, transparent: true, depthWrite: false, vertexShader: vertex,
  fragmentShader: `varying vec3 vN; varying vec3 vB;
    void main(){
      float r = pow(1. - abs(dot(normalize(vN), normalize(vB))), 3.5);
      float g = pow(max(dot(normalize(vN), normalize(vec3(-.55,.62,.56))), 0.), 90.);
      gl_FragColor = vec4(vec3(1.), clamp(r*.55 + g*.35, 0., .7));
    }`,
}));
vorn.renderOrder = 40;
scene.add(hinten, vorn);

// ---------- Beschriftung ----------
const marke = { schrift: SCHRIFT };
const schilder = [];
const setze = (text, x, y, z, px, eltern, optionen = {}) => {
  const s = schild(text, { ...marke, ...optionen });
  s.position.set(x, y, z);
  s.userData.px = px;
  s.renderOrder = 60;
  s.material.depthTest = false;
  eltern.add(s);
  schilder.push(s);
  return s;
};
const richtungen = new THREE.Group();
scene.add(richtungen);
for (const [name, g] of [['Norden', 0], ['Osten', 90], ['Süden', 180], ['Westen', 270]]) {
  const a = THREE.MathUtils.degToRad(g);
  setze(name, Math.sin(a) * (RAND + 20), 5, -Math.cos(a) * (RAND + 20), 27, richtungen, { flaeche: '#14233b', tinte: '#ffffff' }).center.y = 0.2;
}
const richtungsSchilder = [...richtungen.children];
const haeuser = ['IGS Delmenhorst', 'D-Trakt', 'Mensa', 'Pavillon', 'Große Turnhalle', 'Kleine Turnhalle', 'Sportanlage'];
const hausSchilder = campus.labelsGroup.children.map((o) => o.position.clone()).map((p, i) => {
  if (i === 0) campus.labelsGroup.clear();
  const s = setze(haeuser[i], p.x, p.y - 2, p.z, 23, campus.labelsGroup);
  s.center.y = 0;
  return s;
});
gradnetz.remove(gradnetz.children.at(-1));
setze('Zenit', 0, KUPPEL + 10, 0, 23, gradnetz);
gradnetz.traverse((o) => {
  if (o.isLine || o.isMesh) { o.material = o.material.clone(); o.material.color.set('#5d7389'); o.material.opacity = 0.6; }
});
// Lichtbündel in kräftigem Messinggelb, damit es auf hellem Stein lesbar bleibt
buendel.traverse((o) => {
  if (o.isLine) o.material.color.set('#a85a00');
  else if (o.isMesh) o.material.color.set('#e8a21c');
});

// ---------- Sonnenbögen ----------
const bogenVergleich = new THREE.Group();
const bogenHeute = new THREE.Group();
scene.add(bogenVergleich, bogenHeute);
function leere(g) {
  g.traverse((o) => {
    if (o.isMesh || o.isSprite) { if (o.isMesh) o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); }
    const i = schilder.indexOf(o);
    if (i >= 0) schilder.splice(i, 1);
  });
  g.clear();
}
function rohr(gruppe, breite, tag, dicke, farbe, deckkraft) {
  const material = new THREE.MeshBasicMaterial({ color: farbe, transparent: deckkraft < 1, opacity: deckkraft, toneMapped: false });
  for (const p of sampleSunArcPoints(breite, tag, KUPPEL, 144)) {
    const kurve = new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(v.x, v.y, v.z)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(kurve, 120, dicke, 8), material);
    m.renderOrder = 15;
    gruppe.add(m);
  }
}
function baueVergleich(breite) {
  leere(bogenVergleich);
  for (const [tag, name, farbe] of VERGLEICH) {
    rohr(bogenVergleich, breite, tag, 1.25, farbe, 0.72);
    const m = computeSunPosition(breite, tag, 12);
    if (m.elevationDeg > 2) {
      const s = setze(name, m.dir.x * KUPPEL, m.dir.y * KUPPEL + 17, m.dir.z * KUPPEL, 24, bogenVergleich, { rand: farbe });
      s.center.y = 0;
    }
  }
}
function baueHeute(breite, tag) {
  leere(bogenHeute);
  rohr(bogenHeute, breite, tag, 2, '#c9780a', 1);
  const perle = new THREE.SphereGeometry(3, 14, 10);
  const weiss = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  for (let h = 0; h < 24; h += 2) {
    const p = computeSunPosition(breite, tag, h);
    if (p.elevationDeg < 1) continue;
    const m = new THREE.Mesh(perle, weiss);
    m.position.set(p.dir.x, p.dir.y, p.dir.z).multiplyScalar(KUPPEL);
    m.renderOrder = 16;
    bogenHeute.add(m);
  }
}
const [sonnenkugel, schein] = sonne.children;
sonnenkugel.material.toneMapped = false;
sonnenkugel.scale.setScalar(1.25);
sonnenkugel.renderOrder = 20;
schein.material.blending = THREE.NormalBlending;
schein.material.toneMapped = false;

// ---------- Zustand ----------
const wunsch = Number(new URLSearchParams(location.search).get('day'));
const z = { tag: wunsch >= 1 && wunsch <= 365 ? Math.round(wunsch) : 172, stunde: 12, ort: LATITUDE_PRESETS[0], spielt: false, lauf: 'tag', tempo: 1, licht: true };
let schmutzig = true;
let letzterTag = '';
let letzterOrt = '';
let tagInfo = null;
const text = (id, wert) => { const e = $(id); if (e.textContent !== wert) e.textContent = wert; };
const imWort = (azimut) => RICHTUNG[compassLabelDE(azimut)];

function gleicheAb() {
  schmutzig = true;
  const breite = z.ort.lat;
  const tag = Math.floor(mod(z.tag - 1, 365)) + 1;
  const s = himmel.update(breite, tag, z.stunde);
  if (z.ort.id !== letzterOrt) { letzterOrt = z.ort.id; letzterTag = ''; baueVergleich(breite); }
  if (tag !== letzterTag) {
    letzterTag = tag;
    tagInfo = computeDaySummary(breite, tag);
    baueHeute(breite, tag);
    campus.updateShadowTrail(breite, tag);
    laub(z.ort.id === 'delmenhorst' ? tag : 172);
    $('tag').value = tag;
    $('tag').setAttribute('aria-valuetext', datumText(tag));
    text('datum', datumText(tag));
    const normal = tagInfo.status === 'normal';
    text('laenge', normal ? formatDurationHM(tagInfo.dayLengthHours) : tagInfo.status === 'polar_day' ? '24 h' : '0 h');
    text('auf', normal ? `${formatHoursHHMM(tagInfo.sunriseHour)}, ${imWort(tagInfo.sunriseAzimuthDeg)}` : 'keiner');
    text('unter', normal ? `${formatHoursHHMM(tagInfo.sunsetHour)}, ${imWort(tagInfo.sunsetAzimuthDeg)}` : 'keiner');
    $('z-auf').disabled = $('z-unter').disabled = !normal;
    document.querySelectorAll('[data-tag]').forEach((b) => {
      const d = Math.abs(tag - Number(b.dataset.tag));
      b.setAttribute('aria-pressed', String(Math.min(d, 365 - d) <= 2));
    });
    $('weltraum').href = `./probe/a-weltraum.html?day=${tag}`;
    $('bisher').href = `./igs-delmenhorst.html?day=${tag}`;
  }

  // Licht und Schatten. Das Modell steht im hellen Raum, deshalb bleibt immer etwas Grundlicht.
  const h = s.elevationDeg;
  const hoch = THREE.MathUtils.clamp((h - 2) / 28, 0, 1);
  const tagT = THREE.MathUtils.smoothstep(h, -6, 8);
  sonnenlicht.visible = h > 0.2;
  sonnenlicht.position.set(s.dir.x * 290 - 10, s.dir.y * 290, s.dir.z * 290 + 20);
  sonnenlicht.color.setRGB(1, 0.76 + 0.2 * hoch, 0.52 + 0.38 * hoch);
  sonnenlicht.intensity = 0.9 + 1.7 * hoch;
  himmelslicht.intensity = 0.42 + 1.08 * tagT;
  himmelslicht.color.setRGB(0.55 + 0.42 * tagT, 0.66 + 0.32 * tagT, 0.95 + 0.05 * tagT);
  glas.uTag.value = tagT;
  glas.uDaemmer.value = Math.max(0, 1 - Math.abs(h - 1) / 11);
  glas.uSonne.value.set(s.dir.x, s.dir.y, s.dir.z);
  schein.material.opacity *= 0.55;
  renderer.shadowMap.needsUpdate = true;

  const schatten = campus.updateGnomonShadow(s.azimuthDeg, h);
  const uhrzeit = formatHoursHHMM(z.stunde);
  $('stunde').value = z.stunde.toFixed(2);
  $('stunde').setAttribute('aria-valuetext', `${uhrzeit} Uhr`);
  text('stundetext', `${uhrzeit} Uhr`);
  zeichneLicht(h);
  const da = h > 0;
  text('hoehe', `${komma(h).replace('-', '−')}°`);
  text('kraft', da ? `${Math.round(s.intensity * 100)} %` : '0 %');
  text('flaeche', !da ? '' : s.areaFactor && s.areaFactor < 20 ? `${komma(s.areaFactor)}-fache Fläche` : 'über 20-fach');
  text('schatten', !da ? 'keiner' : schatten !== null && schatten < 99 ? `${komma(schatten)} m` : 'über 99 m');
  text('satz', !da ? 'Die Sonne steht unter dem Horizont. Auf die Schule fällt kein direktes Sonnenlicht.'
    : h > 88 ? 'Die Sonne steht fast senkrecht über dem Stab. Er wirft kaum Schatten.'
      : `Die Sonne steht im ${imWort(s.azimuthDeg)}. Der Schatten zeigt nach ${imWort(s.azimuthDeg + 180)}.`);
}

// ---------- Kamera ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 30;
controls.maxPolarAngle = Math.PI * 0.488;
let ansicht = 'alles';
let fahrt = null;
function blick(name) {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const passe = (b, h) => Math.max(b / (tan * camera.aspect), h / tan);
  const hoch = camera.aspect < 0.9 ? 1.35 : 1;
  const V = (x, y, zz) => new THREE.Vector3(x, y, zz);
  if (name === 'hof') return [V(-22, 5, 26).add(V(-42, 26, 50).multiplyScalar(1.15 * hoch)), V(-22, 5, 26)];
  if (name === 'sued') return [V(0, 78, -300 * hoch), V(0, 62, 60)];
  if (name === 'oben') return [V(0, passe(300, 300), 1), V(0, 0, 0)];
  return rahmen(V(-0.5, 0.44, 0.84).normalize());
}
/** Sucht Abstand und Höhe so, dass Platte und Kuppel vollständig ins Bild passen */
function rahmen(richtung) {
  const probe = camera.clone();
  const ziel = new THREE.Vector3();
  const q = new THREE.Vector3();
  let mitte = 80;
  for (let d = 450; d < 3000; d += 25) {
    for (let runde = 0; runde < 3; runde++) {
      ziel.set(0, mitte, 0);
      probe.position.copy(richtung).multiplyScalar(d).add(ziel);
      probe.lookAt(ziel);
      probe.updateMatrixWorld();
      let oben = -9; let unten = 9; let breit = 0;
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        for (const [r, y] of [[RAND + 23, -14], [KUPPEL, 0], [KUPPEL * 0.87, KUPPEL * 0.5], [KUPPEL * 0.5, KUPPEL * 0.87], [0, KUPPEL + 4]]) {
          q.set(Math.cos(a) * r, y, Math.sin(a) * r).project(probe);
          oben = Math.max(oben, q.y); unten = Math.min(unten, q.y); breit = Math.max(breit, Math.abs(q.x));
        }
      }
      mitte += ((oben + unten) / 2) * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      if (runde === 2 && oben - unten < 1.94 && breit < 0.97) return [probe.position.clone(), ziel.clone()];
    }
  }
  return [probe.position.clone(), ziel.clone()];
}
function geheBlick(name, sofort = false) {
  ansicht = name;
  buehne.dataset.ansicht = name;
  richtungsSchilder.forEach((s, i) => { s.center.y = name === 'oben' ? [0, 0.5, 1, 0.5][i] : 0.2; });
  document.querySelectorAll('[data-blick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.blick === name)));
  const [pos, ziel] = blick(name);
  fahrt = { t: sofort ? 1 : 0, vonPos: camera.position.clone(), vonZiel: controls.target.clone(), pos, ziel };
  controls.maxDistance = Math.max(700, blick('alles')[0].length() * 1.5, blick('oben')[0].length() * 1.1);
}
function zoome(f) {
  fahrt = null;
  const v = camera.position.clone().sub(controls.target);
  v.setLength(THREE.MathUtils.clamp(v.length() * f, controls.minDistance, controls.maxDistance));
  camera.position.copy(controls.target).add(v);
}
let selbstBewegt = false;
new ResizeObserver(() => {
  const w = buehne.clientWidth;
  const h = buehne.clientHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h);
  if (!selbstBewegt) geheBlick(ansicht, true);
  schmutzig = true;
}).observe(buehne);

// ---------- Bedienung ----------
function spiele(an) {
  z.spielt = an;
  $('spiel').setAttribute('aria-pressed', String(an));
  text('spieltext', an ? 'Anhalten' : 'Abspielen');
  $('spielform').setAttribute('d', an ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z');
}
const uhrzeit = (h) => { spiele(false); z.stunde = mod(h, 24); gleicheAb(); };
$('tag').addEventListener('input', (e) => { if (z.lauf === 'jahr') spiele(false); z.tag = Number(e.target.value); gleicheAb(); });
$('stunde').addEventListener('input', (e) => uhrzeit(Number(e.target.value)));
document.querySelectorAll('[data-tag]').forEach((b) => b.addEventListener('click', () => { if (z.lauf === 'jahr') spiele(false); z.tag = Number(b.dataset.tag); gleicheAb(); }));
$('z-auf').addEventListener('click', () => uhrzeit(tagInfo.sunriseHour + 0.1));
$('z-mittag').addEventListener('click', () => uhrzeit(12));
$('z-unter').addEventListener('click', () => uhrzeit(tagInfo.sunsetHour - 0.1));
$('spiel').addEventListener('click', () => spiele(!z.spielt));
document.querySelectorAll('[data-lauf]').forEach((b) => b.addEventListener('click', () => {
  z.lauf = b.dataset.lauf;
  document.querySelectorAll('[data-lauf]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  if (z.lauf === 'jahr') z.stunde = 12; // Jahreslauf vergleicht immer den Mittag
  gleicheAb();
}));
$('tempo').addEventListener('input', (e) => { z.tempo = Number(e.target.value); text('tempotext', `${String(z.tempo).replace('.', ',')}-fach`); });
document.querySelectorAll('[name=ort]').forEach((r) => r.addEventListener('change', () => { z.ort = LATITUDE_PRESETS.find((p) => p.id === r.value); $('ortshinweis').hidden = r.value === 'delmenhorst'; gleicheAb(); }));
document.querySelectorAll('[data-blick]').forEach((b) => b.addEventListener('click', () => { selbstBewegt = false; geheBlick(b.dataset.blick); }));
$('plus').addEventListener('click', () => { selbstBewegt = true; zoome(0.8); });
$('minus').addEventListener('click', () => { selbstBewegt = true; zoome(1.25); });
const SCHALTER = {
  vergleich: (an) => { bogenVergleich.visible = an; },
  buendel: (an) => himmel.setBeamVisible(an),
  netz: (an) => himmel.setGridVisible(an),
  stab: (an) => campus.setGnomonVisible(an),
  spur: (an) => campus.setShadowTrailVisible(an),
  haeuser: (an) => campus.setLabelsVisible(an),
  kompass: (an) => { richtungen.visible = an; },
};
document.querySelectorAll('[data-schalter]').forEach((c) => {
  const los = () => { SCHALTER[c.dataset.schalter](c.checked); gleicheAb(); };
  c.addEventListener('change', los);
  SCHALTER[c.dataset.schalter](c.checked);
});
$('zurueck').addEventListener('click', () => {
  spiele(false);
  Object.assign(z, { tag: 172, stunde: 12, ort: LATITUDE_PRESETS[0] });
  document.querySelector('[name=ort][value=delmenhorst]').checked = true;
  $('ortshinweis').hidden = true;
  selbstBewegt = false;
  gleicheAb();
  geheBlick('alles');
});
$('grenzen-auf').addEventListener('click', () => $('grenzen').showModal());
$('grenzen-zu').addEventListener('click', () => $('grenzen').close());
document.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) d.scrollIntoView({ block: 'nearest' }); }));
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.target.closest('input,button,summary,a,dialog')) { e.preventDefault(); spiele(!z.spielt); }
});

// ---------- Sonne anfassen: auf ihrem Bogen ziehen ändert die Uhrzeit ----------
const p = new THREE.Vector3();
let zug = null;
const imBild = (richtung) => {
  p.set(richtung.x, richtung.y, richtung.z).multiplyScalar(KUPPEL).project(camera);
  return [(p.x + 1) / 2 * buehne.clientWidth, (1 - p.y) / 2 * buehne.clientHeight];
};
const zeigerOrt = (e) => { const r = renderer.domElement.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const anSonne = (e) => {
  const s = computeSunPosition(z.ort.lat, letzterTag, z.stunde);
  if (s.elevationDeg < 0) return false;
  const [x, y] = imBild(s.dir);
  const [mx, my] = zeigerOrt(e);
  return Math.hypot(mx - x, my - y) < (e.pointerType === 'mouse' ? 26 : 36);
};
buehne.addEventListener('pointerdown', (e) => {
  if (e.target !== renderer.domElement || !e.isPrimary || !anSonne(e)) return;
  controls.enabled = false;
  fahrt = null;
  zug = e.pointerId;
  spiele(false);
  renderer.domElement.setPointerCapture(e.pointerId);
  renderer.domElement.style.cursor = 'grabbing';
}, true);
buehne.addEventListener('pointermove', (e) => {
  if (zug === null) {
    if (e.pointerType === 'mouse' && !e.buttons && e.target === renderer.domElement) renderer.domElement.style.cursor = anSonne(e) ? 'grab' : '';
    return;
  }
  if (e.pointerId !== zug) return;
  const [mx, my] = zeigerOrt(e);
  let beste = Infinity;
  let stunde = z.stunde;
  // Nur die Nachbarschaft absuchen, damit die Sonne dort nicht springt, wo sich der Bogen im Bild überlagert
  for (let d = -2; d <= 2; d += 0.05) {
    const s = computeSunPosition(z.ort.lat, letzterTag, z.stunde + d);
    if (s.elevationDeg < 0.3) continue;
    const [x, y] = imBild(s.dir);
    const a = Math.hypot(mx - x, my - y);
    if (a < beste) { beste = a; stunde = z.stunde + d; }
  }
  z.stunde = mod(stunde, 24);
  gleicheAb();
}, true);
const los = (e) => { if (e.pointerId === zug) { zug = null; controls.enabled = true; renderer.domElement.style.cursor = ''; } };
buehne.addEventListener('pointerup', los, true);
buehne.addEventListener('pointercancel', los, true);
controls.addEventListener('start', () => { fahrt = null; selbstBewegt = true; });

// ---------- Zeitschleife: zeichnet nur, wenn sich etwas ändert ----------
let zuletzt = performance.now();
function bild(jetzt) {
  requestAnimationFrame(bild);
  const dt = Math.min((jetzt - zuletzt) / 1000, 0.05);
  zuletzt = jetzt;
  if (z.spielt) {
    if (z.lauf === 'tag') z.stunde = mod(z.stunde + (z.stunde < 3 || z.stunde > 21 ? 6 : 2.8) * z.tempo * dt, 24);
    else z.tag = mod(z.tag - 1 + 42 * z.tempo * dt, 365) + 1;
    gleicheAb();
  }
  if (fahrt) {
    fahrt.t = Math.min(1, fahrt.t + dt / 0.9);
    const e = 1 - (1 - fahrt.t) ** 3;
    camera.position.lerpVectors(fahrt.vonPos, fahrt.pos, e);
    controls.target.lerpVectors(fahrt.vonZiel, fahrt.ziel, e);
    if (fahrt.t >= 1) fahrt = null;
    schmutzig = true;
  }
  if (!controls.update() && !schmutzig) return;
  schmutzig = false;
  // Von weitem trägt nur die Schule ihren Namen, aus der Nähe jedes Gebäude
  const nah = camera.position.distanceTo(controls.target) < 300;
  hausSchilder.forEach((s, i) => { s.visible = nah || i === 0; });
  // Datumsschilder treten zurück, wenn sie die Sonne verdecken würden
  camera.updateMatrixWorld();
  const [sx, sy] = imBild(sonne.position.clone().divideScalar(KUPPEL));
  bogenVergleich.children.forEach((o) => {
    if (!o.isSprite) return;
    o.userData.px = ansicht === 'oben' ? 18 : 24;
    const [x, y] = imBild(o.position.clone().divideScalar(KUPPEL));
    o.visible = !sonne.visible || Math.abs(x - sx) > (o.userData.px * o.userData.verh) / 2 + 14 || Math.abs(y - o.userData.px / 2 - sy) > o.userData.px / 2 + 12;
  });
  skaliereSchilder(schilder, camera, buehne);
  renderer.render(scene, camera);
}
spiele(false);
gleicheAb();
requestAnimationFrame(bild);
if (location.hostname === '127.0.0.1') window.probe = { z, camera, controls, geheBlick, gleicheAb, spiele, renderer, scene, imBild, computeSunPosition };
