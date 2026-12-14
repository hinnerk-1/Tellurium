/**
 * 3D-Himmelskuppel, dynamischer Tages-/Nacht-Himmel, Jahreszeiten-Sonnenbögen,
 * Auf-/Untergangsmarker und Einfallswinkel-Lichtbündel („Taschenlampen-Prinzip“)
 * für die Horizontperspektive rund um die IGS Delmenhorst.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { createSunGlowTexture, createLabelSprite } from './fallbacks.js';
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

/** Dynamische Himmels-Atmosphärenkuppel (Tag / Dämmerung / Sternennacht, 100 % GLSL) */
function createSkyAtmosphere() {
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0, 0.7, 0.7) },
    uZenithColor: { value: new THREE.Color(0x1f62b5) },
    uHorizonColor: { value: new THREE.Color(0x9bd0f7) },
    uGroundColor: { value: new THREE.Color(0x0b1422) },
    uTwilightColor: { value: new THREE.Color(0xff8c42) },
    uTwilightStrength: { value: 0.0 },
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
      varying vec3 vWorldDir;

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;

        vec3 sky;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.55);
          sky = mix(uHorizonColor, uZenithColor, t);

          // Warmer Dämmerungs-Horizont Richtung Sonne
          float sunAlign = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
          float horizonBand = exp(-h * 5.2);
          sky = mix(sky, uTwilightColor, uTwilightStrength * horizonBand * (0.35 + 0.65 * pow(sunAlign, 2.2)));
        } else {
          float g = clamp(-h * 4.0, 0.0, 1.0);
          sky = mix(uHorizonColor * 0.45, uGroundColor, g);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(920, 36, 24), mat);
  mesh.renderOrder = -10;

  // Sternenhimmel (blendet bei Nacht sanft ein)
  const starCount = 900;
  const positions = new Float32Array(starCount * 3);
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const u = rand(); // nur obere Halbkugel (y > 0.04)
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
    color: 0xe2ecff,
    size: 2.6,
    transparent: true,
    opacity: 0.0,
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
 * Einfallswinkel- & Lichtbündel-Visualisierung („Taschenlampen-Prinzip“)
 * direkt auf dem freien Schulhof neben dem Schattenstab.
 */
function createSolarBeamHelper(targetPos) {
  const group = new THREE.Group();
  group.position.set(targetPos.x, 0, targetPos.z);

  const beamRadius = 2.2;
  const beamLength = 54;

  // Lichtbündel-Zylinder (Ursprung am Boden, wächst entlang +Y Richtung Sonne)
  const beamGeom = new THREE.CylinderGeometry(beamRadius, beamRadius, beamLength, 24, 1, true);
  beamGeom.translate(0, beamLength * 0.5, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamMesh = new THREE.Mesh(beamGeom, beamMat);
  beamMesh.renderOrder = 20;
  group.add(beamMesh);

  // Mittiger Hauptstrahl (Richtungspfeil)
  const axisGeom = new THREE.CylinderGeometry(0.11, 0.11, beamLength * 0.85, 8);
  axisGeom.translate(0, beamLength * 0.425, 0);
  const axisMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const axisMesh = new THREE.Mesh(axisGeom, axisMat);
  axisMesh.renderOrder = 21;
  group.add(axisMesh);

  // Projizierte beleuchtete Boden-Ellipse (skaliert mit 1 / sin(h)!)
  const spotPivot = new THREE.Group();
  spotPivot.position.y = 0.13;

  const spotGeom = new THREE.CircleGeometry(beamRadius, 48);
  spotGeom.rotateX(-Math.PI / 2);
  const spotMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const spotMesh = new THREE.Mesh(spotGeom, spotMat);
  spotMesh.renderOrder = 8;
  spotPivot.add(spotMesh);

  // Kontur der beleuchteten Fläche
  const ringPts = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * beamRadius, 0.03, Math.sin(a) * beamRadius));
  }
  const spotRing = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.95, depthWrite: false })
  );
  spotRing.renderOrder = 9;
  spotPivot.add(spotRing);

  // Winkelbogen (zeigt den Einfallswinkel h zwischen Boden und Sonnenstrahl!)
  const arcRadius = 7.5;
  const arcGeom = new THREE.BufferGeometry();
  const arcPositions = new Float32Array(25 * 3);
  arcGeom.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  const angleArc = new THREE.Line(
    arcGeom,
    new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95, depthWrite: false })
  );
  angleArc.renderOrder = 22;
  spotPivot.add(angleArc);

  group.add(spotPivot);

  const upVec = new THREE.Vector3(0, 1, 0);
  const sunVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  function update(sunPos) {
    if (sunPos.elevationDeg <= 1.5) {
      group.visible = false;
      return;
    }
    group.visible = true;

    // Zylinder exakt Richtung Sonne ausrichten
    sunVec.set(sunPos.dir.x, sunPos.dir.y, sunPos.dir.z).normalize();
    quat.setFromUnitVectors(upVec, sunVec);
    beamMesh.quaternion.copy(quat);
    axisMesh.quaternion.copy(quat);

    // Boden-Ellipse in Sonnenrichtung drehen & um 1 / sin(h) dehnen!
    // Lokal liegt +Z entlang der Sonnen-Azimutrichtung
    const azRad = THREE.MathUtils.degToRad(sunPos.azimuthDeg);
    // Richtung zur Sonne in XZ: (sin(az), -cos(az))
    spotPivot.rotation.y = Math.atan2(Math.sin(azRad), -Math.cos(azRad));

    const sinH = Math.max(0.14, Math.sin(THREE.MathUtils.degToRad(sunPos.elevationDeg)));
    const stretch = Math.min(1 / sinH, 7.2);
    spotMesh.scale.set(1, 1, stretch);
    spotRing.scale.set(1, 1, stretch);

    // Helligkeit der Fläche spiegelt Energie pro m² wider (intensiv gelb bei 60°, blass orange bei 13°!)
    const intensity = THREE.MathUtils.clamp(sunPos.intensity, 0.12, 1.0);
    spotMat.color.setRGB(1.0, 0.52 + 0.44 * intensity, 0.14 + 0.26 * intensity);
    spotMat.opacity = 0.24 + 0.56 * intensity;

    // Einfallswinkel-Bogen von 0° (Boden, +Z) bis elevationDeg
    const elRad = THREE.MathUtils.degToRad(sunPos.elevationDeg);
    const posAttr = angleArc.geometry.attributes.position;
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * elRad;
      posAttr.setXYZ(i, 0, Math.sin(a) * arcRadius, Math.cos(a) * arcRadius);
    }
    posAttr.needsUpdate = true;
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
      .setRGB(0.03, 0.06, 0.14)
      .lerp(new THREE.Color(0x1e60b4), dayT);
    sky.uniforms.uHorizonColor.value
      .setRGB(0.06, 0.1, 0.2)
      .lerp(new THREE.Color(0x9ed2f7), dayT);
    sky.uniforms.uTwilightStrength.value = twilightT * 0.85;
    sky.starMat.opacity = nightT * 0.85;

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
