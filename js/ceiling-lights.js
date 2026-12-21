import * as THREE from 'three';

/**
 * Generates a procedural perforated acoustic mineral-fiber ceiling tile texture
 * and matching bump map. One tile corresponds to 0.60m x 0.60m.
 */
function createAcousticTileTextures() {
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Warm off-white mineral-fiber base
  ctx.fillStyle = '#eae5db';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#d8d8d8';
  bCtx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random generator for reproducible acoustic speckle
  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Subtle tonal mottling
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 14;
    const shade = rand() > 0.5 ? 'rgba(224,218,206,0.22)' : 'rgba(244,240,232,0.22)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine acoustic pinholes
  for (let i = 0; i < 1900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 1.45;
    const alpha = 0.28 + rand() * 0.42;
    ctx.fillStyle = `rgba(92, 86, 78, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = `rgba(40, 40, 40, ${(alpha * 0.85).toFixed(2)})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Irregular acoustic fissures (short jagged micro-pits)
  for (let i = 0; i < 190; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 8;
    const ang = rand() * Math.PI * 2;
    const w = 1.0 + rand() * 1.6;
    ctx.strokeStyle = `rgba(102, 95, 86, ${(0.28 + rand() * 0.32).toFixed(2)})`;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(30, 30, 30, 0.7)';
    bCtx.lineWidth = w;
    bCtx.lineCap = 'round';
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6.40 / 0.60, 7.20 / 0.60);
  // Align tile seams with X = -2.80, -2.20, -1.60... (offset by 0.40m / 0.60m)
  map.offset.set(0.40 / 0.60, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.copy(map.repeat);
  bumpMap.offset.copy(map.offset);

  return { map, bumpMap };
}

/**
 * Builds the 3D matte-black 0.60m T-bar grid strips and perimeter wall angle.
 */
function buildTBarGrid(gridMat) {
  const gridGroup = new THREE.Group();
  gridGroup.name = 'CeilingTBarGrid';

  const barY = 2.893;
  const barHeight = 0.014;
  const barWidth = 0.024;

  // X grid lines aligned so X = -1.60 (pendant line) is an exact T-bar
  const xLines = [-2.80, -2.20, -1.60, -1.00, -0.40, 0.20, 0.80, 1.40, 2.00, 2.60];
  const zBarGeo = new THREE.BoxGeometry(barWidth, barHeight, 7.20);

  xLines.forEach((x, idx) => {
    const bar = new THREE.Mesh(zBarGeo, gridMat);
    bar.position.set(x, barY, 0);
    bar.name = `TBar_Z_${idx}`;
    bar.receiveShadow = true;
    gridGroup.add(bar);
  });

  // Z grid lines every 0.60m across Z = [-3.60, +3.60]
  const zLines = [-3.00, -2.40, -1.80, -1.20, -0.60, 0.00, 0.60, 1.20, 1.80, 2.40, 3.00];
  const xBarGeo = new THREE.BoxGeometry(6.40, barHeight, barWidth);

  zLines.forEach((z, idx) => {
    const bar = new THREE.Mesh(xBarGeo, gridMat);
    bar.position.set(0, barY, z);
    bar.name = `TBar_X_${idx}`;
    bar.receiveShadow = true;
    gridGroup.add(bar);
  });

  // Perimeter black wall-angle trim
  const trimZGeo = new THREE.BoxGeometry(0.024, barHeight, 7.20);
  const leftTrim = new THREE.Mesh(trimZGeo, gridMat);
  leftTrim.position.set(-3.188, barY, 0);
  leftTrim.name = 'PerimeterTrim_Left';
  gridGroup.add(leftTrim);

  const rightTrim = new THREE.Mesh(trimZGeo, gridMat);
  rightTrim.position.set(3.188, barY, 0);
  rightTrim.name = 'PerimeterTrim_Right';
  gridGroup.add(rightTrim);

  const trimXGeo = new THREE.BoxGeometry(6.40, barHeight, 0.024);
  const backTrim = new THREE.Mesh(trimXGeo, gridMat);
  backTrim.position.set(0, barY, -3.588);
  backTrim.name = 'PerimeterTrim_Back';
  gridGroup.add(backTrim);

  const frontTrim = new THREE.Mesh(trimXGeo, gridMat);
  frontTrim.position.set(0, barY, 3.588);
  frontTrim.name = 'PerimeterTrim_Front';
  gridGroup.add(frontTrim);

  return gridGroup;
}

/**
 * Builds a recessed 4-way louvered AC cassette vent centered at (x, 2.90, z).
 */
function buildACVent(x, z, frameMat, plenumMat) {
  const vent = new THREE.Group();
  vent.name = `ACVent_${x.toFixed(2)}_${z.toFixed(2)}`;
  vent.position.set(x, 2.90, z);

  // Outer 0.54m square frame
  const outerSize = 0.54;
  const frameWidth = 0.055;
  const frameH = 0.014;
  const halfOuter = outerSize / 2 - frameWidth / 2;

  const hBarGeo = new THREE.BoxGeometry(outerSize, frameH, frameWidth);
  const vBarGeo = new THREE.BoxGeometry(frameWidth, frameH, outerSize - frameWidth * 2);

  [-halfOuter, halfOuter].forEach((oz) => {
    const bar = new THREE.Mesh(hBarGeo, frameMat);
    bar.position.set(0, -frameH / 2 + 0.002, oz);
    vent.add(bar);
  });

  [-halfOuter, halfOuter].forEach((ox) => {
    const bar = new THREE.Mesh(vBarGeo, frameMat);
    bar.position.set(ox, -frameH / 2 + 0.002, 0);
    vent.add(bar);
  });

  // Dark recessed plenum backing
  const plenum = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.004, 0.43), plenumMat);
  plenum.position.set(0, -0.003, 0);
  vent.add(plenum);

  // 3 concentric angled louver rings
  const louverSizes = [0.38, 0.28, 0.18];
  const slatThick = 0.005;
  const slatDepth = 0.018;
  const tilt = 0.55;

  louverSizes.forEach((lSize) => {
    const half = lSize / 2;
    const slatGeoX = new THREE.BoxGeometry(lSize, slatThick, slatDepth);
    const slatGeoZ = new THREE.BoxGeometry(slatDepth, slatThick, lSize);

    const north = new THREE.Mesh(slatGeoX, frameMat);
    north.position.set(0, -0.008, -half);
    north.rotation.x = tilt;
    vent.add(north);

    const south = new THREE.Mesh(slatGeoX, frameMat);
    south.position.set(0, -0.008, half);
    south.rotation.x = -tilt;
    vent.add(south);

    const west = new THREE.Mesh(slatGeoZ, frameMat);
    west.position.set(-half, -0.008, 0);
    west.rotation.z = -tilt;
    vent.add(west);

    const east = new THREE.Mesh(slatGeoZ, frameMat);
    east.position.set(half, -0.008, 0);
    east.rotation.z = tilt;
    vent.add(east);
  });

  // Center diffuser plate
  const centerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.008, 0.10), frameMat);
  centerPlate.position.set(0, -0.008, 0);
  vent.add(centerPlate);

  return vent;
}

/**
 * Builds a round recessed LED downlight (or unlit dark-baffle recessed can).
 */
function buildDownlight(x, z, lit, trimMat, baffleMat, ledMat) {
  const dl = new THREE.Group();
  dl.name = `${lit ? 'DownlightLit' : 'DownlightDark'}_${x.toFixed(2)}_${z.toFixed(2)}`;
  dl.position.set(x, 2.90, z);

  // Outer trim ring
  const trimGeo = new THREE.TorusGeometry(0.078, 0.011, 10, 28);
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = -0.004;
  dl.add(trim);

  // Recessed collar
  const collarGeo = new THREE.CylinderGeometry(0.068, 0.074, 0.014, 24, 1, true);
  const collar = new THREE.Mesh(collarGeo, baffleMat);
  collar.position.y = -0.006;
  dl.add(collar);

  // Diffuser / dark baffle disc
  const discGeo = new THREE.CircleGeometry(0.068, 24);
  const disc = new THREE.Mesh(discGeo, lit ? ledMat : baffleMat);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = -0.009;
  dl.add(disc);

  return dl;
}

/**
 * Builds one hanging cord pendant lamp with frosted white glass shade and warm point light.
 */
function buildPendantLamp(x, z, idx, blackMat, collarMat, glassMat, coreMat) {
  const pendant = new THREE.Group();
  pendant.name = `PendantLamp_${idx + 1}`;
  pendant.position.set(x, 0, z);

  // Ceiling canopy at Y=2.90
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.022, 20), blackMat);
  canopy.position.set(0, 2.889, 0);
  pendant.add(canopy);

  // Power cord from canopy down to top cap
  const cordHeight = 0.50;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, cordHeight, 10), blackMat);
  cord.position.set(0, 2.88 - cordHeight / 2, 0);
  pendant.add(cord);

  // Top matte-black stepped cap
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.052, 24), blackMat);
  topCap.position.set(0, 2.354, 0);
  pendant.add(topCap);

  // Dark brushed metallic / smoke collar band
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.049, 0.044, 24), collarMat);
  collar.position.set(0, 2.306, 0);
  pendant.add(collar);

  // Frosted white glass cylinder shade
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.20, 28), glassMat);
  shade.position.set(0, 2.186, 0);
  pendant.add(shade);

  // Bottom frosted glass cap so orbiting below looks solid
  const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.048, 0.008, 24), glassMat);
  bottomCap.position.set(0, 2.086, 0);
  pendant.add(bottomCap);

  // Inner warm glowing bulb core
  const bulbCore = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), coreMat);
  bulbCore.position.set(0, 2.175, 0);
  pendant.add(bulbCore);

  // Warm point light for table illumination and glossy floor tile reflections
  const pointLight = new THREE.PointLight(0xffdca3, 2.3, 7.5, 1.5);
  pointLight.position.set(0, 2.16, 0);
  pointLight.name = `PendantPointLight_${idx + 1}`;
  pendant.add(pointLight);

  return pendant;
}

/**
 * Builds the 4-head matte-black track-light rail near the back window.
 */
function buildTrackRail(blackMat, lensMat) {
  const track = new THREE.Group();
  track.name = 'BlackTrackLightRail';
  track.position.set(0.70, 2.875, -3.22);

  // Main rail bar
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.026, 0.036), blackMat);
  rail.name = 'TrackRailBar';
  track.add(rail);

  // Two ceiling mounting standoffs
  const standoffGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.024, 12);
  [-0.42, 0.42].forEach((ox) => {
    const standoff = new THREE.Mesh(standoffGeo, blackMat);
    standoff.position.set(ox, 0.013, 0);
    track.add(standoff);
  });

  // 4 spotlight heads along the rail
  const headOffsets = [-0.45, -0.15, 0.15, 0.45];
  const aimAnglesY = [-0.35, -0.12, 0.12, 0.35];

  headOffsets.forEach((ox, idx) => {
    const head = new THREE.Group();
    head.name = `TrackHead_${idx + 1}`;
    head.position.set(ox, -0.013, 0);

    // Track adapter box
    const adapter = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.042), blackMat);
    adapter.position.y = -0.008;
    head.add(adapter);

    // Swivel stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.040, 10), blackMat);
    stem.position.y = -0.036;
    head.add(stem);

    // Pivoting canister group
    const pivot = new THREE.Group();
    pivot.position.y = -0.056;
    pivot.rotation.y = aimAnglesY[idx];
    pivot.rotation.x = 0.68; // Aimed downward and toward back window

    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.095, 20), blackMat);
    canister.rotation.x = Math.PI / 2;
    pivot.add(canister);

    // Front lens bezel & warm glowing lens disc
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.025, 18), lensMat);
    lens.position.z = -0.048;
    lens.rotation.y = Math.PI;
    pivot.add(lens);

    head.add(pivot);
    track.add(head);
  });

  return track;
}

/**
 * Builds the complete suspended grid ceiling, AC vents, downlights,
 * 3 hanging pendant lamps, and 4-head black track rail.
 *
 * @returns {THREE.Group}
 */
export function buildCeilingAndLights() {
  const group = new THREE.Group();
  group.name = 'CeilingAndLights';

  // 1. Perforated acoustic tile ceiling slab (bottom face at Y = 2.90)
  const { map: tileMap, bumpMap: tileBump } = createAcousticTileTextures();
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: tileMap,
    bumpMap: tileBump,
    bumpScale: 0.004,
    roughness: 0.88,
    metalness: 0.02,
  });

  const ceilingSlab = new THREE.Mesh(new THREE.BoxGeometry(6.40, 0.04, 7.20), ceilingMat);
  ceilingSlab.position.set(0, 2.92, 0);
  ceilingSlab.name = 'AcousticCeilingSlab';
  ceilingSlab.receiveShadow = true;
  group.add(ceilingSlab);

  // 2. Matte-black 0.60m T-bar grid
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x18191b,
    roughness: 0.50,
    metalness: 0.28,
  });
  group.add(buildTBarGrid(blackMat));

  // 3. 3 Recessed louvered AC cassette vents
  const ventFrameMat = new THREE.MeshStandardMaterial({
    color: 0xe6e4de,
    roughness: 0.48,
    metalness: 0.08,
  });
  const plenumMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c1f,
    roughness: 0.85,
    metalness: 0.1,
  });

  const ventCoords = [
    [-2.50, 1.50],
    [0.50, -0.90],
    [-1.30, -2.10],
  ];
  ventCoords.forEach(([vx, vz]) => {
    group.add(buildACVent(vx, vz, ventFrameMat, plenumMat));
  });

  // 4. Round recessed LED downlights + unlit cans + smoke detector
  const dlTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd8d6d0,
    roughness: 0.35,
    metalness: 0.35,
  });
  const dlBaffleMat = new THREE.MeshStandardMaterial({
    color: 0x222327,
    roughness: 0.65,
    metalness: 0.2,
  });
  const dlLedMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    emissive: 0xffe6bd,
    emissiveIntensity: 2.0,
    roughness: 0.22,
    metalness: 0.0,
  });

  const litDownlights = [
    [-2.50, 2.10],
    [-1.90, 0.30],
    [-1.90, -1.50],
    [-0.10, 1.50],
    [1.10, 0.90],
    [1.70, -0.30],
    [1.70, -1.50],
    [0.50, -2.70],
  ];
  litDownlights.forEach(([dx, dz]) => {
    group.add(buildDownlight(dx, dz, true, dlTrimMat, dlBaffleMat, dlLedMat));
  });

  const darkDownlights = [
    [-2.50, 0.30],
    [-0.70, -0.30],
    [1.10, -0.90],
    [1.10, -2.10],
  ];
  darkDownlights.forEach(([dx, dz]) => {
    group.add(buildDownlight(dx, dz, false, dlTrimMat, dlBaffleMat, dlLedMat));
  });

  // Small ceiling smoke detector near center-back
  const detector = new THREE.Group();
  detector.name = 'SmokeDetector';
  detector.position.set(-0.70, 2.888, -1.50);
  const detectorBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.058, 0.024, 20),
    ventFrameMat
  );
  detector.add(detectorBody);
  const detectorLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.004, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xcc2222, emissive: 0xff2222, emissiveIntensity: 1.2 })
  );
  detectorLed.position.set(0.025, -0.012, 0);
  detector.add(detectorLed);
  group.add(detector);

  // Soft overhead fill lights for even room illumination
  const fillFront = new THREE.PointLight(0xfff1dc, 1.0, 10.5, 1.4);
  fillFront.position.set(0.80, 2.72, 0.60);
  fillFront.name = 'CeilingFillLight_Front';
  group.add(fillFront);

  const fillBack = new THREE.PointLight(0xfff1dc, 0.9, 10.5, 1.4);
  fillBack.position.set(-1.10, 2.72, -1.90);
  fillBack.name = 'CeilingFillLight_Back';
  group.add(fillBack);

  // 5. Three hanging cord pendant lamps over the conference table
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x35373c,
    roughness: 0.32,
    metalness: 0.65,
  });
  const frostedGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xffe2b5,
    emissiveIntensity: 1.35,
    roughness: 0.24,
    metalness: 0.0,
    transmission: 0.15,
    transparent: true,
    opacity: 0.94,
  });
  const bulbCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    emissive: 0xfff0cc,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });

  const pendantZs = [0.55, -0.65, -1.85];
  pendantZs.forEach((pz, idx) => {
    group.add(buildPendantLamp(-1.60, pz, idx, blackMat, collarMat, frostedGlassMat, bulbCoreMat));
  });

  // 6. 4-head black track-light rail near the back window
  const trackLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: 0xffe2b0,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  group.add(buildTrackRail(blackMat, trackLensMat));

  return group;
}
