/** Bausteine der Variante A: Messing, Studiolicht, Schrift und Jahreszeitenfarben. */
import { THREE } from './kern.js';

export const SCHRIFT = 'Futura, "Avenir Next", "Century Gothic", sans-serif';
export const TAGE_MONAT = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// Farbe des Monatsfelds und Schriftfarbe darauf: Winter blau, Frühling grün, Sommer gelb, Herbst rostrot
const HELL = '#ffffff';
const DUNKEL = '#14233b';
export const MONATSFARBEN = [
  ['#2f5f9f', HELL], ['#6fa3d6', DUNKEL],
  ['#a9d08a', DUNKEL], ['#7fbd68', DUNKEL], ['#5ca852', DUNKEL],
  ['#f6d365', DUNKEL], ['#f3bd42', DUNKEL], ['#eda63a', DUNKEL],
  ['#dd8442', DUNKEL], ['#b9552a', HELL], ['#8e4230', HELL],
  ['#3f74b5', HELL],
];

/** Studio mit Lichtflächen, nur für die Spiegelungen in Messing und Emaille.
 *  Bewusst keine zusätzliche Lichtquelle: Erde und Mond bekommen Licht allein von der Sonne. */
export function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0xaeb9c4);
  const feld = (x, y, zz, b, h, kraft) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(kraft, kraft, kraft * 0.97), side: THREE.DoubleSide }));
    m.position.set(x, y, zz);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  feld(-9, 9, 5, 10, 7, 5);
  feld(8, 7, -8, 12, 3, 3.2);
  feld(0, 3, 12, 16, 1.4, 2.4);
  feld(12, 1, 3, 3, 9, 0.12);
  feld(-12, -1, -5, 4, 9, 0.1);
  feld(0, -8, 0, 24, 24, 0.35);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(s, 0.035).texture;
  pm.dispose();
  return env;
}

export function buersten() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#8c8c8c';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    const g = 110 + Math.random() * 90;
    x.strokeStyle = `rgba(${g},${g},${g},.35)`;
    const y = Math.random() * 256;
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(256, y + Math.random() * 2 - 1);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export const metallAus = (env) => (color, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, envMap: env, envMapIntensity: 1.1, ...extra });
export const drehteil = (profil, material) => new THREE.Mesh(new THREE.LatheGeometry(profil.map(([x, y]) => new THREE.Vector2(x, y)), 72), material);
