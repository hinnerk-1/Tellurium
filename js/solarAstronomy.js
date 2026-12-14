/**
 * Astronomische Berechnungen für die Horizontperspektive (Sonnenbahn, Höhe, Azimut,
 * Tageslänge, Auf-/Untergang und relatives Einstrahlungs-Flächenverhältnis).
 *
 * Koordinatensystem (passend zu js/igsDelmenhorst.js):
 *  - +X = Osten, -X = Westen
 *  - +Y = Oben (Zenit)
 *  - -Z = Norden, +Z = Süden
 *  - Azimut: 0° = Nord, 90° = Ost, 180° = Süd, 270° = West
 *
 * Verwendet wahre Sonnenzeit (12:00 Uhr = exakter Sonnenhöchststand / Kulmination)
 * für maximale didaktische Klarheit im Sek-I-Unterricht.
 */

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
export const OBLIQUITY_DEG = 23.5;

export const LATITUDE_PRESETS = [
  { id: 'delmenhorst', label: 'IGS Delmenhorst (53,1° N)', short: '53,1° N', lat: 53.050478 },
  { id: 'equator', label: 'Äquator (0,0°)', short: '0,0°', lat: 0.0 },
  { id: 'arctic', label: 'Polarkreis (66,6° N)', short: '66,6° N', lat: 66.56 },
  { id: 'capetown', label: 'Kapstadt (33,9° S)', short: '33,9° S', lat: -33.92 },
];

export const MONTHS_DE = [
  { name: 'Januar', short: 'Jan.', days: 31 },
  { name: 'Februar', short: 'Feb.', days: 28 },
  { name: 'März', short: 'März', days: 31 },
  { name: 'April', short: 'Apr.', days: 30 },
  { name: 'Mai', short: 'Mai', days: 31 },
  { name: 'Juni', short: 'Juni', days: 30 },
  { name: 'Juli', short: 'Juli', days: 31 },
  { name: 'August', short: 'Aug.', days: 31 },
  { name: 'September', short: 'Sept.', days: 30 },
  { name: 'Oktober', short: 'Okt.', days: 31 },
  { name: 'November', short: 'Nov.', days: 30 },
  { name: 'Dezember', short: 'Dez.', days: 31 },
];

export function formatDayOfYearDE(dayFloat, shortMonth = false) {
  let d = Math.floor(((dayFloat - 1) % 365 + 365) % 365) + 1;
  for (const m of MONTHS_DE) {
    if (d <= m.days) return `${d}. ${shortMonth ? m.short : m.name}`;
    d -= m.days;
  }
  return '31. Dez.';
}

export function formatHoursHHMM(hours) {
  const norm = ((hours % 24) + 24) % 24;
  let totalMin = Math.round(norm * 60);
  if (totalMin >= 1440) totalMin = 0;
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDurationHM(hours) {
  if (hours <= 0.01) return '0 h 00 min (Polarnacht)';
  if (hours >= 23.99) return '24 h 00 min (Polartag)';
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

export function compassLabelDE(azimuthDeg) {
  const dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((azimuthDeg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

/**
 * Stückweise exakter Ekliptik-Winkel (identisch zum 3D-Tellurium):
 * 21. Dez (355) -> 0°, 21. März (80) -> 90°, 21. Juni (172) -> 180°, 23. Sept (266) -> 270°.
 */
export function dayToOrbitAngleRad(dayOfYear) {
  const d = ((dayOfYear - 1) % 365 + 365) % 365 + 1;
  const anchors = [
    { d: 0, a: 0 },
    { d: 90, a: Math.PI * 0.5 },
    { d: 182, a: Math.PI },
    { d: 276, a: Math.PI * 1.5 },
    { d: 365, a: Math.PI * 2 },
  ];
  const shifted = (d - 355 + 365) % 365;
  for (let i = 0; i < anchors.length - 1; i++) {
    const a0 = anchors[i];
    const a1 = anchors[i + 1];
    if (shifted >= a0.d && shifted <= a1.d) {
      const t = (shifted - a0.d) / (a1.d - a0.d);
      return a0.a + t * (a1.a - a0.a);
    }
  }
  return 0;
}

/** Sonnendeklination δ in Grad (-23,5° bis +23,5°) */
export function getSolarDeclinationDeg(dayOfYear) {
  const theta = dayToOrbitAngleRad(dayOfYear);
  const sinDec = -Math.sin(OBLIQUITY_DEG * DEG2RAD) * Math.cos(theta);
  return Math.asin(Math.max(-1, Math.min(1, sinDec))) * RAD2DEG;
}

/**
 * Berechnet den exakten Sonnenstand für (Breitengrad, Tag im Jahr, wahre Sonnenzeit).
 * Gibt sowohl Winkel (elevationDeg, azimuthDeg) als auch den normierten 3D-Richtungsvektor
 * (x = Ost, y = Oben, z = Süd) sowie relative Einstrahlungsintensität und Flächenfaktor zurück.
 */
export function computeSunPosition(latDeg, dayOfYear, solarTimeHours) {
  const phi = latDeg * DEG2RAD;
  const decDeg = getSolarDeclinationDeg(dayOfYear);
  const delta = decDeg * DEG2RAD;
  const H = (solarTimeHours - 12.0) * 15.0 * DEG2RAD;

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinDec = Math.sin(delta);
  const cosDec = Math.cos(delta);
  const sinH = Math.sin(H);
  const cosH = Math.cos(H);

  const up = sinPhi * sinDec + cosPhi * cosDec * cosH;
  const east = -cosDec * sinH;
  const north = cosPhi * sinDec - sinPhi * cosDec * cosH;

  const clampedUp = Math.max(-1, Math.min(1, up));
  const elevationDeg = Math.asin(clampedUp) * RAD2DEG;
  const azimuthDeg = (Math.atan2(east, north) * RAD2DEG + 360) % 360;

  // Relatives Einstrahlungs- & Flächenverhältnis (Taschenlampen-Prinzip: I_rel = sin(h))
  const intensity = clampedUp > 0 ? clampedUp : 0;
  const areaFactor = clampedUp > 0.04 ? 1 / clampedUp : null;

  return {
    declinationDeg: decDeg,
    elevationDeg,
    azimuthDeg,
    intensity,
    areaFactor,
    // Normierter Richtungsvektor im Three.js-Weltkoordinatensystem (+X=Ost, +Y=Oben, +Z=Süd)
    dir: { x: east, y: clampedUp, z: -north },
  };
}

/**
 * Berechnet Tageslänge, Sonnenauf- und -untergangszeit sowie Auf-/Untergangs-Azimut.
 */
export function computeDaySummary(latDeg, dayOfYear) {
  const phi = latDeg * DEG2RAD;
  const decDeg = getSolarDeclinationDeg(dayOfYear);
  const delta = decDeg * DEG2RAD;

  // Mittagshöhe (H = 0)
  const noon = computeSunPosition(latDeg, dayOfYear, 12.0);
  const cosH0 = -Math.tan(phi) * Math.tan(delta);

  if (cosH0 <= -1) {
    return {
      status: 'polar_day',
      dayLengthHours: 24,
      sunriseHour: null,
      sunsetHour: null,
      sunriseAzimuthDeg: null,
      sunsetAzimuthDeg: null,
      noonElevationDeg: noon.elevationDeg,
      noonAzimuthDeg: noon.azimuthDeg,
      declinationDeg: decDeg,
    };
  }
  if (cosH0 >= 1) {
    return {
      status: 'polar_night',
      dayLengthHours: 0,
      sunriseHour: null,
      sunsetHour: null,
      sunriseAzimuthDeg: null,
      sunsetAzimuthDeg: null,
      noonElevationDeg: noon.elevationDeg,
      noonAzimuthDeg: noon.azimuthDeg,
      declinationDeg: decDeg,
    };
  }

  const h0Deg = Math.acos(cosH0) * RAD2DEG;
  const halfDayHours = h0Deg / 15.0;
  const sunriseHour = 12.0 - halfDayHours;
  const sunsetHour = 12.0 + halfDayHours;
  const risePos = computeSunPosition(latDeg, dayOfYear, sunriseHour);
  const setPos = computeSunPosition(latDeg, dayOfYear, sunsetHour);

  return {
    status: 'normal',
    dayLengthHours: halfDayHours * 2,
    sunriseHour,
    sunsetHour,
    sunriseAzimuthDeg: risePos.azimuthDeg,
    sunsetAzimuthDeg: setPos.azimuthDeg,
    noonElevationDeg: noon.elevationDeg,
    noonAzimuthDeg: noon.azimuthDeg,
    declinationDeg: decDeg,
  };
}

/**
 * Erzeugt die 3D-Punkte eines vollständigen Tages-Sonnenbogens auf der Himmelskuppel (r = domeRadius).
 * Gibt getrennte Punktlisten oberhalb des Horizonts (Tagbogen) zurück.
 */
export function sampleSunArcPoints(latDeg, dayOfYear, domeRadius, samples = 144) {
  const above = [];
  const all = [];

  for (let i = 0; i <= samples; i++) {
    const hour = (i / samples) * 24;
    const p = computeSunPosition(latDeg, dayOfYear, hour);
    const pt = {
      x: p.dir.x * domeRadius,
      y: p.dir.y * domeRadius,
      z: p.dir.z * domeRadius,
      hour,
      elevationDeg: p.elevationDeg,
    };
    all.push(pt);
  }

  // Exakte Segmente oberhalb y >= 0 mit sauberer Horizont-Interpolation (y = 0)
  let currentSegment = [];
  for (let i = 0; i < all.length; i++) {
    const curr = all[i];
    const prev = i > 0 ? all[i - 1] : null;

    if (prev && prev.y < 0 && curr.y >= 0) {
      const t = (0 - prev.y) / (curr.y - prev.y);
      currentSegment.push({
        x: prev.x + t * (curr.x - prev.x),
        y: 0.3,
        z: prev.z + t * (curr.z - prev.z),
      });
    }

    if (curr.y >= 0) {
      currentSegment.push({ x: curr.x, y: Math.max(0.3, curr.y), z: curr.z });
    } else if (prev && prev.y >= 0) {
      const t = (0 - prev.y) / (curr.y - prev.y);
      currentSegment.push({
        x: prev.x + t * (curr.x - prev.x),
        y: 0.3,
        z: prev.z + t * (curr.z - prev.z),
      });
      if (currentSegment.length >= 2) above.push(currentSegment);
      currentSegment = [];
    }
  }
  if (currentSegment.length >= 2) above.push(currentSegment);

  return above;
}
