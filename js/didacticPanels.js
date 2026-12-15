/**
 * Zwei interaktive Live-Didaktikfenster für die Weltraum-Ansicht (3D-Tellurium):
 *  1. Erdneigung (23,5°) & Einfallswinkel der Sonnenstrahlen (Sommer vs. Winter)
 *  2. Auftreffende Sonnenstrahlen auf der Erdoberfläche (Fläche & Wärme pro m²)
 *
 * 100 % offline, Retina-scharf (devicePixelRatio) & astronomisch exakt für Delmenhorst (53,05° N).
 */

const DELMENHORST_LAT_DEG = 53.0505;
const DEG2RAD = Math.PI / 180;

function formatNumDE(val, digits = 1) {
  return val.toFixed(digits).replace('.', ',');
}

function getSeasonStyle(declinationDeg) {
  if (declinationDeg >= 10) {
    return {
      key: 'summer',
      badge: 'Sommer (Nord)',
      color: '#facc15',
      glow: 'rgba(250, 204, 21, 0.92)',
      warmFill: 'rgba(251, 146, 60, 0.88)',
      angleNote: 'Nordhalbkugel zur Sonne geneigt (+23,5°) → steiler Einfall',
      surfaceNote: 'Steiler Einfall → kleine Fläche → viel Wärme pro m²',
    };
  }
  if (declinationDeg <= -10) {
    return {
      key: 'winter',
      badge: 'Winter (Nord)',
      color: '#60a5fa',
      glow: 'rgba(147, 197, 253, 0.72)',
      warmFill: 'rgba(96, 165, 250, 0.52)',
      angleNote: 'Nordhalbkugel von Sonne weggeneigt (−23,5°) → flacher Einfall',
      surfaceNote: 'Flacher Einfall → über 4× größere Fläche → wenig Wärme pro m²',
    };
  }
  return {
    key: 'equinox',
    badge: 'Übergang',
    color: '#4ade80',
    glow: 'rgba(253, 224, 71, 0.8)',
    warmFill: 'rgba(250, 204, 21, 0.68)',
    angleNote: 'Erdachse seitlich zur Sonne → mittlerer Einfallswinkel',
    surfaceNote: 'Mittlerer Einfall → mittlere Fläche & Erwärmung',
  };
}

/** Bereitet ein Canvas Retina-scharf auf seine aktuelle CSS-Größe vor */
function prepareCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(220, Math.round(rect.width));
  const h = Math.max(110, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

/**
 * Fenster 1: Seitenansicht der geneigten Erde (23,5°) & Einfallswinkel bei Delmenhorst (53,1° N).
 */
function drawAngleWindow(canvas, declinationDeg, elevationDeg, style) {
  const { ctx, w, h } = prepareCanvas(canvas);
  ctx.clearRect(0, 0, w, h);

  // Dezenter Weltraum-Hintergrund
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#1a233a');
  bg.addColorStop(0.28, '#0f1a30');
  bg.addColorStop(1, '#091122');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Sonnenglühen am linken Rand
  const sunGlow = ctx.createRadialGradient(0, h * 0.5, 4, 0, h * 0.5, w * 0.32);
  sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
  sunGlow.addColorStop(0.45, 'rgba(251, 191, 36, 0.14)');
  sunGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w * 0.4, h);

  const cx = w * 0.62;
  const cy = h * 0.52;
  const r = Math.min(h * 0.37, w * 0.19, 54);

  // Effektive Neigung des Nordpols zur Sonne links:
  // Im Sommer (δ = +23,5°) neigt sich der Nordpol nach LINKS zur Sonne (-δ rad)
  const tiltToSunRad = -declinationDeg * DEG2RAD;

  // Parallele Sonnenstrahlen von links
  const rayOffsets = [-0.72, -0.36, 0, 0.36, 0.72];
  ctx.save();
  for (const f of rayOffsets) {
    const ry = cy + f * r;
    const hitX = cx - Math.sqrt(Math.max(0, r * r - (f * r) ** 2)) - 2;
    ctx.strokeStyle = Math.abs(f) < 0.01 ? 'rgba(254, 240, 138, 0.75)' : 'rgba(251, 191, 36, 0.38)';
    ctx.lineWidth = Math.abs(f) < 0.01 ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(10, ry);
    ctx.lineTo(hitX, ry);
    ctx.stroke();

    // Kleine Pfeilspitze
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(hitX, ry);
    ctx.lineTo(hitX - 5, ry - 2.6);
    ctx.lineTo(hitX - 5, ry + 2.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Kleines Sonnen-Label links
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('☀ Sonne', 8, 14);

  // Senkrechte Referenzlinie (0°-Achse ohne Neigung)
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.38);
  ctx.lineTo(cx, cy + r * 1.32);
  ctx.stroke();
  ctx.restore();

  // Erde (Tagseite links, Nachtseite rechts)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Tagseite (helles Ozeanblau)
  const earthGrad = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.2, r * 0.1, cx, cy, r * 1.1);
  earthGrad.addColorStop(0, '#38bdf8');
  earthGrad.addColorStop(0.55, '#1d5fa3');
  earthGrad.addColorStop(1, '#0c284a');
  ctx.fillStyle = earthGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Nachtseite (rechte Hälfte ab Terminator)
  const nightGrad = ctx.createLinearGradient(cx - 5, cy, cx + 10, cy);
  nightGrad.addColorStop(0, 'rgba(4, 10, 24, 0)');
  nightGrad.addColorStop(1, 'rgba(4, 10, 24, 0.78)');
  ctx.fillStyle = nightGrad;
  ctx.fillRect(cx - 5, cy - r, r + 6, r * 2);

  // Äquator & 23,5°-Wendekreise im gedrehten Erdsystem
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tiltToSunRad);

  // Äquator
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();

  // Nördlicher & südlicher Wendekreis
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
  ctx.lineWidth = 1;
  const tropY = r * Math.sin(23.5 * DEG2RAD);
  ctx.beginPath();
  ctx.moveTo(-r, -tropY);
  ctx.lineTo(r, -tropY);
  ctx.moveTo(-r, tropY);
  ctx.lineTo(r, tropY);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Klarer Erdrand
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Geneigte rote Erdachse + N/S-Marker
  const axisHalf = r * 1.32;
  const nx = Math.sin(tiltToSunRad);
  const ny = -Math.cos(tiltToSunRad);
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(cx - nx * axisHalf, cy - ny * axisHalf);
  ctx.lineTo(cx + nx * axisHalf, cy + ny * axisHalf);
  ctx.stroke();

  // Nordpol-Pfeil
  ctx.fillStyle = '#fca5a5';
  ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx + nx * (axisHalf + 9), cy + ny * (axisHalf + 9) + 3);
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('S', cx - nx * (axisHalf + 8), cy - ny * (axisHalf + 8) + 3);

  // 23,5°-Neigungsbogen oben (wenn merklich geneigt)
  if (Math.abs(declinationDeg) > 2.5) {
    const arcR = r * 1.14;
    const startA = -Math.PI / 2;
    const endA = startA + tiltToSunRad;
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, Math.min(startA, endA), Math.max(startA, endA));
    ctx.stroke();
  }

  // Standort Delmenhorst (53,1° N) auf der sonnenzugewandten Mittagsseite
  const latRad = DELMENHORST_LAT_DEG * DEG2RAD;
  // Normalenwinkel auf linker (Sonnen-)Seite: π + (lat - δ)
  const delAngle = Math.PI + (latRad - declinationDeg * DEG2RAD);
  const dx = cx + r * Math.cos(delAngle);
  const dy = cy + r * Math.sin(delAngle);

  // Horizont-Tangente an Delmenhorst
  const tanAngle = delAngle + Math.PI / 2;
  const tanLen = Math.min(34, r * 0.72);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(dx - Math.cos(tanAngle) * tanLen, dy - Math.sin(tanAngle) * tanLen);
  ctx.lineTo(dx + Math.cos(tanAngle) * tanLen, dy + Math.sin(tanAngle) * tanLen);
  ctx.stroke();

  // Hervorgehobener Sonnenstrahl direkt auf Delmenhorst
  ctx.strokeStyle = style.color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(10, dy);
  ctx.lineTo(dx - 3, dy);
  ctx.stroke();

  // Pfeilspitze am Auftreffpunkt
  ctx.fillStyle = style.color;
  ctx.beginPath();
  ctx.moveTo(dx - 2, dy);
  ctx.lineTo(dx - 9, dy - 3.6);
  ctx.lineTo(dx - 9, dy + 3.6);
  ctx.closePath();
  ctx.fill();

  // Einfallswinkel-Bogen (zwischen Tangente nach unten-links und ankommendem Strahl nach links = π)
  const rayBackAngle = Math.PI;
  // Tangente Richtung Südhorizont (unten-links): Winkel = π - α
  const southTanAngle = Math.PI - elevationDeg * DEG2RAD;
  const wedgeR = Math.min(26, r * 0.56);
  ctx.fillStyle = style.key === 'winter' ? 'rgba(96, 165, 250, 0.28)' : 'rgba(250, 204, 21, 0.28)';
  ctx.beginPath();
  ctx.moveTo(dx, dy);
  ctx.arc(dx, dy, wedgeR, southTanAngle, rayBackAngle);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = style.color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(dx, dy, wedgeR, southTanAngle, rayBackAngle);
  ctx.stroke();

  // Roter Delmenhorst-Punkt
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(dx, dy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Beschriftung Delmenhorst & Einfallswinkel
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  const labelX = Math.max(76, dx - wedgeR - 6);
  const labelY = Math.max(26, dy - 6);
  ctx.fillText(`${formatNumDE(elevationDeg, 1)}°`, labelX, labelY);

  // Neigungs-Badge rechts oben im Diagramm
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fca5a5';
  ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Achse: 23,5°', w - 8, 15);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Delmenhorst (53,1° N)', w - 8, h - 8);
}

/**
 * Fenster 2: Auftreffendes Sonnenstrahl-Bündel auf der Erdoberfläche (Taschenlampen-Prinzip).
 */
function drawSurfaceWindow(canvas, elevationDeg, areaFactor, intensityPct, style) {
  const { ctx, w, h } = prepareCanvas(canvas);
  ctx.clearRect(0, 0, w, h);

  // Himmelshintergrund (heller im Sommer, kühler im Winter)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.76);
  if (style.key === 'summer') {
    skyGrad.addColorStop(0, '#13284b');
    skyGrad.addColorStop(1, '#1e3a5f');
  } else if (style.key === 'winter') {
    skyGrad.addColorStop(0, '#0c182e');
    skyGrad.addColorStop(1, '#162742');
  } else {
    skyGrad.addColorStop(0, '#10223f');
    skyGrad.addColorStop(1, '#1b3456');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  const groundY = h * 0.74;

  // Erdoberfläche (Gras/Boden)
  const groundGrad = ctx.createLinearGradient(0, groundY, 0, h);
  groundGrad.addColorStop(0, '#224734');
  groundGrad.addColorStop(1, '#10261c');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, groundY, w, h - groundY);

  // Horizontlinie
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();

  const alphaRad = Math.max(8, Math.min(89, elevationDeg)) * DEG2RAD;
  const sinA = Math.sin(alphaRad);
  const cosA = Math.cos(alphaRad);

  // Konstante Bündelbreite W (immer gleiche Sonnenenergiemenge!)
  const beamWidth = Math.min(36, w * 0.105, h * 0.25);
  // Beleuchtete Bodenlänge L = W / sin(α), sinnvoll auf Canvas begrenzt
  const rawPatchLen = beamWidth / sinA;
  const maxPatchLen = w * 0.72;
  const patchLen = Math.min(rawPatchLen, maxPatchLen);

  // Auftreff-Mittelpunkt leicht rechts, damit flache Strahlen von oben links sauber passen
  const hitCenterX = w * 0.56;
  const leftHitX = Math.max(18, hitCenterX - patchLen * 0.5);
  const rightHitX = Math.min(w - 16, leftHitX + patchLen);
  const actualPatchLen = rightHitX - leftHitX;

  // Richtungsvektor entgegen dem Strahl (nach oben links)
  const dirX = -cosA;
  const dirY = -sinA;
  const rayDist = Math.max(w, h) * 1.15;

  // Lichtkegel-Fläche (konstante Energie, Helligkeit ~ sin(α))
  const beamAlpha = 0.14 + 0.28 * sinA;
  const beamGrad = ctx.createLinearGradient(
    hitCenterX + dirX * 90,
    groundY + dirY * 90,
    hitCenterX,
    groundY
  );
  beamGrad.addColorStop(0, `rgba(253, 224, 71, ${beamAlpha * 0.45})`);
  beamGrad.addColorStop(1, `rgba(253, 224, 71, ${beamAlpha})`);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(leftHitX, groundY);
  ctx.lineTo(rightHitX, groundY);
  ctx.lineTo(rightHitX + dirX * rayDist, groundY + dirY * rayDist);
  ctx.lineTo(leftHitX + dirX * rayDist, groundY + dirY * rayDist);
  ctx.closePath();
  ctx.fillStyle = beamGrad;
  ctx.fill();

  // 5 parallele Sonnenstrahlen im Bündel
  const rayCount = 5;
  for (let i = 0; i < rayCount; i++) {
    const t = i / (rayCount - 1);
    const hx = leftHitX + t * actualPatchLen;
    const sx = hx + dirX * rayDist;
    const sy = groundY + dirY * rayDist;

    ctx.strokeStyle = i === 2 ? 'rgba(254, 240, 138, 0.92)' : 'rgba(253, 224, 71, 0.58)';
    ctx.lineWidth = i === 2 ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(hx, groundY);
    ctx.stroke();

    // Pfeilspitze knapp über dem Boden
    const tipDist = 14;
    const ax = hx + dirX * tipDist;
    const ay = groundY + dirY * tipDist;
    // Pfeil zeigt entlang (-dirX, -dirY)
    const fx = -dirX;
    const fy = -dirY;
    const px = -fy;
    const py = fx;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(ax + fx * 6, ay + fy * 6);
    ctx.lineTo(ax - fx * 3 + px * 3.2, ay - fy * 3 + py * 3.2);
    ctx.lineTo(ax - fx * 3 - px * 3.2, ay - fy * 3 - py * 3.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Beleuchtete & erwärmte Fläche auf dem Erdboden (Ellipse + Glühen)
  const patchCenterX = (leftHitX + rightHitX) * 0.5;
  const patchGlow = ctx.createRadialGradient(
    patchCenterX,
    groundY,
    2,
    patchCenterX,
    groundY,
    actualPatchLen * 0.55
  );
  patchGlow.addColorStop(0, style.warmFill);
  patchGlow.addColorStop(0.65, style.key === 'winter' ? 'rgba(96, 165, 250, 0.25)' : 'rgba(250, 204, 21, 0.32)');
  patchGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = patchGlow;
  ctx.beginPath();
  ctx.ellipse(patchCenterX, groundY + 1, actualPatchLen * 0.54, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Kräftiger Bodenstreifen der beleuchteten Fläche
  ctx.strokeStyle = style.color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftHitX + 1, groundY);
  ctx.lineTo(rightHitX - 1, groundY);
  ctx.stroke();

  // Einfallswinkel-Bogen am linken Auftreffpunkt
  const arcR = Math.min(28, actualPatchLen * 0.45);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(leftHitX, groundY, arcR, Math.PI, Math.PI + alphaRad);
  ctx.stroke();

  // Maßklammer unter der beleuchteten Fläche
  const bracketY = groundY + 13;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftHitX, bracketY - 4);
  ctx.lineTo(leftHitX, bracketY);
  ctx.lineTo(rightHitX, bracketY);
  ctx.lineTo(rightHitX, bracketY - 4);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `Beleuchtete Fläche: ${formatNumDE(areaFactor, 1)}× (${intensityPct} % Wärme/m²)`,
    Math.min(w - 95, Math.max(95, patchCenterX)),
    Math.min(h - 5, bracketY + 12)
  );

  // Sommer/Winter-Kurzvergleich oben rechts
  ctx.textAlign = 'right';
  ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillStyle = style.key === 'summer' ? '#fde047' : 'rgba(250, 204, 21, 0.6)';
  ctx.fillText('Sommer: 60,4° · 87 %', w - 8, 15);
  ctx.fillStyle = style.key === 'winter' ? '#93c5fd' : 'rgba(147, 197, 253, 0.6)';
  ctx.fillText('Winter: 13,4° · 23 %', w - 8, 28);
}

/**
 * Initialisiert und steuert beide Didaktik-Fenster in der Weltraum-Ansicht.
 */
export function createDidacticPanels() {
  const angleCanvas = document.getElementById('didactic-angle-canvas');
  const surfaceCanvas = document.getElementById('didactic-surface-canvas');
  const angleBadge = document.getElementById('didactic-angle-badge');
  const angleCaption = document.getElementById('didactic-angle-caption');
  const surfaceBadge = document.getElementById('didactic-surface-badge');
  const surfaceCaption = document.getElementById('didactic-surface-caption');

  let lastDeclination = null;

  function render(declinationDeg) {
    lastDeclination = declinationDeg;
    const elevationDeg = Math.max(
      1,
      90 - Math.abs(DELMENHORST_LAT_DEG - declinationDeg)
    );
    const sinA = Math.sin(elevationDeg * DEG2RAD);
    const areaFactor = 1 / Math.max(0.05, sinA);
    const intensityPct = Math.round(sinA * 100);
    const style = getSeasonStyle(declinationDeg);

    if (angleBadge) {
      angleBadge.textContent = `${formatNumDE(elevationDeg, 1)}° · ${style.badge}`;
      angleBadge.style.borderColor = style.color;
      angleBadge.style.color = style.color;
    }
    if (angleCaption) {
      angleCaption.textContent = style.angleNote;
    }
    if (surfaceBadge) {
      surfaceBadge.textContent = `${intensityPct} % · ${formatNumDE(areaFactor, 1)}× Fläche`;
      surfaceBadge.style.borderColor = style.color;
      surfaceBadge.style.color = style.color;
    }
    if (surfaceCaption) {
      surfaceCaption.textContent = style.surfaceNote;
    }

    if (angleCanvas) drawAngleWindow(angleCanvas, declinationDeg, elevationDeg, style);
    if (surfaceCanvas) drawSurfaceWindow(surfaceCanvas, elevationDeg, areaFactor, intensityPct, style);
  }

  function resize() {
    if (lastDeclination !== null) {
      render(lastDeclination);
    }
  }

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(resize);
    if (angleCanvas) ro.observe(angleCanvas);
    if (surfaceCanvas) ro.observe(surfaceCanvas);
  }
  window.addEventListener('resize', resize);

  return { update: render, resize };
}
