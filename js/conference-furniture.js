import * as THREE from 'three';

// Conference table and matching sled chairs. Dimensions and placements are in
// metres; the room floor is Y=0 and the furniture group remains at world origin.
const oak = new THREE.MeshStandardMaterial({ color: 0xb9854e, roughness: 0.58 });
const oakLight = new THREE.MeshStandardMaterial({ color: 0xd4a66c, roughness: 0.62 });
const oakDark = new THREE.MeshStandardMaterial({ color: 0x80552f, roughness: 0.66 });
const steel = new THREE.MeshStandardMaterial({ color: 0xf1f1ed, roughness: 0.29, metalness: 0.62 });
const blackSteel = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.3, metalness: 0.72 });
const upholstery = new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.9 });
const seamMaterial = new THREE.MeshStandardMaterial({ color: 0x28292a, roughness: 0.95 });
const meshBacking = new THREE.MeshStandardMaterial({
  color: 0x101112, roughness: 0.96, transparent: true, opacity: 0.22,
  side: THREE.DoubleSide, depthWrite: false
});
const meshThread = new THREE.MeshStandardMaterial({
  color: 0x292b2d, roughness: 0.95, transparent: true, opacity: 0.73,
  side: THREE.DoubleSide, depthWrite: false
});

function box(parent, size, position, material, name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  if (name) mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function tube(parent, points, radius, material, name, tubularSegments = 24) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegments, radius, 7, false), material);
  if (name) mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTable(parent) {
  const table = new THREE.Group();
  table.name = 'HoneyOakConferenceTable';
  table.position.set(-1.6, 0, -0.5);
  parent.add(table);

  // The slab is exactly 1.20 x 4.10 m, with its finished top at exact Y = 0.750.
  box(table, [1.2, 0.04, 4.1], [0, 0.728, 0], oak, 'Solid honey oak tabletop');
  box(table, [1.196, 0.002, 4.096], [0, 0.749, 0], oakLight, 'Oak top finish');
  // Narrow, darker edge band makes the 40 mm slab and its perimeter legible.
  for (const x of [-0.598, 0.598]) {
    box(table, [0.004, 0.036, 4.075], [x, 0.728, 0], oakDark, 'Long edge grain band');
  }
  for (const z of [-2.048, 2.048]) {
    box(table, [1.18, 0.036, 0.004], [0, 0.728, z], oakDark, 'End grain band');
  }

  // Fine, gently wandering grain ribbons run along the tabletop length. Their
  // very low relief gives the wood readable grain in both close and room views.
  let seed = 90731;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 44; i++) {
    const x0 = -0.55 + rand() * 1.1;
    const drift = (rand() - 0.5) * 0.065;
    const waviness = 0.004 + rand() * 0.008;
    const phase = rand() * Math.PI * 2;
    const pts = [];
    for (let j = 0; j <= 32; j++) {
      const z = -1.99 + j * (3.98 / 32);
      const u = j / 32;
      const x = x0 + drift * (u - 0.5) + Math.sin(u * Math.PI * 4 + phase) * waviness;
      pts.push([x, 0.7504 + (i % 3) * 0.00012, z]);
    }
    const mat = i % 4 === 0 ? oakDark : (i % 3 === 0 ? oakLight : oak);
    const grainMat = new THREE.MeshStandardMaterial({
      color: mat.color, roughness: 0.8, transparent: true,
      opacity: i % 4 === 0 ? 0.44 : 0.27
    });
    const grainCurve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    const line = new THREE.Mesh(new THREE.TubeGeometry(grainCurve, 64, 0.00075, 4, false), grainMat);
    line.name = `Subtle oak grain ${i + 1}`;
    table.add(line);
  }
  // A pair of small elliptical growth rings and a fine knot mark.
  for (const [cx, cz, rx, rz] of [[-0.31, -1.28, 0.045, 0.12], [0.25, 0.82, 0.027, 0.075]]) {
    for (let ring = 0; ring < 3; ring++) {
      const pts = [];
      for (let j = 0; j <= 48; j++) {
        const a = j / 48 * Math.PI * 2;
        const k = 1 - ring * 0.22;
        pts.push([cx + Math.cos(a) * rx * k, 0.7506 + ring * 0.0001, cz + Math.sin(a) * rz * k]);
      }
      const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), true);
      const knot = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0008, 4, true), new THREE.MeshStandardMaterial({ color: 0x94683e, roughness: 0.8, transparent: true, opacity: 0.4 }));
      knot.name = 'Oak growth ring';
      table.add(knot);
    }
  }

  // Three white powder-coated H frames at the contracted Z stations.
  for (const z of [1.78, 0, -1.78]) { // local z = world z + .50
    const legZ = z;
    const halfSpan = 0.49;
    for (const x of [-halfSpan, halfSpan]) {
      box(table, [0.052, 0.680, 0.058], [x, 0.358, legZ], steel, 'White H-frame upright');
      // Small rectangular mounting plate beneath the top, with visible bolts.
      box(table, [0.105, 0.012, 0.11], [x, 0.695, legZ], steel, 'Table leg mounting plate');
      for (const dx of [-0.031, 0.031]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.003, 12), blackSteel);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(x + dx, 0.702, legZ);
        bolt.name = 'Mounting plate bolt';
        table.add(bolt);
      }
      box(table, [0.066, 0.018, 0.078], [x, 0.009, legZ], blackSteel, 'Protective floor glide');
    }
    // Cross rails form the characteristic rigid H profile viewed from the ends.
    box(table, [0.98, 0.046, 0.055], [0, 0.365, legZ], steel, 'H-frame cross rail');
    box(table, [0.98, 0.042, 0.062], [0, 0.075, legZ], steel, 'H-frame floor rail');
  }
}

function roundedSeat(parent) {
  const seat = new THREE.Group();
  seat.name = 'Tailored black padded seat';
  parent.add(seat);
  // Cushion uses a gently domed central pad with finished top at Y = 0.485.
  box(seat, [0.485, 0.048, 0.435], [0, 0.448, 0], upholstery, 'Seat cushion base');
  const shape = new THREE.Shape();
  const w = 0.235, d = 0.207, r = 0.055;
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d); shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r); shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d); shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r); shape.quadraticCurveTo(-w, -d, -w + r, -d);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.042, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.010, bevelThickness: 0.010, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  // Shape x/y became x/z; extrusion is now vertical and finishes at Y = 0.485.
  const pad = new THREE.Mesh(geo, upholstery);
  pad.position.set(0, 0.433, 0);
  pad.name = 'Rounded upholstered seat pad';
  pad.castShadow = true; pad.receiveShadow = true;
  seat.add(pad);
  // Perimeter piping and three subtle stitched channels.
  const outline = [[-0.18,0.486,-0.196], [0.18,0.486,-0.196], [0.224,0.486,-0.15], [0.224,0.486,0.15], [0.18,0.486,0.196], [-0.18,0.486,0.196], [-0.224,0.486,0.15], [-0.224,0.486,-0.15], [-0.18,0.486,-0.196]];
  tube(seat, outline, 0.003, seamMaterial, 'Seat piping', 48);
  for (const x of [-0.105, 0, 0.105]) {
    tube(seat, [[x,0.486,-0.14],[x+0.002,0.487,0],[x,0.486,0.14]], 0.0012, seamMaterial, 'Seat stitch', 16);
  }
}

function addMeshBack(parent) {
  const back = new THREE.Group();
  back.name = 'Translucent woven mesh backrest';
  parent.add(back);
  // Chair-local +Z is forward; the back leans gently away toward -Z at its top.
  const width = 0.46, bottom = 0.515, top = 0.92;
  const zAt = y => -0.215 - (y - bottom) * 0.105;
  const framePts = [
    [-width/2,bottom,zAt(bottom)], [-width/2,0.71,zAt(0.71)], [-width/2,top,zAt(top)],
    [0,top,zAt(top)-0.005], [width/2,top,zAt(top)], [width/2,0.71,zAt(0.71)],
    [width/2,bottom,zAt(bottom)], [0,bottom,zAt(bottom)-0.005], [-width/2,bottom,zAt(bottom)]
  ];
  tube(back, framePts, 0.013, blackSteel, 'Continuous tubular back frame', 64);
  // Thin, bowed fabric backing establishes a naturally dark but see-through panel.
  const verts = [], uvs = [], indices = [];
  const cols = 8, rows = 12;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const y = bottom + v * (top - bottom);
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const x = -width/2 + u * width;
      verts.push(x, y, zAt(y) - 0.004 - Math.sin(Math.PI * u) * 0.009);
      uvs.push(u, v);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i, b = a + cols + 1;
        indices.push(a,b,a+1,b,b+1,a+1);
      }
    }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  bg.setIndex(indices); bg.computeVertexNormals();
  const panel = new THREE.Mesh(bg, meshBacking);
  panel.name = 'Semi-transparent black mesh fabric';
  panel.castShadow = true; panel.receiveShadow = true;
  back.add(panel);

  // Woven cords: fine vertical warp and horizontal weft, slightly bowed like taut mesh.
  for (let i = 0; i <= 23; i++) {
    const u = i / 23;
    const x = -width/2 + u * width;
    const pts = [];
    for (let j = 0; j <= 10; j++) {
      const v = j / 10;
      const y = bottom + v * (top - bottom);
      const zz = zAt(y) - 0.008 - Math.sin(Math.PI*u)*0.009 + ((i+j)%2)*0.0016;
      pts.push([x + Math.sin(v*Math.PI)*0.0015, y, zz]);
    }
    tube(back, pts, i % 4 === 0 ? 0.00145 : 0.00095, meshThread, 'Woven vertical warp', 18);
  }
  for (let j = 0; j <= 21; j++) {
    const v = j / 21;
    const y = bottom + v * (top - bottom);
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const x = -width/2 + u * width;
      const zz = zAt(y) - 0.008 - Math.sin(Math.PI*u)*0.009 - ((i+j)%2)*0.0012;
      pts.push([x, y + Math.sin(u*Math.PI)*0.001, zz]);
    }
    tube(back, pts, j % 4 === 0 ? 0.00135 : 0.0009, meshThread, 'Woven horizontal weft', 18);
  }
}

function addChair(parent, name, x, z, rotationY) {
  const chair = new THREE.Group();
  chair.name = `Black mesh sled chair ${name}`;
  chair.position.set(x, 0, z);
  chair.rotation.y = rotationY;
  parent.add(chair);

  // Paired continuous tubular sleds: front rises, seat rails, rear back posts,
  // then long floor glides returning underneath the seat.
  for (const side of [-1, 1]) {
    const sx = side * 0.235;
    const profile = [
      [sx,0.011,0.235], [sx,0.011,-0.285], [sx,0.025,-0.345],
      [sx,0.075,-0.37], [sx,0.105,-0.345], [sx,0.105,0.19],
      [sx,0.13,0.255], [sx,0.30,0.255], [sx,0.455,0.21],
      [sx,0.465,0.12]
    ];
    tube(chair, profile, 0.011, blackSteel, 'Continuous black sled tube', 72);
    // Low contact pads at all four ends rest cleanly on the Y = 0.000 floor.
    for (const zEnd of [-0.345, 0.235]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.052, 12), upholstery);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(sx, 0.014, zEnd);
      cap.name = 'Sled tube floor cap';
      chair.add(cap);
    }
    // Armrests turn up from the side rails and return in a smooth padded loop.
    tube(chair, [
      [sx,0.49,0.19], [sx,0.58,0.23], [sx,0.635,0.19],
      [sx,0.638,-0.05], [sx,0.622,-0.19], [sx,0.585,-0.235],
      [sx,0.535,-0.22]
    ], 0.012, blackSteel, 'Continuous loop armrest', 44);
    // Slim black soft-touch arm cap follows the upper loop section.
    tube(chair, [[sx,0.632,0.16],[sx,0.641,0.06],[sx,0.638,-0.09],[sx,0.612,-0.17]], 0.017, upholstery, 'Padded arm cap', 26);
  }
  // Under-seat stretcher supports and discreet upholstery webbing rails.
  box(chair, [0.39,0.025,0.32], [0,0.405,-0.015], blackSteel, 'Seat pan support');
  box(chair, [0.32,0.012,0.025], [0,0.425,0.135], blackSteel, 'Front seat support rail');
  roundedSeat(chair);
  addMeshBack(chair);
  // Tiny round fasteners at the back frame pivots.
  for (const sx of [-0.235,0.235]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.008,0.008,0.004,12), steel);
    bolt.rotation.z = Math.PI/2;
    bolt.position.set(sx,0.52,-0.215);
    bolt.name = 'Backrest hinge bolt';
    chair.add(bolt);
  }
  return chair;
}

export function buildConferenceFurniture() {
  const group = new THREE.Group();
  group.name = 'ConferenceFurniture';
  addTable(group);
  // Redistributed 8 chairs covering BOTH long sides (3+3) and BOTH ends (E1 far, E2 near).
  // Far-side positions face the tabletop toward +X (F1 occupied by the seated man).
  addChair(group, 'F1', -2.56, 0.75, Math.PI / 2);
  addChair(group, 'F2', -2.54, -0.50, Math.PI / 2);
  addChair(group, 'F3', -2.54, -1.75, Math.PI / 2);
  // Near-side positions face the tabletop toward -X.
  addChair(group, 'N1', -0.68, 0.55, -Math.PI / 2);
  addChair(group, 'N2', -0.68, -0.60, -Math.PI / 2);
  addChair(group, 'N3', -0.68, -1.75, -Math.PI / 2);
  // Both table ends covered cleanly: far end faces +Z, near end faces -Z.
  addChair(group, 'E1', -1.60, -2.84, 0);
  addChair(group, 'E2', -1.60, 1.84, Math.PI);
  return group;
}
