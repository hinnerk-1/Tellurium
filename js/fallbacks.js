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

/** Zeichnet ein weich geschlossenes Polygon aus Geo-Koordinaten [lon, lat] */
function drawGeoPolygon(ctx, points, w, h) {
  if (points.length < 3) return;
  const pts = points.map(([lon, lat]) => geoToXY(lon, lat, w, h));
  ctx.beginPath();
  const last = pts[pts.length - 1];
  const first = pts[0];
  ctx.moveTo((last[0] + first[0]) * 0.5, (last[1] + first[1]) * 0.5);
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    ctx.quadraticCurveTo(curr[0], curr[1], (curr[0] + next[0]) * 0.5, (curr[1] + next[1]) * 0.5);
  }
  ctx.closePath();
}

/** Wiedererkennbare Kontinente für die Erd-Orientierung (inkl. Europa/Deutschland) */
const CONTINENTS = [
  {
    color: '#3c7a42',
    desert: [[-114, 34, 14, 7]],
    coords: [
      [-165, 65], [-145, 70], [-115, 70], [-90, 66], [-78, 56], [-62, 48],
      [-72, 38], [-82, 26], [-95, 22], [-105, 19], [-88, 12], [-82, 8],
      [-92, 14], [-108, 25], [-122, 36], [-130, 50], [-148, 60],
    ],
  },
  {
    color: '#e2edf5',
    isIce: true,
    coords: [
      [-52, 60], [-36, 65], [-20, 74], [-24, 82], [-54, 82], [-68, 74], [-56, 66],
    ],
  },
  {
    color: '#2f7a38',
    desert: [[-69, -24, 6, 12]],
    coords: [
      [-80, 10], [-66, 10], [-50, 2], [-35, -7], [-40, -22], [-53, -34],
      [-65, -46], [-70, -55], [-75, -46], [-72, -28], [-80, -10], [-81, 0],
    ],
  },
  {
    color: '#468446',
    coords: [
      [-10, 37], [-9, 43], [-2, 48], [6, 53], [10, 58], [6, 62], [16, 69],
      [30, 70], [42, 66], [55, 65], [58, 52], [44, 45], [32, 46], [26, 40],
      [18, 41], [12, 45], [5, 43], [-4, 36],
    ],
  },
  {
    color: '#4c8b4c',
    coords: [
      [-6, 50], [2, 51], [1, 56], [-3, 59], [-7, 56],
    ],
  },
  {
    color: '#4a803c',
    desert: [[10, 23, 25, 10], [20, -24, 9, 6]],
    coords: [
      [-17, 15], [-10, 29], [10, 37], [25, 32], [33, 30], [43, 12],
      [51, 11], [41, -4], [38, -18], [28, -33], [18, -35], [13, -18],
      [9, 4], [-5, 5], [-15, 11],
    ],
  },
  {
    color: '#457e3f',
    coords: [
      [44, -25], [47, -25], [50, -13], [47, -15], [44, -20],
    ],
  },
  {
    color: '#4c7e42',
    desert: [[45, 24, 12, 7], [65, 42, 16, 7], [100, 42, 14, 6]],
    coords: [
      [35, 36], [42, 42], [58, 52], [56, 66], [85, 73], [125, 72], [168, 66],
      [162, 56], [142, 50], [132, 38], [122, 30], [114, 22], [106, 11],
      [100, 14], [94, 21], [86, 22], [78, 8], [72, 20], [60, 25], [58, 21],
      [44, 13], [36, 28],
    ],
  },
  {
    color: '#4d8648',
    coords: [
      [130, 32], [138, 35], [144, 43], [140, 44], [135, 37],
    ],
  },
  {
    color: '#347a3a',
    coords: [
      [96, 5], [105, -2], [116, -7], [126, -6], [120, -1], [108, -4], [98, 1],
    ],
  },
  {
    color: '#ba7c42',
    desert: [[133, -24, 14, 7]],
    coords: [
      [114, -22], [126, -14], [136, -12], [143, -11], [153, -26],
      [150, -37], [138, -36], [124, -33], [114, -34],
    ],
  },
  {
    color: '#498648',
    coords: [
      [167, -46], [172, -43], [178, -36], [174, -37], [170, -43],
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

/** 1. Tag-Textur der Erde mit fBM-Terrain- & Tiefsee-Modulation (SRGBColorSpace) */
export function createEarthDayFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  // Ozean-Basisverlauf (tiefes Saphirblau, tropisch leicht heller)
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0.0, '#183f69');
  oceanGrad.addColorStop(0.18, '#103e74');
  oceanGrad.addColorStop(0.5, '#0c4b8c');
  oceanGrad.addColorStop(0.82, '#103e74');
  oceanGrad.addColorStop(1.0, '#183e66');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Türkiser Küstenschelf um alle Kontinente
  ctx.save();
  ctx.shadowColor = 'rgba(48, 178, 206, 0.65)';
  ctx.shadowBlur = 16;
  renderContinents(ctx, w, h, (c) => c.color);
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
        g.addColorStop(0, 'rgba(218, 186, 128, 0.9)');
        g.addColorStop(0.6, 'rgba(192, 155, 100, 0.6)');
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
      g.addColorStop(0, 'rgba(232, 232, 236, 0.78)');
      g.addColorStop(0.45, 'rgba(136, 114, 90, 0.62)');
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

  // Polarkappen
  const northIce = ctx.createLinearGradient(0, 0, 0, h * 0.11);
  northIce.addColorStop(0, '#f1f7fc');
  northIce.addColorStop(0.62, '#dce9f3');
  northIce.addColorStop(1, 'rgba(220, 233, 243, 0)');
  ctx.fillStyle = northIce;
  ctx.fillRect(0, 0, w, h * 0.11);

  const southIce = ctx.createLinearGradient(0, h * 0.84, 0, h);
  southIce.addColorStop(0, 'rgba(225, 236, 244, 0)');
  southIce.addColorStop(0.32, '#e2edf6');
  southIce.addColorStop(1, '#f4f9fd');
  ctx.fillStyle = southIce;
  ctx.fillRect(0, h * 0.84, w, h * 0.16);

  // Pixel-Level fBM-Mikrotextur (natürliche Landschafts- & Meeresstruktur statt flacher Vektorflächen)
  const fbm = createTileableNoise(314159, 64, 32);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const n = fbm(x / w, v, 4, 16, 8) - 0.5;
      const isOcean = d[idx + 2] > d[idx] + 22 && d[idx + 2] > d[idx + 1] + 8;
      const amp = isOcean ? 22 : 46;
      d[idx] = Math.max(0, Math.min(255, d[idx] + n * amp));
      d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + n * amp * 1.05));
      d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + n * amp * 0.85));
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 2. Roughness-Map (Ozeane stark glänzend ~0.18 für Sonnenreflex, Land matt ~0.92) */
export function createEarthSpecularFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2e2e2e';
  ctx.fillRect(0, 0, w, h);

  renderContinents(ctx, w, h, (c) => (c.isIce ? '#c8c8c8' : '#ededed'));

  ctx.fillStyle = '#d0d0d0';
  ctx.fillRect(0, 0, w, h * 0.06);
  ctx.fillRect(0, h * 0.88, w, h * 0.12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/** 3. Höhenrelief / Bump-Map mit fBM-Gebirgsstruktur */
export function createEarthBumpFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#242424';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.filter = 'blur(2px)';
  renderContinents(ctx, w, h, () => '#707070');
  ctx.restore();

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
        const n = (fbm(x / w, v, 4, 24, 12) - 0.5) * 75;
        const val = Math.max(48, Math.min(255, d[idx] + n));
        d[idx] = d[idx + 1] = d[idx + 2] = val;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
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

      // Scharfe, lockere Wolkenfelder mit klaren Lücken dazwischen
      const c = Math.max(0, Math.min(1, (n - 0.52) * 3.1));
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
  } = options;

  const canvas = createCanvas(384, subtext ? 120 : 80);
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  const pad = 8;
  const r = 22;
  ctx.fillStyle = 'rgba(10, 16, 30, 0.86)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;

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
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(text, w / 2, subtext ? h * 0.36 : h * 0.52);

  if (subtext) {
    ctx.font = `500 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(subtext, w / 2, h * 0.72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
