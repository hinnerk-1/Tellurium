/**
 * Prozedurale Canvas-Fallback-Texturen für das 3D-Tellurium.
 * Werden automatisch verwendet, wenn lokale .webp-Texturen in assets/textures/ fehlen.
 * Optimiert für schnelle Erzeugung und flüssige Darstellung auf iPads.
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

/** Stilisierte, aber gut wiedererkennbare Kontinent-Umrisse (für Europa/Deutschland & Tropen-Orientierung) */
const CONTINENTS = [
  // Nordamerika
  {
    color: '#3f7642',
    desert: [[-114, 34, 14, 7]],
    coords: [
      [-165, 65], [-145, 70], [-115, 70], [-90, 66], [-78, 56], [-62, 48],
      [-72, 38], [-82, 26], [-95, 22], [-105, 19], [-88, 12], [-82, 8],
      [-92, 14], [-108, 25], [-122, 36], [-130, 50], [-148, 60],
    ],
  },
  // Grönland
  {
    color: '#dce7ef',
    isIce: true,
    coords: [
      [-52, 60], [-36, 65], [-20, 74], [-24, 82], [-54, 82], [-68, 74], [-56, 66],
    ],
  },
  // Südamerika
  {
    color: '#36753b',
    desert: [[-69, -24, 6, 12]],
    coords: [
      [-80, 10], [-66, 10], [-50, 2], [-35, -7], [-40, -22], [-53, -34],
      [-65, -46], [-70, -55], [-75, -46], [-72, -28], [-80, -10], [-81, 0],
    ],
  },
  // Europa (inkl. Skandinavien, Mitteleuropa, Mittelmeerraum)
  {
    color: '#467f45',
    coords: [
      [-10, 37], [-9, 43], [-2, 48], [6, 53], [10, 58], [6, 62], [16, 69],
      [30, 70], [42, 66], [55, 65], [58, 52], [44, 45], [32, 46], [26, 40],
      [18, 41], [12, 45], [5, 43], [-4, 36],
    ],
  },
  // Britische Inseln
  {
    color: '#4b864a',
    coords: [
      [-6, 50], [2, 51], [1, 56], [-3, 59], [-7, 56],
    ],
  },
  // Afrika
  {
    color: '#4a7c3e',
    desert: [[10, 23, 24, 9], [20, -24, 9, 6]],
    coords: [
      [-17, 15], [-10, 29], [10, 37], [25, 32], [33, 30], [43, 12],
      [51, 11], [41, -4], [38, -18], [28, -33], [18, -35], [13, -18],
      [9, 4], [-5, 5], [-15, 11],
    ],
  },
  // Madagaskar
  {
    color: '#477c40',
    coords: [
      [44, -25], [47, -25], [50, -13], [47, -15], [44, -20],
    ],
  },
  // Asien + Arabische Halbinsel + Indien + Südostasien
  {
    color: '#4d7c43',
    desert: [[45, 24, 11, 7], [65, 42, 16, 7], [100, 42, 14, 6]],
    coords: [
      [35, 36], [42, 42], [58, 52], [56, 66], [85, 73], [125, 72], [168, 66],
      [162, 56], [142, 50], [132, 38], [122, 30], [114, 22], [106, 11],
      [100, 14], [94, 21], [86, 22], [78, 8], [72, 20], [60, 25], [58, 21],
      [44, 13], [36, 28],
    ],
  },
  // Japan
  {
    color: '#4d8247',
    coords: [
      [130, 32], [138, 35], [144, 43], [140, 44], [135, 37],
    ],
  },
  // Indonesien / Inselbogen
  {
    color: '#38763c',
    coords: [
      [96, 5], [105, -2], [116, -7], [126, -6], [120, -1], [108, -4], [98, 1],
    ],
  },
  // Australien
  {
    color: '#b47c45',
    desert: [[133, -24, 14, 7]],
    coords: [
      [114, -22], [126, -14], [136, -12], [143, -11], [153, -26],
      [150, -37], [138, -36], [124, -33], [114, -34],
    ],
  },
  // Neuseeland
  {
    color: '#498247',
    coords: [
      [167, -46], [172, -43], [178, -36], [174, -37], [170, -43],
    ],
  },
];

/** Gebirgszüge [lon, lat, rxDeg, ryDeg] für Bump-Map & Terrain-Textur */
const MOUNTAINS = [
  [-112, 44, 6, 16],  // Rocky Mountains
  [-70, -22, 4, 24],  // Anden
  [11, 46, 8, 3],     // Alpen
  [85, 31, 16, 6],    // Himalaya / Tibet
  [38, 8, 5, 10],     // Ostafrikanisches Hochland
  [60, 58, 3, 10],    // Ural
];

/** Stilisierte Ballungsräume für Nachtlichter [lon, lat, radiusDeg, intensity] */
const CITY_CLUSTERS = [
  // Europa (besonders gut sichtbar!)
  [2, 49, 6, 1.0], [10, 51, 7, 1.0], [14, 46, 6, 0.9], [-4, 40, 4, 0.75],
  [0, 52, 4, 0.95], [21, 52, 5, 0.8], [37, 56, 5, 0.85], [15, 59, 4, 0.6],
  // Nordamerika
  [-74, 41, 7, 1.0], [-87, 41, 6, 0.9], [-82, 28, 4, 0.75], [-98, 32, 6, 0.75],
  [-118, 34, 5, 0.9], [-122, 38, 4, 0.7], [-99, 19, 4, 0.8],
  // Südamerika
  [-46, -23, 5, 0.85], [-58, -34, 4, 0.8], [-71, -33, 3, 0.6], [-74, 5, 3, 0.6],
  // Afrika & Naher Osten
  [31, 30, 4, 0.95], [32, 26, 2.5, 0.75], [3, 36, 4, 0.65], [28, -26, 4, 0.7],
  [4, 7, 4, 0.65], [47, 25, 5, 0.8], [35, 32, 4, 0.8], [51, 35, 4, 0.75],
  // Asien
  [77, 28, 7, 0.95], [73, 19, 5, 0.85], [80, 13, 5, 0.8], [88, 23, 5, 0.8],
  [116, 39, 7, 1.0], [121, 31, 7, 1.0], [114, 23, 6, 0.95], [104, 30, 5, 0.75],
  [127, 37, 4, 0.9], [139, 36, 5, 1.0], [107, -6, 5, 0.75], [101, 14, 4, 0.7],
  // Australien
  [151, -34, 4, 0.75], [145, -38, 3.5, 0.7],
];

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** Zeichnet Kontinent-Formen auf einen Canvas-Kontext */
function renderContinents(ctx, w, h, fillResolver) {
  for (const c of CONTINENTS) {
    drawGeoPolygon(ctx, c.coords, w, h);
    ctx.fillStyle = fillResolver(c);
    ctx.fill();
  }
}

/** 1. Tag-Textur der Erde (Color Map, SRGBColorSpace) */
export function createEarthDayFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(104729);

  // Ozean-Basisverlauf (tiefblau, polnah etwas kühler)
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0.0, '#16385c');
  oceanGrad.addColorStop(0.15, '#113a6b');
  oceanGrad.addColorStop(0.5, '#0e4278');
  oceanGrad.addColorStop(0.85, '#113a6b');
  oceanGrad.addColorStop(1.0, '#173858');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Leichte Ozean-Struktur (Strömungen / Tiefsee)
  for (let i = 0; i < 240; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const rx = 25 + rng() * 90;
    const ry = 8 + rng() * 28;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rx);
    g.addColorStop(0, rng() > 0.5 ? 'rgba(28, 98, 152, 0.14)' : 'rgba(6, 26, 54, 0.16)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Küstenschelf (helleres Türkisblau rund um Kontinente)
  ctx.save();
  ctx.shadowColor = 'rgba(42, 146, 178, 0.55)';
  ctx.shadowBlur = 12;
  renderContinents(ctx, w, h, (c) => c.color);
  ctx.restore();

  // Kontinente füllen + Vegetations-/Wüsten-Details
  for (const c of CONTINENTS) {
    ctx.save();
    drawGeoPolygon(ctx, c.coords, w, h);
    ctx.fillStyle = c.color;
    ctx.fill();
    ctx.clip();

    // Organische Landschafts-Flecken innerhalb jedes Kontinents
    if (!c.isIce) {
      for (let i = 0; i < 70; i++) {
        const pt = c.coords[Math.floor(rng() * c.coords.length)];
        const [bx, by] = geoToXY(
          pt[0] + (rng() - 0.5) * 28,
          pt[1] + (rng() - 0.5) * 18,
          w,
          h
        );
        const r = 10 + rng() * 34;
        const g = ctx.createRadialGradient(bx, by, 1, bx, by, r);
        const tone = rng();
        if (tone < 0.45) {
          g.addColorStop(0, 'rgba(34, 88, 42, 0.45)');
        } else if (tone < 0.78) {
          g.addColorStop(0, 'rgba(116, 134, 68, 0.35)');
        } else {
          g.addColorStop(0, 'rgba(154, 132, 86, 0.32)');
        }
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Wüstengürtel (Sahara, Arabien, Outback, Gobi)
    if (c.desert) {
      for (const [lon, lat, rxDeg, ryDeg] of c.desert) {
        const [dx, dy] = geoToXY(lon, lat, w, h);
        const rx = (rxDeg / 360) * w;
        const ry = (ryDeg / 180) * h;
        const g = ctx.createRadialGradient(dx, dy, rx * 0.1, dx, dy, rx);
        g.addColorStop(0, 'rgba(205, 174, 118, 0.85)');
        g.addColorStop(0.65, 'rgba(182, 148, 96, 0.55)');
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

    // Hochgebirge (bräunlich-grau mit Schneegipfeln)
    for (const [lon, lat, rxDeg, ryDeg] of MOUNTAINS) {
      const [mx, my] = geoToXY(lon, lat, w, h);
      const rx = (rxDeg / 360) * w;
      const ry = (ryDeg / 180) * h;
      const g = ctx.createRadialGradient(mx, my, 1, mx, my, Math.max(rx, ry));
      g.addColorStop(0, 'rgba(210, 206, 200, 0.65)');
      g.addColorStop(0.45, 'rgba(128, 108, 86, 0.55)');
      g.addColorStop(1, 'rgba(128, 108, 86, 0)');
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // Polarkappen (Arktisches Packeis & Antarktis)
  const northIce = ctx.createLinearGradient(0, 0, 0, h * 0.11);
  northIce.addColorStop(0, '#eef5fa');
  northIce.addColorStop(0.6, '#d9e7f0');
  northIce.addColorStop(1, 'rgba(217, 231, 240, 0)');
  ctx.fillStyle = northIce;
  ctx.fillRect(0, 0, w, h * 0.11);

  const southIce = ctx.createLinearGradient(0, h * 0.84, 0, h);
  southIce.addColorStop(0, 'rgba(225, 236, 244, 0)');
  southIce.addColorStop(0.32, '#dde9f2');
  southIce.addColorStop(1, '#f2f7fb');
  ctx.fillStyle = southIce;
  ctx.fillRect(0, h * 0.84, w, h * 0.16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 2. Roughness-Map (Ozeane dunkel = glänzend ~0.24, Land hell = matt ~0.92) */
export function createEarthSpecularFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  // Ozean: glatt / glänzend
  ctx.fillStyle = '#3d3d3d';
  ctx.fillRect(0, 0, w, h);

  // Land: rau / matt
  renderContinents(ctx, w, h, (c) => (c.isIce ? '#c8c8c8' : '#ebebeb'));

  // Polareis: leicht matter als Wasser
  ctx.fillStyle = '#d0d0d0';
  ctx.fillRect(0, 0, w, h * 0.06);
  ctx.fillRect(0, h * 0.88, w, h * 0.12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/** 3. Höhenrelief / Bump-Map */
export function createEarthBumpFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(55921);

  // Meereshöhe
  ctx.fillStyle = '#282828';
  ctx.fillRect(0, 0, w, h);

  // Kontinente leicht erhaben
  ctx.save();
  ctx.filter = 'blur(2px)';
  renderContinents(ctx, w, h, () => '#6e6e6e');
  ctx.restore();

  // Gebirgsketten deutlich erhaben
  for (const [lon, lat, rxDeg, ryDeg] of MOUNTAINS) {
    const [mx, my] = geoToXY(lon, lat, w, h);
    const rx = (rxDeg / 360) * w;
    const ry = (ryDeg / 180) * h;
    const rad = Math.max(rx, ry);
    const g = ctx.createRadialGradient(mx, my, 1, mx, my, rad);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    g.addColorStop(0.5, 'rgba(195, 195, 195, 0.55)');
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

  // Feines Terrain-Korn auf Land
  ctx.save();
  ctx.beginPath();
  for (const c of CONTINENTS) {
    const pts = c.coords.map(([lon, lat]) => geoToXY(lon, lat, w, h));
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  ctx.clip();
  for (let i = 0; i < 650; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 2 + rng() * 9;
    const v = 110 + Math.floor(rng() * 80);
    ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/** 4. Wolken-Alpha-Map (weiß = Wolken, schwarz = transparent) */
export function createEarthCloudsFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(99173);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // Passat- und Westwind-Wolkenbänder (nahtlos horizontal gewickelt)
  const drawWrappedBlob = (x, y, rx, ry, rot, alpha) => {
    for (const offset of [-w, 0, w]) {
      const cx = x + offset;
      if (cx + rx < -20 || cx - rx > w + 20) continue;
      ctx.save();
      ctx.translate(cx, y);
      ctx.rotate(rot);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      g.addColorStop(0.55, `rgba(225, 225, 225, ${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // Äquatoriale ITCZ-Wolken
  for (let i = 0; i < 65; i++) {
    const x = rng() * w;
    const y = h * (0.46 + (rng() - 0.5) * 0.14);
    drawWrappedBlob(x, y, 22 + rng() * 48, 6 + rng() * 14, (rng() - 0.5) * 0.25, 0.45 + rng() * 0.35);
  }

  // Tiefdruck-Wirbel in gemäßigten Breiten
  for (let i = 0; i < 120; i++) {
    const hemi = rng() > 0.5 ? 1 : -1;
    const y = h * (0.5 + hemi * (0.2 + rng() * 0.22));
    const x = rng() * w;
    drawWrappedBlob(x, y, 24 + rng() * 56, 8 + rng() * 18, hemi * (0.2 + rng() * 0.3), 0.32 + rng() * 0.38);
  }

  // Feine Wolkenfetzen
  for (let i = 0; i < 220; i++) {
    const x = rng() * w;
    const y = (0.06 + rng() * 0.88) * h;
    drawWrappedBlob(x, y, 8 + rng() * 20, 4 + rng() * 9, (rng() - 0.5) * 0.7, 0.2 + rng() * 0.3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/** 5. Nachtlichter-Fallback (goldgelbe Städte auf dunkler Nachtseite) */
export function createEarthNightFallback() {
  const w = 1024;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(7331);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // Stadtlicht-Cluster + feine Einzelpunkte
  for (const [lon, lat, radDeg, intensity] of CITY_CLUSTERS) {
    const [cx, cy] = geoToXY(lon, lat, w, h);
    const radPx = (radDeg / 360) * w;

    // Weicher Grundschein
    const glow = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, radPx * 1.4);
    glow.addColorStop(0, `rgba(255, 205, 115, ${0.42 * intensity})`);
    glow.addColorStop(0.5, `rgba(255, 160, 65, ${0.16 * intensity})`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radPx * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Einzelne helle Stadtzentren
    const dots = Math.floor(14 + intensity * 22);
    for (let i = 0; i < dots; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.7) * radPx;
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist * 0.75;
      const r = 0.7 + rng() * 1.8;
      const bright = 0.45 + rng() * 0.55;
      ctx.fillStyle = `rgba(255, ${195 + Math.floor(rng() * 45)}, ${105 + Math.floor(rng() * 55)}, ${bright * intensity})`;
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

/** 6. Mond-Fallback (Hochländer, dunkle Maria & Krater) */
export function createMoonFallback() {
  const w = 512;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(27321);

  ctx.fillStyle = '#a9adb2';
  ctx.fillRect(0, 0, w, h);

  // Großflächige dunklere Maria (Basalt-Ebenen)
  for (let i = 0; i < 24; i++) {
    const x = rng() * w;
    const y = (0.18 + rng() * 0.64) * h;
    const r = 16 + rng() * 44;
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(72, 76, 84, 0.58)');
    g.addColorStop(0.7, 'rgba(84, 88, 96, 0.28)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Krater (heller Rand, abgedunkeltes Inneres)
  for (let i = 0; i < 160; i++) {
    const x = rng() * w;
    const y = (0.06 + rng() * 0.88) * h;
    const r = 1.5 + Math.pow(rng(), 2.2) * 14;

    // Heller Auswurfring
    ctx.strokeStyle = `rgba(222, 224, 228, ${0.22 + rng() * 0.25})`;
    ctx.lineWidth = Math.max(0.8, r * 0.18);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
    ctx.stroke();

    // Kraterboden
    ctx.fillStyle = `rgba(88, 92, 98, ${0.32 + rng() * 0.35})`;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 7. Sonnen-Fallback (Photosphäre mit Granulation und Sonnenflecken) */
export function createSunFallback() {
  const w = 512;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rng = createRng(19890);

  // Leuchtender Basisverlauf
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#ff9818');
  base.addColorStop(0.5, '#ffbe30');
  base.addColorStop(1, '#ff9214');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Konvektions-Granulation (hellgelbe & orange Plasmazellen)
  for (let i = 0; i < 420; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 4 + rng() * 20;
    const hot = rng() > 0.42;
    const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    if (hot) {
      g.addColorStop(0, 'rgba(255, 248, 195, 0.52)');
      g.addColorStop(0.6, 'rgba(255, 204, 72, 0.25)');
    } else {
      g.addColorStop(0, 'rgba(224, 92, 12, 0.45)');
      g.addColorStop(0.6, 'rgba(240, 125, 20, 0.2)');
    }
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Einzelne Sonnenflecken in niedrigen Breiten
  for (let i = 0; i < 9; i++) {
    const x = rng() * w;
    const y = h * (0.3 + rng() * 0.4);
    const r = 2.5 + rng() * 5.5;
    const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    g.addColorStop(0, 'rgba(130, 38, 6, 0.72)');
    g.addColorStop(0.6, 'rgba(190, 75, 14, 0.35)');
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

/** 8. Radialer Canvas-Verlauf für Sonnen-Korona-Sprite (statt schwerem BloomPass) */
export function createSunGlowTexture() {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 224, 130, 0.85)');
  grad.addColorStop(0.38, 'rgba(255, 166, 54, 0.42)');
  grad.addColorStop(0.66, 'rgba(255, 112, 24, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 80, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Erzeugt ein kompaktes, scharfes Label-Sprite für 3D-Beschriftungen (Jahreszeiten, Pole).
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

  // Abgerundetes dunkles Pill-Hintergrundschild
  const pad = 8;
  const r = 22;
  ctx.fillStyle = 'rgba(10, 15, 28, 0.84)';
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
