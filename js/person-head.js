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
  const crownT = smoothstep(0.225, 0.305, y);
  const crownScale = Math.sqrt(Math.max(0, 1 - crownT * crownT));

  let rx;
  if (y < 0.0) {
    const t = smoothstep(-0.055, 0.0, y);
    rx = 0.088 * (1 - t) + 0.072 * t;
  } else if (y < 0.068) {
    const t1 = smoothstep(0.0, 0.042, y);
    const t2 = smoothstep(0.042, 0.068, y);
    rx = 0.072 * (1 - t1) + 0.067 * t1 + 0.003 * t2;
  } else if (y < 0.175) {
    const t = smoothstep(0.068, 0.175, y);
    rx = 0.070 * (1 - t) + 0.077 * t;
  } else {
    rx = 0.077 * crownScale;
  }

  let zFront;
  if (y < 0.0) {
    const t = smoothstep(-0.055, 0.0, y);
    zFront = 0.074 * (1 - t) + 0.067 * t;
  } else if (y < 0.048) {
    const t = smoothstep(0.0, 0.048, y);
    zFront = 0.067 * (1 - t) + 0.064 * t;
  } else if (y < 0.095) {
    // Smooth submental curve from throat up into chin (no hard step)
    const t = smoothstep(0.048, 0.095, y);
    zFront = 0.064 * (1 - t) + 0.096 * t;
  } else if (y < 0.195) {
    const tMouth = smoothstep(0.095, 0.125, y);
    const tBrow = smoothstep(0.125, 0.195, y);
    zFront = 0.096 * (1 - tMouth) + 0.101 * tMouth + 0.004 * tBrow;
  } else {
    const tForehead = smoothstep(0.195, 0.245, y);
    const baseFront = 0.105 * (1 - tForehead) + 0.096 * tForehead;
    zFront = baseFront * crownScale;
  }

  let zBack;
  if (y < 0.0) {
    const t = smoothstep(-0.055, 0.0, y);
    zBack = -0.074 * (1 - t) + -0.067 * t;
  } else if (y < 0.055) {
    zBack = -0.067;
  } else if (y < 0.195) {
    // Smooth occipital transition from nape to back of skull
    const t = smoothstep(0.055, 0.195, y);
    zBack = -0.067 * (1 - t) + -0.098 * t;
  } else {
    zBack = -0.098 * crownScale;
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
        const jawAngle = gaussian(Math.abs(sinT) - 0.72, 0, 0.22, 1);
        x += Math.sign(sinT) * 0.0045 * jawBand * jawAngle;
      }

      // Front-hemisphere anatomical facial sculpting
      if (cosT > 0.05 && y > 0.01 && y < 0.24) {
        const frontMask = smoothstep(0.05, 0.45, cosT);

        // 1. Natural orbital contours + gentle upper eyelid fullness (no deep hollow mask)
        const orbitL = gaussian(x - 0.032, y - 0.186, 0.015, 0.011);
        const orbitR = gaussian(x + 0.032, y - 0.186, 0.015, 0.011);
        const eyeDomeL = gaussian(x - 0.032, y - 0.184, 0.0085, 0.0055);
        const eyeDomeR = gaussian(x + 0.032, y - 0.184, 0.0085, 0.0055);
        const upperLidFoldL = gaussian(x - 0.032, y - 0.190, 0.011, 0.003);
        const upperLidFoldR = gaussian(x + 0.032, y - 0.190, 0.011, 0.003);
        z += (-0.0065 * (orbitL + orbitR) + 0.0028 * (eyeDomeL + eyeDomeR) + 0.0018 * (upperLidFoldL + upperLidFoldR)) * frontMask;

        // 2. Supraorbital brow ridge (y = 0.200)
        const browRidge = gaussian(x, y - 0.200, 0.044, 0.0085) * (1 - 0.35 * gaussian(x, 0, 0.012, 1));
        z += 0.0048 * browRidge * frontMask;

        // 3. Sculpted 3D Nose (bridge + tip at y=0.155, z=0.124 + alae)
        const noseBridge = gaussian(x, y - 0.172, 0.0085, 0.022);
        const noseTip = gaussian(x, y - 0.155, 0.0105, 0.0095);
        const noseAlaL = gaussian(x - 0.012, y - 0.151, 0.0058, 0.0048);
        const noseAlaR = gaussian(x + 0.012, y - 0.151, 0.0058, 0.0048);
        const noseBaseTuck = gaussian(x, y - 0.143, 0.014, 0.004);
        z += (0.016 * noseBridge + 0.014 * noseTip + 0.0055 * (noseAlaL + noseAlaR) - 0.0038 * noseBaseTuck) * frontMask;

        // 4. Cheekbones (zygomatic fullness)
        const cheekL = gaussian(x - 0.044, y - 0.162, 0.018, 0.016);
        const cheekR = gaussian(x + 0.044, y - 0.162, 0.018, 0.016);
        z += 0.0055 * (cheekL + cheekR) * frontMask;

        // 5. Lips & mouth crease (mouth center at y=0.125, z=0.104)
        const mouthSpan = gaussian(x, 0, 0.020, 1);
        const upperLip = gaussian(0, y - 0.130, 1, 0.0042) * mouthSpan;
        const lipCrease = gaussian(0, y - 0.125, 1, 0.0022) * mouthSpan;
        const lowerLip = gaussian(0, y - 0.119, 1, 0.0045) * mouthSpan;
        const labioGroove = gaussian(0, y - 0.107, 1, 0.005) * gaussian(x, 0, 0.016, 1);
        z += (0.0052 * upperLip - 0.0032 * lipCrease + 0.0055 * lowerLip - 0.0032 * labioGroove) * frontMask;

        // 6. Chin prominence (y=0.085, z=0.095)
        const chinBump = gaussian(x, y - 0.086, 0.020, 0.012);
        z += 0.003 * chinBump * frontMask;

        // 7. Subtle Adam's apple on front of neck
        const adamsApple = gaussian(x, y - 0.040, 0.010, 0.011);
        z += 0.004 * adamsApple * frontMask;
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

  // Hair cap on upper skull & back of head (keeps forehead below hairline clean skin)
  const hairTopGrad = ctx.createLinearGradient(0, 0, 0, size * 0.22);
  hairTopGrad.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  hairTopGrad.addColorStop(0.62, `rgb(${hr}, ${hg}, ${hb})`);
  hairTopGrad.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = hairTopGrad;
  ctx.fillRect(0, 0, size, size * 0.22);

  // Back-of-head hair (u < 0.27 and u > 0.73, stopping cleanly behind ears)
  const backHairGradL = ctx.createLinearGradient(size * 0.15, 0, size * 0.29, 0);
  backHairGradL.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  backHairGradL.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = backHairGradL;
  ctx.fillRect(0, 0, size * 0.29, size * 0.57);

  const backHairGradR = ctx.createLinearGradient(size * 0.85, 0, size * 0.71, 0);
  backHairGradR.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  backHairGradR.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = backHairGradR;
  ctx.fillRect(size * 0.71, 0, size * 0.29, size * 0.57);

  // Subtle warm stubble & sideburn gradient wrapping along jaw/under-chin for natural 3/4 and profile views
  const beardGrad = ctx.createRadialGradient(size * 0.5, size * 0.60, size * 0.04, size * 0.5, size * 0.60, size * 0.19);
  beardGrad.addColorStop(0, `rgba(${br}, ${bg}, ${bb}, 0.62)`);
  beardGrad.addColorStop(0.55, `rgba(${br}, ${bg}, ${bb}, 0.34)`);
  beardGrad.addColorStop(1, `rgba(${br}, ${bg}, ${bb}, 0)`);
  ctx.fillStyle = beardGrad;
  ctx.fillRect(size * 0.25, size * 0.45, size * 0.50, size * 0.27);

  // Soft sideburn transitions connecting temples down to jawline in profile views
  for (const sbX of [size * 0.295, size * 0.705]) {
    const sbGrad = ctx.createRadialGradient(sbX, size * 0.45, size * 0.01, sbX, size * 0.45, size * 0.055);
    sbGrad.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, 0.55)`);
    sbGrad.addColorStop(0.65, `rgba(${br}, ${bg}, ${bb}, 0.28)`);
    sbGrad.addColorStop(1, `rgba(${br}, ${bg}, ${bb}, 0)`);
    ctx.fillStyle = sbGrad;
    ctx.fillRect(sbX - size * 0.06, size * 0.32, size * 0.12, size * 0.24);
  }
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
        // 3D UV eyes: x=±0.032 on rx=0.077 -> theta=±0.4286 -> cx=512±69.8 (sep 139.6), cy=341.3; mouth cy=512.0.
        // Portrait eyes: nx=0.450 & 0.595 (center 0.522, sep 0.145), ny=0.345; mouth: ny=0.505.
        const drawW = 963;
        const drawH = 1067;
        const drawX = 512 - 0.522 * drawW;
        const drawY = 341.3 - 0.345 * drawH;

        fCtx.filter = 'brightness(0.95) contrast(1.10) saturate(1.04)';
        fCtx.drawImage(img, drawX, drawY, drawW, drawH);
        fCtx.filter = 'none';

        // Wide elliptical feathered mask: keeps entire forehead, brows, eyes, nose, cheeks, lips & beard at 100%,
        // then feathers smoothly into the sampled skin tone at the temples/jawline/neck.
        fCtx.globalCompositeOperation = 'destination-in';
        const maskGrad = fCtx.createRadialGradient(512, 435, 165, 512, 435, 255);
        maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
        maskGrad.addColorStop(0.68, 'rgba(255,255,255,0.98)');
        maskGrad.addColorStop(0.88, 'rgba(255,255,255,0.45)');
        maskGrad.addColorStop(1, 'rgba(255,255,255,0)');

        fCtx.save();
        fCtx.translate(512, 435);
        fCtx.scale(0.94, 1.12);
        fCtx.translate(-512, -435);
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
    // Compute exact sculpted head surface at eye center (x = ±0.032, y = 0.185)
    const { rx, zFront } = headProfileAtY(0.185);
    const sinT = clamp((side * 0.032) / rx, -0.99, 0.99);
    const cosT = Math.sqrt(1 - sinT * sinT);
    const zSurface = zFront * cosT - 0.0065 + 0.0028;

    const corneaGeo = new THREE.SphereGeometry(0.0082, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.42);
    corneaGeo.rotateX(Math.PI / 2);
    corneaGeo.scale(1.12, 0.72, 0.36);

    const cornea = new THREE.Mesh(corneaGeo, corneaMat);
    cornea.position.set(side * 0.032, 0.185, zSurface - 0.0005);
    cornea.name = side < 0 ? 'RightCornea' : 'LeftCornea';
    group.add(cornea);
  }

  return group;
}

/**
 * Build sculpted 3D left and right ears with outer helix, concha, and lobe.
 */
function buildEars(skinMat) {
  const group = new THREE.Group();
  group.name = 'Ears';

  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.name = side < 0 ? 'RightEar' : 'LeftEar';

    // Outer helix rim
    const helixCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.008, 0.008),
      new THREE.Vector3(0.003, 0.024, 0.005),
      new THREE.Vector3(0.005, 0.028, -0.008),
      new THREE.Vector3(0.004, 0.014, -0.018),
      new THREE.Vector3(0.002, -0.006, -0.016),
      new THREE.Vector3(0.001, -0.021, -0.007),
      new THREE.Vector3(0, -0.016, 0.003)
    ]);
    const helix = new THREE.Mesh(new THREE.TubeGeometry(helixCurve, 24, 0.0036, 10, false), skinMat);
    helix.castShadow = true;
    ear.add(helix);

    // Concha backing plate
    const conchaGeo = new THREE.SphereGeometry(0.016, 18, 16);
    conchaGeo.scale(0.32, 1.35, 0.85);
    const concha = new THREE.Mesh(conchaGeo, skinMat);
    concha.position.set(-0.002, 0.004, -0.005);
    ear.add(concha);

    // Earlobe
    const lobeGeo = new THREE.SphereGeometry(0.0068, 14, 12);
    lobeGeo.scale(0.55, 1.15, 0.9);
    const lobe = new THREE.Mesh(lobeGeo, skinMat);
    lobe.position.set(0.001, -0.018, -0.005);
    ear.add(lobe);

    // Mirror for -X side
    if (side < 0) {
      ear.scale.x = -1;
    }
    ear.position.set(side * 0.0755, 0.168, -0.006);
    ear.rotation.set(0.06, side * 0.24, side * -0.06);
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
      const partNotch = 0.008 * gaussian(sinT + 0.50, 0, 0.20, 1);
      const foreheadHairline = 0.250 - bangDip + partNotch;
      const earArch = 0.205;
      const napeHairline = 0.112;

      let hairlineY = earArch * (1 - frontBlend) + foreheadHairline * frontBlend;
      hairlineY = hairlineY * (1 - backBlend) + napeHairline * backBlend;

      // Parameterize strictly from hairlineY up to crown (0.310)
      const y = hairlineY + vNorm * (0.310 - hairlineY);
      const { rx, zFront, zBack } = headProfileAtY(Math.min(y, 0.304));

      // Taper smoothly into the scalp at the hairline edge (vNorm = 0) for short, neat volume
      const edgeTuck = smoothstep(0.0, 0.18, vNorm);
      const thickness = -0.001 + 0.0068 * edgeTuck;
      const crownPinch = smoothstep(0.92, 1.0, vNorm);
      const effThick = thickness * (1 - 0.55 * crownPinch);

      const capRx = rx + effThick;
      const capFront = zFront + effThick;
      const capBack = zBack - effThick;

      let x = capRx * sinT;
      let z = cosT >= 0 ? capFront * cosT : -capBack * cosT;

      // Extra swept volume on top-right (+X side of forehead/crown) and side part groove at x = -0.042
      const partGroove = gaussian(x + 0.042, y - 0.275, 0.010, 0.035);
      const crestVolume = gaussian(x - 0.015, y - 0.282, 0.048, 0.028);
      const lift = (0.011 * crestVolume - 0.004 * partGroove) * edgeTuck;

      positions.push(x, y + lift, z + 0.003 * crestVolume * edgeTuck);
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

  // 2. Swept front bangs & top-crest 3D strands (sweeping from side part x=-0.042 toward +X, staying above forehead)
  const frontSweeps = [
    [[-0.044, 0.262, 0.068], [-0.015, 0.268, 0.090], [0.022, 0.260, 0.090], [0.056, 0.246, 0.070]],
    [[-0.040, 0.274, 0.056], [-0.008, 0.282, 0.080], [0.030, 0.274, 0.082], [0.064, 0.256, 0.058]],
    [[-0.038, 0.284, 0.038], [0.002, 0.294, 0.062], [0.040, 0.286, 0.064], [0.070, 0.262, 0.040]],
    [[-0.035, 0.294, 0.014], [0.006, 0.304, 0.038], [0.044, 0.295, 0.042], [0.074, 0.266, 0.018]],
    [[-0.032, 0.298, -0.015], [0.008, 0.305, 0.005], [0.046, 0.295, 0.012], [0.076, 0.264, -0.010]],
    // Forehead upper hairline locks (well above brows)
    [[-0.028, 0.254, 0.078], [0.004, 0.256, 0.094], [0.036, 0.248, 0.088], [0.062, 0.236, 0.068]]
  ];
  for (const pts of frontSweeps) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 18, 0.0065, 0.009, 0.0035, hairMat));
  }

  // 3. Right-side locks (hugging temples & sweeping neatly above ear)
  const rightSideLocks = [
    [[-0.048, 0.264, 0.050], [-0.066, 0.246, 0.040], [-0.072, 0.226, 0.022]],
    [[-0.050, 0.274, 0.024], [-0.070, 0.254, 0.016], [-0.074, 0.228, 0.002]],
    [[-0.046, 0.282, -0.006], [-0.068, 0.258, -0.016], [-0.075, 0.224, -0.030], [-0.072, 0.186, -0.042]]
  ];
  for (const pts of rightSideLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 16, 0.0055, 0.0078, 0.003, hairMat));
  }

  // 4. Left-side temple locks (+X side, hugging close above ear without hanging over temple)
  const leftSideLocks = [
    [[0.060, 0.248, 0.044], [0.070, 0.230, 0.030], [0.072, 0.212, 0.016]],
    [[0.066, 0.252, 0.018], [0.074, 0.232, 0.008], [0.074, 0.210, -0.008]],
    [[0.066, 0.252, -0.018], [0.075, 0.224, -0.028], [0.074, 0.190, -0.042], [0.068, 0.155, -0.050]]
  ];
  for (const pts of leftSideLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 16, 0.0065, 0.009, 0.0035, hairMat));
  }

  // 5. Back crown & nape locks
  const backLocks = [
    [[-0.032, 0.285, -0.048], [-0.044, 0.240, -0.084], [-0.042, 0.180, -0.098], [-0.034, 0.118, -0.078]],
    [[0.0, 0.292, -0.054], [0.0, 0.245, -0.092], [0.0, 0.182, -0.104], [0.0, 0.115, -0.080]],
    [[0.034, 0.285, -0.048], [0.046, 0.240, -0.084], [0.044, 0.180, -0.098], [0.034, 0.118, -0.078]]
  ];
  for (const pts of backLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 18, 0.009, 0.012, 0.005, hairMat));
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
