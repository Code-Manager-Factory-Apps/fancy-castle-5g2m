import * as THREE from 'three';

/** Construct the finished architectural envelope and its wall-mounted details. */
export function buildRoomShell() {
  const root = new THREE.Group();
  root.name = 'RoomShell';

  const mats = {
    grout: new THREE.MeshStandardMaterial({ color: 0xaaa79e, roughness: 0.88 }),
    tile: new THREE.MeshPhysicalMaterial({ color: 0xe9e3d3, roughness: 0.19, metalness: 0.0, clearcoat: 0.48, clearcoatRoughness: 0.16 }),
    tileAlt: new THREE.MeshPhysicalMaterial({ color: 0xe5dfcf, roughness: 0.21, metalness: 0.0, clearcoat: 0.42, clearcoatRoughness: 0.18 }),
    plaster: new THREE.MeshStandardMaterial({ color: 0xb9b8b2, roughness: 0.92 }),
    plasterLight: new THREE.MeshStandardMaterial({ color: 0xd1d0ca, roughness: 0.88 }),
    wallCore: new THREE.MeshStandardMaterial({ color: 0xaaa9a3, roughness: 0.92 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x282b2d, roughness: 0.36, metalness: 0.25 }),
    mullion: new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: 0.31, metalness: 0.3 }),
    walnut: new THREE.MeshStandardMaterial({ color: 0x63442c, roughness: 0.42 }),
    walnutDark: new THREE.MeshStandardMaterial({ color: 0x432d20, roughness: 0.48 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x8eabb0, roughness: 0.14, metalness: 0.05, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
    glassTint: new THREE.MeshPhysicalMaterial({ color: 0x66818b, roughness: 0.2, metalness: 0.08, transparent: true, opacity: 0.33, side: THREE.DoubleSide, depthWrite: false }),
    blind: new THREE.MeshStandardMaterial({ color: 0x8c8d8c, roughness: 0.73, metalness: 0.0, side: THREE.DoubleSide }),
    blindEdge: new THREE.MeshStandardMaterial({ color: 0x707474, roughness: 0.58 }),
    door: new THREE.MeshStandardMaterial({ color: 0x795b3e, roughness: 0.56 }),
    doorInset: new THREE.MeshStandardMaterial({ color: 0x684a31, roughness: 0.62 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xbfc2c0, roughness: 0.32, metalness: 0.72 }),
    ac: new THREE.MeshStandardMaterial({ color: 0xf3f3ef, roughness: 0.4 }),
    acVent: new THREE.MeshStandardMaterial({ color: 0x969b9a, roughness: 0.65 }),
    muralBase: new THREE.MeshStandardMaterial({ color: 0x8b9aa2, roughness: 0.86, side: THREE.DoubleSide }),
    muralDark: new THREE.MeshStandardMaterial({ color: 0x526a78, roughness: 0.9, side: THREE.DoubleSide }),
    muralMid: new THREE.MeshStandardMaterial({ color: 0x718691, roughness: 0.9, side: THREE.DoubleSide }),
    muralPale: new THREE.MeshStandardMaterial({ color: 0xa9b4b8, roughness: 0.94, side: THREE.DoubleSide }),
    exteriorSky: new THREE.MeshStandardMaterial({ color: 0x456080, emissive: 0x1a2d44, emissiveIntensity: 0.6, roughness: 1, side: THREE.DoubleSide }),
    exteriorGround: new THREE.MeshStandardMaterial({ color: 0x2c3631, roughness: 1, side: THREE.DoubleSide }),
    foliage: [0x263f36, 0x325240, 0x3e5c45, 0x4f6847, 0x284342].map(color => new THREE.MeshStandardMaterial({ color, emissive: 0x0b1714, emissiveIntensity: 0.25, roughness: 0.96 })),
  };

  function box(name, size, position, material, parent = root, bevel = 0) {
    let geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
    if (bevel > 0) {
      // Subtle rounded product edges are made with a bevelled box profile where possible.
      // Keep box topology simple and export-safe; trim overlays soften the silhouette.
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cylinder(name, radiusTop, radiusBottom, height, position, material, segments = 10, parent = root) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function sphere(name, radius, position, material, scale = [1, 1, 1], parent = root) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 9), material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function polygon(name, points, y, material, parent = root) {
    const vertices = [];
    for (const [x, z] of points) vertices.push(x, y, z);
    const indices = [];
    for (let i = 1; i < points.length - 1; i++) indices.push(0, i, i + 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Continuous subfloor and the 0.8 m ceramic grid; finished tile top sits at Y = 0.000.
  box('Floor structural bed', [6.48, 0.16, 7.28], [0, -0.115, 0], mats.wallCore);
  box('Cream tile grout bed', [6.4, 0.020, 7.2], [0, -0.020, 0], mats.grout);
  const tileSize = 0.786;
  const tileGap = 0.014;
  let tileIndex = 0;
  for (let ix = 0; ix < 8; ix++) {
    for (let iz = 0; iz < 9; iz++) {
      const x = -3.2 + 0.4 + ix * 0.8;
      const z = -3.6 + 0.4 + iz * 0.8;
      const mesh = box(`Gloss cream ceramic tile ${String(++tileIndex).padStart(2, '0')}`,
        [tileSize, 0.024, tileSize], [x, -0.012, z], ((ix + iz) % 4 === 0) ? mats.tileAlt : mats.tile);
      mesh.userData.tile = true;
      // A faint narrow bevel highlight along tile edges catches broad room reflections.
      box(`Tile edge highlight ${tileIndex}`, [tileSize - 0.018, 0.001, tileGap * 0.42], [x, -0.0002, z - tileSize / 2 + 0.009], mats.plasterLight);
    }
  }

  // Opaque left wall around the tall window (including full header return behind the AC) and walnut reveal.
  box('Left wall rear plaster return', [0.18, 2.9, 0.98], [-3.29, 1.45, -3.11], mats.plaster);
  box('Left wall grey plaster main bay', [0.18, 2.9, 3.57], [-3.29, 1.45, -0.835], mats.plaster);
  box('Left wall front pier', [0.18, 2.9, 1.55], [-3.29, 1.45, 2.825], mats.plaster);
  box('Left wall upper window header return', [0.18, 0.54, 1.16], [-3.29, 2.63, 1.50], mats.plaster);
  box('Left window exterior dusk backing', [0.04, 2.50, 1.50], [-3.55, 1.25, 1.50], mats.exteriorSky);
  box('Walnut corner column', [0.22, 2.9, 0.34], [-3.16, 1.45, -2.785], mats.walnut);
  box('Walnut column dark side reveal', [0.035, 2.9, 0.045], [-3.045, 1.45, -2.785], mats.walnutDark);
  for (let y = 0.10; y < 2.88; y += 0.42) {
    box(`Walnut grain stripe ${Math.round(y * 100)}`, [0.006, 0.34, 0.008], [-3.043, y, -2.79 + (Math.round(y * 100) % 3) * 0.035], mats.walnutDark);
  }

  // Left wall window: dark frame, cool glazing, cream venetian slats and sill.
  const leftWinZ = 1.50;
  const leftWinY = 1.185;
  const leftWinW = 1.10;
  const leftWinH = 2.27;
  box('Left window glazing', [0.025, leftWinH, leftWinW], [-3.185, leftWinY, leftWinZ], mats.glassTint);
  box('Left window outer jamb front', [0.11, 2.39, 0.065], [-3.15, 1.20, 2.08], mats.trim);
  box('Left window outer jamb rear', [0.11, 2.39, 0.065], [-3.15, 1.20, 0.92], mats.trim);
  box('Left window header', [0.11, 0.07, 1.22], [-3.15, 2.365, 1.50], mats.trim);
  box('Left window sill', [0.19, 0.06, 1.24], [-3.15, 0.03, 1.50], mats.plasterLight);
  box('Left window central mullion', [0.055, 2.27, 0.045], [-3.125, 1.185, 1.50], mats.mullion);
  box('Left window horizontal divider', [0.055, 0.045, 1.10], [-3.125, 1.16, 1.50], mats.mullion);
  // Slim blind slats sit inside the frame and reveal their repeated edges under light.
  const leftBlind = new THREE.MeshStandardMaterial({ color: 0xe3ded0, roughness: 0.64, side: THREE.DoubleSide });
  for (let i = 0; i < 13; i++) {
    const y = 1.36 + i * 0.073;
    const slat = box(`Left window cream blind slat ${String(i + 1).padStart(2, '0')}`,
      [0.025, 0.014, 1.02], [-3.105, y, 1.50], leftBlind);
    slat.rotation.x = -0.08;
  }
  box('Left window blind top cassette', [0.065, 0.065, 1.10], [-3.105, 2.245, 1.50], mats.plasterLight);
  for (const z of [1.12, 1.88]) {
    cylinder(`Blind pull cord ${z}`, 0.004, 0.004, 0.79, [-3.09, 1.88, z], mats.trim, 6);
  }

  // Wall mounted split AC, with shaped casing, dark outlet, vanes, indicator and piping.
  box('Split air conditioner casing', [0.27, 0.30, 0.92], [-3.055, 2.535, 1.50], mats.ac);
  box('AC top softly rounded cap', [0.24, 0.035, 0.88], [-3.045, 2.69, 1.50], mats.plasterLight);
  box('AC front outlet recess', [0.018, 0.075, 0.77], [-2.913, 2.414, 1.50], mats.acVent);
  box('AC lower air deflector', [0.025, 0.025, 0.73], [-2.899, 2.385, 1.50], mats.plasterLight);
  for (let i = 0; i < 17; i++) box(`AC outlet vane ${i + 1}`, [0.021, 0.006, 0.009], [-2.897, 2.424, 1.145 + i * 0.044], mats.trim);
  sphere('AC status light', 0.012, [-2.899, 2.565, 1.88], new THREE.MeshStandardMaterial({ color: 0x8ac3b5, emissive: 0x1d5147, emissiveIntensity: 0.2, roughness: 0.3 }));
  box('AC service conduit vertical', [0.025, 0.32, 0.035], [-3.075, 2.22, 2.16], mats.plasterLight);

  // Back wall is a broad glazed curtain wall; the short left return remains opaque.
  box('Back wall opaque left return', [0.86, 2.9, 0.18], [-2.78, 1.45, -3.69], mats.plaster);
  box('Back window sill', [5.55, 0.11, 0.24], [0.425, 0.055, -3.66], mats.plasterLight);
  box('Back window header', [5.55, 0.13, 0.24], [0.425, 2.835, -3.66], mats.plasterLight);
  box('Back glazing plane', [5.50, 2.68, 0.028], [0.425, 1.40, -3.635], mats.glass);
  // Exterior dusk sky sits BEHIND the courtyard trees, hedges and boundary wall.
  box('Twilight courtyard sky', [10.6, 5.2, 0.04], [0.425, 2.10, -6.70], mats.exteriorSky);
  box('Exterior courtyard left wing', [0.06, 5.0, 3.4], [-4.4, 2.0, -5.0], mats.exteriorSky);
  box('Exterior courtyard right wing', [0.06, 5.0, 3.4], [5.2, 2.0, -5.0], mats.exteriorSky);
  box('Dusk courtyard ground', [10.0, 0.40, 3.2], [0.425, -0.20, -5.20], mats.exteriorGround);
  box('Far courtyard boundary wall', [9.8, 1.05, 0.12], [0.425, 0.52, -6.42], new THREE.MeshStandardMaterial({ color: 0x4b4e4a, roughness: 1 }));
  // Tall slender mullions with a strong rhythm visible from both inside and orbiting outside.
  for (let i = 0; i <= 8; i++) {
    const x = -2.325 + i * 0.6875;
    box(`Back window vertical mullion ${i + 1}`, [0.052, 2.68, 0.07], [x, 1.40, -3.60], mats.mullion);
  }
  for (const y of [0.12, 2.70]) box(`Back window horizontal perimeter ${y}`, [5.53, 0.055, 0.09], [0.425, y, -3.60], mats.trim);
  box('Back window transom', [5.45, 0.045, 0.08], [0.425, 1.39, -3.60], mats.mullion);
  // A glazed door-like central pane and a softly visible reflection tint panel.
  box('Curtain wall center glass highlight', [0.55, 2.48, 0.009], [0.43, 1.42, -3.611], new THREE.MeshPhysicalMaterial({ color: 0xb8c3c0, roughness: 0.12, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false }));

  // Roller blinds cover the upper half of the back glazing, lowering to the specified uneven heights.
  function rollerBlind(label, x, width, bottomY) {
    const topY = 2.64;
    const h = topY - bottomY;
    box(`${label} roller blind fabric`, [width, h, 0.018], [x, topY - h / 2, -3.555], mats.blind);
    box(`${label} weighted bottom hem`, [width + 0.012, 0.035, 0.036], [x, bottomY + 0.008, -3.54], mats.blindEdge);
    box(`${label} roller tube`, [width + 0.045, 0.045, 0.045], [x, 2.665, -3.54], mats.steel);
    for (let y = bottomY + 0.13; y < topY - 0.04; y += 0.17) {
      box(`${label} soft fold ${y.toFixed(2)}`, [width - 0.03, 0.008, 0.004], [x, y, -3.542], new THREE.MeshStandardMaterial({ color: 0x777979, roughness: 0.85 }));
    }
    cylinder(`${label} pull chain`, 0.005, 0.005, 0.42, [x + width * 0.43, bottomY + 0.22, -3.515], mats.trim, 7);
  }
  rollerBlind('Left half grey roller blind', -1.02, 2.48, 1.98);
  rollerBlind('Center grey roller blind', 0.95, 1.39, 1.82);
  rollerBlind('Right half grey roller blind', 2.33, 1.56, 1.66);

  // Layered courtyard planting: trunks plus individually shaded leaf clusters read as dusk greenery.
  function exteriorTree(name, x, z, height, spread, seed) {
    cylinder(`${name} trunk`, 0.055, 0.095, height * 0.52, [x, 0.30 + height * 0.26, z], new THREE.MeshStandardMaterial({ color: 0x51483c, roughness: 1 }), 7);
    let state = seed;
    const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
    for (let i = 0; i < 27; i++) {
      const a = rand() * Math.PI * 2;
      const radius = spread * Math.sqrt(rand());
      const yy = 0.66 + height * 0.27 + rand() * height * 0.32;
      const rr = 0.13 + rand() * 0.15;
      const material = mats.foliage[Math.floor(rand() * mats.foliage.length)];
      sphere(`${name} leaf cluster ${String(i + 1).padStart(2, '0')}`, rr,
        [x + Math.cos(a) * radius, yy, z + Math.sin(a) * radius * 0.45], material,
        [1.12 + rand() * 0.5, 0.78 + rand() * 0.55, 0.72 + rand() * 0.5]);
    }
  }
  exteriorTree('Courtyard tree left', -1.95, -4.55, 2.30, 0.72, 173);
  exteriorTree('Courtyard tree middle', 0.10, -5.16, 2.45, 0.76, 993);
  exteriorTree('Courtyard tree right', 2.55, -4.66, 2.18, 0.70, 371);
  for (let i = 0; i < 13; i++) {
    const x = -2.15 + i * 0.43;
    sphere(`Distant hedge mass ${i + 1}`, 0.30, [x, 0.64 + (i % 3) * 0.06, -5.94], mats.foliage[(i + 2) % mats.foliage.length], [1.45, 0.78, 0.95]);
  }

  // Right wall: solid plaster backing and a full-size, restrained layered mountain mural.
  box('Right wall structural plaster', [0.18, 2.9, 7.2], [3.29, 1.45, 0], mats.plaster);
  box('Right wall mural field', [0.012, 2.77, 6.90], [3.192, 1.475, 0], mats.muralBase);
  function muralLayer(name, coords, material, offset) {
    const vertices = [];
    for (const [z, y] of coords) vertices.push(3.178 - offset, y, z);
    const indices = [];
    for (let i = 1; i < coords.length - 1; i++) indices.push(0, i, i + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = false;
    root.add(mesh);
  }
  muralLayer('Mural distant pale mountain', [[-3.40,1.10],[-2.63,1.82],[-1.85,1.35],[-0.90,2.13],[0.02,1.46],[0.91,2.03],[1.84,1.35],[2.65,1.94],[3.40,1.28],[3.40,0.12],[-3.40,0.12]], mats.muralPale, 0.010);
  muralLayer('Mural blue slate mountain', [[-3.40,0.76],[-2.72,1.46],[-1.94,0.95],[-0.94,1.64],[-0.20,1.17],[0.85,1.70],[1.66,1.02],[2.54,1.48],[3.40,0.95],[3.40,0.10],[-3.40,0.10]], mats.muralMid, 0.016);
  muralLayer('Mural dark foreground ridge', [[-3.40,0.46],[-2.58,0.91],[-1.70,0.55],[-0.75,1.12],[0.18,0.63],[1.12,1.08],[2.15,0.52],[2.83,0.95],[3.40,0.62],[3.40,0.10],[-3.40,0.10]], mats.muralDark, 0.022);
  // A few long, matte angular brush planes keep the mural composed, not noisy.
  muralLayer('Mural snow cap one', [[-2.63,1.82],[-2.47,1.66],[-2.31,1.69],[-2.16,1.52],[-2.43,1.58]], mats.muralPale, 0.024);
  muralLayer('Mural snow cap two', [[-0.90,2.13],[-0.69,1.91],[-0.51,1.96],[-0.31,1.73],[-0.66,1.83]], mats.muralPale, 0.024);
  muralLayer('Mural snow cap three', [[0.91,2.03],[1.13,1.82],[1.33,1.85],[1.55,1.60],[1.16,1.73]], mats.muralPale, 0.024);
  box('Right wall front corner trim', [0.08, 2.9, 0.08], [3.13, 1.45, 3.56], mats.plasterLight);
  box('Right wall rear corner trim', [0.08, 2.9, 0.08], [3.13, 1.45, -3.56], mats.plasterLight);

  // Closed front wall, with a solid closed office door and properly finished casing.
  const frontZ = 3.69;
  box('Front wall left solid bay', [3.53, 2.9, 0.18], [-1.435, 1.45, frontZ], mats.plaster);
  box('Front wall right solid bay', [1.75, 2.9, 0.18], [2.325, 1.45, frontZ], mats.plaster);
  box('Front wall above door lintel', [1.12, 0.68, 0.18], [0.90, 2.56, frontZ], mats.plaster);
  // Door sits in a shallow recess and is closed flush to the wall's inner face.
  box('Entrance door frame left', [0.075, 2.20, 0.15], [0.28, 1.10, 3.565], mats.walnutDark);
  box('Entrance door frame right', [0.075, 2.20, 0.15], [1.52, 1.10, 3.565], mats.walnutDark);
  box('Entrance door head casing', [1.31, 0.09, 0.15], [0.90, 2.205, 3.565], mats.walnut);
  box('Closed office entrance door', [1.14, 2.09, 0.07], [0.90, 1.095, 3.56], mats.door);
  // Three raised wood panels and slim rails make the door read as a real office door.
  for (const [y, h] of [[1.61, 0.82], [0.69, 0.72], [0.18, 0.22]]) {
    box(`Door recessed panel ${y}`, [0.76, h, 0.014], [0.90, y, 3.515], mats.doorInset);
    box(`Door inner panel face ${y}`, [0.70, h - 0.06, 0.012], [0.90, y, 3.505], mats.door);
  }
  for (const x of [0.51, 1.29]) box(`Door raised stile ${x}`, [0.045, 1.98, 0.025], [x, 1.10, 3.505], mats.walnut);
  box('Door transom rail', [0.80, 0.045, 0.025], [0.90, 1.20, 3.505], mats.walnut);
  cylinder('Door handle spindle', 0.023, 0.023, 0.08, [1.35, 1.04, 3.49], mats.steel, 12);
  sphere('Door round handle', 0.045, [1.35, 1.04, 3.44], mats.steel, [0.75, 1, 1]);
  box('Door threshold', [1.31, 0.035, 0.22], [0.90, 0.018, 3.58], mats.steel);
  for (const y of [0.45, 1.00, 1.58]) box(`Door hinge ${y}`, [0.018, 0.13, 0.028], [0.34, y, 3.47], mats.steel);

  // Ceiling slab closes the shell; the separate ceiling module dresses its interior face.
  box('Continuous closed ceiling backing', [6.45, 0.14, 7.25], [0, 2.98, 0], mats.plasterLight);
  box('Ceiling interior white soffit', [6.4, 0.018, 7.2], [0, 2.895, 0], mats.plasterLight);

  // Architectural baseboards cover the wall-floor joints (resting flush on Y = 0.000).
  box('Left wall skirting', [0.055, 0.12, 7.16], [-3.095, 0.06, 0], mats.plasterLight);
  box('Right wall skirting', [0.055, 0.12, 7.16], [3.095, 0.06, 0], mats.plasterLight);
  box('Front wall skirting left', [3.50, 0.12, 0.055], [-1.45, 0.06, 3.495], mats.plasterLight);
  box('Front wall skirting right', [1.72, 0.12, 0.055], [2.32, 0.06, 3.495], mats.plasterLight);

  root.userData.dimensions = { width: 6.4, depth: 7.2, height: 2.9 };
  return root;
}
