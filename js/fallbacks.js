/**
 * Hochwertige prozedurale Canvas-Fallback-Texturen für das 3D-Tellurium.
 * Nutzt schnelles, nahtloses 2D-Value-fBM-Rauschen für organische Planeten-,
 * Sonnen-, Wolken- und Mondoberflächen – 100 % offline & iPad-optimiert.
 */

import * as THREE from '../vendor/three/three.module.min.js';

/** Deterministischer Zufallsgenerator (Mulberry32) */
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

/** Schnelles, horizontal nahtloses 2D-fBM-Rauschen auf Gittergröße (periodX × periodY) */
function createTileableNoise(seed, gridX = 64, gridY = 32) {
  const rng = createRng(seed);
  const grid = new Float32Array(gridX * gridY);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();

  const sample = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const x0 = ((xi % gridX) + gridX) % gridX;
    const x1 = (x0 + 1) % gridX;
    const y0 = Math.max(0, Math.min(gridY - 1, yi));
    const y1 = Math.max(0, Math.min(gridY - 1, yi + 1));

    const v00 = grid[y0 * gridX + x0];
    const v10 = grid[y0 * gridX + x1];
    const v01 = grid[y1 * gridX + x0];
    const v11 = grid[y1 * gridX + x1];

    const top = v00 + (v10 - v00) * sx;
    const bot = v01 + (v11 - v01) * sx;
    return top + (bot - top) * sy;
  };

  return (u, v, octaves = 4, freqX = 8, freqY = 4) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let fx = freqX;
    let fy = freqY;
    for (let o = 0; o < octaves; o++) {
      sum += sample(u * fx, v * fy) * amp;
      norm += amp;
      amp *= 0.5;
      fx *= 2;
      fy *= 2;
    }
    return sum / norm;
  };
}

/** Wandelt (Längengrad, Breitengrad) in Equirectangular-Canvas-Koordinaten um */
function geoToXY(lonDeg, latDeg, w, h) {
  return [
    ((lonDeg + 180) / 360) * w,
    ((90 - latDeg) / 180) * h,
  ];
}

/** Zeichnet ein scharf konturiertes Polygon aus Geo-Koordinaten [lon, lat] */
function drawGeoPolygon(ctx, points, w, h) {
  if (points.length < 3) return;
  const pts = points.map(([lon, lat]) => geoToXY(lon, lat, w, h));
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

/** Wiedererkennbare, klar konturierte Kontinente für die Erd-Orientierung (inkl. Europa/Deutschland) */
const CONTINENTS = [
  // Nord- und Mittelamerika
  {
    color: '#3f7f44',
    desert: [[-113, 33, 13, 7]],
    coords: [
      [-166, 60], [-164, 66], [-156, 71], [-138, 69], [-125, 70], [-110, 68],
      [-94, 67], [-88, 62], [-94, 58], [-82, 52], [-78, 56], [-78, 62],
      [-64, 60], [-56, 52], [-66, 45], [-70, 42], [-75, 36], [-80, 31],
      [-80, 25], [-83, 29], [-90, 29], [-97, 26], [-96, 19], [-88, 21],
      [-87, 16], [-83, 14], [-83, 9], [-78, 8], [-84, 9], [-88, 13],
      [-94, 16], [-105, 19], [-110, 24], [-114, 31], [-110, 23], [-117, 32],
      [-124, 40], [-124, 48], [-131, 54], [-140, 60], [-152, 59], [-161, 56],
    ],
  },
  // Grönland
  {
    color: '#e6eff7',
    isIce: true,
    coords: [
      [-44, 60], [-36, 65], [-22, 70], [-18, 77], [-25, 83], [-45, 83],
      [-62, 81], [-72, 77], [-58, 73], [-52, 66], [-50, 61],
    ],
  },
  // Island
  {
    color: '#6b9468',
    coords: [
      [-24, 64], [-14, 64], [-14, 66.4], [-23, 66.2],
    ],
  },
  // Südamerika
  {
    color: '#2e7d39',
    desert: [[-69, -24, 5, 12]],
    coords: [
      [-78, 9], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-39, -15],
      [-41, -23], [-49, -28], [-54, -35], [-62, -39], [-66, -46], [-69, -54],
      [-74, -53], [-75, -45], [-72, -35], [-71, -18], [-81, -5], [-79, 2],
    ],
  },
  // Europa (mit klarer Iberischer Halbinsel, Italien, Griechenland, Dänemark & Skandinavien)
  {
    color: '#498948',
    coords: [
      [-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [6, 53.5], [8.5, 54],
      [8.2, 57], [10.8, 57.6], [10.2, 54.5], [14, 54], [20, 55], [24, 59.5],
      [29, 60], [21, 61], [25, 65.5], [18, 63], [16, 56], [12, 56], [10.5, 59],
      [5, 60.5], [8, 63.5], [15, 68], [25, 71], [31, 70], [42, 66.5],
      [58, 68], [60, 52], [46, 46], [39, 47], [34, 45], [28, 41], [24, 37],
      [20, 40], [14, 45.5], [16, 41], [18.5, 40], [15.5, 38], [13.5, 41],
      [9, 44.3], [5, 43], [3, 42], [-1, 37.5], [-5.5, 36],
    ],
  },
  // Großbritannien
  {
    color: '#50904e',
    coords: [
      [-5.5, 50], [1.5, 51], [1.7, 52.8], [-0.2, 53.6], [-2, 55.8], [-2, 57.6],
      [-3.2, 58.6], [-5.5, 58.2], [-5.5, 55.5], [-3.2, 53.4], [-5, 51.8],
    ],
  },
  // Irland
  {
    color: '#4c8e4a',
    coords: [
      [-9.8, 51.6], [-6.2, 52.2], [-6, 54.5], [-8.5, 55.2], [-10, 53.8],
    ],
  },
  // Afrika
  {
    color: '#4c843d',
    desert: [[11, 23, 25, 10], [20, -24, 8, 6]],
    coords: [
      [-17, 15], [-16, 21], [-10, 31], [-5.5, 35.8], [10, 37], [11.5, 33],
      [20, 32], [25, 31.5], [32.5, 31.2], [35, 24], [43, 12.5], [51.2, 11.8],
      [48, 4], [40.5, -5], [40.5, -15], [35, -24], [28, -33], [18.5, -34.5],
      [15, -26], [12, -16], [12, -6], [9, 4], [2, 6], [-8, 4.5], [-15, 11],
    ],
  },
  // Madagaskar
  {
    color: '#458240',
    coords: [
      [44, -25], [47.5, -25], [50.2, -15], [49.2, -12], [46.5, -16], [43.5, -21],
    ],
  },
  // Asien (mit Arabischer Halbinsel, Indien, Südostasien, Korea)
  {
    color: '#4d8242',
    desert: [[45, 24, 11, 7], [65, 42, 15, 7], [100, 42, 14, 6]],
    coords: [
      [27, 40], [36, 42], [41, 41], [47, 46], [60, 52], [58, 68], [72, 72],
      [104, 77], [135, 72], [170, 68], [178, 65], [163, 60], [156, 51],
      [142, 54], [135, 44], [129, 35], [126, 38], [122, 40], [118, 38],
      [122, 31], [120, 24], [110, 20], [109, 12], [104, 10], [100, 14],
      [103.5, 1.5], [100, 5], [97, 16], [90, 22], [85, 20], [80, 13],
      [77.5, 8], [73, 19], [68, 24], [60, 25], [56, 26], [59.5, 22.5],
      [53, 16], [44, 12.6], [39, 21], [35, 29], [36, 36.5], [27, 37],
    ],
  },
  // Japan
  {
    color: '#4e8a48',
    coords: [
      [130, 31.5], [134, 33.5], [139.5, 35], [141.5, 41], [145, 43.5],
      [141.5, 45], [139.5, 40], [136, 36.5], [131, 34],
    ],
  },
  // Indonesien / Sumatra-Java-Borneo
  {
    color: '#347d3b',
    coords: [
      [95.5, 5.5], [105.5, -5.8], [114.5, -8.3], [115.5, -7.2], [106, -4.5], [98, 2.5],
    ],
  },
  {
    color: '#38823e',
    coords: [
      [109, 1.5], [115, 5.5], [119, 1], [116.5, -3.5], [111, -3],
    ],
  },
  // Neuguinea
  {
    color: '#367e3c',
    coords: [
      [132, -1], [141, -2.5], [150, -10], [146, -9], [138, -7], [133, -3.5],
    ],
  },
  // Australien
  {
    color: '#bd7d42',
    desert: [[133, -24, 14, 7]],
    coords: [
      [114, -22], [122, -17], [131, -12], [136, -12], [142.5, -11], [146, -18],
      [153.5, -28], [150, -37.5], [141, -38], [136, -35], [129, -31.5],
      [122, -34], [115, -34], [113.5, -26],
    ],
  },
  // Neuseeland
  {
    color: '#498848',
    coords: [
      [167, -46], [172, -43.5], [178, -37.5], [174, -35], [173, -40], [169, -43.5],
    ],
  },
  // Antarktis (klare Kontur am Südpol)
  {
    color: '#eaf3fa',
    isIce: true,
    coords: [
      [-180, -76], [-150, -75], [-115, -73], [-80, -72], [-60, -64],
      [-54, -71], [-30, -74], [0, -70], [40, -68], [80, -67], [125, -66.5],
      [165, -71], [180, -76], [180, -90], [-180, -90],
    ],
  },
];

const MOUNTAINS = [
  [-112, 44, 6, 16],
  [-70, -22, 4, 24],
  [11, 46, 8, 3],
  [85, 31, 16, 6],
  [38, 8, 5, 10],
  [60, 58, 3, 10],
];

const CITY_CLUSTERS = [
  [2, 49, 6, 1.0], [10, 51, 7, 1.0], [14, 46, 6, 0.9], [-4, 40, 4, 0.75],
  [0, 52, 4, 0.95], [21, 52, 5, 0.8], [37, 56, 5, 0.85], [15, 59, 4, 0.6],
  [-74, 41, 7, 1.0], [-87, 41, 6, 0.9], [-82, 28, 4, 0.75], [-98, 32, 6, 0.75],
  [-118, 34, 5, 0.9], [-122, 38, 4, 0.7], [-99, 19, 4, 0.8],
  [-46, -23, 5, 0.85], [-58, -34, 4, 0.8], [-71, -33, 3, 0.6], [-74, 5, 3, 0.6],
  [31, 30, 4, 0.95], [32, 26, 2.5, 0.75], [3, 36, 4, 0.65], [28, -26, 4, 0.7],
  [4, 7, 4, 0.65], [47, 25, 5, 0.8], [35, 32, 4, 0.8], [51, 35, 4, 0.75],
  [77, 28, 7, 0.95], [73, 19, 5, 0.85], [80, 13, 5, 0.8], [88, 23, 5, 0.8],
  [116, 39, 7, 1.0], [121, 31, 7, 1.0], [114, 23, 6, 0.95], [104, 30, 5, 0.75],
  [127, 37, 4, 0.9], [139, 36, 5, 1.0], [107, -6, 5, 0.75], [101, 14, 4, 0.7],
  [151, -34, 4, 0.75], [145, -38, 3.5, 0.7],
];

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function renderContinents(ctx, w, h, fillResolver) {
  for (const c of CONTINENTS) {
    drawGeoPolygon(ctx, c.coords, w, h);
    ctx.fillStyle = fillResolver(c);
    ctx.fill();
  }
}

/** 1. Hochauflösende Tag-Textur der Erde (2K) mit klaren Küstenkonturen (SRGBColorSpace) */
export function createEarthDayFallback() {
  const w = 2048;
  const h = 1024;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Ozean-Basisverlauf (klares Saphirblau, tropisch leicht heller)
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0.0, '#17406b');
  oceanGrad.addColorStop(0.18, '#0f4179');
  oceanGrad.addColorStop(0.5, '#0b5196');
  oceanGrad.addColorStop(0.82, '#0f4179');
  oceanGrad.addColorStop(1.0, '#163e68');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Dezenter, präziser Küstenschelf (statt verschwommenem shadowBlur)
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 218, 0.42)';
  ctx.lineWidth = 7;
  for (const c of CONTINENTS) {
    drawGeoPolygon(ctx, c.coords, w, h);
    ctx.stroke();
  }
  ctx.restore();

  // Kontinente + Wüsten + Hochgebirge
  for (const c of CONTINENTS) {
    ctx.save();
    drawGeoPolygon(ctx, c.coords, w, h);
    ctx.fillStyle = c.color;
    ctx.fill();
    ctx.clip();

    if (c.desert) {
      for (const [lon, lat, rxDeg, ryDeg] of c.desert) {
        const [dx, dy] = geoToXY(lon, lat, w, h);
        const rx = (rxDeg / 360) * w;
        const ry = (ryDeg / 180) * h;
        const g = ctx.createRadialGradient(dx, dy, rx * 0.1, dx, dy, rx);
        g.addColorStop(0, 'rgba(222, 190, 130, 0.92)');
        g.addColorStop(0.6, 'rgba(196, 158, 102, 0.62)');
        g.addColorStop(1, 'rgba(182, 148, 96, 0)');
        ctx.save();
        ctx.translate(dx, dy);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    for (const [lon, lat, rxDeg, ryDeg] of MOUNTAINS) {
      const [mx, my] = geoToXY(lon, lat, w, h);
      const rx = (rxDeg / 360) * w;
      const ry = (ryDeg / 180) * h;
      const rad = Math.max(rx, ry);
      const g = ctx.createRadialGradient(mx, my, 1, mx, my, rad);
      g.addColorStop(0, 'rgba(238, 238, 242, 0.8)');
      g.addColorStop(0.45, 'rgba(138, 116, 92, 0.6)');
      g.addColorStop(1, 'rgba(128, 108, 86, 0)');
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(rx / rad, ry / rad);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Nordpol-Packeis (kompakt & sauber abgegrenzt)
  const northIce = ctx.createLinearGradient(0, 0, 0, h * 0.08);
  northIce.addColorStop(0, '#f3f8fd');
  northIce.addColorStop(0.7, '#dceaf5');
  northIce.addColorStop(1, 'rgba(220, 234, 245, 0)');
  ctx.fillStyle = northIce;
  ctx.fillRect(0, 0, w, h * 0.08);

  // Feine fBM-Mikrotextur (subtil gehalten, damit Kontinente & Küsten gestochen scharf bleiben)
  const fbm = createTileableNoise(314159, 64, 32);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const n = fbm(x / w, v, 4, 18, 9) - 0.5;
      const isOcean = d[idx + 2] > d[idx] + 22 && d[idx + 2] > d[idx + 1] + 8;
      const amp = isOcean ? 10 : 22;
      d[idx] = Math.max(0, Math.min(255, d[idx] + n * amp));
      d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + n * amp * 1.04));
      d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + n * amp * 0.88));
    }
  }
  ctx.putImageData(img, 0, 0);

  // Gestochen scharfe Küstenkonturen NACH dem Rauschen zeichnen
  ctx.save();
  for (const c of CONTINENTS) {
    drawGeoPolygon(ctx, c.coords, w, h);
    ctx.strokeStyle = c.isIce ? 'rgba(92, 138, 174, 0.85)' : 'rgba(6, 36, 62, 0.88)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.strokeStyle = c.isIce ? 'rgba(255, 255, 255, 0.6)' : 'rgba(218, 240, 198, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** 2. Roughness-Map (2K: Ozeane glänzend ~0.18 für Sonnenreflex, Land matt ~0.92) */
export function createEarthSpecularFallback() {
  const w = 2048;
  const h = 1024;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2e2e2e';
  ctx.fillRect(0, 0, w, h);

  renderContinents(ctx, w, h, (c) => (c.isIce ? '#c8c8c8' : '#ededed'));

  ctx.fillStyle = '#d0d0d0';
  ctx.fillRect(0, 0, w, h * 0.055);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  return tex;
}

/** 3. Höhenrelief / Bump-Map (2K) mit klaren Kontinentkanten & fBM-Gebirgsstruktur */
export function createEarthBumpFallback() {
  const w = 2048;
  const h = 1024;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#242424';
  ctx.fillRect(0, 0, w, h);

  renderContinents(ctx, w, h, () => '#707070');

  for (const [lon, lat, rxDeg, ryDeg] of MOUNTAINS) {
    const [mx, my] = geoToXY(lon, lat, w, h);
    const rx = (rxDeg / 360) * w;
    const ry = (ryDeg / 180) * h;
    const rad = Math.max(rx, ry);
    const g = ctx.createRadialGradient(mx, my, 1, mx, my, rad);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.5, 'rgba(200, 200, 200, 0.58)');
    g.addColorStop(1, 'rgba(110, 110, 110, 0)');
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(rx / rad, ry / rad);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Feines Relief-Rauschen nur auf Landmassen
  const fbm = createTileableNoise(55921, 64, 32);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (d[idx] > 48) {
        const n = (fbm(x / w, v, 4, 24, 12) - 0.5) * 55;
        const val = Math.max(48, Math.min(255, d[idx] + n));
        d[idx] = d[idx + 1] = d[idx + 2] = val;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  return tex;
}

/** 4. Organische fBM-Wolken-Alpha-Map mit Wirbel- & Passatbändern (nahtlos!) */
export function createEarthCloudsFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const fbmA = createTileableNoise(99173, 64, 32);
  const fbmB = createTileableNoise(44821, 64, 32);

  const img = ctx.createImageData(w, h);
  const d = img.data;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const latFactor = Math.abs(v - 0.5) * 2; // 0 am Äquator, 1 an den Polen
    // Passat- und Tiefdruckgürtel-Gewichtung
    const bandBoost =
      0.08 * Math.exp(-Math.pow((latFactor - 0.05) / 0.14, 2)) +
      0.11 * Math.exp(-Math.pow((latFactor - 0.58) / 0.22, 2));

    for (let x = 0; x < w; x++) {
      const u = x / w;
      // Domain-Warping für realistische Wolkenwirbel
      const warpX = (fbmB(u, v, 3, 6, 3) - 0.5) * 0.12;
      const warpY = (fbmB(u + 0.37, v, 3, 6, 3) - 0.5) * 0.09;
      const n = fbmA(u + warpX, Math.max(0, Math.min(0.999, v + warpY)), 5, 10, 5) + bandBoost;

      // Lockere, zarte Wolkenfelder mit großen klaren Sichtfenstern auf die Kontinente
      const c = Math.max(0, Math.min(1, (n - 0.56) * 3.2));
      const val = Math.round(Math.pow(c, 1.25) * 255);
      const idx = (y * w + x) * 4;
      d[idx] = d[idx + 1] = d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/** 5. Nachtlichter-Fallback (goldgelbe Metropolen auf dunkler Nachtseite) */
export function createEarthNightFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(7331);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  for (const [lon, lat, radDeg, intensity] of CITY_CLUSTERS) {
    const [cx, cy] = geoToXY(lon, lat, w, h);
    const radPx = (radDeg / 360) * w;

    const glow = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, radPx * 1.45);
    glow.addColorStop(0, `rgba(255, 210, 125, ${0.46 * intensity})`);
    glow.addColorStop(0.5, `rgba(255, 165, 65, ${0.18 * intensity})`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radPx * 1.45, 0, Math.PI * 2);
    ctx.fill();

    const dots = Math.floor(16 + intensity * 24);
    for (let i = 0; i < dots; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.72) * radPx;
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist * 0.75;
      const r = 0.7 + rng() * 1.9;
      const bright = 0.5 + rng() * 0.5;
      ctx.fillStyle = `rgba(255, ${200 + Math.floor(rng() * 45)}, ${110 + Math.floor(rng() * 55)}, ${bright * intensity})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 6. Mond-Fallback mit fBM-Regolith, dunklen Maria & plastischen Kratern */
export function createMoonFallback() {
  const w = 512;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(27321);
  const fbm = createTileableNoise(27321, 64, 32);

  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const mare = fbm(u, v, 3, 4, 2);
      const regolith = fbm(u, v, 5, 16, 8);
      const base = mare < 0.47 ? 112 + mare * 95 : 158 + (mare - 0.47) * 85;
      const val = Math.max(70, Math.min(238, base + (regolith - 0.5) * 52));
      const idx = (y * w + x) * 4;
      d[idx] = val;
      d[idx + 1] = val * 0.99;
      d[idx + 2] = val * 0.97;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Plastische Krater mit hellem Auswurfrand und dunklem Kraterboden
  for (let i = 0; i < 150; i++) {
    const x = rng() * w;
    const y = (0.07 + rng() * 0.86) * h;
    const r = 1.5 + Math.pow(rng(), 2.3) * 14;

    ctx.strokeStyle = `rgba(236, 238, 240, ${0.26 + rng() * 0.28})`;
    ctx.lineWidth = Math.max(0.8, r * 0.2);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.06, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = `rgba(82, 85, 92, ${0.32 + rng() * 0.34})`;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 7. Photorealistische fBM-Sonnen-Photosphäre (turbulente Plasmagranulation ohne runde Kreise!) */
export function createSunFallback() {
  const w = 512;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const fbmA = createTileableNoise(19890, 64, 32);
  const fbmB = createTileableNoise(60491, 64, 32);

  const img = ctx.createImageData(w, h);
  const d = img.data;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const wx = (fbmB(u, v, 3, 8, 4) - 0.5) * 0.08;
      const wy = (fbmB(u + 0.5, v, 3, 8, 4) - 0.5) * 0.06;
      const n1 = fbmA(u + wx, Math.max(0, Math.min(0.999, v + wy)), 5, 16, 8);
      const n2 = fbmB(u, v, 4, 32, 16);
      const heat = Math.max(0, Math.min(1, n1 * 0.72 + n2 * 0.28));

      // Schwarzkörper-ähnlicher Verlauf: Tief-Orange -> Gold -> Weißgelb
      const idx = (y * w + x) * 4;
      d[idx] = Math.round(235 + 20 * heat);
      d[idx + 1] = Math.round(98 + 150 * Math.pow(heat, 1.15));
      d[idx + 2] = Math.round(14 + 175 * Math.pow(heat, 2.4));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Wenige dezente Sonnenflecken-Gruppen
  const rng = createRng(4117);
  for (let i = 0; i < 6; i++) {
    const x = rng() * w;
    const y = h * (0.32 + rng() * 0.36);
    const r = 2 + rng() * 4.2;
    const g = ctx.createRadialGradient(x, y, 0.3, x, y, r);
    g.addColorStop(0, 'rgba(118, 32, 4, 0.72)');
    g.addColorStop(0.55, 'rgba(195, 72, 10, 0.32)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 8. Weicher Stern-Sprite für runde, leuchtende Sterne statt harter WebGL-Quadrate */
export function createStarSpriteTexture() {
  const size = 64;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.28, 'rgba(235, 245, 255, 0.82)');
  g.addColorStop(0.65, 'rgba(180, 210, 255, 0.2)');
  g.addColorStop(1.0, 'rgba(180, 210, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 9. Radialer Canvas-Verlauf für Sonnen-Korona-Sprite (statt schwerem BloomPass) */
export function createSunGlowTexture() {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 254, 240, 1.0)');
  grad.addColorStop(0.16, 'rgba(255, 228, 138, 0.88)');
  grad.addColorStop(0.36, 'rgba(255, 172, 58, 0.44)');
  grad.addColorStop(0.64, 'rgba(255, 118, 28, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 80, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Erzeugt ein kompaktes, scharfes Label-Sprite für 3D-Beschriftungen (Jahreszeiten, Pole, Gebäude).
 */
export function createLabelSprite(text, options = {}) {
  const {
    subtext = '',
    accent = '#60a5fa',
    scale = 2.6,
    fontSize = 26,
    subFontSize = 20,
    fill = 'rgba(10, 16, 30, 0.88)',
    ink = '#f8fafc',
    subInk = '#cbd5e1',
    family = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  } = options;

  const w = 384;
  const h = subtext ? 124 : 84;
  const dpr = 2;
  const canvas = createCanvas(w * dpr, h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const pad = 8;
  const r = 22;
  ctx.fillStyle = fill;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.2;

  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(w - pad - r, pad);
  ctx.quadraticCurveTo(w - pad, pad, w - pad, pad + r);
  ctx.lineTo(w - pad, h - pad - r);
  ctx.quadraticCurveTo(w - pad, h - pad, w - pad - r, h - pad);
  ctx.lineTo(pad + r, h - pad);
  ctx.quadraticCurveTo(pad, h - pad, pad, h - pad - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px ${family}`;
  ctx.fillStyle = ink;
  ctx.fillText(text, w / 2, subtext ? h * 0.37 : h * 0.52);

  if (subtext) {
    ctx.font = `600 ${subFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = subInk;
    ctx.fillText(subtext, w / 2, h * 0.74);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale * (h / w), 1);
  return sprite;
}
