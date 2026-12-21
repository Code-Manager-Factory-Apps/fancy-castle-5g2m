import * as THREE from 'three';

/**
 * Clamp helper.
 */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Smoothstep interpolation between edge0 and edge1.
 */
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Gaussian falloff helper.
 */
function gaussian(dx, dy, sx, sy) {
  return Math.exp(-0.5 * ((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)));
}

/**
 * Deterministic pseudo-random helper for repeatable organic strand/pore detail.
 */
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Shared head radial profile at local height y so the scalp, hair cap, and beard
 * align precisely with the sculpted 3D head mesh.
 */
function headProfileAtY(y) {
  const crownT = smoothstep(0.215, 0.305, y);
  const crownScale = Math.sqrt(Math.max(0, 1 - crownT * crownT));

  // Local coordinates account for main.js scale(1.24, 0.92, 1.08) so world dimensions
  // are anatomically accurate: neck ~10.4 cm wide (narrower than head), head ~15.5 cm wide.
  let rx;
  if (y < 0.0) {
    const t = smoothstep(-0.055, 0.0, y);
    rx = 0.048 * (1 - t) + 0.042 * t;
  } else if (y < 0.050) {
    rx = 0.042;
  } else if (y < 0.095) {
    const t = smoothstep(0.050, 0.095, y);
    rx = 0.042 * (1 - t) + 0.054 * t;
  } else if (y < 0.185) {
    const t = smoothstep(0.095, 0.185, y);
    rx = 0.054 * (1 - t) + 0.0625 * t;
  } else {
    rx = 0.0625 * crownScale;
  }

  let zFront;
  if (y < 0.0) {
    const t = smoothstep(-0.055, 0.0, y);
    zFront = 0.052 * (1 - t) + 0.050 * t;
  } else if (y < 0.046) {
    zFront = 0.050;
  } else if (y < 0.095) {
    // Smooth submental curve from throat up into chin
    const t = smoothstep(0.046, 0.095, y);
    zFront = 0.050 * (1 - t) + 0.088 * t;
  } else if (y < 0.195) {
    const tMouth = smoothstep(0.095, 0.125, y);
    const tBrow = smoothstep(0.125, 0.195, y);
    zFront = 0.088 * (1 - tMouth) + 0.092 * tMouth + 0.003 * tBrow;
  } else {
    const tForehead = smoothstep(0.195, 0.245, y);
    const baseFront = 0.095 * (1 - tForehead) + 0.088 * tForehead;
    zFront = baseFront * crownScale;
  }

  let zBack;
  if (y < 0.0) {
    const t = smoothstep(-0.055, 0.0, y);
    zBack = -0.052 * (1 - t) + -0.050 * t;
  } else if (y < 0.052) {
    zBack = -0.050;
  } else if (y < 0.190) {
    // Smooth occipital transition from nape to back of skull
    const t = smoothstep(0.052, 0.190, y);
    zBack = -0.050 * (1 - t) + -0.090 * t;
  } else {
    zBack = -0.090 * crownScale;
  }

  return { rx, zFront, zBack, crownScale };
}

/**
 * Build a continuous, watertight, high-resolution 3D male head + neck + collarbone
 * BufferGeometry calibrated to the module contract landmarks:
 * - Origin (0, 0, 0): neck-base collar junction, facing +Z
 * - Neck base ellipse: rx = 0.062, rz = 0.058, extending smoothly to y = -0.055
 * - Chin: y = 0.085, z = 0.095
 * - Mouth: y = 0.125, z = 0.104
 * - Nose tip: y = 0.158, z = 0.126
 * - Eyes: x = ±0.032, y = 0.185, z = 0.092
 * - Crown: y = 0.305
 */
function createHeadGeometry() {
  const segU = 128;
  const segV = 96;
  const yMin = -0.055;
  const yMax = 0.305;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vNorm = iv / segV;
    const y = yMin + vNorm * (yMax - yMin);
    const { rx, zFront, zBack } = headProfileAtY(y);

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = iu / segU;
      // theta = 0 at +Z (front), ±PI at -Z (back)
      const theta = (uNorm - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      let x = rx * sinT;
      let z = cosT >= 0 ? zFront * cosT : -zBack * cosT;

      // Subtle squaring of male jawline around y = 0.08..0.125
      if (y > 0.072 && y < 0.135 && cosT > -0.25) {
        const jawBand = smoothstep(0.072, 0.095, y) * (1 - smoothstep(0.112, 0.138, y));
        const jawAngle = gaussian(Math.abs(sinT) - 0.72, 0, 0.24, 1);
        x += Math.sign(sinT) * 0.0028 * jawBand * jawAngle;
      }

      // Front-hemisphere anatomical facial sculpting
      if (cosT > 0.05 && y > 0.01 && y < 0.24) {
        const frontMask = smoothstep(0.05, 0.45, cosT);

        // 1. Natural orbital contours + gentle upper eyelid fullness (eyes at x = ±0.025 local -> ±0.031 world)
        const orbitL = gaussian(x - 0.025, y - 0.186, 0.012, 0.010);
        const orbitR = gaussian(x + 0.025, y - 0.186, 0.012, 0.010);
        const eyeDomeL = gaussian(x - 0.025, y - 0.184, 0.0072, 0.0052);
        const eyeDomeR = gaussian(x + 0.025, y - 0.184, 0.0072, 0.0052);
        const upperLidFoldL = gaussian(x - 0.025, y - 0.190, 0.0095, 0.0028);
        const upperLidFoldR = gaussian(x + 0.025, y - 0.190, 0.0095, 0.0028);
        z += (-0.0058 * (orbitL + orbitR) + 0.0025 * (eyeDomeL + eyeDomeR) + 0.0016 * (upperLidFoldL + upperLidFoldR)) * frontMask;

        // 2. Supraorbital brow ridge (y = 0.200)
        const browRidge = gaussian(x, y - 0.200, 0.036, 0.008) * (1 - 0.35 * gaussian(x, 0, 0.010, 1));
        z += 0.0044 * browRidge * frontMask;

        // 3. Sculpted 3D Nose (bridge + tip at y=0.156 + alae)
        const noseBridge = gaussian(x, y - 0.172, 0.0072, 0.022);
        const noseTip = gaussian(x, y - 0.156, 0.0092, 0.0095);
        const noseAlaL = gaussian(x - 0.010, y - 0.152, 0.0048, 0.0045);
        const noseAlaR = gaussian(x + 0.010, y - 0.152, 0.0048, 0.0045);
        const noseBaseTuck = gaussian(x, y - 0.143, 0.012, 0.004);
        z += (0.015 * noseBridge + 0.0135 * noseTip + 0.0048 * (noseAlaL + noseAlaR) - 0.0034 * noseBaseTuck) * frontMask;

        // 4. Cheekbones (zygomatic fullness)
        const cheekL = gaussian(x - 0.036, y - 0.162, 0.015, 0.015);
        const cheekR = gaussian(x + 0.036, y - 0.162, 0.015, 0.015);
        z += 0.0048 * (cheekL + cheekR) * frontMask;

        // 5. Lips & mouth crease (mouth center at y=0.125)
        const mouthSpan = gaussian(x, 0, 0.016, 1);
        const upperLip = gaussian(0, y - 0.130, 1, 0.0042) * mouthSpan;
        const lipCrease = gaussian(0, y - 0.125, 1, 0.0022) * mouthSpan;
        const lowerLip = gaussian(0, y - 0.119, 1, 0.0045) * mouthSpan;
        const labioGroove = gaussian(0, y - 0.107, 1, 0.005) * gaussian(x, 0, 0.014, 1);
        z += (0.0048 * upperLip - 0.0028 * lipCrease + 0.0050 * lowerLip - 0.0028 * labioGroove) * frontMask;

        // 6. Chin prominence (y=0.086)
        const chinBump = gaussian(x, y - 0.086, 0.016, 0.012);
        z += 0.003 * chinBump * frontMask;

        // 7. Subtle Adam's apple on front of neck
        const adamsApple = gaussian(x, y - 0.036, 0.0085, 0.010);
        z += 0.003 * adamsApple * frontMask;
      }

      positions.push(x, y, z);
      uvs.push(uNorm, vNorm);
    }
  }

  const rowStride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * rowStride + iu;
      const b = a + 1;
      const c = (iv + 1) * rowStride + iu;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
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
 * Sample average RGB from an ImageData buffer within a normalized box.
 */
function sampleRegionColor(ctx, w, h, nx, ny, radiusPx = 10) {
  const cx = Math.round(nx * w);
  const cy = Math.round(ny * h);
  const x0 = Math.max(0, cx - radiusPx);
  const y0 = Math.max(0, cy - radiusPx);
  const rw = Math.min(w - x0, radiusPx * 2);
  const rh = Math.min(h - y0, radiusPx * 2);
  const data = ctx.getImageData(x0, y0, rw, rh).data;
  let r = 0, g = 0, b = 0, count = 0;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    count++;
  }
  if (count === 0) return [218, 166, 138];
  return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
}

/**
 * Paint the base skin/hair/neck/stubble canvas before or after portrait compositing.
 */
function paintBaseHeadCanvas(ctx, size, skinRgb, neckRgb, hairRgb, beardRgb) {
  const [sr, sg, sb] = skinRgb;
  const [nr, ng, nb] = neckRgb;
  const [hr, hg, hb] = hairRgb;
  const [br, bg, bb] = beardRgb;

  // Base warm skin fill
  ctx.fillStyle = `rgb(${sr}, ${sg}, ${sb})`;
  ctx.fillRect(0, 0, size, size);

  // Neck shading gradient at bottom (v = 0..0.28 -> cy = 737..1024)
  const neckGrad = ctx.createLinearGradient(0, size * 0.65, 0, size);
  neckGrad.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0)`);
  neckGrad.addColorStop(0.55, `rgba(${nr}, ${ng}, ${nb}, 0.85)`);
  neckGrad.addColorStop(1, `rgb(${Math.round(nr * 0.88)}, ${Math.round(ng * 0.88)}, ${Math.round(nb * 0.88)})`);
  ctx.fillStyle = neckGrad;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  // Hair cap on upper skull & back of head (strictly above forehead hairline & behind ears)
  const hairTopGrad = ctx.createLinearGradient(0, 0, 0, size * 0.19);
  hairTopGrad.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  hairTopGrad.addColorStop(0.65, `rgb(${hr}, ${hg}, ${hb})`);
  hairTopGrad.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = hairTopGrad;
  ctx.fillRect(0, 0, size, size * 0.19);

  // Back-of-head hair (u < 0.22 and u > 0.78, strictly behind ears so temples/cheeks stay smooth skin)
  const backHairGradL = ctx.createLinearGradient(size * 0.14, 0, size * 0.23, 0);
  backHairGradL.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  backHairGradL.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = backHairGradL;
  ctx.fillRect(0, 0, size * 0.23, size * 0.56);

  const backHairGradR = ctx.createLinearGradient(size * 0.86, 0, size * 0.77, 0);
  backHairGradR.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  backHairGradR.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = backHairGradR;
  ctx.fillRect(size * 0.77, 0, size * 0.23, size * 0.56);

  // Soft chin/under-chin beard shadow strictly on the front chin (never dark blotches on jaw sides)
  const beardGrad = ctx.createRadialGradient(size * 0.5, size * 0.59, size * 0.02, size * 0.5, size * 0.59, size * 0.11);
  beardGrad.addColorStop(0, `rgba(${br}, ${bg}, ${bb}, 0.48)`);
  beardGrad.addColorStop(0.60, `rgba(${br}, ${bg}, ${bb}, 0.20)`);
  beardGrad.addColorStop(1, `rgba(${br}, ${bg}, ${bb}, 0)`);
  ctx.fillStyle = beardGrad;
  ctx.fillRect(size * 0.36, size * 0.47, size * 0.28, size * 0.24);
}

/**
 * Create 1024x1024 facial pore & stubble bump map and sebum roughness map.
 */
function buildDetailMaps(size = 1024) {
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bd = bImg.data;
  const rd = rImg.data;

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = (y * size + x) * 4;

      const n1 = hash2(x * 0.35, y * 0.35);
      const n2 = hash2(x * 0.85 + 17, y * 0.85 + 31);
      const fine = (n1 * 0.6 + n2 * 0.4) - 0.5;

      // Beard / stubble zone (cy ~ 0.44..0.66, cx ~ 0.35..0.65)
      const dxFace = (nx - 0.5) / 0.14;
      const dyBeard = (ny - 0.56) / 0.11;
      const beardMask = Math.exp(-0.5 * (dxFace * dxFace + dyBeard * dyBeard));

      // T-zone (forehead + nose bridge) slightly smoother/oilier
      const dyT = (ny - 0.33) / 0.14;
      const dxT = (nx - 0.5) / 0.08;
      const tZone = Math.exp(-0.5 * (dxT * dxT + dyT * dyT));

      // Bump value: neutral 128, pores ±14, stubble ±42
      const bumpVal = clamp(Math.round(128 + fine * (26 + 68 * beardMask)), 0, 255);
      bd[idx] = bumpVal;
      bd[idx + 1] = bumpVal;
      bd[idx + 2] = bumpVal;
      bd[idx + 3] = 255;

      // Roughness value: base skin ~145 (0.57), T-zone ~115 (0.45), beard ~215 (0.84)
      const roughVal = clamp(Math.round(146 - 30 * tZone + 72 * beardMask + fine * 12), 80, 238);
      rd[idx] = roughVal;
      rd[idx + 1] = roughVal;
      rd[idx + 2] = roughVal;
      rd[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.colorSpace = THREE.NoColorSpace;
  bumpTex.wrapS = THREE.RepeatWrapping;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.wrapS = THREE.RepeatWrapping;

  return { bumpTex, roughTex };
}

/**
 * Load ./assets/portrait.jpg and composite it onto a 1024x1024 feathered UV canvas
 * calibrated to the 3D head landmarks.
 */
function buildPortraitTextures() {
  const size = 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  // Warm default skin/hair/beard colors matching portrait.jpg before image decode finishes
  paintBaseHeadCanvas(ctx, size, [223, 174, 146], [210, 158, 130], [44, 28, 20], [34, 23, 17]);

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.anisotropy = 4;

  const { bumpTex, roughTex } = buildDetailMaps(size);
  const state = {
    portraitLoaded: false,
    sampledColors: {
      skin: [226, 179, 152],
      neck: [212, 162, 136],
      hair: [44, 28, 20],
      beard: [36, 25, 19]
    }
  };

  const ready = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        // Offscreen canvas to sample portrait colors cleanly
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = img.width;
        srcCanvas.height = img.height;
        const sCtx = srcCanvas.getContext('2d');
        sCtx.drawImage(img, 0, 0);

        // Warm portrait color sampling — uniform scaling preserves natural skin hue without pink/red shift
        const skinForehead = sampleRegionColor(sCtx, img.width, img.height, 0.50, 0.24, 14);
        const skinCheekL = sampleRegionColor(sCtx, img.width, img.height, 0.42, 0.42, 12);
        const skinCheekR = sampleRegionColor(sCtx, img.width, img.height, 0.58, 0.42, 12);
        const skinAvg = [
          Math.round(((skinForehead[0] + skinCheekL[0] + skinCheekR[0]) / 3) * 0.94),
          Math.round(((skinForehead[1] + skinCheekL[1] + skinCheekR[1]) / 3) * 0.94),
          Math.round(((skinForehead[2] + skinCheekL[2] + skinCheekR[2]) / 3) * 0.94)
        ];
        const neckRgb = sampleRegionColor(sCtx, img.width, img.height, 0.50, 0.63, 10).map((v) => Math.round(v * 0.94));
        const hairRgb = sampleRegionColor(sCtx, img.width, img.height, 0.50, 0.10, 14);
        const beardRgb = sampleRegionColor(sCtx, img.width, img.height, 0.52, 0.57, 10);

        state.sampledColors = { skin: skinAvg, neck: neckRgb, hair: hairRgb, beard: beardRgb };

        // Repaint base with exact sampled portrait colors
        paintBaseHeadCanvas(ctx, size, skinAvg, neckRgb, hairRgb, beardRgb);

        // Composite portrait onto offscreen mask canvas so we can feather edges cleanly
        const faceLayer = document.createElement('canvas');
        faceLayer.width = size;
        faceLayer.height = size;
        const fCtx = faceLayer.getContext('2d');

        // Calibrated alignment to 3D head UV landmarks:
        // 3D UV eyes: x=±0.025 on rx=0.0625 -> theta=±0.4115 -> cx=512±67.1 (sep 134.2), cy=341.3; mouth cy=512.0.
        // Portrait eyes: nx=0.450 & 0.595 (center 0.522, sep 0.145), ny=0.345; mouth: ny=0.505.
        const drawW = 925;
        const drawH = 1025;
        const drawX = 512 - 0.522 * drawW;
        const drawY = 341.3 - 0.345 * drawH;

        fCtx.filter = 'brightness(0.95) contrast(1.08) saturate(1.02)';
        fCtx.drawImage(img, drawX, drawY, drawW, drawH);
        fCtx.filter = 'none';

        // Tight frontal-face feathered oval mask: keeps ONLY forehead, brows, eyes, nose, front cheeks,
        // lips, and front beard from portrait.jpg, feathering smoothly into warm even skin BEFORE temples/jaw sides
        // so portrait hair & dark gray background never smear onto the sides of the head.
        fCtx.globalCompositeOperation = 'destination-in';
        const maskGrad = fCtx.createRadialGradient(512, 430, 74, 512, 430, 128);
        maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
        maskGrad.addColorStop(0.58, 'rgba(255,255,255,0.96)');
        maskGrad.addColorStop(0.84, 'rgba(255,255,255,0.38)');
        maskGrad.addColorStop(1, 'rgba(255,255,255,0)');

        fCtx.save();
        fCtx.translate(512, 430);
        fCtx.scale(0.96, 1.32);
        fCtx.translate(-512, -430);
        fCtx.fillStyle = maskGrad;
        fCtx.fillRect(0, 0, size, size);
        fCtx.restore();

        ctx.drawImage(faceLayer, 0, 0);
        albedoTex.needsUpdate = true;
        state.portraitLoaded = true;
        resolve(state.sampledColors);
      } catch (e) {
        state.portraitLoaded = false;
        reject(e);
      }
    };
    img.onerror = () => {
      state.portraitLoaded = false;
      reject(new Error('Failed to load ./assets/portrait.jpg'));
    };
    img.src = './assets/portrait.jpg';
  });

  return { albedoTex, bumpTex, roughTex, ready, state };
}

/**
 * Build subtle glossy cornea catchlight lenses nestled cleanly inside the sculpted
 * eye contours so the portrait's real eyes gain lifelike specular gleam without
 * protruding staring eyeballs.
 */
function buildEyeCorneas() {
  const group = new THREE.Group();
  group.name = 'EyeCorneas';

  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.14,
    depthWrite: false
  });

  for (const side of [-1, 1]) {
    // Compute exact sculpted head surface at eye center (x = ±0.025, y = 0.185)
    const { rx, zFront } = headProfileAtY(0.185);
    const sinT = clamp((side * 0.025) / rx, -0.99, 0.99);
    const cosT = Math.sqrt(1 - sinT * sinT);
    const zSurface = zFront * cosT - 0.0058 + 0.0025;

    const corneaGeo = new THREE.SphereGeometry(0.0072, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.42);
    corneaGeo.rotateX(Math.PI / 2);
    corneaGeo.scale(1.10, 0.72, 0.36);

    const cornea = new THREE.Mesh(corneaGeo, corneaMat);
    cornea.position.set(side * 0.025, 0.185, zSurface - 0.0005);
    cornea.name = side < 0 ? 'RightCornea' : 'LeftCornea';
    group.add(cornea);
  }

  return group;
}

/**
 * Build smooth, natural 3D left and right ears attached at eye-to-nose height.
 */
function buildEars(skinMat) {
  const group = new THREE.Group();
  group.name = 'Ears';

  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.name = side < 0 ? 'RightEar' : 'LeftEar';

    // Smooth sculpted ear body (outer auricle)
    const bodyGeo = new THREE.SphereGeometry(0.017, 24, 20);
    bodyGeo.scale(0.28, 1.45, 0.88);
    const body = new THREE.Mesh(bodyGeo, skinMat);
    body.position.set(-0.001, 0.002, -0.004);
    body.castShadow = true;
    body.receiveShadow = true;
    ear.add(body);

    // Smooth outer helix rim
    const helixCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.001, 0.009, 0.006),
      new THREE.Vector3(0.0032, 0.023, 0.003),
      new THREE.Vector3(0.0042, 0.026, -0.008),
      new THREE.Vector3(0.0036, 0.012, -0.016),
      new THREE.Vector3(0.0022, -0.007, -0.014),
      new THREE.Vector3(0.0012, -0.020, -0.006),
      new THREE.Vector3(0.0005, -0.015, 0.002)
    ]);
    const helix = new THREE.Mesh(new THREE.TubeGeometry(helixCurve, 28, 0.0030, 12, false), skinMat);
    helix.castShadow = true;
    helix.receiveShadow = true;
    ear.add(helix);

    // Smooth earlobe
    const lobeGeo = new THREE.SphereGeometry(0.0062, 16, 14);
    lobeGeo.scale(0.50, 1.15, 0.88);
    const lobe = new THREE.Mesh(lobeGeo, skinMat);
    lobe.position.set(0.0008, -0.018, -0.004);
    lobe.castShadow = true;
    ear.add(lobe);

    // Compensate for main.js head scale (1.24, 0.92, 1.08) so ears remain true-to-proportion
    ear.scale.set(side / 1.24, 1 / 0.92, 1 / 1.08);
    ear.position.set(side * 0.0615, 0.165, -0.006);
    ear.rotation.set(0.04, side * 0.22, side * -0.04);
    group.add(ear);
  }

  return group;
}

/**
 * Create directional hair-strand texture & bump map for 3D hair cap and locks.
 */
function createHairTextures() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d');

  ctx.fillStyle = '#261812';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 1.3) * size;
    const w = 1 + hash2(i, 2.7) * 2.5;
    const shade = hash2(i, 4.1);
    const r = Math.round(28 + shade * 30);
    const g = Math.round(17 + shade * 20);
    const bl = Math.round(12 + shade * 14);
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fillRect(x, 0, w, size);

    const bv = Math.round(85 + shade * 95);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, 0, w, size);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Create a tapered 3D hair/beard lock along a CatmullRomCurve3.
 */
function createTaperedStrand(curve, segments, radiusStart, radiusMid, radiusEnd, material) {
  const frames = curve.computeFrenetFrames(segments, false);
  const radialSegs = 8;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Smooth quadratic radius profile
    const r = t < 0.5
      ? radiusStart * (1 - t * 2) + radiusMid * (t * 2)
      : radiusMid * (1 - (t - 0.5) * 2) + radiusEnd * ((t - 0.5) * 2);

    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      // Flatten slightly into a ribbon-lock cross section
      const rx = r * 1.25 * cosA;
      const ry = r * 0.68 * sinA;

      positions.push(
        pt.x + N.x * rx + B.x * ry,
        pt.y + N.y * rx + B.y * ry,
        pt.z + N.z * rx + B.z * ry
      );
      uvs.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build multi-strand 3D side-parted swept dark brown hair matching portrait.jpg.
 */
function buildHair() {
  const group = new THREE.Group();
  group.name = 'SweptHair';

  const { map, bumpMap } = createHairTextures();
  const hairMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.0028,
    roughness: 0.72,
    metalness: 0.04
  });

  // 1. Sculpted base hair cap cut cleanly to the anatomical hairline (never covers face below hairline)
  const segU = 64;
  const segV = 36;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vNorm = iv / segV;

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = iu / segU;
      const theta = (uNorm - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Exact anatomical hairline: high across forehead (leaving forehead clearly visible),
      // arching neatly above ears, and descending to the nape at back.
      const frontBlend = smoothstep(-0.08, 0.35, cosT);
      const backBlend = smoothstep(0.05, -0.45, cosT);
      const bangDip = 0.008 * smoothstep(-0.25, 0.60, sinT);
      const partNotch = 0.007 * gaussian(sinT + 0.50, 0, 0.20, 1);
      const foreheadHairline = 0.246 - bangDip + partNotch;
      const earArch = 0.198;
      const napeHairline = 0.108;

      let hairlineY = earArch * (1 - frontBlend) + foreheadHairline * frontBlend;
      hairlineY = hairlineY * (1 - backBlend) + napeHairline * backBlend;

      // Parameterize strictly from hairlineY up to crown (0.308)
      const y = hairlineY + vNorm * (0.308 - hairlineY);
      const { rx, zFront, zBack } = headProfileAtY(Math.min(y, 0.304));

      // Tuck slightly inside the scalp at the hairline (vNorm = 0) so there is ZERO gap above the skull
      const edgeTuck = smoothstep(0.0, 0.25, vNorm);
      const thickness = -0.0022 + 0.0068 * edgeTuck;
      const crownPinch = smoothstep(0.90, 1.0, vNorm);
      const effThick = thickness * (1 - 0.45 * crownPinch);

      const capRx = rx + effThick;
      const capFront = zFront + effThick;
      const capBack = zBack - effThick;

      let x = capRx * sinT;
      let z = cosT >= 0 ? capFront * cosT : -capBack * cosT;

      // Swept volume on top-left (+X side) and side part groove on his right (x = -0.032)
      const partGroove = gaussian(x + 0.032, y - 0.274, 0.009, 0.032);
      const crestVolume = gaussian(x - 0.012, y - 0.280, 0.040, 0.026);
      const lift = (0.0075 * crestVolume - 0.0032 * partGroove) * edgeTuck;

      positions.push(x, y + lift, z + 0.002 * crestVolume * edgeTuck);
      uvs.push(uNorm * 3, vNorm * 2);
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

  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  capGeo.setIndex(indices);
  capGeo.computeVertexNormals();

  const capMesh = new THREE.Mesh(capGeo, hairMat);
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  group.add(capMesh);

  // 2. Swept front bangs & top-crest 3D strands (hugging the hair cap, sweeping from side part x=-0.032 toward +X)
  const frontSweeps = [
    [[-0.034, 0.258, 0.062], [-0.010, 0.264, 0.080], [0.018, 0.256, 0.080], [0.045, 0.242, 0.060]],
    [[-0.032, 0.270, 0.050], [-0.005, 0.278, 0.070], [0.024, 0.270, 0.072], [0.052, 0.252, 0.050]],
    [[-0.030, 0.282, 0.032], [0.002, 0.290, 0.054], [0.032, 0.282, 0.056], [0.056, 0.258, 0.034]],
    [[-0.028, 0.292, 0.010], [0.005, 0.300, 0.032], [0.035, 0.292, 0.036], [0.059, 0.262, 0.014]],
    [[-0.026, 0.296, -0.014], [0.006, 0.302, 0.004], [0.036, 0.292, 0.010], [0.060, 0.260, -0.010]]
  ];
  for (const pts of frontSweeps) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 18, 0.0052, 0.0072, 0.0028, hairMat));
  }

  // 3. Right-side locks (hugging temples & sweeping neatly above ear)
  const rightSideLocks = [
    [[-0.038, 0.260, 0.042], [-0.052, 0.242, 0.034], [-0.058, 0.220, 0.018]],
    [[-0.040, 0.270, 0.018], [-0.056, 0.250, 0.012], [-0.060, 0.222, -0.002]],
    [[-0.038, 0.278, -0.008], [-0.054, 0.252, -0.018], [-0.060, 0.218, -0.030], [-0.056, 0.180, -0.042]]
  ];
  for (const pts of rightSideLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 16, 0.0045, 0.0062, 0.0025, hairMat));
  }

  // 4. Left-side temple locks (+X side, hugging close above ear)
  const leftSideLocks = [
    [[0.048, 0.244, 0.038], [0.056, 0.226, 0.026], [0.058, 0.208, 0.012]],
    [[0.052, 0.248, 0.014], [0.060, 0.228, 0.006], [0.060, 0.206, -0.008]],
    [[0.052, 0.248, -0.016], [0.060, 0.220, -0.026], [0.058, 0.184, -0.040], [0.052, 0.150, -0.048]]
  ];
  for (const pts of leftSideLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 16, 0.0052, 0.0072, 0.0028, hairMat));
  }

  // 5. Back crown & nape locks
  const backLocks = [
    [[-0.026, 0.282, -0.044], [-0.036, 0.236, -0.076], [-0.034, 0.176, -0.088], [-0.026, 0.114, -0.068]],
    [[0.0, 0.288, -0.048], [0.0, 0.240, -0.082], [0.0, 0.178, -0.092], [0.0, 0.110, -0.070]],
    [[0.026, 0.282, -0.044], [0.036, 0.236, -0.076], [0.034, 0.176, -0.088], [0.026, 0.114, -0.068]]
  ];
  for (const pts of backLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 18, 0.007, 0.0095, 0.004, hairMat));
  }

  return group;
}

/**
 * Build volumetric 3D short full beard, moustache, soul patch, and jawline tufts.
 */
function buildBeard() {
  const group = new THREE.Group();
  group.name = 'FullBeard';

  const { map, bumpMap } = createHairTextures();
  const beardMat = new THREE.MeshStandardMaterial({
    color: 0x201510,
    map,
    bumpMap,
    bumpScale: 0.0038,
    roughness: 0.88,
    metalness: 0.02
  });

  // 1. Subtle close-fitting 3D beard contour wrapping under-chin and jawline (enhances 3/4 & profile without masking front portrait)
  const segU = 48;
  const segV = 20;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vNorm = iv / segV;
    // y from under-chin (0.072) to lower jawline (0.122)
    const y = 0.072 + vNorm * (0.122 - 0.072);
    const { rx, zFront } = headProfileAtY(y);

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = iu / segU;
      const theta = (uNorm - 0.5) * Math.PI * 1.05;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const mouthClear = gaussian(rx * sinT, y - 0.124, 0.032, 0.018);
      const edgeFade = smoothstep(0.0, 0.18, vNorm) * (1 - smoothstep(0.65, 1.0, vNorm)) *
        smoothstep(0.0, 0.15, uNorm) * (1 - smoothstep(0.85, 1.0, uNorm));

      // Keep front thickness ultra-subtle so portrait beard texture reads cleanly; give crisp 3D volume along jaw & under-chin
      const sideBoost = 0.65 + 0.55 * Math.abs(sinT);
      const thickness = clamp(0.0022 * sideBoost * edgeFade * (1 - mouthClear), -0.0005, 0.0032);

      const x = (rx + thickness) * sinT;
      const z = (zFront + thickness * 0.95) * cosT;
      const ySculpt = y - 0.0018 * (1 - vNorm) * Math.max(0, cosT);

      positions.push(x, ySculpt, z);
      uvs.push(uNorm * 4, vNorm * 2);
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

  const beardGeo = new THREE.BufferGeometry();
  beardGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  beardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  beardGeo.setIndex(indices);
  beardGeo.computeVertexNormals();

  const beardShell = new THREE.Mesh(beardGeo, beardMat);
  beardShell.castShadow = true;
  beardShell.receiveShadow = true;
  group.add(beardShell);

  return group;
}

/**
 * Build and return the complete PersonHead THREE.Group.
 * Local origin (0,0,0) = neck-base collar junction, facing +Z.
 */
export function buildPersonHead() {
  const group = new THREE.Group();
  group.name = 'PersonHead';

  const { albedoTex, bumpTex, roughTex, ready, state } = buildPortraitTextures();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTex,
    bumpMap: bumpTex,
    bumpScale: 0.0012,
    roughnessMap: roughTex,
    roughness: 1.0,
    metalness: 0.02
  });

  // Main continuous head + neck + collarbone mesh
  const headGeo = createHeadGeometry();
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.name = 'HeadNeckMesh';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // Solid ear material synced to sampled warm skin tone in sRGB color space once portrait decodes
  const earSkinMat = new THREE.MeshStandardMaterial({
    color: 0xd9a78c,
    roughness: 0.60,
    metalness: 0.02
  });

  group.add(buildEyeCorneas());
  group.add(buildEars(earSkinMat));
  group.add(buildHair());

  group.userData.portraitLoaded = false;
  group.userData.sampledColors = state.sampledColors;
  group.userData.ready = ready.then((colors) => {
    group.userData.portraitLoaded = true;
    group.userData.sampledColors = colors;
    earSkinMat.color.setRGB(
      colors.skin[0] / 255,
      colors.skin[1] / 255,
      colors.skin[2] / 255,
      THREE.SRGBColorSpace
    );
    return colors;
  });
  return group;
}
