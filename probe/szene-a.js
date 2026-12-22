/** Probe A „Das Messinginstrument“: das 3D-System sitzt auf einem mechanischen Tellurium. */
import { starte, schild, THREE, MODEL, dayOfYearToOrbitAngle } from './kern.js';
import { SCHRIFT, TAGE_MONAT, MONATSFARBEN, studio, buersten, metallAus, drehteil } from './material-a.js';

// Erde und Mond gemeinsam vergrößert, ihr Größenverhältnis bleibt wie im bisherigen Modell.
MODEL.EARTH_RADIUS = 2.5;
MODEL.MOON_RADIUS = 0.67;
MODEL.MOON_ORBIT_RADIUS = 5.2;
const R = MODEL.EARTH_ORBIT_RADIUS;
const Y_PLATTE = -8.4;
const Y_ARM = -6.9;


const R_SKALA = 24.5;
const NAMEN = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** Tag im Jahr -> Strahl vom Mittelpunkt (gleiche Rechnung wie die Erdbahn) */
const richtung = (tag) => { const a = dayOfYearToOrbitAngle(tag); return [Math.cos(a), -Math.sin(a)]; };

/** Monatsscheibe: zwölf farbige Felder von der Säule bis zum Rand, außen die Tagesskala. */
function monatsscheibe(aussen) {
  const N = 3072;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  const f = N / 2 / aussen;
  x.translate(N / 2, N / 2);
  x.fillStyle = '#f4efe1';
  x.beginPath();
  x.arc(0, 0, aussen * f, 0, Math.PI * 2);
  x.fill();
  const grenzen = [1];
  for (const l of TAGE_MONAT) grenzen.push(grenzen.at(-1) + l);
  MONATSFARBEN.forEach(([farbe], i) => {
    x.fillStyle = farbe;
    x.beginPath();
    x.moveTo(0, 0);
    x.arc(0, 0, R_SKALA * f, -dayOfYearToOrbitAngle(grenzen[i]), -dayOfYearToOrbitAngle(i === 11 ? 1 : grenzen[i + 1]), true);
    x.closePath();
    x.fill();
  });
  const strich = (t, von, bis, breite, farbe) => {
    const [dx, dz] = richtung(t);
    x.strokeStyle = farbe;
    x.lineWidth = breite;
    x.beginPath();
    x.moveTo(dx * von * f, dz * von * f);
    x.lineTo(dx * bis * f, dz * bis * f);
    x.stroke();
  };
  for (let t = 1; t <= 365; t++) strich(t, R_SKALA, R_SKALA + (t % 5 === 0 ? 0.95 : 0.5), 2.4, '#14233b');
  for (const t of grenzen.slice(0, 12)) {
    strich(t, 0, R_SKALA, 7, '#f4efe1');
    strich(t, R_SKALA, aussen, 6, '#14233b');
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function schriftflaeche(text, farbe) {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = farbe;
  x.font = `600 92px ${SCHRIFT}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 320, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10.75, 2.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.renderOrder = 3;
  return m;
}

function stab(von, nach, r, material, r2 = r) {
  const a = new THREE.Vector3(...von);
  const b = new THREE.Vector3(...nach);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), 20), material);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}


function gestalten({ scene, system, renderer }) {
  // Nachtseite auf hellem Grund etwas aufhellen, damit die Kontinente lesbar bleiben
  for (const l of scene.children) if (l.isAmbientLight) l.intensity = 2.2;
  const env = studio(renderer);
  const rau = buersten();
  const metall = metallAus(env);
  const messing = metall(0xc9994a, 0.42, { roughnessMap: rau });
  const poliert = metall(0xd9ae5f, 0.2);
  const dunkel = metall(0x9a7132, 0.38);
  const stahl = metall(0x2c4a7c, 0.25);
  const emaille = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.32, metalness: 0, envMap: env, envMapIntensity: 0.5, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });

  const [sterne, sonneGruppe, bahn, marken] = system.root.children;
  sterne.visible = false;
  bahn.visible = false;
  marken.clear();

  // Sonne: warmer Schein, der auch auf hellem Grund wirkt
  for (const s of sonneGruppe.children.filter((o) => o.isSprite)) {
    s.material.blending = THREE.NormalBlending;
    s.material.opacity = 0.42;
    s.material.toneMapped = false;
  }

  const g = new THREE.Group();
  system.root.add(g);

  // ---------- Platte ----------
  g.add(drehteil([[0, Y_PLATTE - 1.9], [26.6, Y_PLATTE - 1.9], [27.6, Y_PLATTE - 1.5], [27.6, Y_PLATTE - 0.7], [27.1, Y_PLATTE - 0.45], [27.1, Y_PLATTE + 0.1], [26.7, Y_PLATTE + 0.25], [26.1, Y_PLATTE + 0.25], [26, Y_PLATTE]], messing));
  const scheibe = new THREE.Mesh(new THREE.CircleGeometry(26, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: monatsscheibe(26), toneMapped: false }));
  scheibe.position.y = Y_PLATTE;
  g.add(scheibe);
  // Durchsichtige Glanzschicht: gibt den Farben den Schimmer von Emaille, ohne sie zu verfälschen
  const glanz = new THREE.Mesh(new THREE.CircleGeometry(R_SKALA, 96).rotateX(-Math.PI / 2), emaille);
  glanz.position.y = Y_PLATTE + 0.03;
  g.add(glanz);
  const reif = (r, d, m = poliert) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, d, 10, 160).rotateX(Math.PI / 2), m); t.position.y = Y_PLATTE + 0.05; g.add(t); };
  reif(R_SKALA, 0.12);
  // Achsenkreuz der vier Jahreszeiten, in die Emaille eingelegt: Beginn von Frühling, Sommer, Herbst und Winter
  for (const [a, b] of [[80, 266], [172, 355]]) {
    const [x1, z1] = richtung(a);
    const [x2, z2] = richtung(b);
    g.add(stab([x1 * R_SKALA, Y_PLATTE + 0.03, z1 * R_SKALA], [x2 * R_SKALA, Y_PLATTE + 0.03, z2 * R_SKALA], 0.09, poliert));
  }
  // Weicher Kontaktschatten
  const sc = document.createElement('canvas');
  sc.width = sc.height = 256;
  const sx = sc.getContext('2d');
  const verlauf = sx.createRadialGradient(128, 128, 70, 128, 128, 128);
  verlauf.addColorStop(0, 'rgba(32,48,70,.5)');
  verlauf.addColorStop(0.45, 'rgba(32,48,70,.2)');
  verlauf.addColorStop(1, 'rgba(32,48,70,0)');
  sx.fillStyle = verlauf;
  sx.fillRect(0, 0, 256, 256);
  const schatten = new THREE.Mesh(new THREE.PlaneGeometry(82, 82).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false }));
  schatten.position.set(2, Y_PLATTE - 2, 2);
  schatten.renderOrder = -5;
  g.add(schatten);

  // Monatsnamen: liegen auf dem Ring und drehen sich zum Betrachter
  const monate = [];
  let start = 1;
  NAMEN.forEach((n, i) => {
    const [x, zz] = richtung(start + TAGE_MONAT[i] / 2);
    start += TAGE_MONAT[i];
    const m = schriftflaeche(n, MONATSFARBEN[i][1]);
    m.position.set(x * 22.2, Y_PLATTE + 0.07, zz * 22.2);
    m.userData = { x, z: zz, w: Math.atan2(x, zz) };
    g.add(m);
    monate.push(m);
  });

  // ---------- Säule und Arm ----------
  g.add(drehteil([[0, Y_PLATTE], [3.2, Y_PLATTE], [3.2, Y_PLATTE + 0.35], [2.5, Y_PLATTE + 0.6], [0.8, Y_PLATTE + 0.8], [0.8, Y_ARM + 0.7], [0.42, Y_ARM + 1.1], [0.42, -5.2], [0.42, -3.9], [0.95, -3.6], [1.25, -3.15], [1.2, -2.85]], poliert));
  const arm = new THREE.Group();
  arm.position.y = Y_ARM;
  g.add(arm);
  // Schlichter, runder Arm. Er verjüngt sich zur Erde hin und endet in einer Kugel.
  const balken = stab([0, 0, 0], [R, 0, 0], 0.46, poliert, 0.32);
  const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.72, 32, 24), poliert);
  kopf.position.x = R;
  arm.add(balken, kopf);
  const griffe = [balken, kopf];

  // Schlanker Zeiger bis zur Tagesskala
  const spitzeA = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.5, 20).rotateZ(-Math.PI / 2), stahl);
  spitzeA.position.set(R_SKALA - 0.4, Y_PLATTE - Y_ARM + 0.3, 0);
  arm.add(spitzeA, stab([R, 0, 0], [R_SKALA - 1, Y_PLATTE - Y_ARM + 0.3, 0], 0.11, stahl));

  // ---------- Halterung der Erde: steht fest zum Raum ----------
  const halter = new THREE.Group();
  system.earthOrbitAnchor.add(halter);
  const k = Math.sin(THREE.MathUtils.degToRad(23.5));
  const c = Math.cos(THREE.MathUtils.degToRad(23.5));
  const fuss = MODEL.EARTH_RADIUS * 1.5;
  halter.add(stab([0, Y_ARM, 0], [0, -4.6, 0], 0.24, poliert));
  const gelenk = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), poliert);
  gelenk.position.y = -4.6;
  halter.add(gelenk, stab([0, -4.6, 0], [-k * fuss, -c * fuss, 0], 0.13, poliert));

  // Erdachse aus Messing statt leuchtender Linie
  const achse = system.helpers.axis;
  const [schaft, spitze, kappe, nAlt, sAlt] = achse.children;
  schaft.material = poliert;
  schaft.scale.set(2.1, 1, 2.1);
  spitze.material = kappe.material = new THREE.MeshBasicMaterial({ color: 0xb3261e, toneMapped: false });
  achse.remove(nAlt, sAlt);
  const farben = { schrift: SCHRIFT };
  const nord = schild('Nordpol', farben);
  nord.position.y = MODEL.EARTH_RADIUS * 1.58 + 0.6;
  nord.userData.px = 24;
  achse.add(nord);

  // Mond am Draht
  const mondArm = system.earthOrbitAnchor.children.find((o) => o.type === 'Group' && Math.abs(o.rotation.x) > 0.01);
  const [mondbahn, mondDrehung] = mondArm.children;
  mondbahn.visible = false;
  const M = MODEL.MOON_ORBIT_RADIUS;
  const kurve = new THREE.CatmullRomCurve3([[0.2, -4.35, 0], [2, -4.35, 0], [4.2, -3.9, 0], [M - 0.1, -2.2, 0], [M, -MODEL.MOON_RADIUS * 0.9, 0]].map((v) => new THREE.Vector3(...v)));
  mondDrehung.add(new THREE.Mesh(new THREE.TubeGeometry(kurve, 40, 0.07, 10), poliert));
  const nabe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 24), dunkel);
  nabe.position.y = -4.35;
  mondDrehung.add(nabe);

  // Hilfslinien in den Farben des Instruments
  const faerbe = (o, farbe) => o.traverse((m) => { if (m.isMesh) { m.material = new THREE.MeshBasicMaterial({ color: farbe, toneMapped: false }); } });
  faerbe(system.helpers.sunRays, 0xd08a12);
  faerbe(system.helpers.equator, 0xffffff);
  faerbe(system.helpers.tropics, 0xffcf5c);

  // Schilder
  const pin = system.helpers.delmenhorst;
  pin.remove(pin.userData.labelSprite);
  pin.userData.labelSprite = null;
  const ort = schild('Delmenhorst', { ...farben, rand: '#b3261e' });
  ort.position.y = 0.95;
  ort.userData.px = 26;
  pin.add(ort);
  const schilder = [nord, ort];
  const termine = [];
  for (const [t, n] of [[80, '21. März'], [172, '21. Juni'], [266, '23. September'], [355, '21. Dezember']]) {
    const [x, zz] = richtung(t);
    const s = schild(n, farben);
    const pfahl = stab([x * 26.6, Y_PLATTE + 0.2, zz * 26.6], [x * 27.6, Y_PLATTE + 2.3, zz * 27.6], 0.09, stahl);
    termine.push({ s, x, zz, pfahl });
    s.userData.px = 30;
    marken.add(s, pfahl);
    schilder.push(s);
  }

  return {
    schilder, griffe,
    proBild({ winkel, camera, ziel, nah }) {
      ort.visible = nah;
      arm.rotation.y = winkel;
      const bx = camera.position.x - ziel.x;
      const bz = camera.position.z - ziel.z;
      // Vorn hängt das Datum unter dem Rand, hinten steht es darüber. So bleibt der Ring frei.
      const weite = Math.hypot(bx, bz) || 1;
      for (const { s, x, zz, pfahl } of termine) {
        const vorn = (x * bx + zz * bz) / weite > 0.62;
        s.position.set(x * 27.6, Y_PLATTE + (vorn ? -1.3 : 2.2), zz * 27.6);
        s.center.y = vorn ? 1 : 0;
        pfahl.visible = !vorn;
        s.visible = !nah;
      }
      for (const m of monate) m.rotation.y = m.userData.w + (m.userData.x * bx + m.userData.z * bz < 0 ? Math.PI : 0);
    },
  };
}

starte({
  gestalten,
  schulhof: './probe/a-schulhof.html',
  belichtung: 1.2,
  nahAbstand: 11,
  maxPolar: Math.PI * 0.47,
  blick: { fov: 30, hoeheGrad: 25, seiteGrad: 12, halbeBreite: 33, halbeHoehe: 21, ziel: [0, -9.4, 0] },
});
