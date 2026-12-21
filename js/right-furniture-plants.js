import * as THREE from 'three';

// Right hand seating group and the four floor plants.  All dimensions are metres.
export function buildRightFurnitureAndPlants() {
  const root = new THREE.Group();
  root.name = 'RightFurnitureAndPlants';

  const wood = new THREE.MeshStandardMaterial({ color: 0xb98242, roughness: 0.39, metalness: 0.01 });
  const woodLight = new THREE.MeshStandardMaterial({ color: 0xd5a45f, roughness: 0.48 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x80552d, roughness: 0.5 });
  const blackMetal = new THREE.MeshStandardMaterial({ color: 0x17191a, roughness: 0.29, metalness: 0.72 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x34383a, roughness: 0.52 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101213, roughness: 0.8 });

  const addMesh = (parent, geometry, material, name) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  function cylinderBetween(parent, a, b, radiusA, radiusB, material, radial = 12, name = 'leg') {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const mesh = addMesh(parent, new THREE.CylinderGeometry(radiusB, radiusA, delta.length(), radial), material, name);
    mesh.position.copy(start.add(end).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return mesh;
  }

  function box(parent, size, position, material, name, bevel = 0) {
    const geometry = new THREE.BoxGeometry(...size);
    if (bevel > 0) {
      // Small edge treatment is represented by a slightly softened, scaled core.
      geometry.computeVertexNormals();
    }
    const mesh = addMesh(parent, geometry, material, name);
    mesh.position.set(...position);
    return mesh;
  }

  function tube(parent, points, radius, material, name, closed = false, segments = 48) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
    return addMesh(parent, new THREE.TubeGeometry(curve, segments, radius, 6, closed), material, name);
  }

  // Round golden-oak meeting table, with a solid eased edge and four splayed steel legs.
  const table = new THREE.Group();
  table.name = 'RoundGoldenOakTable';
  table.position.set(2.05, 0, -0.75);
  root.add(table);
  const tabletop = addMesh(table, new THREE.CylinderGeometry(0.625, 0.64, 0.045, 96, 1), wood, 'GoldenOakRoundTop');
  tabletop.position.y = 0.7175;
  const edge = addMesh(table, new THREE.CylinderGeometry(0.64, 0.64, 0.024, 96), woodDark, 'OakEdgeBand');
  edge.position.y = 0.704;
  // Warm, restrained long grain arcs on the tabletop catch the room light.
  const grainMats = [
    new THREE.MeshStandardMaterial({ color: 0xd09a56, roughness: 0.62 }),
    new THREE.MeshStandardMaterial({ color: 0xa96f37, roughness: 0.61 }),
  ];
  for (let i = 0; i < 9; i++) {
    const y = 0.7409 + (i % 3) * 0.0007;
    const x = -0.45 + i * 0.107;
    const half = Math.sqrt(Math.max(0.015, 0.59 * 0.59 - x * x));
    const wav = (i % 2 ? 1 : -1) * 0.025;
    tube(table, [[x - 0.018, y, -half * 0.84], [x + wav, y, -half * 0.34], [x - wav * 0.55, y, half * 0.32], [x + 0.014, y, half * 0.82]], 0.00115, grainMats[i % 2], `OakGrain${i + 1}`, false, 24);
  }
  // Central underside plate and four legs splayed at the corners of a square footprint.
  const mount = addMesh(table, new THREE.CylinderGeometry(0.22, 0.19, 0.026, 32), blackMetal, 'LegMountingPlate');
  mount.position.y = 0.678;
  const footRadius = 0.40;
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + i * Math.PI / 2;
    const fx = Math.cos(angle) * footRadius, fz = Math.sin(angle) * footRadius;
    cylinderBetween(table, [fx * 0.48, 0.69, fz * 0.48], [fx, 0.010, fz], 0.026, 0.019, blackMetal, 16, `SplayedBlackTableLeg${i + 1}`);
    const foot = addMesh(table, new THREE.CylinderGeometry(0.022, 0.022, 0.014, 12), rubber, `TableLegFoot${i + 1}`);
    foot.position.set(fx, 0.007, fz);
  }

  // Chair shells are smoothly sampled molded surfaces. Local +Z is the direction a sitter faces.
  function makeShellGeometry() {
    const across = 24, along = 32;
    const positions = [], uvs = [], indices = [];
    for (let j = 0; j <= along; j++) {
      const t = j / along;
      let z, y, dy;
      if (t < 0.43) {
        const q = t / 0.43;
        z = 0.245 - q * 0.36;
        y = 0.462 + 0.028 * q;
        dy = 0;
      } else {
        const q = (t - 0.43) / 0.57;
        // A reclined, generous back rises from the seat with a continuous curved transition.
        z = -0.115 - 0.13 * Math.sin(q * Math.PI / 2);
        y = 0.49 + 0.425 * q;
        dy = q;
      }
      for (let i = 0; i <= across; i++) {
        const u = i / across;
        const x = (u - 0.5) * 0.49;
        const side = Math.pow(Math.abs(2 * u - 1), 2);
        const cup = (t < 0.43 ? 0.035 : 0.022) * side;
        positions.push(x, y - cup, z + (t >= 0.43 ? 0.018 * side * dy : 0));
        uvs.push(u, t);
        if (j < along && i < across) {
          const a = j * (across + 1) + i, b = a + across + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const shellGeometry = makeShellGeometry();
  const chairConfigs = [
    { name: 'WhiteMoldedChair', pos: [1.40, 0, -1.23], rot: Math.PI / 2, shell: new THREE.MeshStandardMaterial({ color: 0xe7e5df, roughness: 0.34, side: THREE.DoubleSide }), wood: true },
    { name: 'GreyMoldedChair', pos: [2.67, 0, -1.22], rot: -Math.PI / 2, shell: new THREE.MeshStandardMaterial({ color: 0x85898a, roughness: 0.41, side: THREE.DoubleSide }), wood: false },
    { name: 'WhiteMoldedChairFront', pos: [1.43, 0, -0.20], rot: Math.PI / 2, shell: new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.35, side: THREE.DoubleSide }), wood: false },
    { name: 'DarkCushionedChair', pos: [2.68, 0, -0.20], rot: -Math.PI / 2, shell: new THREE.MeshStandardMaterial({ color: 0x45494a, roughness: 0.74, side: THREE.DoubleSide }), wood: true, cushion: true },
  ];
  chairConfigs.forEach((cfg, ci) => {
    const chair = new THREE.Group();
    chair.name = cfg.name;
    chair.position.set(...cfg.pos);
    chair.rotation.y = cfg.rot;
    root.add(chair);
    const shell = addMesh(chair, shellGeometry, cfg.shell, `${cfg.name}ContinuousShell`);
    shell.material.side = THREE.DoubleSide;
    if (cfg.cushion) {
      const seatPad = addMesh(chair, new THREE.BoxGeometry(0.405, 0.045, 0.34, 3, 1, 3), graphite, 'DarkSeatCushion');
      seatPad.position.set(0, 0.486, 0.055);
      seatPad.scale.set(1, 1, 0.88);
      const backPad = addMesh(chair, new THREE.BoxGeometry(0.40, 0.30, 0.045, 3, 3, 1), graphite, 'DarkBackCushion');
      backPad.position.set(0, 0.735, -0.195);
      backPad.rotation.x = -0.12;
    }
    // Four tapered, splayed legs resting flush at Y = 0.000; braces connect directly to leg positions.
    const legMaterial = cfg.wood ? woodDark : blackMetal;
    const foot = [
      [-0.185, 0.010, 0.175, -0.225, 0.455, 0.19],
      [0.185, 0.010, 0.175, 0.225, 0.455, 0.19],
      [-0.185, 0.010, -0.15, -0.205, 0.455, -0.145],
      [0.185, 0.010, -0.15, 0.205, 0.455, -0.145],
    ];
    const legPointAtY = (leg, y) => {
      const t = (y - leg[1]) / (leg[4] - leg[1]);
      return [
        leg[0] + (leg[3] - leg[0]) * t,
        y,
        leg[2] + (leg[5] - leg[2]) * t,
      ];
    };
    foot.forEach((f, i) => {
      cylinderBetween(chair, [f[0], f[1], f[2]], [f[3], f[4], f[5]], cfg.wood ? 0.014 : 0.012, cfg.wood ? 0.010 : 0.008, legMaterial, 10, `${cfg.name}Leg${i + 1}`);
      const cap = addMesh(chair, new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), rubber, `${cfg.name}FootCap${i + 1}`);
      cap.position.set(f[0], 0.006, f[2]);
    });
    // Structural braces terminate directly inside the leg shafts at matching height.
    if (!cfg.wood) {
      const yB = 0.20;
      const fl = legPointAtY(foot[0], yB);
      const fr = legPointAtY(foot[1], yB);
      const rl = legPointAtY(foot[2], yB);
      const rr = legPointAtY(foot[3], yB);
      cylinderBetween(chair, fl, rl, 0.0065, 0.0065, blackMetal, 8, `${cfg.name}LeftSideBrace`);
      cylinderBetween(chair, fr, rr, 0.0065, 0.0065, blackMetal, 8, `${cfg.name}RightSideBrace`);
      cylinderBetween(chair, fl, rr, 0.0065, 0.0065, blackMetal, 8, `${cfg.name}DiagBraceA`);
      cylinderBetween(chair, fr, rl, 0.0065, 0.0065, blackMetal, 8, `${cfg.name}DiagBraceB`);
    } else {
      const yB = 0.22;
      const fl = legPointAtY(foot[0], yB);
      const fr = legPointAtY(foot[1], yB);
      const rl = legPointAtY(foot[2], yB);
      const rr = legPointAtY(foot[3], yB);
      const midL = [(fl[0] + rl[0]) * 0.5, yB, (fl[2] + rl[2]) * 0.5];
      const midR = [(fr[0] + rr[0]) * 0.5, yB, (fr[2] + rr[2]) * 0.5];
      cylinderBetween(chair, fl, rl, 0.0085, 0.0085, woodDark, 8, `${cfg.name}LeftStretcher`);
      cylinderBetween(chair, fr, rr, 0.0085, 0.0085, woodDark, 8, `${cfg.name}RightStretcher`);
      cylinderBetween(chair, midL, midR, 0.0085, 0.0085, woodDark, 8, `${cfg.name}CenterStretcher`);
    }
  });

  // Compact round oak side stool beside the round-table cluster.
  const stool = new THREE.Group();
  stool.name = 'SmallRoundOakSideStool';
  stool.position.set(1.48, 0, -1.52);
  root.add(stool);
  const stoolTop = addMesh(stool, new THREE.CylinderGeometry(0.235, 0.24, 0.055, 48), woodLight, 'StoolRoundWoodSeat');
  stoolTop.position.y = 0.455;
  const stoolEdge = addMesh(stool, new THREE.CylinderGeometry(0.24, 0.24, 0.018, 48), woodDark, 'StoolSeatEdge');
  stoolEdge.position.y = 0.426;
  const stoolLegPts = [];
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI / 6;
    const x = Math.cos(a) * 0.145, z = Math.sin(a) * 0.145;
    const bot = [x, 0.010, z];
    const top = [x * 0.72, 0.425, z * 0.72];
    cylinderBetween(stool, bot, top, 0.022, 0.018, woodDark, 12, `StoolLeg${i + 1}`);
    const cap = addMesh(stool, new THREE.CylinderGeometry(0.023, 0.023, 0.014, 12), rubber, `StoolFoot${i + 1}`);
    cap.position.set(x, 0.007, z);
    const t = (0.19 - bot[1]) / (top[1] - bot[1]);
    stoolLegPts.push([bot[0] + (top[0] - bot[0]) * t, 0.19, bot[2] + (top[2] - bot[2]) * t]);
  }
  for (let i = 0; i < 3; i++) {
    cylinderBetween(stool, stoolLegPts[i], stoolLegPts[(i + 1) % 3], 0.011, 0.011, woodDark, 10, `StoolLowerStretcher${i + 1}`);
  }

  // Planters have ceramic pots, visible soil, branching stems and individually sculpted leaves.
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9b6946, roughness: 0.78 });
  const potLipMat = new THREE.MeshStandardMaterial({ color: 0xb27b52, roughness: 0.68 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x31271e, roughness: 1 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x345631, roughness: 0.84 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x315e35, roughness: 0.53, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x477640, roughness: 0.5, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x668d4d, roughness: 0.52, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x24492f, roughness: 0.58, side: THREE.DoubleSide }),
  ];

  function makeLeaf(parent, base, azimuth, length, width, lean, material, name) {
    const rows = 16, cols = 8, positions = [], uvs = [], indices = [];
    const radial = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
    const across = new THREE.Vector3(-Math.sin(azimuth), 0, Math.cos(azimuth));
    const start = new THREE.Vector3(...base);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const center = start.clone().addScaledVector(radial, lean * t * t);
      center.y += length * t;
      const halfW = width * Math.pow(Math.sin(Math.PI * t), 0.78) * (0.78 + 0.22 * t);
      for (let i = 0; i <= cols; i++) {
        const u = i / cols * 2 - 1;
        const ridge = 0.025 * Math.sin(Math.PI * t) * (1 - Math.abs(u));
        const point = center.clone().addScaledVector(across, u * halfW);
        point.y += ridge;
        positions.push(point.x, point.y, point.z);
        uvs.push(i / cols, t);
        if (j < rows && i < cols) {
          const a = j * (cols + 1) + i, b = a + cols + 1;
          indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return addMesh(parent, g, material, name);
  }

  const plantSpecs = [
    { name: 'FrontLeftCornerPlant', x: -2.92, z: 2.08, pot: 0.29, h: 1.18, spread: 0.49, count: 15, style: 'broad' },
    { name: 'BackLeftCornerPlant', x: -2.88, z: -3.18, pot: 0.28, h: 1.20, spread: 0.46, count: 14, style: 'broad' },
    { name: 'ForegroundLeftFramingPlant', x: 0.36, z: 2.86, pot: 0.20, h: 0.56, spread: 0.32, count: 10, style: 'arch' },
    { name: 'ForegroundRightFramingPlant', x: 2.42, z: 2.28, pot: 0.20, h: 0.56, spread: 0.32, count: 10, style: 'arch' },
  ];
  plantSpecs.forEach((spec, pi) => {
    const plant = new THREE.Group();
    plant.name = spec.name;
    plant.position.set(spec.x, 0, spec.z);
    root.add(plant);
    const potH = spec.style === 'arch' ? 0.24 : 0.31;
    const pot = addMesh(plant, new THREE.CylinderGeometry(spec.pot * 0.78, spec.pot * 0.62, potH, 32, 1, false), potMat, `${spec.name}TaperedPot`);
    pot.position.y = potH * 0.5;
    const rim = addMesh(plant, new THREE.CylinderGeometry(spec.pot * 0.86, spec.pot * 0.78, 0.04, 32), potLipMat, `${spec.name}PotRim`);
    rim.position.y = potH;
    const soil = addMesh(plant, new THREE.CylinderGeometry(spec.pot * 0.76, spec.pot * 0.76, 0.014, 32), soilMat, `${spec.name}Soil`);
    soil.position.y = potH + 0.022;
    const baseY = potH + 0.025;
    const stemCount = spec.style === 'arch' ? 4 : 6;
    for (let s = 0; s < stemCount; s++) {
      const a = s * Math.PI * 2 / stemCount + pi * 0.23;
      const rad = spec.style === 'arch' ? 0.09 : 0.10;
      const topY = spec.h * (0.58 + (s % 3) * 0.10);
      cylinderBetween(plant, [Math.cos(a) * 0.03, baseY, Math.sin(a) * 0.03], [Math.cos(a) * rad * 0.52, topY, Math.sin(a) * rad * 0.52], 0.008, 0.004, stemMat, 7, `${spec.name}Stem${s + 1}`);
    }
    for (let k = 0; k < spec.count; k++) {
      const a = (k / spec.count) * Math.PI * 2 + pi * 0.41;
      const tier = (k % 4) / 3;
      const arch = spec.style === 'arch';
      const leafLength = arch ? 0.24 + 0.11 * ((k * 7) % 5) / 4 : 0.42 + 0.29 * ((k * 5) % 7) / 6;
      const leafWidth = arch ? 0.036 + 0.012 * ((k + 1) % 3) : 0.078 + 0.026 * ((k + 2) % 4);
      const y = baseY + (arch ? 0.02 + tier * 0.08 : 0.06 + tier * 0.24);
      const lean = spec.spread * (arch ? (0.68 + 0.22 * tier) : (0.42 + 0.37 * tier));
      makeLeaf(plant, [Math.cos(a) * 0.035, y, Math.sin(a) * 0.035], a, leafLength, leafWidth, lean, leafMats[(k + pi) % leafMats.length], `${spec.name}SculptedLeaf${k + 1}`);
    }
    // A few shorter, inner leaves fill the crown and conceal the stem junctions naturally.
    const crownCount = spec.style === 'arch' ? 3 : 5;
    for (let k = 0; k < crownCount; k++) {
      const a = k * Math.PI * 2 / crownCount + pi * 0.67;
      const crownLen = spec.style === 'arch' ? spec.h * 0.48 : spec.h * 0.72;
      const crownW = spec.style === 'arch' ? 0.042 : 0.07;
      makeLeaf(plant, [Math.cos(a) * 0.02, baseY + 0.08, Math.sin(a) * 0.02], a, crownLen, crownW, 0.11, leafMats[(k + 2) % leafMats.length], `${spec.name}CrownLeaf${k + 1}`);
    }
  });

  return root;
}
