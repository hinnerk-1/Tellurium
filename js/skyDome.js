/**
 * 3D-Himmelskuppel, dynamischer Tages-/Nacht-Himmel, Jahreszeiten-Sonnenbögen,
 * Auf-/Untergangsmarker und Einfallswinkel-Lichtbündel („Taschenlampen-Prinzip“)
 * für die Horizontperspektive rund um die IGS Delmenhorst.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { createSunGlowTexture, createStarSpriteTexture, createLabelSprite } from './fallbacks.js';
import {
  computeSunPosition,
  computeDaySummary,
  sampleSunArcPoints,
} from './solarAstronomy.js';

/** Erzeugt eine runde Tube-Kurve aus 3D-Punkten (besser sichtbar auf Retina/iPads als 1px-Linien) */
function createArcMeshesFromSegments(segments, radius, color, opacity = 0.9) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    depthWrite: false,
  });

  for (const pts of segments) {
    if (pts.length < 2) continue;
    const vecs = pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const tubularSegments = Math.max(24, Math.min(120, pts.length * 2));
    const geom = new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.renderOrder = 15;
    group.add(mesh);
  }
  return group;
}

function disposeGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}

/** Dynamische Himmels-Atmosphärenkuppel mit Sonnen-Streulicht, leichten Cirruswolken & Sternen */
function createSkyAtmosphere() {
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0, 0.7, 0.7) },
    uZenithColor: { value: new THREE.Color(0x1f62b5) },
    uHorizonColor: { value: new THREE.Color(0xa6d8fa) },
    uGroundColor: { value: new THREE.Color(0x132238) },
    uTwilightColor: { value: new THREE.Color(0xff8e47) },
    uTwilightStrength: { value: 0.0 },
    uDayFactor: { value: 1.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uTwilightColor;
      uniform float uTwilightStrength;
      uniform float uDayFactor;
      varying vec3 vWorldDir;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm2(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        vec3 s = normalize(uSunDir);
        float h = d.y;

        vec3 sky;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.52);
          sky = mix(uHorizonColor, uZenithColor, t);

          // Mie-Streulicht / atmosphärischer Sonnenschein um die Sonne herum
          float sunCos = max(dot(d, s), 0.0);
          vec3 haloCol = mix(vec3(1.0, 0.78, 0.48), vec3(1.0, 0.96, 0.86), uDayFactor);
          sky += haloCol * (0.28 * pow(sunCos, 6.0) + 0.45 * pow(sunCos, 42.0)) * smoothstep(-0.08, 0.14, s.y);

          // Warmer Dämmerungs-Horizont Richtung Sonne
          float sunAlign = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(s.x, 0.0, s.z))), 0.0);
          float horizonBand = exp(-h * 4.8);
          sky = mix(sky, uTwilightColor, uTwilightStrength * horizonBand * (0.35 + 0.65 * pow(sunAlign, 2.0)));

          // Zarte hohe Cirrus-Schleierwolken am Tageshimmel
          if (h > 0.04 && uDayFactor > 0.05) {
            vec2 cloudUv = d.xz / (h + 0.22) * 1.45;
            float cl = fbm2(cloudUv + vec2(2.4, -1.7));
            float wisp = smoothstep(0.56, 0.84, cl) * smoothstep(0.04, 0.25, h) * (1.0 - smoothstep(0.65, 0.98, h));
            vec3 cloudCol = mix(vec3(1.0, 0.84, 0.68), vec3(0.98, 0.99, 1.0), uDayFactor);
            sky = mix(sky, cloudCol, wisp * 0.34 * uDayFactor);
          }
        } else {
          float g = smoothstep(0.0, 0.35, -h);
          sky = mix(uHorizonColor * 0.9, uGroundColor, g);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(920, 36, 24), mat);
  mesh.renderOrder = -10;

  // Weiche runde Sterne (blenden bei Nacht sanft ein)
  const starCount = 1100;
  const positions = new Float32Array(starCount * 3);
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const u = rand();
    const y = 0.04 + u * 0.96;
    const rHoriz = Math.sqrt(Math.max(0, 1 - y * y));
    const R = 860;
    positions[i * 3] = Math.cos(theta) * rHoriz * R;
    positions[i * 3 + 1] = y * R;
    positions[i * 3 + 2] = Math.sin(theta) * rHoriz * R;
  }
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe6f0ff,
    map: createStarSpriteTexture(),
    size: 5.5,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeom, starMat);
  stars.renderOrder = -9;

  return { mesh, stars, uniforms, starMat };
}

/** Dezentes Himmels-Gradnetz (30°-, 60°-Höhenkreise + Meridian N–Zenit–S + Zenit-Marker) */
function createCelestialGrid(radius) {
  const group = new THREE.Group();
  const gridMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const meridianMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  // Höhenkreise bei 30° und 60°
  for (const deg of [30, 60]) {
    const rad = THREE.MathUtils.degToRad(deg);
    const r = Math.cos(rad) * radius;
    const y = Math.sin(rad) * radius;
    const pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }

  // Meridian (Nord -> Zenit -> Süd) und Erster Vertikal (Ost -> Zenit -> West)
  const makeArch = (axis, mat) => {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI; // 0 .. π
      const h = Math.sin(a) * radius;
      const horiz = Math.cos(a) * radius;
      pts.push(
        axis === 'NS'
          ? new THREE.Vector3(0, h, horiz)
          : new THREE.Vector3(horiz, h, 0)
      );
    }
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  };
  group.add(makeArch('NS', meridianMat));
  group.add(makeArch('EW', gridMat));

  // Zenit-Punkt (90°)
  const zenithDot = new THREE.Mesh(
    new THREE.SphereGeometry(2.0, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  zenithDot.position.set(0, radius, 0);
  group.add(zenithDot);

  const zenithLabel = createLabelSprite('Zenit (90°)', {
    accent: '#38bdf8',
    scale: 24,
    fontSize: 28,
  });
  zenithLabel.position.set(0, radius + 12, 0);
  group.add(zenithLabel);

  return group;
}

/**
 * Exakte Schrägschnitt-Lichtsäule („Taschenlampen-Prinzip“):
 *  - Oben: immer echter Kreis mit konstantem Radius R = 2,0 m (konstante Energie/Lichtmenge).
 *  - Seitenwände: exakt parallel zur Sonnenrichtung.
 *  - Unten: schließt millimetergenau bündig auf der horizontalen Ebene y = 0 mit der
 *    projizierten Boden-Ellipse (Halbachsen R × R/sin(h)) ab – kein Schweben, kein Eintauchen.
 *  - Kompakt (19 m Länge), schneidet niemals durch Schulgebäude oder Schattenstab.
 *  - Inklusive halbtransparentem Einfallswinkel-Sektor (∡ h) zwischen Boden und Strahlachse.
 */
function createSolarBeamHelper(targetPos) {
  const group = new THREE.Group();
  group.position.set(targetPos.x, 0.13, targetPos.z);

  const pivot = new THREE.Group();
  group.add(pivot);

  const R = 2.0; // Konstante Bündel-Halbbreite (Ø 4 m)
  const L = 19.0; // Kompakte Länge entlang der Sonnenrichtung
  const SEG = 48;

  // 1. Schräg geschnittener Lichtzylinder (dynamische Vertex-Positionen, 0 Re-Allokation pro Frame)
  const sidePos = new Float32Array((SEG + 1) * 2 * 3);
  const sideIndices = [];
  for (let i = 0; i < SEG; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = (i + 1) * 2;
    const t1 = b1 + 1;
    sideIndices.push(b0, b1, t1, b0, t1, t0);
  }
  const sideGeom = new THREE.BufferGeometry();
  sideGeom.setAttribute('position', new THREE.BufferAttribute(sidePos, 3));
  sideGeom.setIndex(sideIndices);

  const sideMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sideMesh = new THREE.Mesh(sideGeom, sideMat);
  sideMesh.renderOrder = 18;
  pivot.add(sideMesh);

  // 2. Oberer Kreisring (zeigt sichtbar den konstanten runden Querschnitt oben!)
  const topRingPos = new Float32Array((SEG + 1) * 3);
  const topRingGeom = new THREE.BufferGeometry();
  topRingGeom.setAttribute('position', new THREE.BufferAttribute(topRingPos, 3));
  const topRing = new THREE.Line(
    topRingGeom,
    new THREE.LineBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  topRing.renderOrder = 20;
  pivot.add(topRing);

  // 3. Beleuchtete Boden-Ellipse exakt bei y = 0 (bündig mit unterem Rand des Zylinders!)
  const spotGeom = new THREE.CircleGeometry(R, SEG);
  spotGeom.rotateX(-Math.PI / 2);
  const spotMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const spotMesh = new THREE.Mesh(spotGeom, spotMat);
  spotMesh.renderOrder = 8;
  pivot.add(spotMesh);

  // Kontur der Boden-Ellipse
  const botRingPos = new Float32Array((SEG + 1) * 3);
  const botRingGeom = new THREE.BufferGeometry();
  botRingGeom.setAttribute('position', new THREE.BufferAttribute(botRingPos, 3));
  const botRing = new THREE.Line(
    botRingGeom,
    new THREE.LineBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  botRing.renderOrder = 9;
  pivot.add(botRing);

  // 4. Mittige Strahlachse + Boden-Referenzlinie + klarer Einfallswinkel-Sektor (∡ h)
  const centerRayPos = new Float32Array(2 * 3);
  const centerRayGeom = new THREE.BufferGeometry();
  centerRayGeom.setAttribute('position', new THREE.BufferAttribute(centerRayPos, 3));
  const centerRay = new THREE.Line(
    centerRayGeom,
    new THREE.LineBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  centerRay.renderOrder = 21;
  pivot.add(centerRay);

  const sectorRadius = 7.2;
  const sectorSteps = 24;
  // Gefüllter transparenter Winkel-Sektor (Triangle Fan ab Ursprung)
  const sectorPos = new Float32Array((sectorSteps + 2) * 3);
  const sectorIdx = [];
  for (let i = 1; i <= sectorSteps; i++) {
    sectorIdx.push(0, i, i + 1);
  }
  const sectorGeom = new THREE.BufferGeometry();
  sectorGeom.setAttribute('position', new THREE.BufferAttribute(sectorPos, 3));
  sectorGeom.setIndex(sectorIdx);
  const sectorMesh = new THREE.Mesh(
    sectorGeom,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  sectorMesh.renderOrder = 19;
  pivot.add(sectorMesh);

  // Klarer Außenbogen des Winkel-Sektors + horizontale Grundlinie
  const arcPos = new Float32Array((sectorSteps + 1) * 3);
  const arcGeom = new THREE.BufferGeometry();
  arcGeom.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
  const angleArc = new THREE.Line(
    arcGeom,
    new THREE.LineBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    })
  );
  angleArc.renderOrder = 22;
  pivot.add(angleArc);

  const baseLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(0, 0.04, sectorRadius + 1.2),
    ]),
    new THREE.LineBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
  );
  baseLine.renderOrder = 21;
  pivot.add(baseLine);

  function update(sunPos) {
    if (sunPos.elevationDeg <= 2.0) {
      group.visible = false;
      return;
    }
    group.visible = true;

    // Pivot so drehen, dass lokales +Z exakt Richtung Sonnen-Azimut zeigt: (sin(az), 0, -cos(az))
    const azRad = THREE.MathUtils.degToRad(sunPos.azimuthDeg);
    pivot.rotation.y = Math.atan2(Math.sin(azRad), -Math.cos(azRad));

    // Effektivwinkel für extrem flache Horizontnähe sauber auf >= 8° begrenzen (kein unendlicher Stretch)
    const clampedElDeg = Math.max(sunPos.elevationDeg, 8.0);
    const elRad = THREE.MathUtils.degToRad(clampedElDeg);
    const sinH = Math.sin(elRad);
    const cosH = Math.cos(elRad);
    const invSinH = 1 / sinH;

    // Schrägschnitt-Zylinder:
    // Unten (y = 0): B = (R cos a, 0, -(R / sinH) sin a)
    // Oben (Kreis ⊥ s): T = (R cos a, L sinH + R cosH sin a, L cosH - R sinH sin a)
    const sAttr = sideGeom.attributes.position;
    const tAttr = topRingGeom.attributes.position;
    const bAttr = botRingGeom.attributes.position;

    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      const bx = R * ca;
      const by = 0.0;
      const bz = -R * invSinH * sa;

      const tx = R * ca;
      const ty = L * sinH + R * cosH * sa;
      const tz = L * cosH - R * sinH * sa;

      sAttr.setXYZ(i * 2, bx, by, bz);
      sAttr.setXYZ(i * 2 + 1, tx, ty, tz);
      bAttr.setXYZ(i, bx, 0.03, bz);
      tAttr.setXYZ(i, tx, ty, tz);
    }
    sAttr.needsUpdate = true;
    bAttr.needsUpdate = true;
    tAttr.needsUpdate = true;

    // Boden-Ellipse exakt deckungsgleich mit unterem Zylinderrand skalieren
    spotMesh.scale.set(1, 1, invSinH);

    // Intensität / Farbe der beleuchteten Fläche (hell-gold bei steilem Einfall, blass-orange bei flachem)
    const intensity = THREE.MathUtils.clamp(sunPos.intensity, 0.14, 1.0);
    spotMat.color.setRGB(1.0, 0.54 + 0.42 * intensity, 0.14 + 0.28 * intensity);
    spotMat.opacity = 0.28 + 0.54 * intensity;
    sideMat.opacity = 0.14 + 0.12 * intensity;

    // Mittige Strahlachse
    const cAttr = centerRayGeom.attributes.position;
    cAttr.setXYZ(0, 0, 0.04, 0);
    cAttr.setXYZ(1, 0, L * sinH, L * cosH);
    cAttr.needsUpdate = true;

    // Einfallswinkel-Sektor (zeigt den wahren Höhenwinkel elevationDeg ab Boden +Z)
    const realElRad = THREE.MathUtils.degToRad(sunPos.elevationDeg);
    const secAttr = sectorGeom.attributes.position;
    const arcAttr = arcGeom.attributes.position;
    secAttr.setXYZ(0, 0, 0.05, 0);
    for (let i = 0; i <= sectorSteps; i++) {
      const a = (i / sectorSteps) * realElRad;
      const py = 0.05 + Math.sin(a) * sectorRadius;
      const pz = Math.cos(a) * sectorRadius;
      secAttr.setXYZ(i + 1, 0, py, pz);
      arcAttr.setXYZ(i, 0, py, pz);
    }
    secAttr.needsUpdate = true;
    arcAttr.needsUpdate = true;
  }

  return { group, update };
}

/**
 * Erzeugt das komplette Himmels-, Sonnenbahn- und Lichtbündel-System für den Horizont.
 */
export function createSkyDomeSystem(scene, options = {}) {
  const {
    domeRadius = 234,
    beamTarget = { x: -29, z: 24 },
  } = options;

  const root = new THREE.Group();
  scene.add(root);

  // 1. Dynamischer Himmel & Sterne
  const sky = createSkyAtmosphere();
  root.add(sky.mesh, sky.stars);

  // 2. Himmels-Gradnetz (30°/60° + Meridian + Zenit)
  const gridGroup = createCelestialGrid(domeRadius);
  root.add(gridGroup);

  // 3. Vergleichs-Sonnenbögen (21. Juni / 21. März / 21. Dez.)
  const comparisonArcsGroup = new THREE.Group();
  root.add(comparisonArcsGroup);

  // 4. Aktueller Tagbogen + Stundenpunkte + Auf-/Untergangsmarker
  const activeArcGroup = new THREE.Group();
  root.add(activeArcGroup);

  // 5. 3D-Sonne + Korona-Sprite
  const sunGroup = new THREE.Group();
  const sunOrbMat = new THREE.MeshBasicMaterial({ color: 0xfff5c0 });
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(8.5, 28, 28), sunOrbMat);
  sunGroup.add(sunOrb);

  const glowTex = createSunGlowTexture();
  const sunGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd27d,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const sunGlow = new THREE.Sprite(sunGlowMat);
  sunGlow.scale.set(56, 56, 1);
  sunGroup.add(sunGlow);
  root.add(sunGroup);

  // 6. Einfallswinkel- & Lichtbündel-Visualisierung auf dem Schulhof
  const beamHelper = createSolarBeamHelper(beamTarget);
  let beamUserVisible = true;
  root.add(beamHelper.group);

  let lastCompLat = null;
  let lastActiveKey = '';

  /** Baut die 3 Jahreszeiten-Vergleichsbögen neu, wenn sich der Breitengrad ändert */
  function rebuildComparisonArcs(latDeg) {
    if (lastCompLat === latDeg) return;
    lastCompLat = latDeg;
    disposeGroup(comparisonArcsGroup);

    const refDays = [
      { day: 172, color: 0xfacc15, label: '21. Juni', opacity: 0.58 },
      { day: 80, color: 0x4ade80, label: '21. März / 23. Sept.', opacity: 0.52 },
      { day: 355, color: 0x60a5fa, label: '21. Dez.', opacity: 0.62 },
    ];

    for (const ref of refDays) {
      const segs = sampleSunArcPoints(latDeg, ref.day, domeRadius, 120);
      comparisonArcsGroup.add(createArcMeshesFromSegments(segs, 0.95, ref.color, ref.opacity));

      // Aufgangs- und Untergangspunkte am Horizont markieren
      const summary = computeDaySummary(latDeg, ref.day);
      if (summary.status === 'normal') {
        for (const az of [summary.sunriseAzimuthDeg, summary.sunsetAzimuthDeg]) {
          const r = THREE.MathUtils.degToRad(az);
          const dot = new THREE.Mesh(
            new THREE.SphereGeometry(2.6, 12, 12),
            new THREE.MeshBasicMaterial({ color: ref.color })
          );
          dot.position.set(Math.sin(r) * domeRadius, 1.5, -Math.cos(r) * domeRadius);
          comparisonArcsGroup.add(dot);
        }
      }
    }
  }

  /** Baut den aktuellen Tages-Sonnenbogen inkl. 2-Stunden-Marken und Auf-/Untergangspunkten */
  function rebuildActiveArc(latDeg, dayOfYear) {
    const roundedDay = Math.round(dayOfYear);
    const key = `${latDeg.toFixed(3)}_${roundedDay}`;
    if (key === lastActiveKey) return;
    lastActiveKey = key;

    disposeGroup(activeArcGroup);
    const segs = sampleSunArcPoints(latDeg, roundedDay, domeRadius, 144);
    activeArcGroup.add(createArcMeshesFromSegments(segs, 1.65, 0xfef08a, 0.96));

    // Stundenpunkte alle 2 Stunden oberhalb des Horizonts
    const beadGeom = new THREE.SphereGeometry(2.0, 10, 10);
    const beadMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    for (let h = 0; h < 24; h += 2) {
      const p = computeSunPosition(latDeg, roundedDay, h);
      if (p.elevationDeg > 1.0) {
        const bead = new THREE.Mesh(beadGeom, beadMat);
        bead.position.set(p.dir.x * domeRadius, p.dir.y * domeRadius, p.dir.z * domeRadius);
        activeArcGroup.add(bead);
      }
    }

    // Auf- & Untergangs-Marker auf dem Horizont
    const summary = computeDaySummary(latDeg, roundedDay);
    if (summary.status === 'normal') {
      const mkMarker = (azDeg, accent) => {
        const r = THREE.MathUtils.degToRad(azDeg);
        const m = new THREE.Mesh(
          new THREE.ConeGeometry(3.4, 7.5, 14),
          new THREE.MeshBasicMaterial({ color: accent })
        );
        m.position.set(Math.sin(r) * domeRadius, 3.8, -Math.cos(r) * domeRadius);
        activeArcGroup.add(m);
      };
      mkMarker(summary.sunriseAzimuthDeg, 0xfbbf24);
      mkMarker(summary.sunsetAzimuthDeg, 0xf97316);
    }
  }

  /** Aktualisiert Himmel, Sonne, Vergleichsbögen & Lichtbündel für (Breite, Tag, Uhrzeit) */
  function update(latDeg, dayOfYear, solarTimeHours) {
    rebuildComparisonArcs(latDeg);
    rebuildActiveArc(latDeg, dayOfYear);

    const sunPos = computeSunPosition(latDeg, dayOfYear, solarTimeHours);

    // 1. 3D-Sonne auf dem Bogen
    const above = sunPos.elevationDeg > -1.5;
    sunGroup.visible = above;
    if (above) {
      sunGroup.position.set(
        sunPos.dir.x * domeRadius,
        sunPos.dir.y * domeRadius,
        sunPos.dir.z * domeRadius
      );
      const low = THREE.MathUtils.clamp((sunPos.elevationDeg + 1) / 18, 0, 1);
      sunOrbMat.color.setRGB(1.0, 0.72 + 0.25 * low, 0.32 + 0.55 * low);
      sunGlowMat.color.setRGB(1.0, 0.62 + 0.28 * low, 0.22 + 0.42 * low);
      sunGlowMat.opacity = 0.4 + 0.52 * low;
    }

    // 2. Dynamische Himmelsfarben (Tag -> Dämmerung -> Nacht)
    sky.uniforms.uSunDir.value.set(sunPos.dir.x, sunPos.dir.y, sunPos.dir.z);
    const el = sunPos.elevationDeg;
    const dayT = THREE.MathUtils.smoothstep(el, -4, 16);
    const twilightT = Math.max(0, 1 - Math.abs(el - 2) / 14);
    const nightT = 1 - THREE.MathUtils.smoothstep(el, -10, 2);

    sky.uniforms.uZenithColor.value
      .setRGB(0.055, 0.095, 0.19)
      .lerp(new THREE.Color(0x1f64ba), dayT);
    sky.uniforms.uHorizonColor.value
      .setRGB(0.09, 0.14, 0.26)
      .lerp(new THREE.Color(0xaad9fb), dayT);
    sky.uniforms.uDayFactor.value = dayT;
    sky.uniforms.uTwilightStrength.value = twilightT * 0.85;
    sky.starMat.opacity = nightT * 0.9;

    // 3. Einfallswinkel-Lichtbündel aktualisieren
    if (beamUserVisible) {
      beamHelper.update(sunPos);
    } else {
      beamHelper.group.visible = false;
    }

    return sunPos;
  }

  return {
    root,
    update,
    setComparisonArcsVisible(v) {
      comparisonArcsGroup.visible = Boolean(v);
    },
    setGridVisible(v) {
      gridGroup.visible = Boolean(v);
    },
    setBeamVisible(v) {
      beamUserVisible = Boolean(v);
      if (!beamUserVisible) beamHelper.group.visible = false;
    },
  };
}
