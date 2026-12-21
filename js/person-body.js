import * as THREE from 'three';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Sample a piecewise-linear profile defined by sorted [t, val] keyframes.
 */
function sampleProfile(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t1) {
      const k = smoothstep(t0, t1, t);
      return lerp(v0, v1, k);
    }
  }
  return keys[keys.length - 1][1];
}

/**
 * Subtle woven wool / cotton procedural fabric CanvasTexture so the blazer and
 * sky-blue shirt read as tailored cloth rather than flat plastic.
 */
function createFabricTexture(baseHex, weaveDelta = 10, scale = 256) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = scale;
  c.height = scale;
  const ctx = c.getContext('2d');

  const col = new THREE.Color(baseHex);
  const br = Math.round(col.r * 255);
  const bg = Math.round(col.g * 255);
  const bb = Math.round(col.b * 255);

  const img = ctx.createImageData(scale, scale);
  const d = img.data;
  for (let y = 0; y < scale; y++) {
    for (let x = 0; x < scale; x++) {
      const idx = (y * scale + x) * 4;
      const twill = ((x + y) % 4 === 0 ? 1 : -0.5) * weaveDelta;
      const noise = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1 - 0.5) * weaveDelta * 0.8;
      const delta = twill + noise;
      d[idx] = clamp(Math.round(br + delta), 0, 255);
      d[idx + 1] = clamp(Math.round(bg + delta), 0, 255);
      d[idx + 2] = clamp(Math.round(bb + delta), 0, 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

/**
 * Build a smooth variable-radius lofted tube along a CatmullRomCurve3 using
 * parallel-transport frames (zero twist artifacts, continuous organic limb/sleeve).
 */
function createLoftedTube(curve, radiusFn, { segments = 32, radialSegments = 18, aspectFn = null, capStart = true, capEnd = true } = {}) {
  const pts = [];
  const tangents = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    pts.push(curve.getPointAt(t));
    tangents.push(curve.getTangentAt(t).normalize());
  }

  // Parallel transport frame along curve
  const normals = [];
  const binormals = [];
  const refUp = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(tangents[0], refUp).normalize();
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  for (let i = 1; i <= segments; i++) {
    const prevT = tangents[i - 1];
    const currT = tangents[i];
    const axis = new THREE.Vector3().crossVectors(prevT, currT);
    const len = axis.length();
    const prevN = normals[i - 1].clone();
    if (len > 1e-6) {
      axis.divideScalar(len);
      const ang = Math.acos(clamp(prevT.dot(currT), -1, 1));
      prevN.applyAxisAngle(axis, ang);
    }
    prevN.normalize();
    const currB = new THREE.Vector3().crossVectors(currT, prevN).normalize();
    normals.push(prevN);
    binormals.push(currB);
  }

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const r = radiusFn(t);
    const [an, ab] = aspectFn ? aspectFn(t) : [1, 1];
    const p = pts[i];
    const N = normals[i];
    const B = binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const ang = u * Math.PI * 2;
      const cn = Math.cos(ang) * r * an;
      const sb = Math.sin(ang) * r * ab;
      positions.push(
        p.x + N.x * cn + B.x * sb,
        p.y + N.y * cn + B.y * sb,
        p.z + N.z * cn + B.z * sb
      );
      uvs.push(u, t * 2);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  if (capStart) {
    const centerIdx = positions.length / 3;
    positions.push(pts[0].x, pts[0].y, pts[0].z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(centerIdx, j, j + 1);
    }
  }

  if (capEnd) {
    const centerIdx = positions.length / 3;
    const base = segments * stride;
    positions.push(pts[segments].x, pts[segments].y, pts[segments].z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(centerIdx, base + j + 1, base + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a solid flat-bottomed rounded prism for the grounded Oxford dress shoe sole.
 * Bottom sits at exact y = yBottom.
 */
function createShoeGeometry(length = 0.275, width = 0.102, soleH = 0.015, upperH = 0.072) {
  const group = new THREE.Group();

  // 2D footprint in (x = length, z = width), heel at -X, toe at +X
  const hw = width * 0.5;
  const hl = length * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hl + 0.032, -hw * 0.78);
  shape.bezierCurveTo(-0.02, -hw * 0.85, hl * 0.38, -hw, hl * 0.72, -hw * 0.90);
  shape.bezierCurveTo(hl * 1.02, -hw * 0.70, hl * 1.02, hw * 0.70, hl * 0.72, hw * 0.90);
  shape.bezierCurveTo(hl * 0.38, hw, -0.02, hw * 0.85, -hl + 0.032, hw * 0.78);
  shape.bezierCurveTo(-hl, hw * 0.65, -hl, -hw * 0.65, -hl + 0.032, -hw * 0.78);

  const soleGeo = new THREE.ExtrudeGeometry(shape, {
    depth: soleH,
    bevelEnabled: false,
    curveSegments: 16
  });
  soleGeo.rotateX(-Math.PI / 2);
  soleGeo.computeBoundingBox();
  soleGeo.translate(0, -soleGeo.boundingBox.min.y, 0);
  soleGeo.computeVertexNormals();

  // Sculpted leather upper lofted from exact sole top (y = soleH) up to collar/vamp
  const segU = 36;
  const segV = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Height drops smoothly toward the rounded toe (+X) and rises at the ankle collar (-X)
      const toeFactor = smoothstep(-0.2, 0.95, cosT);
      const maxH = lerp(upperH, 0.028, toeFactor);
      const y = soleH + v * maxH;

      // Shrink radius smoothly toward the top dome
      const dome = Math.sqrt(Math.max(0.02, 1 - Math.pow(v, 2.2) * (0.45 + 0.52 * toeFactor)));
      const xRad = hl * 0.97 * dome;
      const zRad = hw * (0.82 + 0.16 * smoothstep(-0.3, 0.45, cosT)) * dome;

      const x = cosT * xRad - 0.015 * v * (1 - toeFactor);
      const z = sinT * zRad;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  upperGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  upperGeo.setIndex(indices);
  upperGeo.computeVertexNormals();

  return { soleGeo, upperGeo, group };
}

/**
 * Build a continuous, realistic seated adult male body in world coordinates:
 * - Pelvis/thighs rest squarely ON chair F1 cushion (Y >= 0.486, seat top = 0.485).
 * - Blazer torso has natural sloped male shoulders (no ball joints, no mantle hiding collar),
 *   sculpted open V-front with notched lapels, and continuous tailored sleeves clearing the tabletop.
 * - Light sky-blue dress shirt with folded spread collar, flush front placket, and visible dark buttons.
 * - Hands/wrists match portrait-sampled light warm skin tone and rest ON the Y = 0.750 tabletop.
 * - Shoes sit flush on the Y = 0.000 finished ceramic floor.
 */
export function buildPersonBody() {
  const root = new THREE.Group();
  root.name = 'PersonBody';

  // Skin defaults calibrated to portrait.jpg (also dynamically synced via applySkinColor)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc9967a, roughness: 0.68, metalness: 0.02 });
  const skinLightMat = new THREE.MeshStandardMaterial({ color: 0xd09e82, roughness: 0.66, metalness: 0.02 });
  const nailMat = new THREE.MeshStandardMaterial({ color: 0xd4a68e, roughness: 0.56, metalness: 0.02 });

  const shirtTex = createFabricTexture(0x8ec8f6, 7, 256);
  const shirtCollarTex = createFabricTexture(0x9bd2fa, 7, 256);
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: shirtTex,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  const shirtCollarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: shirtCollarTex,
    roughness: 0.68,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  const shirtPlacketMat = new THREE.MeshStandardMaterial({
    color: 0xf6fbff,
    map: shirtTex,
    roughness: 0.72,
    metalness: 0.0
  });

  const jacketTex = createFabricTexture(0x443a36, 8, 256);
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: jacketTex,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const jacketLapelMat = new THREE.MeshStandardMaterial({
    color: 0x4d413c,
    map: jacketTex,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide
  });

  const trouserTex = createFabricTexture(0x272526, 6, 256);
  const trouserMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: trouserTex,
    roughness: 0.90,
    metalness: 0.02
  });

  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e1918, roughness: 0.36, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x121010, roughness: 0.76, metalness: 0.02 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.28, metalness: 0.22 });

  const addMesh = (geo, mat, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // =========================================================================
  // 1. CONTINUOUS SKY-BLUE DRESS SHIRT TORSO, FLUSH PLACKET, BUTTONS & COLLAR
  // =========================================================================
  const Z0 = 0.75;
  const V_BOTTOM_Y = 1.042;
  const COLLAR_SEAM_Y = 1.118;
  const COLLAR_OPEN_THETA = 0.56;
  const shirtProfile = (y) => {
    const t = clamp((y - 0.62) / (COLLAR_SEAM_Y - 0.62), 0, 1);
    const cx = sampleProfile([[0, -2.435], [0.45, -2.418], [0.80, -2.408], [1.0, -2.400]], t);
    const rx = sampleProfile([[0, 0.122], [0.45, 0.132], [0.78, 0.118], [0.90, 0.088], [1.0, 0.043]], t);
    const rz = sampleProfile([[0, 0.162], [0.45, 0.168], [0.78, 0.145], [0.90, 0.098], [1.0, 0.043]], t);
    return { cx, rx, rz };
  };

  // Smooth throat/upper-chest skin wedge inside the V-opening (synced to portrait skin tone)
  {
    const segU = 28;
    const segV = 14;
    const positions = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const y = lerp(1.028, 1.112, v);
      const prof = shirtProfile(y);
      const neckBlend = smoothstep(1.028, 1.076, y);
      const rx = lerp(prof.rx - 0.0025, 0.0365, neckBlend);
      const rz = lerp(prof.rz - 0.0025, 0.0350, neckBlend);
      const cx = lerp(prof.cx, -2.400, neckBlend);

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = lerp(-1.35, 1.35, u);
        positions.push(cx + rx * Math.cos(theta), y, Z0 + rz * Math.sin(theta));
      }
    }

    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        indices.push(a, d, b, a, c, d);
      }
    }
    const throatGeo = new THREE.BufferGeometry();
    throatGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    throatGeo.setIndex(indices);
    throatGeo.computeVertexNormals();
    addMesh(throatGeo, skinMat, 'ThroatSkinWedge');
  }

  {
    const segU = 48;
    const segV = 34;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const y = lerp(0.62, COLLAR_SEAM_Y, v);
      const { cx, rx, rz } = shirtProfile(y);

      // Clean modest V-opening meeting placket at y=1.042 and collar stand at y=1.118
      const vT = clamp((y - V_BOTTOM_Y) / (COLLAR_SEAM_Y - V_BOTTOM_Y), 0, 1);
      const openTheta = COLLAR_OPEN_THETA * smoothstep(0, 1, vT);

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = lerp(openTheta, Math.PI * 2 - openTheta, u);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Slope shoulders downward inside the blazer so shirt never pokes through blazer
        const lateral = Math.abs(sinT);
        const yAdj = y - 0.036 * smoothstep(0.74, 0.98, v) * Math.pow(lateral, 1.4);

        // Subtle natural cloth drape ripples across chest (damped at center-front behind placket)
        const fold = 0.0018 * Math.sin(theta * 5 + v * 7) * smoothstep(0.1, 0.8, v) * smoothstep(0.15, 0.55, lateral);
        const x = cx + (rx + fold) * cosT;
        const z = Z0 + (rz + fold) * sinT;
        positions.push(x, yAdj, z);
        uvs.push(u * 2, v * 2);
      }
    }

    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        indices.push(a, d, b, a, c, d);
      }
    }
    const shirtGeo = new THREE.BufferGeometry();
    shirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    shirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    shirtGeo.setIndex(indices);
    shirtGeo.computeVertexNormals();
    addMesh(shirtGeo, shirtMat, 'ShirtTorso');
  }

  // Tailored vertical button placket (3.3 cm wide) with bevelled stitched edges from V-point to hem
  {
    const segV = 26;
    const segW = 8;
    const halfW = 0.0165;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const y = lerp(0.625, V_BOTTOM_Y + 0.002, v);
      const { cx, rx, rz } = shirtProfile(y);
      const topTaper = 1 - smoothstep(0.985, 1.0, v);
      for (let iw = 0; iw <= segW; iw++) {
        const w = iw / segW;
        const zOff = lerp(-halfW, halfW, w);
        const sinT = clamp(zOff / rz, -0.5, 0.5);
        const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
        // Tuck left/right edges into shirt surface so there is no floating gap, with crisp raised placket face
        const edgeBevel = iw === 0 || iw === segW ? 0.0002 : 0.0028 * topTaper + 0.0003;
        const xFront = cx + (rx + edgeBevel) * cosT;
        positions.push(xFront, y, Z0 + zOff);
        uvs.push(w, v * 3);
      }
    }
    const stride = segW + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iw = 0; iw < segW; iw++) {
        const a = iv * stride + iw;
        const b = a + 1;
        const c = (iv + 1) * stride + iw;
        const d = c + 1;
        indices.push(a, c, d, a, d, b);
      }
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    pGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    pGeo.setIndex(indices);
    pGeo.computeVertexNormals();
    addMesh(pGeo, shirtPlacketMat, 'ShirtFrontPlacket');
  }

  // Four small dark buttons seated flush along the placket (first just below V-point)
  for (const y of [1.026, 0.962, 0.898, 0.834]) {
    const { cx, rx } = shirtProfile(y);
    const btnGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.0024, 16);
    btnGeo.rotateZ(Math.PI / 2);
    const btn = addMesh(btnGeo, buttonMat, `ShirtButton_${Math.round(y * 1000)}`);
    btn.position.set(cx + rx + 0.0034, y, Z0);
  }

  // Real two-piece shirt collar: (1) collar band hugging neck + (2) collar fall lying cleanly on shirt front
  {
    const thetaBandStart = COLLAR_OPEN_THETA;
    const segU = 44;

    // 1. Collar band (stand): ~2.5 cm tall wrapping cleanly around the base of the neck
    {
      const segV = 6;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV;
        for (let iu = 0; iu <= segU; iu++) {
          const u = iu / segU;
          const theta = lerp(thetaBandStart, Math.PI * 2 - thetaBandStart, u);
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const frontFactor = smoothstep(-0.1, 0.85, cosT);
          const yBottom = lerp(1.114, 1.106, frontFactor);
          const yTop = lerp(1.140, 1.128, frontFactor);
          const y = lerp(yBottom, yTop, v);
          const rx = lerp(0.0465, 0.0485, v);
          const rz = lerp(0.0445, 0.0465, v);
          positions.push(-2.400 + rx * cosT, y, Z0 + rz * sinT);
          uvs.push(u * 2, v * 0.4);
        }
      }

      const stride = segU + 1;
      for (let iv = 0; iv < segV; iv++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = iv * stride + iu;
          const b = a + 1;
          const c = (iv + 1) * stride + iu;
          const d = c + 1;
          indices.push(a, d, b, a, c, d);
        }
      }
      const bandGeo = new THREE.BufferGeometry();
      bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      bandGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      bandGeo.setIndex(indices);
      bandGeo.computeVertexNormals();
      addMesh(bandGeo, shirtCollarMat, 'ShirtCollarBand');
    }

    // 2. Collar fall (leaf): arches over top of stand and lies cleanly on shirt front with ~6 cm pointed tips
    {
      const segV = 10;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let iv = 0; iv <= segV; iv++) {
        const tLeaf = iv / segV;
        const leafEase = smoothstep(0, 1, tLeaf);

        for (let iu = 0; iu <= segU; iu++) {
          const u = iu / segU;
          const thetaBase = lerp(thetaBandStart, Math.PI * 2 - thetaBandStart, u);
          // Front inner edges sweep smoothly toward the V-opening so the two pointed tips frame the placket
          const edgeProximity = Math.exp(-Math.pow(Math.min(u, 1 - u) / 0.14, 2));
          const sideSign = u < 0.5 ? 1 : -1;
          const theta = thetaBase - sideSign * 0.34 * edgeProximity * leafEase;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);

          const frontFactor = smoothstep(-0.1, 0.85, cosT);
          const yTop = lerp(1.140, 1.128, frontFactor);
          // ~2.6 cm at back/sides, elongating to ~6.2 cm pointed tips at the front
          const foldDrop = lerp(0.026, 0.062, Math.pow(frontFactor, 1.45) * (0.42 + 0.58 * edgeProximity));

          const y = lerp(yTop, yTop - foldDrop, tLeaf);
          const prof = shirtProfile(y);
          const vShirt = clamp((y - 0.62) / (COLLAR_SEAM_Y - 0.62), 0, 1);
          const yShirtSlope = y - 0.036 * smoothstep(0.74, 0.98, vShirt) * Math.pow(Math.abs(sinT), 1.4);

          const rollArch = 0.0035 * Math.sin(tLeaf * Math.PI);
          const xBand = -2.400 + 0.0488 * cosT;
          const zBand = Z0 + 0.0468 * sinT;
          const xShirt = prof.cx + (prof.rx + 0.0055) * cosT;
          const zShirt = Z0 + (prof.rz + 0.0055) * sinT;

          const x = lerp(xBand, xShirt, leafEase) + rollArch * cosT;
          const z = lerp(zBand, zShirt, leafEase) + rollArch * sinT;
          const yOut = lerp(yTop, yShirtSlope + 0.0038, leafEase) + 0.0022 * Math.sin(tLeaf * Math.PI);

          positions.push(x, yOut, z);
          uvs.push(u * 2, tLeaf);
        }
      }

      const stride = segU + 1;
      for (let iv = 0; iv < segV; iv++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = iv * stride + iu;
          const b = a + 1;
          const c = (iv + 1) * stride + iu;
          const d = c + 1;
          indices.push(a, b, d, a, d, c);
        }
      }
      const fallGeo = new THREE.BufferGeometry();
      fallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      fallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      fallGeo.setIndex(indices);
      fallGeo.computeVertexNormals();
      addMesh(fallGeo, shirtCollarMat, 'ShirtCollarFall');
    }
  }

  // =========================================================================
  // 2. CONTINUOUS TAILORED CHARCOAL-BROWN OPEN BLAZER & NOTCHED LAPELS
  //    (Natural sloped male shoulders — NO ball shoulders, NO mantle covering collar!)
  // =========================================================================
  const blazerProfile = (v) => {
    // v=0 -> hem y=0.585, v=1 -> collar neckband y=1.148
    const y = lerp(0.585, 1.148, v);
    const cx = sampleProfile([
      [0.00, -2.445],
      [0.35, -2.425],
      [0.72, -2.412],
      [0.88, -2.406],
      [1.00, -2.402]
    ], v);
    const rx = sampleProfile([
      [0.00, 0.146],
      [0.38, 0.150],
      [0.70, 0.152],
      [0.86, 0.138],
      [0.94, 0.106],
      [1.00, 0.072]
    ], v);
    // Natural male shoulder half-width 0.228 m sloping smoothly into tailored neck
    const rz = sampleProfile([
      [0.00, 0.198],
      [0.32, 0.188],
      [0.64, 0.212],
      [0.82, 0.228],
      [0.91, 0.185],
      [0.96, 0.122],
      [1.00, 0.074]
    ], v);
    // Front V-opening half-angle measured from +X (wide enough so sky-blue shirt chest, placket, buttons & collar read clearly)
    const openAngle = sampleProfile([
      [0.00, 0.36],
      [0.35, 0.32],
      [0.58, 0.44],
      [0.78, 0.62],
      [0.92, 0.68],
      [1.00, 0.70]
    ], v);
    return { y, cx, rx, rz, openAngle };
  };

  {
    const segU = 56;
    const segV = 34;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const { y, cx, rx, rz, openAngle } = blazerProfile(v);

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        // Sweep from right front edge (+openAngle) around back (PI) to left front edge (2*PI - openAngle)
        const theta = lerp(openAngle, Math.PI * 2 - openAngle, u);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Natural trapezius drop at outer shoulder edges near top of torso
        const lateral = Math.abs(sinT);
        const shoulderSlopeDrop = 0.042 * smoothstep(0.76, 0.96, v) * Math.pow(lateral, 1.5);
        // Subtle organic wool cloth crease variation
        const clothFold = 0.003 * Math.sin(theta * 4 + v * 9) * smoothstep(0.05, 0.85, v) * (1 - smoothstep(0.85, 1.0, v));

        const x = cx + (rx + clothFold) * cosT;
        const z = Z0 + (rz + clothFold) * sinT;
        positions.push(x, y - shoulderSlopeDrop, z);
        uvs.push(u * 2.5, v * 2.5);
      }
    }

    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const blazerGeo = new THREE.BufferGeometry();
    blazerGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    blazerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    blazerGeo.setIndex(indices);
    blazerGeo.computeVertexNormals();
    addMesh(blazerGeo, jacketMat, 'BlazerContinuousTorso');
  }

  // Sculpted 3D Notched Blazer Lapels (left and right continuous folded surfaces along V-edge)
  for (const side of [-1, 1]) {
    const segV = 24;
    const segW = 4;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const k = iv / segV;
      const v = lerp(0.36, 1.00, k);
      const { y, cx, rx, rz, openAngle } = blazerProfile(v);
      const innerTheta = side > 0 ? openAngle : Math.PI * 2 - openAngle;

      // Lapel width grows from button stance up to chest, has a subtle classic notch around k=0.78, tapers at collar
      const baseSpan = lerp(0.06, 0.34, Math.sin(k * Math.PI * 0.85));
      const notchDip = 1 - 0.28 * Math.exp(-Math.pow((k - 0.78) / 0.06, 2));
      const angSpan = baseSpan * notchDip;

      for (let iw = 0; iw <= segW; iw++) {
        const w = iw / segW; // 0 = inner front V roll, 1 = outer lapel edge
        const theta = innerTheta + side * w * angSpan;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Rolled lapel stands ~7mm proud of jacket chest with soft rounded fold
        const lift = 0.0085 * Math.sin(w * Math.PI * 0.85 + 0.15);
        const lateral = Math.abs(sinT);
        const slopeDrop = 0.042 * smoothstep(0.76, 0.96, v) * Math.pow(lateral, 1.5);

        const x = cx + (rx + lift) * cosT;
        const z = Z0 + (rz + lift) * sinT;
        positions.push(x, y - slopeDrop, z);
        uvs.push(w, k * 2);
      }
    }

    const stride = segW + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iw = 0; iw < segW; iw++) {
        const a = iv * stride + iw;
        const b = a + 1;
        const c = (iv + 1) * stride + iw;
        const d = c + 1;
        if (side > 0) {
          indices.push(a, c, d, a, d, b);
        } else {
          indices.push(a, d, c, a, b, d);
        }
      }
    }
    const lapelGeo = new THREE.BufferGeometry();
    lapelGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    lapelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    lapelGeo.setIndex(indices);
    lapelGeo.computeVertexNormals();
    addMesh(lapelGeo, jacketLapelMat, side < 0 ? 'BlazerLapelLeft' : 'BlazerLapelRight');
  }

  // =========================================================================
  // 3. CONTINUOUS LOFTED SLEEVES, SHIRT CUFFS & PORTRAIT-MATCHED HANDS
  //    (Sleeves emerge cleanly from inside the sloped blazer shoulders, clearing tabletop Y=0.750)
  // =========================================================================
  const armSpecs = [
    {
      side: 'left',
      sign: -1,
      shoulderIn: [-2.415, 1.028, Z0 - 0.165],
      upperArm: [-2.392, 0.935, Z0 - 0.212],
      elbow: [-2.295, 0.846, Z0 - 0.220],
      midForearm: [-2.175, 0.818, Z0 - 0.195],
      cuffEnd: [-2.075, 0.802, Z0 - 0.172],
      shirtCuffEnd: [-2.044, 0.794, Z0 - 0.168],
      wristEnd: [-2.014, 0.778, Z0 - 0.164],
      handCenter: [-1.976, 0.768, Z0 - 0.162]
    },
    {
      side: 'right',
      sign: 1,
      shoulderIn: [-2.415, 1.028, Z0 + 0.165],
      upperArm: [-2.392, 0.935, Z0 + 0.212],
      elbow: [-2.295, 0.846, Z0 + 0.220],
      midForearm: [-2.175, 0.818, Z0 + 0.205],
      cuffEnd: [-2.075, 0.802, Z0 + 0.185],
      shirtCuffEnd: [-2.044, 0.794, Z0 + 0.180],
      wristEnd: [-2.014, 0.778, Z0 + 0.176],
      handCenter: [-1.976, 0.768, Z0 + 0.174]
    }
  ];

  for (const arm of armSpecs) {
    // Continuous tailored jacket sleeve from inside shoulder seam through elbow to cuff (bottom >= 0.761)
    const sleeveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...arm.shoulderIn),
      new THREE.Vector3(...arm.upperArm),
      new THREE.Vector3(...arm.elbow),
      new THREE.Vector3(...arm.midForearm),
      new THREE.Vector3(...arm.cuffEnd)
    ]);
    const sleeveGeo = createLoftedTube(
      sleeveCurve,
      (t) => sampleProfile([[0.0, 0.056], [0.22, 0.058], [0.52, 0.052], [0.80, 0.045], [1.0, 0.040]], t),
      { segments: 34, radialSegments: 20, aspectFn: () => [0.95, 1.02], capStart: false, capEnd: true }
    );
    addMesh(sleeveGeo, jacketMat, `${arm.side}BlazerSleeve`);

    // Sky-blue shirt cuff peeking out neatly (bottom >= 0.760 > 0.750 tabletop)
    const cuffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(arm.cuffEnd[0] - 0.015, arm.cuffEnd[1] + 0.002, arm.cuffEnd[2]),
      new THREE.Vector3(...arm.shirtCuffEnd)
    ]);
    const cuffGeo = createLoftedTube(cuffCurve, (t) => lerp(0.036, 0.034, t), {
      segments: 8,
      radialSegments: 16,
      aspectFn: () => [0.94, 1.04]
    });
    addMesh(cuffGeo, shirtMat, `${arm.side}ShirtCuff`);

    // Wrist bridging cleanly from shirt cuff down to palm heel (bottom >= 0.752)
    const wristCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(arm.shirtCuffEnd[0] - 0.010, arm.shirtCuffEnd[1], arm.shirtCuffEnd[2]),
      new THREE.Vector3(...arm.wristEnd),
      new THREE.Vector3(...arm.handCenter)
    ]);
    const wristGeo = createLoftedTube(wristCurve, (t) => lerp(0.025, 0.021, t), {
      segments: 12,
      radialSegments: 14,
      aspectFn: () => [0.82, 1.15]
    });
    addMesh(wristGeo, skinMat, `${arm.side}Wrist`);

    // Sculpted palm resting cleanly ON the Y = 0.750 tabletop (y = 0.767 ± 0.016 -> bottom = 0.751)
    const palmGeo = new THREE.SphereGeometry(1, 24, 18);
    palmGeo.scale(0.050, 0.016, 0.042);
    const palm = addMesh(palmGeo, skinMat, `${arm.side}HandPalm`);
    palm.position.set(arm.handCenter[0], 0.767, arm.handCenter[2]);

    // Four natural slightly arched fingers resting on the tabletop (bottom >= 0.751)
    const fingerOffsetsZ = [-0.030, -0.011, 0.009, 0.028];
    const fingerLens = [0.062, 0.074, 0.070, 0.056];
    const fingerRadii = [0.0082, 0.0086, 0.0082, 0.0072];

    for (let i = 0; i < 4; i++) {
      const fz = arm.handCenter[2] + fingerOffsetsZ[i] * (-arm.sign);
      const len = fingerLens[i];
      const rad = fingerRadii[i];
      const fCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(arm.handCenter[0] + 0.036, 0.766, fz),
        new THREE.Vector3(arm.handCenter[0] + 0.036 + len * 0.48, 0.769, fz + (i - 1.5) * 0.002),
        new THREE.Vector3(arm.handCenter[0] + 0.036 + len, 0.759, fz + (i - 1.5) * 0.003)
      ]);
      const fGeo = createLoftedTube(fCurve, (t) => lerp(rad, rad * 0.76, t), {
        segments: 10,
        radialSegments: 10
      });
      addMesh(fGeo, skinMat, `${arm.side}Finger${i + 1}`);

      const tipX = arm.handCenter[0] + 0.036 + len;
      const tipZ = fz + (i - 1.5) * 0.003;
      const nailGeo = new THREE.SphereGeometry(1, 10, 8);
      nailGeo.scale(0.0055, 0.0018, 0.0042);
      const nail = addMesh(nailGeo, nailMat, `${arm.side}FingerNail${i + 1}`);
      nail.position.set(tipX - 0.002, 0.764, tipZ);
    }

    // Articulated thumb angling inward toward the laptops (bottom >= 0.752)
    const thumbDir = -arm.sign;
    const thumbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(arm.handCenter[0] - 0.004, 0.766, arm.handCenter[2] + thumbDir * 0.036),
      new THREE.Vector3(arm.handCenter[0] + 0.026, 0.765, arm.handCenter[2] + thumbDir * 0.056),
      new THREE.Vector3(arm.handCenter[0] + 0.052, 0.760, arm.handCenter[2] + thumbDir * 0.064)
    ]);
    const thumbGeo = createLoftedTube(thumbCurve, (t) => lerp(0.0105, 0.0076, t), {
      segments: 10,
      radialSegments: 10
    });
    addMesh(thumbGeo, skinLightMat, `${arm.side}Thumb`);
  }

  // =========================================================================
  // 4. GROUNDED SEATED PELVIS, CONTINUOUS TROUSER LEGS & FLOOR-FLUSH SHOES
  //    (Pelvis/thighs bottom >= 0.486 on 0.485 chair seat; shoes bottom = 0.000)
  // =========================================================================
  {
    // Flat-bottomed seated pelvis/hips conforming cleanly to the Y = 0.485 chair cushion
    const segU = 36;
    const segV = 16;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const y = lerp(0.486, 0.655, v);
      // Taper gently at very bottom (contact cushion bevel) and narrow into waist
      const bottomBevel = smoothstep(0.0, 0.14, v);
      const waistTaper = 1 - 0.14 * smoothstep(0.55, 1.0, v);
      const rx = (0.120 + 0.038 * bottomBevel) * waistTaper;
      const rz = (0.145 + 0.042 * bottomBevel) * waistTaper; // max 0.187 < 0.235 armrests
      const cx = lerp(-2.485, -2.442, v);

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = u * Math.PI * 2;
        positions.push(cx + rx * Math.cos(theta), y, Z0 + rz * Math.sin(theta));
        uvs.push(u * 2, v);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    // Flat cap at y = 0.486 so bottom is watertight and never drops below seat surface
    const botCenter = positions.length / 3;
    positions.push(-2.485, 0.486, Z0);
    uvs.push(0.5, 0);
    for (let iu = 0; iu < segU; iu++) {
      indices.push(botCenter, iu, iu + 1);
    }

    const pelvisGeo = new THREE.BufferGeometry();
    pelvisGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    pelvisGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    pelvisGeo.setIndex(indices);
    pelvisGeo.computeVertexNormals();
    addMesh(pelvisGeo, trouserMat, 'SeatedPelvis');
  }

  for (const [label, zLeg] of [['left', Z0 - 0.105], ['right', Z0 + 0.105]]) {
    // Continuous trouser leg: hip -> thigh -> knee (clears tabletop underside 0.708) -> shin -> ankle
    const ankleZ = zLeg + (label === 'left' ? -0.012 : 0.012);
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.455, 0.562, zLeg),
      new THREE.Vector3(-2.235, 0.558, zLeg),
      new THREE.Vector3(-2.020, 0.542, zLeg),
      new THREE.Vector3(-2.015, 0.340, ankleZ),
      new THREE.Vector3(-2.035, 0.082, ankleZ)
    ]);
    const legGeo = createLoftedTube(
      legCurve,
      (t) => sampleProfile([[0.0, 0.075], [0.35, 0.070], [0.55, 0.063], [0.80, 0.056], [1.0, 0.048]], t),
      { segments: 36, radialSegments: 20, aspectFn: () => [0.96, 1.02] }
    );
    addMesh(legGeo, trouserMat, `${label}TrouserLeg`);

    // Grounded leather Oxford dress shoe resting squarely at Y = 0.000
    const { soleGeo, upperGeo } = createShoeGeometry(0.275, 0.102, 0.015, 0.072);
    const shoeX = -1.965;
    const soleMesh = addMesh(soleGeo, soleMat, `${label}ShoeSole`);
    soleMesh.position.set(shoeX, 0.0, ankleZ);
    const upperMesh = addMesh(upperGeo, shoeMat, `${label}ShoeUpper`);
    upperMesh.position.set(shoeX, 0.0, ankleZ);
  }

  // Expose portrait-skin synchronization helper using proper sRGB color space so hands match face/neck
  // Scaled by 0.82 to compensate for bright overhead pendant + key lighting on the tabletop
  root.userData.applySkinColor = (rgb) => {
    if (!Array.isArray(rgb) || rgb.length < 3) return;
    const r = (rgb[0] / 255) * 0.82;
    const g = (rgb[1] / 255) * 0.82;
    const b = (rgb[2] / 255) * 0.82;
    skinMat.color.setRGB(r, g, b, THREE.SRGBColorSpace);
    skinLightMat.color.setRGB(
      Math.min(1, r * 1.03),
      Math.min(1, g * 1.03),
      Math.min(1, b * 1.03),
      THREE.SRGBColorSpace
    );
    nailMat.color.setRGB(
      Math.min(1, r * 1.05 + 0.02),
      Math.min(1, g * 1.03 + 0.02),
      Math.min(1, b * 1.02 + 0.02),
      THREE.SRGBColorSpace
    );
  };

  return root;
}
