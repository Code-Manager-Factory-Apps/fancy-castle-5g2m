import * as THREE from 'three';

const TABLE_Y = 0.750;

/**
 * Grounds a geometry so its bounding-box minimum Y sits at y = 0,
 * and centers it in X and Z if requested.
 */
function groundGeometry(geo, centerXZ = true) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const dx = centerXZ ? -(bb.min.x + bb.max.x) * 0.5 : 0;
  const dy = -bb.min.y;
  const dz = centerXZ ? -(bb.min.z + bb.max.z) * 0.5 : 0;
  geo.translate(dx, dy, dz);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a rounded-rectangle prism whose bottom rests at y = 0
 * and whose X/Z center is at (0, 0).
 */
function createRoundedBoxGeometry(width, height, depth, radius = 0.006, bevel = 0.0015) {
  const r = Math.min(radius, width * 0.45, depth * 0.45);
  const hw = width * 0.5 - bevel;
  const hd = depth * 0.5 - bevel;
  const shape = new THREE.Shape();

  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const extrudeDepth = Math.max(0.001, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });

  geo.rotateX(-Math.PI / 2);
  return groundGeometry(geo, true);
}

/**
 * Generates a procedural CanvasTexture for the lit laptop screen.
 */
function createLaptopScreenTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');

  // Deep IDE dark background
  const bgGrad = ctx.createLinearGradient(0, 0, 640, 400);
  bgGrad.addColorStop(0, '#131824');
  bgGrad.addColorStop(1, '#1b2336');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 640, 400);

  // Top menu bar
  ctx.fillStyle = '#0e121c';
  ctx.fillRect(0, 0, 640, 22);
  const dotColors = ['#ff5f56', '#ffbd2e', '#27c93f'];
  dotColors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(16 + i * 14, 11, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Left sidebar
  ctx.fillStyle = '#151b28';
  ctx.fillRect(0, 22, 118, 356);
  ctx.fillStyle = '#33415c';
  for (let i = 0; i < 12; i++) {
    ctx.fillRect(14, 38 + i * 24, 48 + ((i * 19) % 42), 7);
  }

  // Editor split pane (code lines)
  const lineColors = ['#7dd3fc', '#f472b6', '#a7f3d0', '#fde68a', '#c4b5fd', '#94a3b8'];
  for (let row = 0; row < 16; row++) {
    const y = 40 + row * 19;
    const indent = (row % 4) * 14;
    let x = 136 + indent;
    const segs = 2 + (row % 3);
    for (let s = 0; s < segs; s++) {
      const w = 28 + ((row * 17 + s * 31) % 64);
      ctx.fillStyle = lineColors[(row + s) % lineColors.length];
      ctx.fillRect(x, y, w, 6);
      x += w + 10;
    }
  }

  // Right preview panel
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(420, 34, 204, 250);
  ctx.fillStyle = '#e8a0b0';
  ctx.fillRect(436, 52, 172, 92);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(436, 158, 110, 14);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(436, 182, 162, 8);
  ctx.fillRect(436, 198, 140, 8);
  ctx.fillRect(436, 214, 152, 8);

  // Bottom terminal
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(118, 298, 522, 80);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(134, 314, 180, 6);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(134, 330, 260, 6);
  ctx.fillRect(134, 346, 140, 6);

  // Dock at bottom
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(210, 380, 220, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a warm bamboo/wood-grain CanvasTexture for the tissue boxes.
 */
function createWoodGrainTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#c89b6b';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const y = (i / 90) * 256;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(135, 86, 44, 0.22)' : 'rgba(224, 185, 138, 0.18)';
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates a ruled notepad CanvasTexture.
 */
function createNotepadTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(0, 0, 256, 320);

  // Header band
  ctx.fillStyle = '#e8e4da';
  ctx.fillRect(0, 0, 256, 24);

  // Red margin line
  ctx.strokeStyle = '#d97a7a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(36, 24);
  ctx.lineTo(36, 320);
  ctx.stroke();

  // Horizontal ruled lines
  ctx.strokeStyle = '#b9cbe0';
  ctx.lineWidth = 1;
  for (let y = 44; y < 312; y += 16) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(246, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a metallic pink / rose-gold laptop (0.32 x 0.22m).
 * Local convention:
 * - Bottom rests at y = 0.
 * - User edge (trackpad/palmrest lip) is at -Z.
 * - Hinge edge is at +Z.
 * When placed with rotY = +PI/2, user edge (-Z) faces world -X (the seated man),
 * and hinge/outer lid (+Z) faces world +X (the camera).
 */
function buildPinkLaptop({ open = true } = {}) {
  const group = new THREE.Group();
  group.name = open ? 'PinkLaptopOpen' : 'PinkLaptopClosed';

  const pinkMat = new THREE.MeshStandardMaterial({
    color: 0xec9bb0,
    metalness: 0.46,
    roughness: 0.26,
  });
  const pinkTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf3aec0,
    metalness: 0.50,
    roughness: 0.22,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x222327,
    roughness: 0.85,
    metalness: 0.05,
  });
  const keyMat = new THREE.MeshStandardMaterial({
    color: 0x1e2026,
    roughness: 0.55,
    metalness: 0.08,
  });
  const wellMat = new THREE.MeshStandardMaterial({
    color: 0x14151a,
    roughness: 0.7,
    metalness: 0.1,
  });
  const trackpadMat = new THREE.MeshStandardMaterial({
    color: 0xd98a9d,
    metalness: 0.52,
    roughness: 0.18,
  });
  const hingeMat = new THREE.MeshStandardMaterial({
    color: 0x2a2b30,
    metalness: 0.55,
    roughness: 0.35,
  });

  const W = 0.32;
  const D = 0.22;
  const footH = 0.0015;
  const baseH = 0.0115;

  // 4 rubber feet resting at y = 0
  const footGeo = new THREE.CylinderGeometry(0.006, 0.006, footH, 12);
  const footCoords = [
    [-0.135, -0.088],
    [0.135, -0.088],
    [-0.135, 0.088],
    [0.135, 0.088],
  ];
  footCoords.forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(fx, footH * 0.5, fz);
    group.add(foot);
  });

  // Base unibody chassis
  const baseGeo = createRoundedBoxGeometry(W, baseH, D, 0.010, 0.0015);
  const baseMesh = new THREE.Mesh(baseGeo, pinkMat);
  baseMesh.position.y = footH;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const deckY = footH + baseH;

  // Side USB-C ports
  const portGeo = new THREE.BoxGeometry(0.002, 0.0032, 0.010);
  [0.055, 0.036].forEach((pz) => {
    const portL = new THREE.Mesh(portGeo, wellMat);
    portL.position.set(-W * 0.5 + 0.0005, footH + baseH * 0.52, pz);
    group.add(portL);
  });
  const portR = new THREE.Mesh(portGeo, wellMat);
  portR.position.set(W * 0.5 - 0.0005, footH + baseH * 0.52, 0.048);
  group.add(portR);

  // Keyboard well & keycaps (visible when open, and built cleanly inside)
  const wellW = 0.274;
  const wellD = 0.104;
  const wellZ = 0.034;
  const wellMesh = new THREE.Mesh(new THREE.BoxGeometry(wellW, 0.0012, wellD), wellMat);
  wellMesh.position.set(0, deckY - 0.0002, wellZ);
  group.add(wellMesh);

  // 6 rows of individual 3D keycaps
  const keyH = 0.0018;
  const rowSpecs = [
    { z: wellZ + 0.042, count: 14, d: 0.010 },
    { z: wellZ + 0.026, count: 14, d: 0.013 },
    { z: wellZ + 0.010, count: 14, d: 0.013 },
    { z: wellZ - 0.006, count: 13, d: 0.013 },
    { z: wellZ - 0.022, count: 12, d: 0.013 },
  ];
  rowSpecs.forEach((row) => {
    const usableW = wellW - 0.010;
    const step = usableW / row.count;
    const kw = step - 0.0025;
    const kGeo = new THREE.BoxGeometry(kw, keyH, row.d);
    for (let i = 0; i < row.count; i++) {
      const kx = -usableW * 0.5 + step * (i + 0.5);
      const key = new THREE.Mesh(kGeo, keyMat);
      key.position.set(kx, deckY + keyH * 0.45, row.z);
      group.add(key);
    }
  });

  // Bottom row: modifiers + wide spacebar + arrows
  const botZ = wellZ - 0.038;
  const botKeys = [
    { x: -0.118, w: 0.022 },
    { x: -0.092, w: 0.020 },
    { x: -0.068, w: 0.022 },
    { x: 0.000, w: 0.104 }, // Spacebar
    { x: 0.068, w: 0.022 },
    { x: 0.092, w: 0.020 },
    { x: 0.118, w: 0.022 },
  ];
  botKeys.forEach((bk) => {
    const key = new THREE.Mesh(new THREE.BoxGeometry(bk.w, keyH, 0.013), keyMat);
    key.position.set(bk.x, deckY + keyH * 0.45, botZ);
    group.add(key);
  });

  // Trackpad (towards user edge -Z)
  const tpMesh = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.001, 0.070), trackpadMat);
  tpMesh.position.set(0, deckY + 0.0001, -0.058);
  group.add(tpMesh);

  // Front thumb-notch lip on -Z
  const notch = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.003, 0.006), pinkTrimMat);
  notch.position.set(0, deckY - 0.0015, -D * 0.5 + 0.003);
  group.add(notch);

  // Hinge barrel at +Z
  const hingeZ = D * 0.5 - 0.006;
  const hingeBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0048, 0.0048, 0.236, 14),
    hingeMat
  );
  hingeBarrel.rotation.z = Math.PI / 2;
  hingeBarrel.position.set(0, deckY - 0.001, hingeZ);
  group.add(hingeBarrel);

  // Lid pivot at hinge line
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, deckY + 0.0005, hingeZ);
  group.add(lidPivot);

  const lidThick = 0.0052;
  const lidDepth = D - 0.004;
  const lidGeo = createRoundedBoxGeometry(W, lidThick, lidDepth, 0.010, 0.0012);
  // Shift lid so its hinge edge is at z = 0 and it extends toward -Z
  lidGeo.translate(0, 0, -lidDepth * 0.5);

  const lidMesh = new THREE.Mesh(lidGeo, pinkMat);
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  lidPivot.add(lidMesh);

  // Metallic rose-gold emblem on outer lid back (+Y face of lid)
  const emblem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.0008, 24),
    pinkTrimMat
  );
  emblem.position.set(0, lidThick + 0.0002, -lidDepth * 0.5);
  lidPivot.add(emblem);

  // Inner dark glass bezel on -Y face of lid
  const bezelMesh = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.010, 0.001, lidDepth - 0.010),
    new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.16, metalness: 0.1 })
  );
  bezelMesh.position.set(0, -0.0001, -lidDepth * 0.5);
  lidPivot.add(bezelMesh);

  if (open) {
    // Lit screen on -Y face of lid
    const screenTex = createLaptopScreenTexture();
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: screenTex,
      emissive: 0xffffff,
      emissiveMap: screenTex,
      emissiveIntensity: 0.58,
      roughness: 0.18,
      metalness: 0.05,
    });
    const screenGeo = new THREE.PlaneGeometry(W - 0.022, lidDepth - 0.024);
    // Face -Y (downward in closed pose -> faces -X toward user when rotated +112 deg around +X)
    screenGeo.rotateX(Math.PI / 2);
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, -0.0007, -lidDepth * 0.5 - 0.001);
    lidPivot.add(screenMesh);

    // Webcam dot at top of bezel
    const camDot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0022, 0.0022, 0.001, 10),
      new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.2, metalness: 0.4 })
    );
    camDot.position.set(0, -0.0006, -lidDepth + 0.010);
    lidPivot.add(camDot);

    // Open 112 degrees around +X (top reaches Y ~ 0.97)
    lidPivot.rotation.x = (112 * Math.PI) / 180;
  } else {
    // Closed flat
    lidPivot.rotation.x = 0.004;
  }

  return group;
}

/**
 * Builds a wooden tissue box with recessed slot and white tissues.
 */
function buildTissueBox() {
  const group = new THREE.Group();
  group.name = 'TissueBox';

  const woodTex = createWoodGrainTexture();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xd8aa7c,
    map: woodTex,
    roughness: 0.62,
    metalness: 0.04,
  });
  const darkInnerMat = new THREE.MeshStandardMaterial({
    color: 0x2a1d14,
    roughness: 0.85,
  });
  const tissueMat = new THREE.MeshStandardMaterial({
    color: 0xf7f7f4,
    roughness: 0.90,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const W = 0.23;
  const H = 0.095;
  const D = 0.12;

  const boxGeo = createRoundedBoxGeometry(W, H, D, 0.008, 0.002);
  const boxMesh = new THREE.Mesh(boxGeo, woodMat);
  boxMesh.castShadow = true;
  boxMesh.receiveShadow = true;
  group.add(boxMesh);

  // Dark slot on top
  const slotMesh = new THREE.Mesh(
    createRoundedBoxGeometry(0.125, 0.003, 0.028, 0.012, 0.0005),
    darkInnerMat
  );
  slotMesh.position.y = H - 0.0015;
  group.add(slotMesh);

  // Sculpted white tissues emerging from the slot
  const tissue1 = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.068, 6, 4), tissueMat);
  const pos1 = tissue1.geometry.attributes.position;
  for (let i = 0; i < pos1.count; i++) {
    const x = pos1.getX(i);
    const y = pos1.getY(i);
    const z = Math.sin(x * 38) * 0.008 + Math.cos(y * 28) * 0.006;
    pos1.setZ(i, z);
  }
  tissue1.geometry.computeVertexNormals();
  tissue1.position.set(-0.008, H + 0.024, 0.002);
  tissue1.rotation.set(0.18, 0.12, 0.14);
  tissue1.castShadow = true;
  group.add(tissue1);

  const tissue2 = new THREE.Mesh(new THREE.PlaneGeometry(0.082, 0.056, 5, 4), tissueMat);
  const pos2 = tissue2.geometry.attributes.position;
  for (let i = 0; i < pos2.count; i++) {
    const x = pos2.getX(i);
    const y = pos2.getY(i);
    pos2.setZ(i, Math.cos(x * 34) * 0.007 - Math.sin(y * 24) * 0.005);
  }
  tissue2.geometry.computeVertexNormals();
  tissue2.position.set(0.012, H + 0.019, -0.004);
  tissue2.rotation.set(-0.22, -0.18, -0.16);
  tissue2.castShadow = true;
  group.add(tissue2);

  return group;
}

/**
 * Builds the tall white insulated thermos (Thermos1).
 */
function buildThermos1() {
  const group = new THREE.Group();
  group.name = 'Thermos1';

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf2f2ee,
    roughness: 0.34,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4da,
    roughness: 0.24,
    metalness: 0.82,
  });
  const greyCapMat = new THREE.MeshStandardMaterial({
    color: 0xdcdcd6,
    roughness: 0.42,
    metalness: 0.08,
  });

  // Main body profile via LatheGeometry (y = 0 .. 0.195)
  const bodyPts = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.038, 0.000),
    new THREE.Vector2(0.041, 0.005),
    new THREE.Vector2(0.041, 0.188),
    new THREE.Vector2(0.038, 0.195),
    new THREE.Vector2(0.000, 0.195),
  ];
  const bodyMesh = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 28), whiteMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Brushed stainless steel collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.039, 0.015, 28), steelMat);
  collar.position.y = 0.2025;
  collar.castShadow = true;
  group.add(collar);

  // White/grey screw lid
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.032, 28), greyCapMat);
  cap.position.y = 0.226;
  cap.castShadow = true;
  group.add(cap);

  // Small carry loop handle on top
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0032, 8, 18, Math.PI), greyCapMat);
  loop.position.set(0, 0.241, 0);
  group.add(loop);

  return group;
}

/**
 * Builds an Owl Labs Meeting Owl-style 360-degree conference camera (~28 cm tall).
 * Features a round black base disc, matte black owl-body column, rounded head with
 * subtle ear-tuft contours, two large round owl-eye camera lenses facing +Z,
 * and a top 360-degree camera dome with LED ring.
 */
function buildOwlCam() {
  const group = new THREE.Group();
  group.name = 'OwlCam';

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1f,
    roughness: 0.62,
    metalness: 0.10,
  });
  const speakerGrilleMat = new THREE.MeshStandardMaterial({
    color: 0x24272c,
    roughness: 0.78,
    metalness: 0.06,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x111316,
    roughness: 0.28,
    metalness: 0.45,
  });
  const lensGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x3b485e,
    roughness: 0.2,
    metalness: 0.5,
  });
  const ledRingMat = new THREE.MeshStandardMaterial({
    color: 0x4ae08c,
    emissive: 0x28b86a,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  // 1. Round black base disc (y = 0 .. 0.015)
  const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.015, 32), bezelMat);
  baseMesh.position.y = 0.0075;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 2. Owl-body column & rounded head via LatheGeometry (y = 0.015 .. 0.266)
  const bodyPts = [
    new THREE.Vector2(0.000, 0.015),
    new THREE.Vector2(0.048, 0.015),
    new THREE.Vector2(0.050, 0.055),
    new THREE.Vector2(0.046, 0.130),
    new THREE.Vector2(0.043, 0.175),
    new THREE.Vector2(0.048, 0.205),
    new THREE.Vector2(0.050, 0.232),
    new THREE.Vector2(0.044, 0.254),
    new THREE.Vector2(0.026, 0.265),
    new THREE.Vector2(0.000, 0.266),
  ];
  const bodyMesh = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 32), matteBlackMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Mid-body acoustic speaker grille band
  const grilleBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0472, 0.0492, 0.072, 32, 1, true), speakerGrilleMat);
  grilleBand.position.y = 0.092;
  group.add(grilleBand);

  // Subtle owl ear-tuft brow ridges on upper left/right of head
  for (const side of [-1, 1]) {
    const tuftGeo = new THREE.SphereGeometry(0.016, 14, 12);
    tuftGeo.scale(1.1, 0.65, 0.85);
    const tuft = new THREE.Mesh(tuftGeo, matteBlackMat);
    tuft.position.set(side * 0.026, 0.250, 0.014);
    tuft.rotation.z = side * -0.35;
    tuft.castShadow = true;
    group.add(tuft);
  }

  // 3. Two large round "owl-eye" camera lenses on the front (+Z)
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.020, 0.224, 0.044);
    eyeGroup.rotation.y = side * 0.24;

    const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.0032, 12, 24), bezelMat);
    eyeGroup.add(outerBezel);

    const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.006, 24), bezelMat);
    backing.rotation.x = Math.PI / 2;
    backing.position.z = -0.003;
    eyeGroup.add(backing);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), lensGlassMat);
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1, 1, 0.45);
    lens.position.z = -0.001;
    eyeGroup.add(lens);

    const pupil = new THREE.Mesh(new THREE.RingGeometry(0.0035, 0.0062, 18), pupilMat);
    pupil.position.z = 0.0046;
    eyeGroup.add(pupil);

    group.add(eyeGroup);
  }

  // Small owl-beak / center status ridge between & below the eyes
  const beakGeo = new THREE.ConeGeometry(0.0055, 0.012, 4);
  beakGeo.rotateX(Math.PI * 0.72);
  beakGeo.rotateY(Math.PI / 4);
  const beak = new THREE.Mesh(beakGeo, bezelMat);
  beak.position.set(0, 0.205, 0.050);
  group.add(beak);

  // 4. Top 360-degree camera turret & green LED ring on the crown (reaching ~0.28 m)
  const topNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.008, 24), bezelMat);
  topNeck.position.y = 0.268;
  group.add(topNeck);

  const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.0016, 8, 24), ledRingMat);
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.y = 0.266;
  group.add(ledRing);

  const topDome = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), lensGlassMat);
  topDome.position.y = 0.271;
  group.add(topDome);

  return group;
}

/**
 * Builds the second white bottle (WhiteBottle2).
 */
function buildWhiteBottle2() {
  const group = new THREE.Group();
  group.name = 'WhiteBottle2';

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xefefeb,
    roughness: 0.36,
    metalness: 0.05,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xc8ccd2,
    roughness: 0.25,
    metalness: 0.80,
  });

  const pts = [
    new THREE.Vector2(0.000, 0.000),
    new THREE.Vector2(0.036, 0.000),
    new THREE.Vector2(0.039, 0.006),
    new THREE.Vector2(0.039, 0.145),
    new THREE.Vector2(0.034, 0.165),
    new THREE.Vector2(0.025, 0.178),
    new THREE.Vector2(0.025, 0.184),
    new THREE.Vector2(0.000, 0.184),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 26), whiteMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 24), silverMat);
  ring.position.y = 0.186;
  group.add(ring);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.027, 0.022, 24), whiteMat);
  cap.position.y = 0.200;
  cap.castShadow = true;
  group.add(cap);

  return group;
}

/**
 * Builds the white multi-outlet power strip with sockets, rocker switch, and plugs.
 */
function buildPowerStrip() {
  const group = new THREE.Group();
  group.name = 'PowerStrip';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xeeeeea,
    roughness: 0.42,
    metalness: 0.05,
  });
  const wellMat = new THREE.MeshStandardMaterial({
    color: 0x2a2c30,
    roughness: 0.75,
  });
  const switchMat = new THREE.MeshStandardMaterial({
    color: 0xe63928,
    emissive: 0xff2a14,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const plugBlackMat = new THREE.MeshStandardMaterial({
    color: 0x1d1f24,
    roughness: 0.5,
  });
  const plugWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f0,
    roughness: 0.4,
  });

  const W = 0.064;
  const H = 0.030;
  const D = 0.285;

  const stripMesh = new THREE.Mesh(createRoundedBoxGeometry(W, H, D, 0.008, 0.0015), bodyMat);
  stripMesh.castShadow = true;
  stripMesh.receiveShadow = true;
  group.add(stripMesh);

  // Red illuminated rocker switch near -Z end
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.024), switchMat);
  rocker.position.set(0, H + 0.001, -D * 0.5 + 0.026);
  rocker.rotation.x = 0.12;
  group.add(rocker);

  // 5 socket wells along Z
  const socketWellGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.003, 18);
  const slotGeo = new THREE.BoxGeometry(0.0025, 0.002, 0.007);
  for (let i = 0; i < 5; i++) {
    const sz = -0.075 + i * 0.045;
    const well = new THREE.Mesh(socketWellGeo, wellMat);
    well.position.set(0, H - 0.0005, sz);
    group.add(well);

    [-0.006, 0.006].forEach((sx) => {
      const slot = new THREE.Mesh(slotGeo, wellMat);
      slot.position.set(sx, H + 0.001, sz);
      group.add(slot);
    });
  }

  // Two plugs seated in the strip
  const plug1 = new THREE.Mesh(createRoundedBoxGeometry(0.032, 0.022, 0.032, 0.006, 0.001), plugBlackMat);
  plug1.position.set(0, H - 0.002, -0.030);
  plug1.castShadow = true;
  group.add(plug1);

  const plug2 = new THREE.Mesh(createRoundedBoxGeometry(0.030, 0.024, 0.030, 0.006, 0.001), plugWhiteMat);
  plug2.position.set(0, H - 0.002, 0.060);
  plug2.castShadow = true;
  group.add(plug2);

  return group;
}

/**
 * Builds a black laptop power brick with LED indicator and strain-relief boots.
 */
function buildPowerBrick() {
  const group = new THREE.Group();
  group.name = 'PowerBrick';

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x1d1e22,
    roughness: 0.46,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x141518,
    roughness: 0.72,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x44ff77,
    emissive: 0x33ee66,
    emissiveIntensity: 0.85,
  });

  const W = 0.050;
  const H = 0.028;
  const D = 0.112;

  const brick = new THREE.Mesh(createRoundedBoxGeometry(W, H, D, 0.006, 0.0015), blackMat);
  brick.castShadow = true;
  brick.receiveShadow = true;
  group.add(brick);

  // Strain relief boots on both ends
  const bootGeo = new THREE.CylinderGeometry(0.0055, 0.007, 0.016, 12);
  bootGeo.rotateX(Math.PI / 2);
  [-1, 1].forEach((dir) => {
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, H * 0.45, dir * (D * 0.5 + 0.007));
    group.add(boot);
  });

  // LED indicator dot
  const led = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.001, 10), ledMat);
  led.position.set(0.012, H + 0.0002, 0.032);
  group.add(led);

  return group;
}

/**
 * Builds a compact white phone charger block.
 */
function buildPhoneCharger() {
  const group = new THREE.Group();
  group.name = 'PhoneCharger';

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f0,
    roughness: 0.32,
    metalness: 0.05,
  });
  const body = new THREE.Mesh(createRoundedBoxGeometry(0.032, 0.026, 0.042, 0.005, 0.001), whiteMat);
  body.castShadow = true;
  group.add(body);

  return group;
}

/**
 * Builds a black wireless mouse.
 */
function buildMouse() {
  const group = new THREE.Group();
  group.name = 'WirelessMouse';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x202227,
    roughness: 0.38,
    metalness: 0.12,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x3b3e46,
    roughness: 0.5,
    metalness: 0.3,
  });

  // Sculpted dome mouse body
  const domeGeo = new THREE.SphereGeometry(0.032, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
  domeGeo.scale(0.92, 0.98, 1.65);
  groundGeometry(domeGeo, true);
  const dome = new THREE.Mesh(domeGeo, bodyMat);
  dome.castShadow = true;
  dome.receiveShadow = true;
  group.add(dome);

  // Scroll wheel
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.005, 14), wheelMat);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, 0.025, -0.024);
  group.add(wheel);

  return group;
}

/**
 * Builds a white ruled notepad with a ballpoint pen resting on it.
 */
function buildNotepadAndPen() {
  const group = new THREE.Group();
  group.name = 'NotepadAndPen';

  const padTex = createNotepadTexture();
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf6f5ef,
    map: padTex,
    roughness: 0.85,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: 0xe6e4dc,
    roughness: 0.85,
  });

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.008, 0.205),
    [sideMat, sideMat, paperMat, sideMat, sideMat, sideMat]
  );
  pad.position.y = 0.004;
  pad.castShadow = true;
  pad.receiveShadow = true;
  group.add(pad);

  // Ballpoint pen on top
  const penGroup = new THREE.Group();
  const penBodyMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.35, metalness: 0.3 });
  const penTipMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.25, metalness: 0.8 });

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.125, 12), penBodyMat);
  barrel.rotation.x = Math.PI / 2;
  penGroup.add(barrel);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.016, 12), penTipMat);
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.0705;
  penGroup.add(tip);

  penGroup.position.set(0.018, 0.0122, 0.010);
  penGroup.rotation.y = 0.42;
  group.add(penGroup);

  return group;
}

/**
 * Builds 3D CatmullRom spline cables resting cleanly on Y = 0.754.
 */
function buildCables() {
  const group = new THREE.Group();
  group.name = 'TableCables';

  const blackCableMat = new THREE.MeshStandardMaterial({
    color: 0x1a1b1f,
    roughness: 0.58,
    metalness: 0.05,
  });
  const whiteCableMat = new THREE.MeshStandardMaterial({
    color: 0xeaeae6,
    roughness: 0.46,
    metalness: 0.04,
  });

  const addCable = (points, radius, mat, tubularSegments = 40) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // 1. Power strip main white cord snaking to the table edge and down to floor
  addCable(
    [
      [-1.46, 0.756, -0.06],
      [-1.34, 0.754, -0.11],
      [-1.15, 0.754, -0.16],
      [-1.00, 0.754, -0.19],
      [-0.985, 0.720, -0.20],
      [-1.01, 0.420, -0.22],
      [-1.08, 0.005, -0.24],
    ],
    0.0040,
    whiteCableMat,
    48
  );

  // 2. PowerStrip -> Brick 1 AC cable (black)
  addCable(
    [
      [-1.46, 0.768, 0.05],
      [-1.43, 0.754, 0.14],
      [-1.46, 0.754, 0.21],
      [-1.48, 0.756, 0.24],
    ],
    0.0032,
    blackCableMat,
    24
  );

  // 3. Brick 1 -> Laptop 1 DC cable (black)
  addCable(
    [
      [-1.50, 0.756, 0.33],
      [-1.54, 0.754, 0.48],
      [-1.59, 0.754, 0.68],
      [-1.67, 0.754, 0.81],
      [-1.74, 0.756, 0.84],
    ],
    0.0028,
    blackCableMat,
    36
  );

  // 4. PowerStrip -> Brick 2 AC cable (black)
  addCable(
    [
      [-1.46, 0.768, 0.01],
      [-1.49, 0.754, -0.06],
      [-1.52, 0.754, -0.11],
      [-1.53, 0.756, -0.14],
    ],
    0.0032,
    blackCableMat,
    24
  );

  // 5. Brick 2 -> trailing DC cable along table toward -Z (black)
  addCable(
    [
      [-1.56, 0.756, -0.23],
      [-1.63, 0.754, -0.34],
      [-1.68, 0.754, -0.50],
      [-1.61, 0.754, -0.68],
      [-1.64, 0.754, -0.82],
    ],
    0.0028,
    blackCableMat,
    36
  );

  // 6. White USB-C / phone charging cable curving across the foreground tabletop
  addCable(
    [
      [-1.44, 0.768, 0.14],
      [-1.36, 0.754, 0.28],
      [-1.40, 0.754, 0.48],
      [-1.47, 0.754, 0.76],
      [-1.49, 0.754, 0.98],
      [-1.44, 0.754, 1.12],
    ],
    0.0026,
    whiteCableMat,
    40
  );

  return group;
}

/**
 * Builds all tabletop props grounded cleanly at Y = 0.750.
 * @returns {THREE.Group} Group('TableProps')
 */
export function buildTableProps() {
  const root = new THREE.Group();
  root.name = 'TableProps';

  // Two unmistakable metallic pink / rose-gold laptops, both unobstructed from Photo Angle
  const laptop1 = buildPinkLaptop({ open: true });
  laptop1.position.set(-1.76, TABLE_Y, 0.94);
  laptop1.rotation.y = Math.PI / 2 + 0.08;
  root.add(laptop1);

  const laptop2 = buildPinkLaptop({ open: false });
  laptop2.position.set(-1.62, TABLE_Y, 0.46);
  laptop2.rotation.y = Math.PI / 2 - 0.08;
  root.add(laptop2);

  // Two wooden tissue boxes with tissues (placed clear of the sightline to both pink laptops)
  const tissueBox1 = buildTissueBox();
  tissueBox1.position.set(-1.22, TABLE_Y, 0.06);
  tissueBox1.rotation.y = 0.12;
  root.add(tissueBox1);

  const tissueBox2 = buildTissueBox();
  tissueBox2.position.set(-1.56, TABLE_Y, -2.02);
  tissueBox2.rotation.y = -0.10;
  root.add(tissueBox2);

  // Tall white thermos + second white bottle
  const thermos1 = buildThermos1();
  thermos1.position.set(-1.36, TABLE_Y, 1.28);
  root.add(thermos1);

  const bottle2 = buildWhiteBottle2();
  bottle2.position.set(-1.52, TABLE_Y, -0.35);
  root.add(bottle2);

  // White power strip
  const powerStrip = buildPowerStrip();
  powerStrip.position.set(-1.54, TABLE_Y, -0.06);
  powerStrip.rotation.y = 0.08;
  root.add(powerStrip);

  // Meeting Owl 360 conference camera at the centre of the long table (between thermos1 & tissueBox1)
  const owlCam = buildOwlCam();
  owlCam.position.set(-1.36, TABLE_Y, 0.28);
  owlCam.rotation.y = -Math.PI * 0.42;
  root.add(owlCam);

  // Black power bricks & phone charger
  const brick1 = buildPowerBrick();
  brick1.position.set(-1.58, TABLE_Y, 0.24);
  brick1.rotation.y = 0.35;
  root.add(brick1);

  const brick2 = buildPowerBrick();
  brick2.position.set(-1.54, TABLE_Y, -0.18);
  brick2.rotation.y = -0.28;
  root.add(brick2);

  const charger = buildPhoneCharger();
  charger.position.set(-1.42, TABLE_Y, 1.12);
  charger.rotation.y = 0.22;
  root.add(charger);

  // Foreground mouse and notepad + pen
  const mouse = buildMouse();
  mouse.position.set(-1.62, TABLE_Y, 1.30);
  mouse.rotation.y = 0.25;
  root.add(mouse);

  const notepad = buildNotepadAndPen();
  notepad.position.set(-1.82, TABLE_Y, 1.34);
  notepad.rotation.y = -0.12;
  root.add(notepad);

  // Quiet coffee service on the open right side of the table, clear of the laptops.
  const coffeeSet = new THREE.Group();
  coffeeSet.name = 'CoffeeCupAndSaucer';
  const saucerMat = new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: 0.3 });
  const cupMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f0e8, roughness: 0.22, clearcoat: 0.45 });
  const coffeeMat = new THREE.MeshStandardMaterial({ color: 0x39251d, roughness: 0.24 });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 40), saucerMat);
  saucer.position.y = 0.008;
  coffeeSet.add(saucer);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.052, 0.085, 32, 1, true), cupMat);
  cup.position.y = 0.052;
  coffeeSet.add(cup);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.058, 32), coffeeMat);
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.095;
  coffeeSet.add(coffee);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 10, 24), cupMat);
  handle.position.set(0.075, 0.055, 0);
  coffeeSet.add(handle);
  coffeeSet.position.set(0.40, TABLE_Y, 0.82);
  coffeeSet.rotation.y = -0.22;
  coffeeSet.traverse((part) => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
  root.add(coffeeSet);

  // 3D spline cables
  root.add(buildCables());

  return root;
}
