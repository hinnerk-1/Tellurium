/**
 * Himmelskörper, Shader, Textur-Loader (mit Fallback) und didaktische Hilfslinien
 * für das interaktive 3D-Tellurium (KC Niedersachsen NW 5/6).
 */

import * as THREE from '../vendor/three/three.module.min.js';
import {
  createEarthDayFallback,
  createEarthSpecularFallback,
  createEarthBumpFallback,
  createEarthCloudsFallback,
  createEarthNightFallback,
  createMoonFallback,
  createSunFallback,
  createSunGlowTexture,
  createStarSpriteTexture,
  createLabelSprite,
} from './fallbacks.js';

// Physikalische & visuelle Konstanten (Maßstabsverzerrung im Modellkritik-Overlay dokumentiert!)
export const MODEL = {
  SUN_RADIUS: 3.2,
  EARTH_ORBIT_RADIUS: 19.0,
  EARTH_RADIUS: 1.65,
  MOON_ORBIT_RADIUS: 4.4,
  MOON_RADIUS: 0.44,
  EARTH_AXIAL_TILT_DEG: 23.5,
  MOON_ORBIT_TILT_DEG: 5.145,
  YEAR_DAYS: 365,
  MOON_SIDEREAL_DAYS: 27.32166,
  SPHERE_SEGMENTS: 64, // Hohe Konturenschärfe bei iPad-tauglicher Geometrie
};

/**
 * Exakte Jahreszeiten-Ankerpunkte (Tag im Jahr -> Bahn-Winkel im Bogenmaß).
 * Nordpol zeigt dauerhaft Richtung +X (23,5° geneigt):
 *  - 21. Dez (Tag 355): θ = 0      -> Erde bei (+R, 0, 0), Nordpol von Sonne weggeneigt (Nord-Winter)
 *  - 21. März (Tag 80): θ = π/2    -> Erde bei (0, 0, -R), Tagundnachtgleiche (Frühling)
 *  - 21. Juni (Tag 172): θ = π     -> Erde bei (-R, 0, 0), Nordpol zur Sonne geneigt (Nord-Sommer)
 *  - 23. Sept (Tag 266): θ = 3π/2  -> Erde bei (0, 0, +R), Tagundnachtgleiche (Herbst)
 */
export const SEASON_MARKERS = [
  {
    id: 'spring',
    day: 80,
    dateLabel: '21. März',
    title: 'Frühlingsbeginn',
    subtext: 'Tagundnachtgleiche',
    angle: Math.PI * 0.5,
    accent: '#4ade80',
  },
  {
    id: 'summer',
    day: 172,
    dateLabel: '21. Juni',
    title: 'Sommerbeginn',
    subtext: 'Sommersonnenwende',
    angle: Math.PI,
    accent: '#facc15',
  },
  {
    id: 'autumn',
    day: 266,
    dateLabel: '23. Sept.',
    title: 'Herbstbeginn',
    subtext: 'Tagundnachtgleiche',
    angle: Math.PI * 1.5,
    accent: '#fb923c',
  },
  {
    id: 'winter',
    day: 355,
    dateLabel: '21. Dez.',
    title: 'Winterbeginn',
    subtext: 'Wintersonnenwende',
    angle: 0,
    accent: '#60a5fa',
  },
];

/**
 * Rechnet den kontinuierlichen Jahrestag (1..365.999) stückweise exakt in den
 * Ekliptik-Bahnwinkel θ ∈ [0, 2π) um, sodass alle 4 Jahreszeiten-Termine genau auf
 * 0°, 90°, 180° und 270° liegen.
 */
export function dayOfYearToOrbitAngle(dayOfYear) {
  // Normiere auf [1, 366)
  let d = ((dayOfYear - 1) % MODEL.YEAR_DAYS + MODEL.YEAR_DAYS) % MODEL.YEAR_DAYS + 1;

  // Offset ab Wintersonnenwende (Tag 355 -> 0)
  const anchors = [
    { d: 0, a: 0 },                    // Tag 355 (21. Dez)
    { d: 90, a: Math.PI * 0.5 },       // Tag 80  (21. März)
    { d: 182, a: Math.PI },            // Tag 172 (21. Juni)
    { d: 276, a: Math.PI * 1.5 },      // Tag 266 (23. Sept)
    { d: 365, a: Math.PI * 2 },        // Tag 355 (21. Dez)
  ];

  const shifted = (d - 355 + MODEL.YEAR_DAYS) % MODEL.YEAR_DAYS;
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

/**
 * Berechnet den subsolaren Breitengrad (Sonnendeklination in Grad, -23.5° bis +23.5°).
 */
export function getSubsolarLatitudeDeg(dayOfYear) {
  const theta = dayOfYearToOrbitAngle(dayOfYear);
  const tiltRad = THREE.MathUtils.degToRad(MODEL.EARTH_AXIAL_TILT_DEG);
  // N · S = -sin(23.5°) * cos(θ)
  const sinDec = -Math.sin(tiltRad) * Math.cos(theta);
  return THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(sinDec, -1, 1)));
}

/**
 * Konvertiert klassische Specular-Maps (Ozean = weiß, Land = schwarz) bei Bedarf
 * automatisch in PBR-Roughness-Maps (Ozean = glänzend/dunkel, Land = matt/hell).
 */
function normalizeRoughnessImage(image) {
  const w = Math.min(image.width || 1024, 2048);
  const h = Math.min(image.height || 512, 1024);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Mittlere Helligkeit bestimmen (~71 % der Erde sind Ozean)
  let sum = 0;
  let samples = 0;
  for (let i = 0; i < data.length; i += 64) {
    sum += data[i];
    samples++;
  }
  const mean = sum / Math.max(samples, 1);
  const invert = mean > 128; // Typische Specular-Map: Ozean hell -> invertieren

  for (let i = 0; i < data.length; i += 4) {
    const raw = data[i] / 255;
    const rough = invert ? 1 - raw : raw;
    // Sinnvoller PBR-Bereich: Ozean ~0.22 (glänzend), Land ~0.92 (matt)
    const mapped = Math.round((0.22 + rough * 0.7) * 255);
    data[i] = mapped;
    data[i + 1] = mapped;
    data[i + 2] = mapped;
    data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Lädt eine lokale Textur mit sofortigem prozeduralem Fallback.
 * Fehlende Dateien (404) werden lautlos abgefangen, ohne die Konsole abstürzen zu lassen.
 */
function loadLocalTexture(url, fallbackFactory, options = {}, onLoaded) {
  const { colorSpace = null, normalizeSpecular = false } = options;
  const fallbackTex = fallbackFactory();
  if (colorSpace) fallbackTex.colorSpace = colorSpace;

  // Asynchron prüfen, ob lokale .webp-Datei existiert (0 externe Requests!)
  fetch(url, { cache: 'default' })
    .then((res) => {
      if (!res.ok) return null;
      return res.blob();
    })
    .then((blob) => {
      if (!blob) return;
      const objUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        let tex;
        if (normalizeSpecular) {
          tex = normalizeRoughnessImage(img);
        } else {
          tex = new THREE.Texture(img);
          tex.needsUpdate = true;
          tex.anisotropy = 4;
          if (colorSpace) tex.colorSpace = colorSpace;
        }
        onLoaded(tex, fallbackTex);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
      };
      img.src = objUrl;
    })
    .catch(() => {
      // Stiller Fallback auf prozedurale Textur
    });

  return fallbackTex;
}

/** Erzeugt eine dünne Kreislinie in der XZ-Ebene */
function createCircleLine(radius, segments, color, opacity = 0.65, dashed = false) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = dashed
    ? new THREE.LineDashedMaterial({
        color,
        transparent: true,
        opacity,
        dashSize: 0.22,
        gapSize: 0.16,
      })
    : new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
      });
  const line = new THREE.Line(geom, mat);
  if (dashed) line.computeLineDistances();
  return line;
}

/** Erzeugt einen Breitenkreis-Ring (z. B. Äquator oder Wendekreis) auf einer Kugel */
function createLatitudeRing(sphereRadius, latDeg, color, tubeRadius = 0.016, opacity = 0.92) {
  const latRad = THREE.MathUtils.degToRad(latDeg);
  const ringRadius = (sphereRadius + 0.025) * Math.cos(latRad);
  const y = (sphereRadius + 0.025) * Math.sin(latRad);

  const geom = new THREE.TorusGeometry(ringRadius, tubeRadius, 12, 72);
  geom.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.y = y;
  return mesh;
}

/** Erzeugt den Standort-Pin für Delmenhorst (53,05° N, 8,65° O) direkt auf dem Erdglobus */
function createDelmenhorstPin(earthRadius) {
  const latRad = THREE.MathUtils.degToRad(53.0505);
  const lonRad = THREE.MathUtils.degToRad(8.6496);

  // Exakte SphereGeometry-Oberflächenkoordinaten für (lat, lon)
  const dir = new THREE.Vector3(
    Math.cos(latRad) * Math.cos(lonRad),
    Math.sin(latRad),
    -Math.cos(latRad) * Math.sin(lonRad)
  ).normalize();

  const pinGroup = new THREE.Group();
  const basePos = dir.clone().multiplyScalar(earthRadius + 0.01);
  pinGroup.position.copy(basePos);
  pinGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

  // Leuchtender Pin-Stab + Kopf
  const stemLen = 0.38;
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, stemLen, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  stem.position.y = stemLen * 0.5;
  pinGroup.add(stem);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  head.position.y = stemLen;
  pinGroup.add(head);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.05, 0.095, 20),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  pinGroup.add(ring);

  const label = createLabelSprite('Delmenhorst', {
    accent: '#ef4444',
    scale: 2.05,
    fontSize: 40,
  });
  label.position.set(0, stemLen + 0.34, 0);
  label.userData.baseScaleX = label.scale.x;
  label.userData.baseScaleY = label.scale.y;
  pinGroup.userData.labelSprite = label;
  pinGroup.add(label);

  return pinGroup;
}

/** Erzeugt die Erdachse (Stab + Nord-/Südpol-Markierungen) */
function createAxisHelper(earthRadius) {
  const group = new THREE.Group();
  const halfLen = earthRadius * 1.58;

  // Achsenstab
  const rodGeom = new THREE.CylinderGeometry(0.024, 0.024, halfLen * 2, 12);
  const rodMat = new THREE.MeshBasicMaterial({ color: 0xf87171 });
  const rod = new THREE.Mesh(rodGeom, rodMat);
  group.add(rod);

  // Nordpol-Pfeilspitze
  const coneGeom = new THREE.ConeGeometry(0.085, 0.24, 14);
  const northCone = new THREE.Mesh(coneGeom, new THREE.MeshBasicMaterial({ color: 0xfca5a5 }));
  northCone.position.y = halfLen + 0.08;
  group.add(northCone);

  // Südpol-Kappe
  const southCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x93c5fd })
  );
  southCap.position.y = -halfLen;
  group.add(southCap);

  // Kompakte N / S Beschriftung
  const nLabel = createLabelSprite('N', { accent: '#f87171', scale: 0.72, fontSize: 34 });
  nLabel.position.set(0, halfLen + 0.48, 0);
  group.add(nLabel);

  const sLabel = createLabelSprite('S', { accent: '#60a5fa', scale: 0.72, fontSize: 34 });
  sLabel.position.set(0, -halfLen - 0.36, 0);
  group.add(sLabel);

  return group;
}

/**
 * Erzeugt parallele Sonnenstrahlen-Hilfslinien Richtung Erde zur Visualisierung
 * des Einfallswinkels (zentraler Zenit-Strahl besonders hervorgehoben).
 */
function createSunRaysHelper(earthRadius) {
  const group = new THREE.Group();
  const yFactors = [-0.88, -0.58, -0.29, 0.0, 0.29, 0.58, 0.88];
  const rayStartX = earthRadius * 3.6;

  for (const f of yFactors) {
    const isCenter = Math.abs(f) < 0.01;
    const y = f * earthRadius;
    const hitX = Math.sqrt(Math.max(0, earthRadius * earthRadius - y * y)) + 0.04;
    const len = rayStartX - hitX;

    // Strahl-Schaft (dünner Zylinder für gute Sichtbarkeit auf iPads/Retina)
    const shaftRadius = isCenter ? 0.026 : 0.014;
    const shaftGeom = new THREE.CylinderGeometry(shaftRadius, shaftRadius, len - 0.22, 8);
    shaftGeom.rotateZ(Math.PI / 2);
    const shaftMat = new THREE.MeshBasicMaterial({
      color: isCenter ? 0xfde047 : 0xfbbf24,
      transparent: true,
      opacity: isCenter ? 0.95 : 0.65,
    });
    const shaft = new THREE.Mesh(shaftGeom, shaftMat);
    shaft.position.set(hitX + 0.22 + (len - 0.22) * 0.5, y, 0);
    group.add(shaft);

    // Pfeilspitze Richtung Erde (-X)
    const headGeom = new THREE.ConeGeometry(isCenter ? 0.085 : 0.055, 0.24, 10);
    headGeom.rotateZ(Math.PI / 2); // Spitze zeigt nach -X
    const head = new THREE.Mesh(
      headGeom,
      new THREE.MeshBasicMaterial({
        color: isCenter ? 0xfef08a : 0xfbbf24,
        transparent: true,
        opacity: isCenter ? 1.0 : 0.82,
      })
    );
    head.position.set(hitX + 0.12, y, 0);
    group.add(head);

    // Auftreffpunkt auf der Erdoberfläche
    if (isCenter) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      dot.position.set(hitX, y, 0);
      group.add(dot);
    }
  }

  return group;
}

/**
 * Erzeugt die 4 Jahreszeiten-Markierungen auf der Ekliptik-Umlaufbahn.
 */
function createSeasonMarkersHelper(orbitRadius) {
  const group = new THREE.Group();
  const labelSprites = [];

  for (const m of SEASON_MARKERS) {
    const x = orbitRadius * Math.cos(m.angle);
    const z = -orbitRadius * Math.sin(m.angle);

    // Markierungspunkt direkt auf der Ekliptik
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 16),
      new THREE.MeshBasicMaterial({ color: m.accent })
    );
    pin.position.set(x, 0, z);
    group.add(pin);

    // Kleiner Ring um den Markierungspunkt
    const halo = createCircleLine(0.46, 28, m.accent, 0.75, false);
    halo.position.set(x, 0.01, z);
    group.add(halo);

    // Beschriftungs-Sprite leicht außerhalb der Bahn (skaliert dynamisch nach Kamera- & Erdabstand)
    const outFactor = (orbitRadius + 3.9) / orbitRadius;
    const label = createLabelSprite(m.dateLabel, {
      subtext: m.title,
      accent: m.accent,
      scale: 6.4,
      fontSize: 38,
      subFontSize: 23,
    });
    label.position.set(x * outFactor, 1.65, z * outFactor);
    label.userData.baseScaleX = label.scale.x;
    label.userData.baseScaleY = label.scale.y;
    group.add(label);
    labelSprites.push(label);
  }

  group.userData.labelSprites = labelSprites;
  return group;
}

/**
 * Erzeugt die atmosphärische Streuungshülle (1,04 × Erdradius)
 * mit leichtgewichtigem GLSL-Fresnel-Shader (BackSide, AdditiveBlending).
 */
function createAtmosphereMesh(earthRadius) {
  const geom = new THREE.SphereGeometry(
    earthRadius * 1.04,
    MODEL.SPHERE_SEGMENTS,
    MODEL.SPHERE_SEGMENTS
  );

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunPosition;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 toSun = normalize(uSunPosition - vWorldPos);

        // Auf BackSide ist dot(n, viewDir) <= 0; am äußeren Rand 0, am Erdhorizont ~ -0.27
        float rim = clamp(-dot(n, viewDir), 0.0, 1.0);
        float fresnel = smoothstep(0.0, 0.34, rim) * pow(clamp(rim * 2.55, 0.0, 1.0), 1.65);

        // Sonnenseite leuchtet kräftiger blau, Nachtseite nur zarter Dämmerungssaum
        float sunSide = smoothstep(-0.35, 0.45, dot(n, toSun));
        float intensity = fresnel * mix(0.14, 0.95, sunSide);

        vec3 dayColor = vec3(0.36, 0.72, 1.0);
        vec3 twilightColor = vec3(0.18, 0.42, 0.85);
        vec3 color = mix(twilightColor, dayColor, sunSide);

        gl_FragColor = vec4(color * intensity, intensity);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
  });

  return new THREE.Mesh(geom, mat);
}

/**
 * Erzeugt einen helleren, tiefenreichen Weltraum-Hintergrund (tiefes Saphir-/Indigoblau
 * mit zartem Milchstraßen-Band) plus weich leuchtende Sterne ohne externe Texturen.
 */
function createStarfield() {
  const group = new THREE.Group();

  // 1. Kosmische Hintergrund-Kuppel (heller, plastischer Weltraum mit Milchstraßen-Schimmer)
  const spaceDome = new THREE.Mesh(
    new THREE.SphereGeometry(260, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }
        void main() {
          vec3 d = normalize(vDir);
          // Sanfter Basisverlauf: helleres Mitternachts-Indigo statt tiefschwarz
          vec3 deepBlue = vec3(0.055, 0.09, 0.175);
          vec3 horizonNebula = vec3(0.095, 0.155, 0.285);
          vec3 col = mix(deepBlue, horizonNebula, exp(-abs(d.y) * 2.4));

          // Schräges Milchstraßen-Band mit zarter Nebelstruktur
          vec3 mwAxis = normalize(vec3(0.32, 0.85, -0.42));
          float band = exp(-pow(dot(d, mwAxis) * 3.4, 2.0));
          float n1 = noise(d * 5.5);
          float n2 = noise(d * 11.5);
          float cloud = n1 * 0.65 + n2 * 0.35;
          vec3 mwColor = mix(vec3(0.14, 0.22, 0.40), vec3(0.24, 0.32, 0.52), cloud);
          col += mwColor * band * (0.42 + 0.58 * cloud);

          // Dezente warme/türkise Tiefenraum-Akzente
          float accent = smoothstep(0.55, 0.9, noise(d * 3.8 + 4.2));
          col += vec3(0.05, 0.08, 0.14) * accent;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  spaceDome.renderOrder = -20;
  group.add(spaceDome);

  // 2. Weiche runde Sterne (2000 Sterne in zwei Helligkeitsebenen)
  const starTex = createStarSpriteTexture();
  const makeStarLayer = (count, size, opacity, seedStart) => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    let seed = seedStart;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const r = 140 + rand() * 85;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = rand();
      const brightness = 0.68 + rand() * 0.32;
      if (tint < 0.28) {
        colors[i * 3] = 0.78 * brightness;
        colors[i * 3 + 1] = 0.89 * brightness;
        colors[i * 3 + 2] = 1.0 * brightness;
      } else if (tint > 0.8) {
        colors[i * 3] = 1.0 * brightness;
        colors[i * 3 + 1] = 0.91 * brightness;
        colors[i * 3 + 2] = 0.74 * brightness;
      } else {
        colors[i * 3] = brightness;
        colors[i * 3 + 1] = brightness;
        colors[i * 3 + 2] = brightness;
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      depthWrite: false,
    });
    return new THREE.Points(geom, mat);
  };

  group.add(makeStarLayer(1600, 1.35, 0.85, 421337));
  group.add(makeStarLayer(260, 2.55, 0.95, 819211));
  return group;
}

/**
 * Erzeugt das gesamte Sonne-Erde-Mond-System inklusive aller didaktischen Hilfselemente.
 */
export function createCelestialSystem(scene) {
  const root = new THREE.Group();
  scene.add(root);

  // Sternenhintergrund
  root.add(createStarfield());

  // --- 1. SONNE & KORONA-SPRITE ---
  const sunGroup = new THREE.Group();
  root.add(sunGroup);

  const sunGeom = new THREE.SphereGeometry(
    MODEL.SUN_RADIUS,
    MODEL.SPHERE_SEGMENTS,
    MODEL.SPHERE_SEGMENTS
  );
  const sunMat = new THREE.MeshBasicMaterial({
    color: 0xfff6e5,
  });
  sunMat.map = loadLocalTexture(
    './assets/textures/sun.webp',
    createSunFallback,
    { colorSpace: THREE.SRGBColorSpace },
    (tex, oldTex) => {
      sunMat.map = tex;
      sunMat.needsUpdate = true;
      oldTex.dispose();
    }
  );
  const sunMesh = new THREE.Mesh(sunGeom, sunMat);
  sunGroup.add(sunMesh);

  // Sonnen-Korona über Sprite + radialen Canvas-Verlauf (kein schwerer BloomPass!)
  const glowTex = createSunGlowTexture();
  const outerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffb347,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const outerGlow = new THREE.Sprite(outerGlowMat);
  outerGlow.scale.set(MODEL.SUN_RADIUS * 4.5, MODEL.SUN_RADIUS * 4.5, 1);
  sunGroup.add(outerGlow);

  const innerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xfff4cc,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const innerGlow = new THREE.Sprite(innerGlowMat);
  innerGlow.scale.set(MODEL.SUN_RADIUS * 2.75, MODEL.SUN_RADIUS * 2.75, 1);
  sunGroup.add(innerGlow);

  // Beleuchtung: PointLight im Sonnenzentrum (decay = 0) + aufgehelltes Weltraum-AmbientLight
  const sunLight = new THREE.PointLight(0xfff7ea, 3.4, 0, 0);
  sunLight.position.set(0, 0, 0);
  sunGroup.add(sunLight);

  const ambientLight = new THREE.AmbientLight(0x3a4e72, 0.52);
  scene.add(ambientLight);

  const spaceFill = new THREE.HemisphereLight(0x6c8cc4, 0x1c2842, 0.3);
  scene.add(spaceFill);

  // --- 2. EKLIPTIK-UMLAUFBAHN & JAHRESZEITEN-MARKIERUNGEN ---
  const eclipticOrbitLine = createCircleLine(MODEL.EARTH_ORBIT_RADIUS, 128, 0x7aa2d4, 0.68, false);
  root.add(eclipticOrbitLine);

  const seasonMarkersHelper = createSeasonMarkersHelper(MODEL.EARTH_ORBIT_RADIUS);
  root.add(seasonMarkersHelper);

  // --- 3. ERDE (mit konstanter 23,5°-Achsneigung im Raum!) ---
  // earthOrbitAnchor bewegt sich auf der Bahn, dreht sich aber NICHT mit!
  const earthOrbitAnchor = new THREE.Group();
  root.add(earthOrbitAnchor);

  // earthTiltGroup hält die feste 23,5°-Neigung Richtung +X bei
  const earthTiltGroup = new THREE.Group();
  earthTiltGroup.rotation.z = -THREE.MathUtils.degToRad(MODEL.EARTH_AXIAL_TILT_DEG);
  earthOrbitAnchor.add(earthTiltGroup);

  const earthGeom = new THREE.SphereGeometry(
    MODEL.EARTH_RADIUS,
    MODEL.SPHERE_SEGMENTS,
    MODEL.SPHERE_SEGMENTS
  );

  // Nachtlichter-Uniform für onBeforeCompile
  const nightUniforms = {
    uNightMap: { value: null },
    uNightIntensity: { value: 1.15 },
    uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
  };

  nightUniforms.uNightMap.value = loadLocalTexture(
    './assets/textures/earth_night.webp',
    createEarthNightFallback,
    { colorSpace: THREE.SRGBColorSpace },
    (tex, oldTex) => {
      nightUniforms.uNightMap.value = tex;
      oldTex.dispose();
    }
  );

  const earthMat = new THREE.MeshStandardMaterial({
    roughness: 1.0,
    metalness: 0.04,
    bumpScale: 0.03,
  });

  earthMat.map = loadLocalTexture(
    './assets/textures/earth_day.webp',
    createEarthDayFallback,
    { colorSpace: THREE.SRGBColorSpace },
    (tex, oldTex) => {
      earthMat.map = tex;
      earthMat.needsUpdate = true;
      oldTex.dispose();
    }
  );

  earthMat.roughnessMap = loadLocalTexture(
    './assets/textures/earth_specular.webp',
    createEarthSpecularFallback,
    { normalizeSpecular: true },
    (tex, oldTex) => {
      earthMat.roughnessMap = tex;
      earthMat.needsUpdate = true;
      oldTex.dispose();
    }
  );

  earthMat.bumpMap = loadLocalTexture(
    './assets/textures/earth_bump.webp',
    createEarthBumpFallback,
    {},
    (tex, oldTex) => {
      earthMat.bumpMap = tex;
      earthMat.needsUpdate = true;
      oldTex.dispose();
    }
  );

  // Nachtlichter auf der sonnenabgewandten Seite via onBeforeCompile einblenden
  earthMat.onBeforeCompile = (shader) => {
    shader.uniforms.uNightMap = nightUniforms.uNightMap;
    shader.uniforms.uNightIntensity = nightUniforms.uNightIntensity;
    shader.uniforms.uSunPosition = nightUniforms.uSunPosition;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vEarthWorldPos;
        varying vec3 vEarthWorldNormal;
        varying vec2 vNightUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vNightUv = uv;
        vec4 earthWorldPos = modelMatrix * vec4(transformed, 1.0);
        vEarthWorldPos = earthWorldPos.xyz;
        vEarthWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uNightMap;
        uniform float uNightIntensity;
        uniform vec3 uSunPosition;
        varying vec3 vEarthWorldPos;
        varying vec3 vEarthWorldNormal;
        varying vec2 vNightUv;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 toSunDir = normalize(uSunPosition - vEarthWorldPos);
        float sunDot = dot(normalize(vEarthWorldNormal), toSunDir);
        float nightMask = smoothstep(0.08, -0.22, sunDot);
        vec3 nightLights = texture2D(uNightMap, vNightUv).rgb;
        totalEmissiveRadiance += nightLights * nightMask * uNightIntensity;`
      );
  };
  earthMat.customProgramCacheKey = () => 'earth-night-lights-v1';

  const earthMesh = new THREE.Mesh(earthGeom, earthMat);
  earthTiltGroup.add(earthMesh);

  // Standort-Pin Delmenhorst (53,1° N, 8,6° O) dreht sich mit der Erde mit!
  const delmenhorstHelper = createDelmenhorstPin(MODEL.EARTH_RADIUS);
  earthMesh.add(delmenhorstHelper);

  // Wolkenschicht (1 % größer, leicht schneller rotierend)
  const cloudsGeom = new THREE.SphereGeometry(
    MODEL.EARTH_RADIUS * 1.01,
    MODEL.SPHERE_SEGMENTS,
    MODEL.SPHERE_SEGMENTS
  );
  const cloudsMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.38,
    roughness: 0.92,
    metalness: 0.0,
    depthWrite: false,
  });
  cloudsMat.alphaMap = loadLocalTexture(
    './assets/textures/earth_clouds.webp',
    createEarthCloudsFallback,
    {},
    (tex, oldTex) => {
      cloudsMat.alphaMap = tex;
      cloudsMat.needsUpdate = true;
      oldTex.dispose();
    }
  );
  const cloudsMesh = new THREE.Mesh(cloudsGeom, cloudsMat);
  earthTiltGroup.add(cloudsMesh);

  // Atmosphäre (1,04 × Erdradius, GLSL-Fresnel-Shader)
  const atmosphereMesh = createAtmosphereMesh(MODEL.EARTH_RADIUS);
  earthTiltGroup.add(atmosphereMesh);

  // --- 4. DIDAKTISCHE HILFSELEMENTE AN DER ERDE ---
  const axisHelper = createAxisHelper(MODEL.EARTH_RADIUS);
  earthTiltGroup.add(axisHelper);

  const equatorHelper = createLatitudeRing(MODEL.EARTH_RADIUS, 0, 0x38bdf8, 0.02, 0.95);
  earthTiltGroup.add(equatorHelper);

  const tropicsHelper = new THREE.Group();
  const northTropic = createLatitudeRing(
    MODEL.EARTH_RADIUS,
    MODEL.EARTH_AXIAL_TILT_DEG,
    0xf59e0b,
    0.015,
    0.9
  );
  const southTropic = createLatitudeRing(
    MODEL.EARTH_RADIUS,
    -MODEL.EARTH_AXIAL_TILT_DEG,
    0xf59e0b,
    0.015,
    0.9
  );
  tropicsHelper.add(northTropic, southTropic);
  earthTiltGroup.add(tropicsHelper);

  // Parallele Sonnenstrahlen (direkt im earthOrbitAnchor, dynamisch zur Sonne ausgerichtet)
  const sunRaysHelper = createSunRaysHelper(MODEL.EARTH_RADIUS);
  earthOrbitAnchor.add(sunRaysHelper);

  // --- 5. MOND (5° geneigte Bahnebene, ~27,3 Tage Umlaufzeit, gebundene Rotation) ---
  const moonOrbitTiltGroup = new THREE.Group();
  moonOrbitTiltGroup.rotation.x = THREE.MathUtils.degToRad(MODEL.MOON_ORBIT_TILT_DEG);
  earthOrbitAnchor.add(moonOrbitTiltGroup);

  const moonOrbitLine = createCircleLine(MODEL.MOON_ORBIT_RADIUS, 72, 0x94a3b8, 0.42, true);
  moonOrbitTiltGroup.add(moonOrbitLine);

  const moonPivot = new THREE.Group();
  moonOrbitTiltGroup.add(moonPivot);

  const moonGeom = new THREE.SphereGeometry(
    MODEL.MOON_RADIUS,
    MODEL.SPHERE_SEGMENTS,
    MODEL.SPHERE_SEGMENTS
  );
  const moonMat = new THREE.MeshStandardMaterial({
    roughness: 0.94,
    metalness: 0.0,
  });
  moonMat.map = loadLocalTexture(
    './assets/textures/moon.webp',
    createMoonFallback,
    { colorSpace: THREE.SRGBColorSpace },
    (tex, oldTex) => {
      moonMat.map = tex;
      moonMat.needsUpdate = true;
      oldTex.dispose();
    }
  );
  const moonMesh = new THREE.Mesh(moonGeom, moonMat);
  moonMesh.position.set(MODEL.MOON_ORBIT_RADIUS, 0, 0);
  // Gebundene Rotation: Die dem Betrachter/der Erde zugewandte Seite bleibt Richtung Erde gerichtet
  moonMesh.rotation.y = Math.PI;
  moonPivot.add(moonMesh);

  // Hilfs-Referenzen zum Ein-/Ausblenden
  const helpers = {
    axis: axisHelper,
    equator: equatorHelper,
    tropics: tropicsHelper,
    sunRays: sunRaysHelper,
    seasons: seasonMarkersHelper,
    delmenhorst: delmenhorstHelper,
  };

  // Standard-Zustand: alle didaktischen Hilfselemente sichtbar
  helpers.axis.visible = true;
  helpers.equator.visible = true;
  helpers.tropics.visible = true;
  helpers.sunRays.visible = true;
  helpers.seasons.visible = true;
  helpers.delmenhorst.visible = true;

  /**
   * Aktualisiert alle Positionen und Rotationen anhand der Simulationszeit.
   * @param {object} state - { dayOfYear, earthSpinRad, cloudDriftRad, moonPhaseDays, sunSpinRad }
   */
  function update(state) {
    const orbitAngle = dayOfYearToOrbitAngle(state.dayOfYear);

    // 1. Erde auf Ekliptik (gegen den Uhrzeigersinn von Norden betrachtet)
    const ex = MODEL.EARTH_ORBIT_RADIUS * Math.cos(orbitAngle);
    const ez = -MODEL.EARTH_ORBIT_RADIUS * Math.sin(orbitAngle);
    earthOrbitAnchor.position.set(ex, 0, ez);

    // 2. Erdrotation (West -> Ost, gegen den Uhrzeigersinn von Nordpol) & sanft driftende Wolken
    earthMesh.rotation.y = state.earthSpinRad;
    cloudsMesh.rotation.y = state.earthSpinRad * 1.04 + state.cloudDriftRad;

    // 3. Langsame Eigenrotation der Sonne
    sunMesh.rotation.y = state.sunSpinRad;

    // 4. Parallele Sonnenstrahlen exakt von der Sonne Richtung Erde ausrichten
    sunRaysHelper.rotation.y = orbitAngle + Math.PI;

    // 5. Mondumlauf (~27,32 Tage, gegen den Uhrzeigersinn auf 5°-geneigter Bahn)
    const moonAngle = (state.moonPhaseDays / MODEL.MOON_SIDEREAL_DAYS) * Math.PI * 2;
    moonPivot.rotation.y = moonAngle;
  }

  function getEarthWorldPosition(targetVec) {
    return earthOrbitAnchor.getWorldPosition(targetVec);
  }

  const _earthPos = new THREE.Vector3();
  const _moonPos = new THREE.Vector3();
  const _labelPos = new THREE.Vector3();

  /**
   * Passt die Größe der Datums-Sprites auf der Umlaufbahn (und Delmenhorst bei Extrem-Zoom)
   * dynamisch an Kamera- und Erdabstand an, sodass im Modus „Erde im Mittelpunkt“ kein
   * Datums-Label die Ansicht überlagert.
   */
  function updateLabelScales(camera, isEarthFocused = false) {
    earthOrbitAnchor.getWorldPosition(_earthPos);
    const seasonLabels = seasonMarkersHelper.userData.labelSprites || [];

    for (const label of seasonLabels) {
      label.getWorldPosition(_labelPos);
      const distCam = camera.position.distanceTo(_labelPos);
      const distEarth = _earthPos.distanceTo(_labelPos);
      const baseW = label.userData.baseScaleX || 6.4;
      const aspect = (label.userData.baseScaleY || baseW * 0.32) / baseW;

      // In der Übersicht große, gut lesbare Daten; im Nahbereich proportional begrenzen
      let width = THREE.MathUtils.clamp(distCam * 0.145, 0.75, baseW);

      if (isEarthFocused) {
        // Je näher die Erde am jeweiligen Jahreszeiten-Datum steht, desto kompakter bleibt das Label
        const proximityFactor = THREE.MathUtils.lerp(
          0.52,
          0.88,
          THREE.MathUtils.clamp((distEarth - 3.5) / 14.0, 0, 1)
        );
        width = Math.min(width, distCam * 0.135) * proximityFactor;
        width = Math.max(0.65, width);
      }

      label.scale.set(width, width * aspect, 1);
      label.material.opacity = isEarthFocused
        ? THREE.MathUtils.clamp((distCam - 2.2) / 3.5, 0.25, 0.92)
        : 1.0;
    }

    const delLabel = delmenhorstHelper.userData.labelSprite;
    if (delLabel) {
      delLabel.getWorldPosition(_labelPos);
      const distCam = camera.position.distanceTo(_labelPos);
      const baseW = delLabel.userData.baseScaleX || 2.05;
      const aspect = (delLabel.userData.baseScaleY || baseW * 0.22) / baseW;
      const width = Math.min(baseW, Math.max(0.75, distCam * 0.3));
      delLabel.scale.set(width, width * aspect, 1);
    }
  }

  /** Berechnet die aktuelle Mondphase aus der realen 3D-Sonne-Erde-Mond-Geometrie */
  function getMoonPhaseInfo() {
    earthOrbitAnchor.getWorldPosition(_earthPos);
    moonMesh.getWorldPosition(_moonPos);

    // Vektor Erde -> Sonne (Sonne im Ursprung) und Erde -> Mond in der Ekliptik (XZ)
    const sx = -_earthPos.x;
    const sz = -_earthPos.z;
    const sLen = Math.hypot(sx, sz) || 1;
    const mx = _moonPos.x - _earthPos.x;
    const mz = _moonPos.z - _earthPos.z;
    const mLen = Math.hypot(mx, mz) || 1;

    const usx = sx / sLen;
    const usz = sz / sLen;
    const umx = mx / mLen;
    const umz = mz / mLen;

    const dot = usx * umx + usz * umz;
    // Gegen den Uhrzeigersinn von +Y gesehen: 0° Neumond -> 90° Erstes Viertel -> 180° Vollmond -> 270° Letztes Viertel
    const crossY = usz * umx - usx * umz;
    let angleDeg = THREE.MathUtils.radToDeg(Math.atan2(crossY, dot));
    if (angleDeg < 0) angleDeg += 360;

    const illumination = (1 - Math.cos(THREE.MathUtils.degToRad(angleDeg))) * 0.5;
    const names = [
      'Neumond',
      'Zunehmende Sichel',
      'Erstes Viertel',
      'Zunehmender Mond',
      'Vollmond',
      'Abnehmender Mond',
      'Letztes Viertel',
      'Abnehmende Sichel',
    ];
    const phaseIndex = Math.round(angleDeg / 45) % 8;

    return {
      angleDeg,
      illumination,
      name: names[phaseIndex],
      waxing: angleDeg < 180,
    };
  }

  function setHelperVisible(key, visible) {
    if (helpers[key]) {
      helpers[key].visible = Boolean(visible);
    }
  }

  return {
    root,
    earthOrbitAnchor,
    earthTiltGroup,
    earthMesh,
    helpers,
    update,
    updateLabelScales,
    getEarthWorldPosition,
    getMoonPhaseInfo,
    setHelperVisible,
  };
}
