/** Probe B „Ein Baum, ein Jahr“: dasselbe 3D-System, ruhiger Weltraum, größere Erde. */
import { starte, schild, THREE, MODEL, dayOfYearToOrbitAngle } from './kern.js';

// Größere Erde und größerer Mond: Verhältnis Erde zu Mond bleibt wie im bisherigen Modell.
MODEL.EARTH_RADIUS = 2.9;
MODEL.MOON_RADIUS = 0.77;
MODEL.MOON_ORBIT_RADIUS = 6.2;
MODEL.SUN_RADIUS = 3.6;
MODEL.EARTH_ORBIT_RADIUS = 21;

const SCHRIFT = '"Avenir Next", Figtree, system-ui, sans-serif';
const JAHRESZEIT = [[80, '21. März', '#33752a'], [172, '21. Juni', '#9a5400'], [266, '23. September', '#9c3b2a'], [355, '21. Dezember', '#2c64a8']];

function gestalten({ scene, system }) {
  for (const l of scene.children) if (l.isAmbientLight) l.intensity = 1.5;
  const [sterne, , bahn, marken] = system.root.children;
  const [kuppel, fein, hell] = sterne.children;
  kuppel.visible = false;
  fein.material.opacity = 0.45;
  hell.material.opacity = 0.6;

  // Umlaufbahn als Band, dessen Farbe mit den Jahreszeiten wandert
  bahn.visible = false;
  const R = MODEL.EARTH_ORBIT_RADIUS;
  const geo = new THREE.TorusGeometry(R, 0.075, 8, 360).rotateX(Math.PI / 2);
  const farben = [[0, '#7fb2f0'], [0.25, '#8fd47a'], [0.5, '#ffc65c'], [0.75, '#f0885f'], [1, '#7fb2f0']].map(([p, f]) => [p, new THREE.Color(f)]);
  const pos = geo.attributes.position;
  const farbe = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const a = ((Math.atan2(-pos.getZ(i), pos.getX(i)) / (Math.PI * 2)) + 1) % 1;
    const j = Math.min(3, Math.floor(a * 4));
    c.copy(farben[j][1]).lerp(farben[j + 1][1], a * 4 - j).toArray(farbe, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(farbe, 3));
  system.root.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));

  marken.clear();
  const schilder = [];
  for (const [t, n, f] of JAHRESZEIT) {
    const a = dayOfYearToOrbitAngle(t);
    const x = Math.cos(a) * R;
    const z = -Math.sin(a) * R;
    const perle = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
    perle.position.set(x, 0, z);
    const s = schild(n, { schrift: SCHRIFT, tinte: '#ffffff', flaeche: f, rand: '#ffffff' });
    s.position.set(x * 1.03, z < -1 ? 1 : -1, z * 1.03);
    s.center.set(0.5, z < -1 ? 0 : 1);
    if (Math.abs(z) < 1) s.position.y = -4.4;
    s.userData.px = 30;
    marken.add(perle, s);
    schilder.push(s);
  }
  const termine = [...schilder];

  // Achse und Hilfslinien kräftiger, passend zur größeren Erde
  const achse = system.helpers.axis;
  const [schaft, spitze, kappe, nAlt, sAlt] = achse.children;
  schaft.scale.set(2.2, 1, 2.2);
  spitze.scale.setScalar(2);
  kappe.scale.setScalar(2);
  achse.remove(nAlt, sAlt);
  for (const m of [schaft, spitze, kappe]) { m.material = m.material.clone(); m.material.color.set('#ff7a66'); m.material.toneMapped = false; }
  const nord = schild('Nordpol', { schrift: SCHRIFT, tinte: '#10203a', rand: '#ff7a66' });
  nord.position.y = MODEL.EARTH_RADIUS * 1.58 + 0.9;
  nord.userData.px = 24;
  achse.add(nord);

  const pin = system.helpers.delmenhorst;
  pin.remove(pin.userData.labelSprite);
  pin.userData.labelSprite = null;
  pin.children.forEach((m) => m.scale.multiplyScalar(1.5));
  const ort = schild('Delmenhorst', { schrift: SCHRIFT, tinte: '#10203a', rand: '#e23b2e' });
  ort.position.y = 1.35;
  ort.userData.px = 26;
  pin.add(ort);
  schilder.push(nord, ort);
  return { schilder, proBild({ nah, tag }) {
      ort.visible = nah;
      // Steht die Erde vor einem Datumsschild, tritt es zurück. Das Datum steht dann im Jahresstreifen.
      termine.forEach((s, i) => {
        const d = Math.abs(tag - JAHRESZEIT[i][0]);
        s.visible = Math.min(d, 365 - d) > 17;
      });
    } };
}

starte({
  gestalten,
  grund: 0x0b1730,
  belichtung: 1.2,
  nahAbstand: 10.6,
  blick: { fov: 34, hoeheGrad: 22, halbeBreite: 27.5, halbeHoehe: 14.5, ziel: [0, -1.2, 0] },
});
