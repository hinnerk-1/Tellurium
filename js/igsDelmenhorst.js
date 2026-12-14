/**
 * Realitätsnahes 3D-Architekturmodell der IGS Delmenhorst (Pestalozziweg 88, 27749 Delmenhorst).
 *
 * Grundlagen:
 *  - Reale Gebäudegrundrisse, Sportflächen und Wege (OpenStreetMap-Geometrie, lokal eingebettet).
 *  - Metrischer Maßstab: 1 Einheit = 1 Meter.
 *  - Geographisch exakte Nord-Ausrichtung: -Z = Norden, +Z = Süden, +X = Osten, -X = Westen.
 *  - Ursprung (0, 0, 0) liegt frei auf dem zentralen Schulhof (Zentralplatz/Schulweg)
 *    zwischen Hauptgebäude, Mitteltrakt, Mensa und Südtrakt.
 *  - 0 externe Requests zur Laufzeit (alle Fassaden-, Dach- und Platztexturen prozedural via Canvas).
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { createLabelSprite } from './fallbacks.js';
import { computeSunPosition } from './solarAstronomy.js';

export const IGS_LOCATION = {
  name: 'IGS Delmenhorst',
  address: 'Pestalozziweg 88, 27749 Delmenhorst',
  lat: 53.050478,
  lon: 8.649639,
  horizonRadius: 235,
  // Freier, ganzjährig unverschatteter Messpunkt auf dem südlichen Schulhof (Meter)
  gnomonPos: { x: -12, z: 26 },
  gnomonHeight: 6.0,
};

// Versatz (Z - 25 m), sodass (0, 0) direkt auf dem offenen zentralen Schulhof liegt
const Z_SHIFT = -25.0;
const shiftPoly = (pts) => pts.map(([x, z]) => [x, +(z + Z_SHIFT).toFixed(2)]);

// --- Reale OSM-Grundrisse der IGS Delmenhorst (Meter, -Z = Nord, +X = Ost) ---
const BUILDING_POLYGONS = {
  hauptgebaeude: shiftPoly([
    [-49.54, -5.63], [-21.59, 14.43], [-25.8, 20.28], [-16.3, 27.1],
    [-0.25, 4.74], [-30.04, -16.64], [-0.25, -58.16], [-23.06, -74.53],
    [-44.07, -45.25], [-51.38, -50.49], [-87.36, -0.36], [-85.71, 0.82],
    [-96.52, 15.89], [-71.29, 33.99], [-59.45, 17.48], [-63.86, 14.32],
  ]),
  mitteltrakt: shiftPoly([
    [12.94, -34.04], [8.28, -24.75], [2.48, -27.65], [-4.3, -14.14],
    [2.88, -10.52], [-3.35, 1.91], [5.75, 6.48], [11.99, -5.96], [23.44, -28.78],
  ]),
  mensa: shiftPoly([
    [35.65, -23.34], [62.87, -10.66], [51.14, 14.52], [23.92, 1.84],
  ]),
  suedtrakt: shiftPoly([
    [28.99, 22.4], [35.92, 41.74], [16.14, 48.82], [9.21, 29.48],
  ]),
  turnhalleGross: shiftPoly([
    [96.52, 33.54], [77.97, 74.53], [43.43, 58.9], [61.98, 17.91],
  ]),
  turnhalleKlein: shiftPoly([
    [46.31, -58.25], [39.83, -43.86], [41.6, -43.06], [51.42, -38.64],
    [50.1, -35.71], [74.97, -24.52], [81.01, -37.94], [78.4, -39.11], [80.16, -43.01],
  ]),
};

const GROUND_POLYGONS = {
  westCampus: shiftPoly([
    [-33.36, -83.76], [13.3, -57.75], [18.56, -54.83], [38.85, -83.71],
    [47.87, -79.15], [17.36, -12.31], [4.08, 13.54], [-11.41, 55.94],
    [-28.67, 49.4], [-36.19, 70.39], [-69.78, 59.8], [-67.35, 54.46],
    [-83, 45.71], [-153.02, 3.83], [-130.04, -25.67], [-92.08, -0.32],
  ]),
  ostCampus: shiftPoly([
    [45.99, -62.37], [15.67, 2.37], [9.25, 15.71], [-5.61, 58.75],
    [-12.87, 78.15], [30.88, 91.62], [-10.51, 208.88], [38.4, 223.72],
    [96.85, 257.08], [111.45, 265.02], [118.49, 245.53], [135.33, 233.53],
    [146.17, 240.45], [162.32, 191.76], [154.59, 187.73], [161.17, 172.61],
    [167.97, 176.77], [172.35, 165.81], [77.34, 114.84], [102.95, 36.62],
    [107.5, 22.54], [126.17, -35.61], [94.53, -53.63], [86.64, -44.45],
  ]),
  multiPitch: shiftPoly([
    [46.99, 86.28], [73.78, 95.64], [59.08, 137.77], [32.29, 128.42],
  ]),
  track: shiftPoly([
    [29.73, 133.47], [116.55, 164.38], [114.92, 168.95], [28.11, 138.03],
  ]),
  soccerPitch: shiftPoly([
    [33.16, 151.03], [120.03, 179.01], [103.87, 229.99], [15.93, 201.63],
  ]),
  athletics: shiftPoly([
    [117.86, 150.96], [116.56, 154.63], [93.08, 146.34], [91.76, 150.07],
    [68.37, 141.82], [72.33, 130.6], [95.69, 138.84], [94.34, 142.67],
  ]),
  parking: shiftPoly([
    [40.34, -38.62], [81.44, -20.38], [66.9, 11.38], [60.44, 8.5],
    [55.94, 6.55], [64.21, -11.68], [33.97, -25.95],
  ]),
};

const ROAD_PATHS = {
  // Pestalozziweg (innerhalb des Horizont-Radius gekürzt)
  pestalozziweg: shiftPoly([
    [-70.51, 226.01], [-58.87, 193.12], [-18.08, 77.81], [-22.08, 64.94],
  ]),
  // Zentraler Schulweg & Hofverbindungen
  footways: [
    shiftPoly([[29.92, -33.84], [19.87, -11.96], [7.31, 12.82], [-8.21, 55.23], [-18.08, 77.81]]),
    shiftPoly([[-8.21, 55.23], [10.55, 60.91], [32.25, 54.35], [37.1, 52.67], [50.59, 27.13], [60.44, 8.5]]),
    shiftPoly([[50.59, 27.13], [28.13, 17.13], [7.31, 12.82]]),
    shiftPoly([[-8.21, 55.23], [-17.84, 52], [-33.26, 25.45], [-43.71, 17.97], [-53.74, 16.27], [-70.15, 40.75], [-145.0, -7.5]]),
  ],
};

// --- Geometrie- & Zufalls-Hilfsfunktionen ---

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const hit = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function polyCentroid(pts) {
  let sx = 0;
  let sz = 0;
  for (const [x, z] of pts) {
    sx += x;
    sz += z;
  }
  return [sx / pts.length, sz / pts.length];
}

/** Wandelt ein (x, z)-Polygon in ein THREE.Shape (y = -z) um, passend zu rotateX(-Math.PI/2) */
function createShapeFromXZ(pts) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

/**
 * Erzeugt ein extrudiertes Gebäude mit sauberen metrischen Fassaden-UVs (keine Verzerrungen!)
 * sowie einer umlaufenden 3D-Dachattika.
 */
function createArchitecturalBuilding(pts, config) {
  const {
    height = 7.8,
    wallMat,
    roofMat,
    parapetMat,
    parapetHeight = 0.45,
    uvScaleX = 1 / 4.2,
    uvScaleY = 1 / height,
  } = config;

  const group = new THREE.Group();

  // 1. Hauptkörper (Dach & Boden über ExtrudeGeometry, Wände sauber als eigene metrische Quad-Streifen)
  const shape = createShapeFromXZ(pts);

  // Dachfläche (exakt auf y = height)
  const roofGeom = new THREE.ShapeGeometry(shape);
  roofGeom.rotateX(-Math.PI / 2);
  // Metrische Dach-UVs
  const rPos = roofGeom.attributes.position;
  const rUv = roofGeom.attributes.uv;
  for (let i = 0; i < rPos.count; i++) {
    rUv.setXY(i, rPos.getX(i) * 0.08, rPos.getZ(i) * 0.08);
  }
  const roofMesh = new THREE.Mesh(roofGeom, roofMat);
  roofMesh.position.y = height;
  roofMesh.receiveShadow = true;
  roofMesh.castShadow = true;
  group.add(roofMesh);

  // Orientierung (CCW in XZ prüfen, damit Wand-Normalen immer nach außen zeigen!)
  let signedArea = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % pts.length];
    signedArea += x0 * z1 - x1 * z0;
  }
  // In (x, z) mit +X rechts, +Z unten: signedArea > 0 => Uhrzeigersinn auf Karte (nach rechts innen)
  // Für nach außen zeigende Normalen im 3D-Raum (Y oben) müssen Wand-Kanten von rechts nach links (von außen betrachtet) laufen
  const ordered = signedArea > 0 ? [...pts].reverse() : pts;

  // Seitenwände mit exakten metrischen UVs entlang jeder Kante
  const wallPositions = [];
  const wallNormals = [];
  const wallUvs = [];

  for (let i = 0; i < ordered.length; i++) {
    const [x0, z0] = ordered[i];
    const [x1, z1] = ordered[(i + 1) % ordered.length];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const edgeLen = Math.hypot(dx, dz);
    if (edgeLen < 0.05) continue;

    // Außen-Normale in XZ für gegen den Uhrzeigersinn orientiertes Polygon (Y oben)
    const nx = -dz / edgeLen;
    const nz = dx / edgeLen;

    const uMax = edgeLen * uvScaleX;
    const vMax = height * uvScaleY;

    // 2 Dreiecke pro Fassaden-Segment
    wallPositions.push(
      x0, 0, z0,
      x1, 0, z1,
      x1, height, z1,

      x0, 0, z0,
      x1, height, z1,
      x0, height, z0
    );
    for (let k = 0; k < 6; k++) wallNormals.push(nx, 0, nz);
    wallUvs.push(
      0, 0,
      uMax, 0,
      uMax, vMax,

      0, 0,
      uMax, vMax,
      0, vMax
    );
  }

  const wallGeom = new THREE.BufferGeometry();
  wallGeom.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
  wallGeom.setAttribute('normal', new THREE.Float32BufferAttribute(wallNormals, 3));
  wallGeom.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));

  const wallMesh = new THREE.Mesh(wallGeom, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // 2. Umlaufende 3D-Dachattika (schlanker Randstreifen für scharfe Architektur-Silhouette)
  if (parapetHeight > 0 && parapetMat) {
    const parapetGroup = new THREE.Group();
    const thickness = 0.42;
    for (let i = 0; i < ordered.length; i++) {
      const [x0, z0] = ordered[i];
      const [x1, z1] = ordered[(i + 1) % ordered.length];
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(len + thickness * 0.6, parapetHeight, thickness),
        parapetMat
      );
      const nx = -dz / len;
      const nz = dx / len;
      box.position.set(
        (x0 + x1) * 0.5 - nx * (thickness * 0.45),
        height + parapetHeight * 0.5,
        (z0 + z1) * 0.5 - nz * (thickness * 0.45)
      );
      box.rotation.y = -Math.atan2(dz, dx);
      box.castShadow = true;
      box.receiveShadow = true;
      parapetGroup.add(box);
    }
    group.add(parapetGroup);
  }

  return group;
}

/** Erzeugt ein flaches Boden-Polygon (ohne Z-Fighting dank depthWrite:false + renderOrder) */
function createGroundPolygon(pts, material, y = 0.04, uvScale = 0.05, renderOrder = 1) {
  const shape = createShapeFromXZ(pts);
  const geom = new THREE.ShapeGeometry(shape);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * uvScale, pos.getZ(i) * uvScale);
  }
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.renderOrder = renderOrder;
  return mesh;
}

/** Erzeugt einen Weg oder eine Straße als flaches Band entlang von (x, z)-Punkten */
function createRoadRibbon(pts, width, material, y = 0.04, renderOrder = 4) {
  const group = new THREE.Group();
  const half = width * 0.5;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;

    const seg = new THREE.Mesh(new THREE.PlaneGeometry(len + half * 0.7, width), material);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -Math.atan2(dz, dx);
    seg.position.set((x0 + x1) * 0.5, y, (z0 + z1) * 0.5);
    seg.receiveShadow = true;
    seg.renderOrder = renderOrder;
    group.add(seg);
  }
  return group;
}

// --- Prozedurale Architektur-Texturen (Canvas, 0 externe Requests) ---

/** 2-geschossige norddeutsche Klinker-Schulfassade mit Klassenraum-Fensterbändern */
function createSchoolFacadeTexture(variant = 'brick') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  if (variant === 'brick') {
    // Warmer norddeutscher Klinker
    ctx.fillStyle = '#9e533e';
    ctx.fillRect(0, 0, w, h);

    // Feine Klinker-Struktur
    for (let y = 0; y < h; y += 8) {
      const offset = (y / 8) % 2 === 0 ? 0 : 12;
      ctx.fillStyle = 'rgba(72, 32, 20, 0.22)';
      ctx.fillRect(0, y, w, 1);
      for (let x = offset; x < w; x += 24) {
        const shade = ((x * 7 + y * 13) % 24) - 12;
        ctx.fillStyle = shade > 0 ? 'rgba(215, 130, 95, 0.14)' : 'rgba(62, 26, 16, 0.16)';
        ctx.fillRect(x, y + 1, 22, 6);
      }
    }

    // Betonsockel unten
    ctx.fillStyle = '#6f747b';
    ctx.fillRect(0, h - 34, w, 34);

    // Geschossdeckenbänder (heller Sichtbeton)
    ctx.fillStyle = '#d6d3cb';
    ctx.fillRect(0, 12, w, 26);
    ctx.fillRect(0, h * 0.5 - 12, w, 26);

    // Zwei Klassenraum-Fensterbänder (EG & OG)
    const drawWindowRow = (topY, winH) => {
      // Fensterbank
      ctx.fillStyle = '#bfc4ca';
      ctx.fillRect(10, topY + winH, w - 20, 7);
      // Rahmen
      ctx.fillStyle = '#2c3542';
      ctx.fillRect(12, topY, w - 24, winH);
      // 3 Fensterflügel mit sanftem Himmelsverlauf
      const cols = 3;
      const gap = 6;
      const paneW = (w - 24 - gap * (cols + 1)) / cols;
      for (let c = 0; c < cols; c++) {
        const px = 12 + gap + c * (paneW + gap);
        const grad = ctx.createLinearGradient(px, topY, px, topY + winH);
        grad.addColorStop(0, '#4d7399');
        grad.addColorStop(0.52, '#2d4662');
        grad.addColorStop(1, '#1d2d3f');
        ctx.fillStyle = grad;
        ctx.fillRect(px, topY + 6, paneW, winH - 12);
        // Oberlicht-Sprosse
        ctx.fillStyle = '#364152';
        ctx.fillRect(px, topY + winH * 0.34, paneW, 4);
      }
    };

    drawWindowRow(56, 138);
    drawWindowRow(290, 138);
  } else if (variant === 'mensa') {
    // Moderne Mensa-Fassade mit großzügiger Verglasung
    ctx.fillStyle = '#d8cfc0';
    ctx.fillRect(0, 0, w, h);

    // Dachabschluss & Sockel
    ctx.fillStyle = '#3b424d';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#757a82';
    ctx.fillRect(0, h - 28, w, 28);

    // Große Panoramaverglasung (EG) + Oberband
    ctx.fillStyle = '#253140';
    ctx.fillRect(10, 56, w - 20, h - 104);
    const cols = 2;
    const paneW = (w - 44) / cols;
    for (let c = 0; c < cols; c++) {
      const px = 18 + c * (paneW + 8);
      const grad = ctx.createLinearGradient(px, 64, px, h - 56);
      grad.addColorStop(0, '#6a97be');
      grad.addColorStop(0.55, '#3b5d7a');
      grad.addColorStop(1, '#26394d');
      ctx.fillStyle = grad;
      ctx.fillRect(px, 64, paneW, h - 122);
      // Quersprosse
      ctx.fillStyle = '#324154';
      ctx.fillRect(px, h * 0.44, paneW, 5);
    }
  } else {
    // Sporthallen-Fassade (Pestalozzi-Turnhallen: helle Paneele + hohes Oberlichtband)
    ctx.fillStyle = '#cfd4da';
    ctx.fillRect(0, 0, w, h);

    // Vertikale Fassadenfugen / Pilaster
    ctx.fillStyle = '#b4bcc5';
    for (let x = 0; x < w; x += 64) {
      ctx.fillRect(x, 0, 5, h);
    }

    // Dunkler Klinkersockel
    ctx.fillStyle = '#7d4d3e';
    ctx.fillRect(0, h - 135, w, 135);
    ctx.fillStyle = '#5c636b';
    ctx.fillRect(0, h - 22, w, 22);

    // Hohes Hallen-Oberlichtband
    ctx.fillStyle = '#2f3844';
    ctx.fillRect(0, 48, w, 118);
    for (let c = 0; c < 4; c++) {
      const px = 8 + c * 62;
      const grad = ctx.createLinearGradient(px, 56, px, 158);
      grad.addColorStop(0, '#78a2c8');
      grad.addColorStop(1, '#3d5e7d');
      ctx.fillStyle = grad;
      ctx.fillRect(px, 56, 52, 102);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Dezente Kies-/Bitumen-Flachdachtextur */
function createRoofTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rng = createRng(8842);

  ctx.fillStyle = '#5a6069';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const v = 76 + Math.floor(rng() * 42);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  // Dezente Dachbahnen
  ctx.strokeStyle = 'rgba(40, 45, 52, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Schulhof-Pflaster-Textur */
function createPavingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rng = createRng(27749);

  ctx.fillStyle = '#aeb3b8';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const d = Math.floor((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${172 + d},${175 + d},${179 + d})`;
      ctx.fillRect(x + 1, y + 1, 14, 14);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Passende Roughness-Map zu Schulfassaden: Glasfenster glänzend (dunkel), Klinker/Putz matt (hell) */
function createFacadeRoughnessTexture(variant = 'brick') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#e5e5e5'; // Standard: matt
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#242424'; // Glas: glänzend
  if (variant === 'brick') {
    ctx.fillRect(6, 28, w - 12, 69);
    ctx.fillRect(6, 145, w - 12, 69);
  } else if (variant === 'mensa') {
    ctx.fillRect(6, 28, w - 12, h - 52);
  } else {
    ctx.fillRect(0, 24, w, 59);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Natürliche Wiesen- & Rasentextur (ersetzt flaches Einheitsgrün) */
function createGrassTexture(baseHex = '#5d834c', variation = 22) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rng = createRng(9317);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Weiche organische Rasen-Flecken
  for (let i = 0; i < 65; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 12 + rng() * 34;
    const warm = rng() > 0.48;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, warm ? 'rgba(134, 174, 88, 0.22)' : 'rgba(54, 88, 42, 0.24)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Feine Grashalm-Körnung
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng() - 0.5) * variation;
    d[i] = Math.max(0, Math.min(255, d[i] + n * 0.9));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.7));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = 4;
  return tex;
}

/** Gestreifter Sportplatz-Rasen (Mähstreifen) */
function createSoccerGrassTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rng = createRng(1904);

  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#427f3b' : '#4e8f45';
    ctx.fillRect(i * 32, 0, 32, 256);
  }
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Körnige Asphalt-Textur für Pestalozziweg & Parkplatz */
function createAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const rng = createRng(6142);

  ctx.fillStyle = '#48505c';
  ctx.fillRect(0, 0, 128, 128);
  const img = ctx.getImageData(0, 0, 128, 128);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng() - 0.5) * 26;
    d[i] = Math.max(30, Math.min(130, d[i] + n));
    d[i + 1] = Math.max(34, Math.min(136, d[i + 1] + n));
    d[i + 2] = Math.max(40, Math.min(148, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Körnige Tartanbahn-Textur mit weißen Laufbahnlinien */
function createTartanTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const rng = createRng(7712);

  ctx.fillStyle = '#a84a3c';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,210,190,0.08)' : 'rgba(60,18,12,0.1)';
    ctx.fillRect(rng() * 128, rng() * 128, 2, 2);
  }
  ctx.fillStyle = 'rgba(248, 250, 252, 0.5)';
  ctx.fillRect(0, 31, 128, 2);
  ctx.fillRect(0, 63, 128, 2);
  ctx.fillRect(0, 95, 128, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Verschmilzt 3 organische Laub-Cluster in eine einzige Baumkronen-Geometrie (1 Draw Call!) */
function createOrganicCrownGeometry() {
  const clusters = [
    { r: 2.35, sx: 1.05, sy: 1.05, sz: 1.05, x: 0, y: 5.2, z: 0 },
    { r: 1.75, sx: 1.1, sy: 0.92, sz: 1.0, x: 1.25, y: 4.5, z: 0.7 },
    { r: 1.65, sx: 1.0, sy: 0.95, sz: 1.1, x: -1.15, y: 4.7, z: -0.65 },
  ];

  const posArrays = [];
  const normArrays = [];
  let totalVerts = 0;

  for (const c of clusters) {
    const g = new THREE.IcosahedronGeometry(c.r, 1);
    g.scale(c.sx, c.sy, c.sz);
    g.translate(c.x, c.y, c.z);
    g.computeVertexNormals();
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    posArrays.push(p);
    normArrays.push(n);
    totalVerts += p.length / 3;
    g.dispose();
  }

  const mergedPos = new Float32Array(totalVerts * 3);
  const mergedNorm = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (let i = 0; i < posArrays.length; i++) {
    mergedPos.set(posArrays[i], offset);
    mergedNorm.set(normArrays[i], offset);
    offset += posArrays[i].length;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  return out;
}

/** Erzeugt Photovoltaik-Solarmodul-Reihen (30° nach Süden geneigt!) für Schuldächer */
function createSolarArray(rows, cols, panelW = 2.4, panelD = 1.4) {
  const group = new THREE.Group();
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x162b4d,
    roughness: 0.22,
    metalness: 0.55,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.5,
    metalness: 0.6,
  });

  const panelGeom = new THREE.BoxGeometry(panelW, 0.08, panelD);
  const frameGeom = new THREE.BoxGeometry(panelW + 0.08, 0.05, panelD + 0.08);
  const tilt = THREE.MathUtils.degToRad(30); // Nach Süden (+Z) geneigt

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const unit = new THREE.Group();
      const frame = new THREE.Mesh(frameGeom, frameMat);
      const cell = new THREE.Mesh(panelGeom, panelMat);
      cell.position.y = 0.02;
      unit.add(frame, cell);
      unit.rotation.x = tilt;
      unit.position.set(
        (c - (cols - 1) * 0.5) * (panelW + 0.25),
        0.52,
        (r - (rows - 1) * 0.5) * (panelD + 1.45)
      );
      cell.castShadow = true;
      group.add(unit);
    }
  }
  return group;
}

/** Erzeugt stilisierte Laubbäume als performante InstancedMeshes (2 Draw Calls für alle Bäume!) */
function createCampusTrees(buildingPolys, exclusionPolys, horizonRadius) {
  const rng = createRng(530507);
  const treeCoords = [];

  // Gezielte Hof- und Randbäume rund um die IGS Delmenhorst
  const candidateZones = [
    // Nördlicher & westlicher Campus-Rand
    [-112, -40], [-120, -25], [-128, -5], [-108, 22], [-96, 36], [-82, 42],
    [-64, 48], [-45, 50], [-28, 46], [-18, -62], [6, -64], [24, -68],
    // Entlang des Schulwegs & rund um Mensa / Turnhallen
    [16, -42], [28, -40], [34, -56], [82, -55], [96, -34], [104, -12],
    [108, 12], [112, 34], [98, 62], [86, 76], [24, 62], [12, 72],
    [-4, 72], [-44, 14], [-38, -28],
  ];

  const isBlocked = (x, z, minClear = 5.5) => {
    if (Math.hypot(x, z) > horizonRadius - 12) return true;
    // Schattenstab-Messfeld (r = 18 m) & Lichtbündel-Messfläche (r = 14 m) baumfrei halten!
    if (Math.hypot(x - IGS_LOCATION.gnomonPos.x, z - IGS_LOCATION.gnomonPos.z) < 18) return true;
    if (Math.hypot(x - (-34), z - 32) < 14) return true;
    for (const poly of [...buildingPolys, ...exclusionPolys]) {
      if (pointInPoly([x, z], poly)) return true;
      for (const [px, pz] of poly) {
        if (Math.hypot(x - px, z - pz) < minClear) return true;
      }
    }
    return false;
  };

  for (const [x, z] of candidateZones) {
    if (!isBlocked(x, z, 4.0)) {
      treeCoords.push([x, z, 0.85 + rng() * 0.45]);
    }
  }

  // Zusätzlicher lockerer Grüngürtel im äußeren Delmenhorster Umfeld
  for (let i = 0; i < 160 && treeCoords.length < 88; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 115 + rng() * (horizonRadius - 128);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (!isBlocked(x, z, 6.5)) {
      treeCoords.push([x, z, 0.8 + rng() * 0.55]);
    }
  }

  const group = new THREE.Group();
  const count = treeCoords.length;

  const trunkGeom = new THREE.CylinderGeometry(0.24, 0.4, 3.3, 8);
  trunkGeom.translate(0, 1.65, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4530, roughness: 0.94 });

  const crownGeom = createOrganicCrownGeometry();
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x528848, roughness: 0.86 });

  const trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, count);
  const crowns = new THREE.InstancedMesh(crownGeom, crownMat, count);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  trunks.renderOrder = 10;
  crowns.castShadow = true;
  crowns.receiveShadow = true;
  crowns.renderOrder = 10;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  treeCoords.forEach(([x, z, scale], idx) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns.setMatrixAt(idx, dummy.matrix);

    // Leichte natürliche Laub-Farbvariation
    color.setHSL(0.28 + (rng() - 0.5) * 0.05, 0.36 + rng() * 0.1, 0.34 + rng() * 0.08);
    crowns.setColorAt(idx, color);
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;

  group.add(trunks, crowns);
  return group;
}

/** Erzeugt den 6-Meter-Schattenstab (Gnomon, rot-weiß skaliert) + Messfeld auf dem offenen Schulhof */
function createGnomonHelper() {
  const group = new THREE.Group();
  const { x: gx, z: gz } = IGS_LOCATION.gnomonPos;
  const poleHeight = IGS_LOCATION.gnomonHeight;
  group.position.set(gx, 0, gz);

  // Helle kreisförmige Messplatte als kontrastreicher Untergrund für den Schatten
  const pad = new THREE.Mesh(
    new THREE.CircleGeometry(13.5, 48),
    new THREE.MeshStandardMaterial({
      color: 0xe6e9ee,
      roughness: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.09;
  pad.receiveShadow = true;
  pad.renderOrder = 5;
  group.add(pad);

  // Stein-Sockel
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.85, 0.32, 20),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 })
  );
  base.position.y = 0.16;
  base.receiveShadow = true;
  base.castShadow = true;
  base.renderOrder = 10;
  group.add(base);

  // 6 m hoher Messstab in 1-Meter-Segmenten (rot/weiß wie ein Fluchtstab, gut sichtbar & schattenstark)
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.1 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 });
  for (let m = 0; m < poleHeight; m++) {
    const t0 = m / poleHeight;
    const t1 = (m + 1) / poleHeight;
    const rBot = 0.28 - 0.1 * t0;
    const rTop = 0.28 - 0.1 * t1;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 1.0, 14),
      m % 2 === 0 ? redMat : whiteMat
    );
    seg.position.y = m + 0.5;
    seg.castShadow = true;
    seg.receiveShadow = true;
    seg.renderOrder = 10;
    group.add(seg);
  }

  // Goldene Spitze
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.3 })
  );
  tip.position.y = poleHeight + 0.14;
  tip.castShadow = true;
  tip.renderOrder = 10;
  group.add(tip);

  // Konzentrische Schatten-Messkreise (3 m, 6 m, 9 m, 12 m)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  for (const r of [3, 6, 9, 12]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r + 0.08, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    ring.renderOrder = 6;
    group.add(ring);
  }

  // Nord-Süd- und Ost-West-Achsenkreuz durch den Gnomon
  const nsLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.14, 26),
    new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  nsLine.rotation.x = -Math.PI / 2;
  nsLine.position.y = 0.1;
  nsLine.renderOrder = 6;
  group.add(nsLine);

  const ewLine = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 0.14),
    new THREE.MeshBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  ewLine.rotation.x = -Math.PI / 2;
  ewLine.position.y = 0.1;
  ewLine.renderOrder = 6;
  group.add(ewLine);

  // Präziser projizierter Schattenstreifen + Schattenspitzen-Marker (exakt synchron zur Sonne!)
  const shadowPivot = new THREE.Group();
  shadowPivot.position.y = 0.11;

  const shadowBandGeom = new THREE.PlaneGeometry(0.56, 1.0);
  // Ursprung am Stabfuß (z = 0), wächst in +Z-Richtung des Pivots
  shadowBandGeom.translate(0, 0.5, 0);
  shadowBandGeom.rotateX(-Math.PI / 2);
  const shadowBand = new THREE.Mesh(
    shadowBandGeom,
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  shadowBand.renderOrder = 7;
  shadowPivot.add(shadowBand);

  const shadowTipMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.58, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    })
  );
  shadowTipMarker.rotation.x = -Math.PI / 2;
  shadowTipMarker.renderOrder = 8;
  shadowPivot.add(shadowTipMarker);

  group.add(shadowPivot);

  // Tages-Schattenspur am Boden (Weg der Schattenspitze von morgens bis abends)
  const trailGroup = new THREE.Group();
  trailGroup.position.y = 0.12;
  group.add(trailGroup);

  const trailLineMat = new THREE.LineBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const trailTubeMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const noonDotMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });

  let lastTrailKey = '';

  function updateShadowTrail(latDeg, dayOfYear) {
    const roundedDay = Math.floor(((dayOfYear - 1) % 365 + 365) % 365) + 1;
    const key = `${latDeg.toFixed(3)}_${roundedDay}`;
    if (key === lastTrailKey) return;
    lastTrailKey = key;

    while (trailGroup.children.length > 0) {
      const c = trailGroup.children[0];
      trailGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
    }

    const pts = [];
    const maxShadowDist = 44;
    for (let m = 0; m <= 1440; m += 10) {
      const h = m / 60;
      const sun = computeSunPosition(latDeg, roundedDay, h);
      if (sun.elevationDeg < 6.5) continue;
      const len = poleHeight / Math.tan(THREE.MathUtils.degToRad(sun.elevationDeg));
      if (len > maxShadowDist) continue;
      const az = THREE.MathUtils.degToRad(sun.azimuthDeg);
      const sx = -Math.sin(az) * len;
      const sz = Math.cos(az) * len;
      pts.push(new THREE.Vector3(sx, 0, sz));
    }

    if (pts.length >= 2) {
      const lineGeom = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(lineGeom, trailLineMat);
      line.renderOrder = 7;
      trailGroup.add(line);

      // Zusätzlich ein dezentes Band (Tube) für gute Erkennbarkeit auf iPads/Retina
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, Math.min(96, pts.length * 2), 0.14, 6, false),
        trailTubeMat
      );
      tube.renderOrder = 7;
      trailGroup.add(tube);
    }

    // 12:00-Mittagsschattenpunkt besonders markieren
    const noonSun = computeSunPosition(latDeg, roundedDay, 12.0);
    if (noonSun.elevationDeg >= 6.5) {
      const noonLen = poleHeight / Math.tan(THREE.MathUtils.degToRad(noonSun.elevationDeg));
      if (noonLen <= maxShadowDist) {
        const az = THREE.MathUtils.degToRad(noonSun.azimuthDeg);
        const dot = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), noonDotMat);
        dot.rotation.x = -Math.PI / 2;
        dot.position.set(-Math.sin(az) * noonLen, 0.01, Math.cos(az) * noonLen);
        dot.renderOrder = 8;
        trailGroup.add(dot);
      }
    }
  }

  function updateShadow(azimuthDeg, elevationDeg) {
    if (elevationDeg <= 0.5) {
      shadowPivot.visible = false;
      return null;
    }
    const elRad = THREE.MathUtils.degToRad(elevationDeg);
    const exactLen = poleHeight / Math.tan(elRad);
    const clampedLen = Math.min(exactLen, 42);

    // Sonne steht in Richtung (sin(az), -cos(az)) -> Schatten fällt genau entgegengesetzt: (-sin(az), +cos(az))
    const azRad = THREE.MathUtils.degToRad(azimuthDeg);
    const sx = -Math.sin(azRad);
    const sz = Math.cos(azRad);

    shadowPivot.visible = true;
    // shadowBand liegt lokal entlang -Z (nach rotateX(-PI/2) geht +Y nach -Z!)
    shadowPivot.rotation.y = Math.atan2(-sx, -sz);
    shadowBand.scale.set(1, 1, clampedLen);
    shadowTipMarker.position.set(0, 0.01, -clampedLen);
    return exactLen;
  }

  return { group, trailGroup, updateShadow, updateShadowTrail };
}

/** Erzeugt den geographisch exakten Kompassring am Horizont-Rand (-Z = N, +X = O, +Z = S, -X = W) */
function createCompassRing(radius) {
  const group = new THREE.Group();

  // Schlanker Horizont-Ring
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(radius - 1.2, radius + 1.2, 96),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.16;
  rim.renderOrder = 6;
  group.add(rim);

  const directions = [
    { label: 'N', sub: 'Norden (0°)', angleDeg: 0, accent: '#f87171', scale: 26 },
    { label: 'NO', sub: '', angleDeg: 45, accent: '#94a3b8', scale: 17 },
    { label: 'O', sub: 'Osten (90°)', angleDeg: 90, accent: '#facc15', scale: 24 },
    { label: 'SO', sub: '', angleDeg: 135, accent: '#94a3b8', scale: 17 },
    { label: 'S', sub: 'Süden (180°)', angleDeg: 180, accent: '#fb923c', scale: 26 },
    { label: 'SW', sub: '', angleDeg: 225, accent: '#94a3b8', scale: 17 },
    { label: 'W', sub: 'Westen (270°)', angleDeg: 270, accent: '#60a5fa', scale: 24 },
    { label: 'NW', sub: '', angleDeg: 315, accent: '#94a3b8', scale: 17 },
  ];

  for (const d of directions) {
    // Azimut 0° = Norden (-Z), 90° = Osten (+X), 180° = Süden (+Z), 270° = Westen (-X)
    const rad = THREE.MathUtils.degToRad(d.angleDeg);
    const r = radius + 12;
    const x = Math.sin(rad) * r;
    const z = -Math.cos(rad) * r;

    const sprite = createLabelSprite(d.label, {
      subtext: d.sub,
      accent: d.accent,
      scale: d.scale,
      fontSize: d.sub ? 32 : 30,
    });
    sprite.position.set(x, 6.5, z);
    group.add(sprite);

    // Kleiner Grad-Strich am Horizontrand
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(d.sub ? 1.4 : 0.8, 0.5, d.sub ? 7.0 : 4.2),
      new THREE.MeshBasicMaterial({ color: d.accent })
    );
    tick.position.set(Math.sin(rad) * (radius - 2.5), 0.35, -Math.cos(rad) * (radius - 2.5));
    tick.rotation.y = -rad;
    group.add(tick);
  }

  return group;
}

/**
 * Erzeugt das vollständige, maßstabs- und nordgerechte 3D-Modell der IGS Delmenhorst.
 */
export function createIGSDelmenhorstCampus(options = {}) {
  const {
    scale = 1.0,
    showLabels = true,
    showGnomon = true,
    showCompass = true,
  } = options;

  const group = new THREE.Group();
  group.name = 'IGS_Delmenhorst_Campus';
  group.scale.setScalar(scale);

  const horizonR = IGS_LOCATION.horizonRadius;

  // --- 1. KREISFÖRMIGE HORIZONT-PLATTFORM (Diorama-Sockel mit natürlicher Wiesen-Textur) ---
  const meadowTex = createGrassTexture('#5c824a', 24);
  const terrainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(horizonR, horizonR + 3.5, 4.0, 84),
    [
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 }), // Rand
      new THREE.MeshStandardMaterial({ map: meadowTex, roughness: 0.94 }), // Wiese oben
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 1.0 }), // Unten
    ]
  );
  terrainBase.position.y = -2.0;
  terrainBase.receiveShadow = true;
  group.add(terrainBase);

  // --- 2. CAMPUSFLÄCHEN, SCHULHOF, WEGE & SPORTANLAGEN ---
  // Alle flachen Boden-Overlays nutzen depthWrite:false + gestaffelte renderOrder + polygonOffset,
  // damit keinerlei Z-Fighting / Bodenflackern beim Drehen auftritt.
  const groundMatOpts = {
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  };

  const pavingTex = createPavingTexture();
  const campusLawnTex = createGrassTexture('#699053', 18);
  campusLawnTex.repeat.set(1, 1);
  const asphaltTex = createAsphaltTexture();
  const tartanTex = createTartanTexture();
  const soccerTex = createSoccerGrassTexture();

  const campusPavingMat = new THREE.MeshStandardMaterial({
    map: pavingTex,
    color: 0xdce0e5,
    roughness: 0.9,
    ...groundMatOpts,
  });
  const eastLawnMat = new THREE.MeshStandardMaterial({
    map: campusLawnTex,
    roughness: 0.94,
    ...groundMatOpts,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    ...groundMatOpts,
  });
  const footwayMat = new THREE.MeshStandardMaterial({
    map: pavingTex,
    color: 0xb6bec8,
    roughness: 0.9,
    ...groundMatOpts,
  });
  const parkingMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    color: 0xbfc6d0,
    roughness: 0.88,
    ...groundMatOpts,
  });
  const tartanMat = new THREE.MeshStandardMaterial({
    map: tartanTex,
    roughness: 0.84,
    ...groundMatOpts,
  });
  const multiPitchMat = new THREE.MeshStandardMaterial({
    color: 0x4d8291,
    roughness: 0.82,
    ...groundMatOpts,
  });
  const soccerMat = new THREE.MeshStandardMaterial({
    map: soccerTex,
    roughness: 0.9,
    ...groundMatOpts,
  });

  // Campus-Geländeflächen (Ebene 1)
  group.add(createGroundPolygon(GROUND_POLYGONS.westCampus, campusPavingMat, 0.08, 0.08, 1));
  group.add(createGroundPolygon(GROUND_POLYGONS.ostCampus, eastLawnMat, 0.08, 0.04, 1));

  // Befestigter Schulhof rund um Mensa, Südtrakt und Turnhallen (Ebene 2)
  const eastCourt = shiftPoly([
    [15.67, 2.37], [9.25, 15.71], [-5.61, 58.75], [38.0, 76.0],
    [95.0, 78.0], [105.0, 22.0], [92.0, -45.0], [45.99, -62.37],
  ]);
  group.add(createGroundPolygon(eastCourt, campusPavingMat, 0.08, 0.08, 2));

  // Parkplatz, Sportplätze, Laufbahn & Leichtathletik (Ebene 3–4)
  group.add(createGroundPolygon(GROUND_POLYGONS.parking, parkingMat, 0.08, 0.05, 3));
  group.add(createGroundPolygon(GROUND_POLYGONS.multiPitch, multiPitchMat, 0.08, 0.05, 3));
  group.add(createGroundPolygon(GROUND_POLYGONS.athletics, tartanMat, 0.08, 0.05, 3));
  group.add(createGroundPolygon(GROUND_POLYGONS.soccerPitch, soccerMat, 0.08, 0.04, 3));
  group.add(createGroundPolygon(GROUND_POLYGONS.track, tartanMat, 0.08, 0.05, 4));

  // Weiße Spielfeld-Umrandung auf dem Fußballplatz (Ebene 5)
  const sp = GROUND_POLYGONS.soccerPitch;
  const linePts = [...sp, sp[0]].map(([x, z]) => new THREE.Vector3(x, 0.14, z));
  const fieldOutline = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(linePts),
    new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78, depthWrite: false })
  );
  fieldOutline.renderOrder = 5;
  group.add(fieldOutline);

  // Pestalozziweg & Schulhof-Wege (Ebene 4–5)
  group.add(createRoadRibbon(ROAD_PATHS.pestalozziweg, 7.5, roadMat, 0.08, 5));
  for (const path of ROAD_PATHS.footways) {
    group.add(createRoadRibbon(path, 4.2, footwayMat, 0.08, 4));
  }

  // --- 3. ARCHITEKTUR-MATERIALIEN (glänzende Fenster + matter Klinker) & ALLE 6 SCHULGEBÄUDE ---
  const brickTex = createSchoolFacadeTexture('brick');
  const mensaTex = createSchoolFacadeTexture('mensa');
  const gymTex = createSchoolFacadeTexture('gym');
  const roofTex = createRoofTexture();

  const schoolBrickMat = new THREE.MeshStandardMaterial({
    map: brickTex,
    roughnessMap: createFacadeRoughnessTexture('brick'),
    roughness: 1.0,
    metalness: 0.14,
  });
  const mensaMat = new THREE.MeshStandardMaterial({
    map: mensaTex,
    roughnessMap: createFacadeRoughnessTexture('mensa'),
    roughness: 1.0,
    metalness: 0.22,
  });
  const gymMat = new THREE.MeshStandardMaterial({
    map: gymTex,
    roughnessMap: createFacadeRoughnessTexture('gym'),
    roughness: 1.0,
    metalness: 0.14,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const parapetMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.25,
  });

  const buildings = {};
  const buildingDefs = [
    {
      key: 'hauptgebaeude',
      label: 'IGS Delmenhorst',
      accent: '#f87171',
      height: 8.2,
      wallMat: schoolBrickMat,
    },
    {
      key: 'mitteltrakt',
      label: 'D-Trakt',
      accent: '#fb923c',
      height: 7.6,
      wallMat: schoolBrickMat,
    },
    {
      key: 'mensa',
      label: 'Mensa',
      accent: '#facc15',
      height: 6.2,
      wallMat: mensaMat,
    },
    {
      key: 'suedtrakt',
      label: 'Pavillon',
      accent: '#fb923c',
      height: 7.2,
      wallMat: schoolBrickMat,
    },
    {
      key: 'turnhalleGross',
      label: 'Große Turnhalle',
      accent: '#38bdf8',
      height: 9.2,
      wallMat: gymMat,
    },
    {
      key: 'turnhalleKlein',
      label: 'Kleine Turnhalle',
      accent: '#38bdf8',
      height: 7.2,
      wallMat: gymMat,
    },
  ];

  const labelsGroup = new THREE.Group();
  labelsGroup.visible = showLabels;

  for (const def of buildingDefs) {
    const poly = BUILDING_POLYGONS[def.key];
    const bGroup = createArchitecturalBuilding(poly, {
      height: def.height,
      wallMat: def.wallMat,
      roofMat,
      parapetMat,
      parapetHeight: 0.45,
      uvScaleX: def.key === 'mensa' ? 1 / 5.0 : 1 / 4.4,
      uvScaleY: 1 / def.height,
    });
    bGroup.name = def.key;
    bGroup.traverse((obj) => {
      if (obj.isMesh) obj.renderOrder = 10;
    });
    group.add(bGroup);
    buildings[def.key] = bGroup;

    // Kompaktes 3D-Gebäudelabel ohne Untertitel
    const [cx, cz] = polyCentroid(poly);
    const labelSprite = createLabelSprite(def.label, {
      accent: def.accent,
      scale: 18,
      fontSize: 28,
    });
    labelSprite.position.set(cx, def.height + 5.5, cz);
    labelsGroup.add(labelSprite);
  }

  // Sportplatz-Label im Süden
  const [sx, sz] = polyCentroid(GROUND_POLYGONS.soccerPitch);
  const sportLabel = createLabelSprite('Sportanlage', {
    accent: '#4ade80',
    scale: 18,
    fontSize: 28,
  });
  sportLabel.position.set(sx, 6.5, sz);
  labelsGroup.add(sportLabel);

  group.add(labelsGroup);

  // --- 4. DACHDETAILS: PV-ANLAGE (30° SÜDAUSRICHTUNG) & OBERLICHTER ---
  // Photovoltaik auf der Großen Turnhalle (nach Süden +Z geneigt!)
  const [tgx, tgz] = polyCentroid(BUILDING_POLYGONS.turnhalleGross);
  const pvGym = createSolarArray(4, 7, 2.6, 1.45);
  pvGym.position.set(tgx, 9.2, tgz);
  group.add(pvGym);

  // Dach-Oberlichter auf der Mensa
  const [mx, mz] = polyCentroid(BUILDING_POLYGONS.mensa);
  const skylightMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.25,
    metalness: 0.3,
  });
  for (let i = -1; i <= 1; i++) {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.7, 2.4), skylightMat);
    dome.position.set(mx + i * 7.2, 6.55, mz + i * 3.3);
    dome.rotation.y = -0.43;
    dome.castShadow = true;
    group.add(dome);
  }

  // --- 5. BÄUME & GRÜNGÜRTEL ---
  const trees = createCampusTrees(
    Object.values(BUILDING_POLYGONS),
    [
      GROUND_POLYGONS.multiPitch,
      GROUND_POLYGONS.track,
      GROUND_POLYGONS.soccerPitch,
      GROUND_POLYGONS.athletics,
      GROUND_POLYGONS.parking,
    ],
    horizonR
  );
  group.add(trees);

  // --- 6. SCHATTENSTAB (GNOMON) AUF DEM SCHULHOF & KOMPASSRING AM HORIZONT ---
  const gnomon = createGnomonHelper();
  const gnomonGroup = gnomon.group;
  gnomonGroup.visible = showGnomon;
  group.add(gnomonGroup);

  const compassGroup = createCompassRing(horizonR);
  compassGroup.visible = showCompass;
  group.add(compassGroup);

  return {
    group,
    buildings,
    labelsGroup,
    gnomonGroup,
    compassGroup,
    location: IGS_LOCATION,
    updateGnomonShadow: gnomon.updateShadow,
    updateShadowTrail: gnomon.updateShadowTrail,
    setLabelsVisible(v) {
      labelsGroup.visible = Boolean(v);
    },
    setGnomonVisible(v) {
      gnomonGroup.visible = Boolean(v);
    },
    setShadowTrailVisible(v) {
      gnomon.trailGroup.visible = Boolean(v);
    },
    setCompassVisible(v) {
      compassGroup.visible = Boolean(v);
    },
  };
}
