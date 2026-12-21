import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const REQUIRED_GROUPS = [
  'RoomShell',
  'CeilingAndLights',
  'ConferenceFurniture',
  'TableProps',
  'RightFurnitureAndPlants',
  'PersonHead',
  'PersonBody'
];

// Strict interior containment boxes (walls at X=±3.20, Z=±3.60, floor=0.00, ceiling=2.89)
const CAM_BOUNDS = {
  minX: -2.92,
  maxX: 2.92,
  minY: 0.28,
  maxY: 2.78,
  minZ: -3.32,
  maxZ: 3.36
};

const TARGET_BOUNDS = {
  minX: -2.65,
  maxX: 2.65,
  minY: 0.15,
  maxY: 2.35,
  minZ: -3.05,
  maxZ: 2.90
};

function clampVal(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Compute aspect-adapted camera presets so every viewport (1440x900 desktop,
 * 390x844 mobile portrait, tablets) frames the hero subject and furniture bounds cleanly.
 */
function getPresetForAspect(presetName, aspect) {
  const safeAspect = Math.max(0.35, aspect || 1.6);
  const portraitT = clampVal((1.05 - safeAspect) / (1.05 - 0.46), 0, 1);

  if (presetName === 'photo') {
    // Desktop matches room-ref.jpg (full left AC/window, man + both pink laptops, Owl cam, back window/trees, round table + right mural)
    // Mobile smoothly reframes onto the seated man, both pink laptops, Owl cam, conference table, and back window.
    const pos = new THREE.Vector3(
      THREE.MathUtils.lerp(-2.66, -2.30, portraitT),
      THREE.MathUtils.lerp(2.08, 2.05, portraitT),
      THREE.MathUtils.lerp(3.22, 2.95, portraitT)
    );
    const target = new THREE.Vector3(
      THREE.MathUtils.lerp(0.05, -0.75, portraitT),
      THREE.MathUtils.lerp(1.04, 0.96, portraitT),
      THREE.MathUtils.lerp(-1.15, -0.30, portraitT)
    );
    const fov = THREE.MathUtils.lerp(72, 82, portraitT);
    return { pos, target, fov };
  }

  if (presetName === 'person-front') {
    return {
      pos: new THREE.Vector3(-1.58, 1.26, 0.75),
      target: new THREE.Vector3(-2.38, 1.20, 0.75),
      fov: THREE.MathUtils.lerp(30, 46, portraitT)
    };
  }

  if (presetName === 'person-3q') {
    return {
      pos: new THREE.Vector3(-1.66, 1.27, 1.32),
      target: new THREE.Vector3(-2.38, 1.19, 0.75),
      fov: THREE.MathUtils.lerp(32, 48, portraitT)
    };
  }

  if (presetName === 'room-3q') {
    return {
      pos: new THREE.Vector3(2.45, 2.24, 2.82),
      target: new THREE.Vector3(
        THREE.MathUtils.lerp(-0.55, -1.15, portraitT),
        0.92,
        THREE.MathUtils.lerp(-0.48, -0.15, portraitT)
      ),
      fov: THREE.MathUtils.lerp(56, 74, portraitT)
    };
  }

  if (presetName === 'side') {
    return {
      pos: new THREE.Vector3(-2.40, 1.34, 1.62),
      target: new THREE.Vector3(-2.40, 1.08, 0.75),
      fov: THREE.MathUtils.lerp(52, 72, portraitT)
    };
  }

  if (presetName === 'rear') {
    return {
      pos: new THREE.Vector3(-3.34, 1.42, 0.75),
      target: new THREE.Vector3(-2.40, 1.04, 0.75),
      fov: THREE.MathUtils.lerp(56, 74, portraitT)
    };
  }

  if (presetName === 'top') {
    // Center on full room furniture bounds: X in [-2.85, +2.95], Z in [-3.10, +2.10] (center X=0.05, Z=-0.50).
    // Camera stays strictly inside the ceiling (Y=2.77, d=2.02m above tabletop Y=0.75).
    const dTable = 2.77 - 0.75;
    const cx = THREE.MathUtils.lerp(0.02, -0.30, portraitT);
    const cz = -0.50;
    const halfZ = 2.72;
    const halfX = THREE.MathUtils.lerp(3.02, 2.48, portraitT);
    const reqTanHalfV = Math.max(halfZ / dTable, (halfX / safeAspect) / dTable);
    const fov = clampVal((2 * Math.atan(reqTanHalfV) * 180) / Math.PI, 92, 134);
    return {
      pos: new THREE.Vector3(cx, 2.77, cz),
      target: new THREE.Vector3(cx, 0.45, cz - 0.04),
      fov
    };
  }

  return getPresetForAspect('photo', safeAspect);
}

const canvas = document.getElementById('scene-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingText = document.getElementById('loading-text');
const toastEl = document.getElementById('toast');
const btnToggleInfo = document.getElementById('btn-toggle-info');
const btnCloseInfo = document.getElementById('btn-close-info');
const sceneInfoCard = document.getElementById('scene-info-card');
const sceneStatsValue = document.getElementById('scene-stats-value');
const zoneButtons = Array.from(document.querySelectorAll('.zone-item[data-focus-preset]'));
const btnToggleRefs = document.getElementById('btn-toggle-refs');
const btnCloseRefs = document.getElementById('btn-close-refs');
const refPanel = document.getElementById('ref-panel');
const btnExportGlb = document.getElementById('btn-export-glb');
const presetButtons = Array.from(document.querySelectorAll('#camera-presets [data-preset]'));
const shadingButtons = Array.from(document.querySelectorAll('#shading-modes [data-shading]'));

// Gate export button until all 7 groups and portrait textures are verified ready
btnExportGlb.disabled = true;

// Renderer
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Scene & Camera
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141820);

let activePresetName = 'photo';
let userHasManuallyMoved = false;

const initialAspect = window.innerWidth / Math.max(window.innerHeight, 1);
const initialPreset = getPresetForAspect('photo', initialAspect);
const camera = new THREE.PerspectiveCamera(
  initialPreset.fov,
  initialAspect,
  0.05,
  45
);
camera.position.copy(initialPreset.pos);

// Controls — strictly bounded inside the room interior
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(initialPreset.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.35;
controls.maxDistance = 5.4;
controls.minPolarAngle = 0.02;
controls.maxPolarAngle = Math.PI * 0.62;

const _offset = new THREE.Vector3();

/**
 * Constrain target and camera strictly inside the finished room shell so
 * orbiting, zooming, or panning can never push the camera outside any wall,
 * floor, or ceiling.
 */
function constrainCameraToRoom() {
  controls.target.x = clampVal(controls.target.x, TARGET_BOUNDS.minX, TARGET_BOUNDS.maxX);
  controls.target.y = clampVal(controls.target.y, TARGET_BOUNDS.minY, TARGET_BOUNDS.maxY);
  controls.target.z = clampVal(controls.target.z, TARGET_BOUNDS.minZ, TARGET_BOUNDS.maxZ);

  _offset.subVectors(camera.position, controls.target);

  // Ray-slab intersection from controls.target along _offset to CAM_BOUNDS
  let tMax = 1.0;
  const axes = [
    ['x', CAM_BOUNDS.minX, CAM_BOUNDS.maxX],
    ['y', CAM_BOUNDS.minY, CAM_BOUNDS.maxY],
    ['z', CAM_BOUNDS.minZ, CAM_BOUNDS.maxZ]
  ];

  for (const [axis, lo, hi] of axes) {
    const d = _offset[axis];
    const o = controls.target[axis];
    if (d > 1e-6) {
      tMax = Math.min(tMax, (hi - o) / d);
    } else if (d < -1e-6) {
      tMax = Math.min(tMax, (lo - o) / d);
    }
  }

  if (tMax < 1.0) {
    const safeT = Math.max(0.05, tMax);
    camera.position.copy(controls.target).addScaledVector(_offset, safeT);
  }

  // Final hard-clamp safety net
  camera.position.x = clampVal(camera.position.x, CAM_BOUNDS.minX, CAM_BOUNDS.maxX);
  camera.position.y = clampVal(camera.position.y, CAM_BOUNDS.minY, CAM_BOUNDS.maxY);
  camera.position.z = clampVal(camera.position.z, CAM_BOUNDS.minZ, CAM_BOUNDS.maxZ);
}

controls.update();
constrainCameraToRoom();

// PMREM Environment
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.55;
roomEnv.dispose();
pmremGenerator.dispose();

// Interior Lighting
function setupLighting() {
  const hemi = new THREE.HemisphereLight(0xeef4ff, 0x7c7064, 0.65);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.32);
  keyLight.position.set(1.2, 2.78, 1.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.3;
  keyLight.shadow.camera.far = 10;
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -4.2;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const pendantZs = [0.55, -0.65, -1.85];
  for (const z of pendantZs) {
    const pendantLight = new THREE.PointLight(0xffe8c8, 1.05, 6.2, 1.6);
    pendantLight.position.set(-1.60, 1.95, z);
    scene.add(pendantLight);
  }

  const duskFill = new THREE.DirectionalLight(0x7aa4d6, 0.50);
  duskFill.position.set(0.0, 1.8, -4.5);
  scene.add(duskFill);

  // Subtle warm face fill (kept low so portrait skin tones stay warm & never blow out)
  const portraitFill = new THREE.PointLight(0xffe9d4, 0.14, 2.8, 1.8);
  portraitFill.position.set(-1.55, 1.50, 0.78);
  scene.add(portraitFill);

  const roundTableLight = new THREE.PointLight(0xfff4e4, 0.65, 5.2, 1.6);
  roundTableLight.position.set(2.05, 2.35, -0.75);
  scene.add(roundTableLight);
}
setupLighting();

// Root Group
const sceneRoot = new THREE.Group();
sceneRoot.name = 'OfficeRoomScene';
scene.add(sceneRoot);

// Scene Readiness Tracking
const sceneState = {
  ready: false,
  portraitLoaded: false,
  loadedGroups: new Set(),
  errors: []
};

function checkSceneCompleteness() {
  const presentNames = new Set(sceneRoot.children.map((c) => c.name));
  const missingGroups = REQUIRED_GROUPS.filter((name) => {
    if (!presentNames.has(name)) return true;
    const grp = sceneRoot.getObjectByName(name);
    let hasMesh = false;
    if (grp) {
      grp.traverse((o) => {
        if (o.isMesh) hasMesh = true;
      });
    }
    return !hasMesh;
  });
  const ok =
    sceneState.ready &&
    sceneState.portraitLoaded &&
    sceneState.errors.length === 0 &&
    missingGroups.length === 0;
  return {
    ok,
    ready: sceneState.ready,
    portraitLoaded: sceneState.portraitLoaded,
    missingGroups,
    errors: [...sceneState.errors]
  };
}

// Shading Mode Management
let currentShadingMode = 'studio';
const clayMaterialCache = new Map();
const wireMaterialCache = new Map();

function getClayMaterial(origMat) {
  const key = origMat ? `${origMat.side ?? THREE.FrontSide}` : 'default';
  if (!clayMaterialCache.has(key)) {
    clayMaterialCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color: 0x777777,
        roughness: 0.85,
        metalness: 0.02,
        side: origMat?.side ?? THREE.FrontSide
      })
    );
  }
  return clayMaterialCache.get(key);
}

function getWireMaterial(origMat) {
  if (!origMat) {
    if (!wireMaterialCache.has('default')) {
      wireMaterialCache.set(
        'default',
        new THREE.MeshStandardMaterial({
          color: 0x9ec5e8,
          roughness: 0.6,
          metalness: 0.1,
          wireframe: true
        })
      );
    }
    return wireMaterialCache.get('default');
  }
  if (!wireMaterialCache.has(origMat.uuid)) {
    const cloned = origMat.clone();
    cloned.wireframe = true;
    wireMaterialCache.set(origMat.uuid, cloned);
  }
  return wireMaterialCache.get(origMat.uuid);
}

function mapMaterialForMode(mat, mode) {
  if (mode === 'clay') return getClayMaterial(mat);
  if (mode === 'wireframe') return getWireMaterial(mat);
  return mat;
}

function setShadingMode(mode) {
  if (!['studio', 'clay', 'wireframe'].includes(mode)) return;
  currentShadingMode = mode;

  sceneRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    if (!obj.userData.__origMaterial) {
      obj.userData.__origMaterial = obj.material;
    }
    const orig = obj.userData.__origMaterial;
    if (mode === 'studio') {
      obj.material = orig;
    } else if (Array.isArray(orig)) {
      obj.material = orig.map((m) => mapMaterialForMode(m, mode));
    } else {
      obj.material = mapMaterialForMode(orig, mode);
    }
  });

  for (const btn of shadingButtons) {
    btn.classList.toggle('is-active', btn.dataset.shading === mode);
  }
}

// Smooth Camera Preset Transitions
let camAnim = null;

function setCameraPreset(presetName, immediate = false) {
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  const preset = getPresetForAspect(presetName, aspect);
  if (!preset) return;

  activePresetName = presetName;
  userHasManuallyMoved = false;

  for (const btn of presetButtons) {
    btn.classList.toggle('is-active', btn.dataset.preset === presetName);
  }
  for (const btn of zoneButtons) {
    btn.classList.toggle('is-active', btn.dataset.focusPreset === presetName);
  }

  if (immediate) {
    camAnim = null;
    camera.position.copy(preset.pos);
    controls.target.copy(preset.target);
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();
    controls.update();
    constrainCameraToRoom();
    return;
  }

  camAnim = {
    startPos: camera.position.clone(),
    endPos: preset.pos.clone(),
    startTarget: controls.target.clone(),
    endTarget: preset.target.clone(),
    startFov: camera.fov,
    endFov: preset.fov,
    elapsed: 0,
    duration: 0.72
  };
}

controls.addEventListener('start', () => {
  camAnim = null;
  userHasManuallyMoved = true;
});

controls.addEventListener('change', () => {
  constrainCameraToRoom();
});

// Toast Helper
let toastTimer = null;
function showToast(message, durationMs = 3000) {
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, durationMs);
}

/**
 * Parse and validate an exported GLB ArrayBuffer directly to verify header magic,
 * version, chunk framing, mesh count, and presence of all 7 required scene groups.
 */
function validateGlbBuffer(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 28) {
    return { ok: false, reason: 'Empty or invalid GLB binary buffer.' };
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalLen = view.getUint32(8, true);
  if (magic !== 0x46546c67 || version !== 2 || totalLen !== buffer.byteLength) {
    return { ok: false, reason: 'Invalid GLB v2 header.' };
  }

  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== 0x4e4f534a || 20 + jsonLen > buffer.byteLength) {
    return { ok: false, reason: 'Missing or truncated GLB JSON chunk.' };
  }

  const jsonBytes = new Uint8Array(buffer, 20, jsonLen);
  const gltf = JSON.parse(new TextDecoder().decode(jsonBytes));
  const nodeNames = new Set((gltf.nodes || []).map((n) => n.name).filter(Boolean));
  const missing = REQUIRED_GROUPS.filter((g) => !nodeNames.has(g));
  const meshCount = (gltf.meshes || []).length;
  const imageCount = (gltf.images || []).length;

  if (missing.length > 0) {
    return { ok: false, reason: `Exported GLB missing groups: ${missing.join(', ')}` };
  }
  if (meshCount === 0) {
    return { ok: false, reason: 'Exported GLB contains zero meshes.' };
  }

  return {
    ok: true,
    byteLength: buffer.byteLength,
    nodeCount: (gltf.nodes || []).length,
    meshCount,
    imageCount,
    groupNames: REQUIRED_GROUPS.filter((g) => nodeNames.has(g))
  };
}

// Gated & Verified GLB Export
function exportGLB({ triggerDownload = true } = {}) {
  const status = checkSceneCompleteness();
  if (!status.ok) {
    const detail = status.missingGroups.length
      ? `missing ${status.missingGroups.join(', ')}`
      : !status.portraitLoaded
        ? 'portrait texture not ready'
        : status.errors.join('; ') || 'scene still loading';
    showToast(`Export blocked: ${detail}`, 4200);
    return Promise.resolve({ ok: false, reason: detail });
  }

  const prevMode = currentShadingMode;
  if (prevMode !== 'studio') {
    setShadingMode('studio');
  }

  btnExportGlb.disabled = true;
  showToast('Exporting verified binary .glb…');

  return new Promise((resolve) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      sceneRoot,
      (result) => {
        if (prevMode !== 'studio') {
          setShadingMode(prevMode);
        }
        btnExportGlb.disabled = !checkSceneCompleteness().ok;

        const check = validateGlbBuffer(result);
        if (!check.ok) {
          console.error('GLB validation failed:', check.reason);
          showToast(`GLB export failed: ${check.reason}`, 4200);
          resolve(check);
          return;
        }

        if (triggerDownload) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'office-room-3d.glb';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }

        showToast(
          `Downloaded office-room-3d.glb (${(check.byteLength / 1024).toFixed(0)} KB · ${check.meshCount} meshes)`
        );
        resolve(check);
      },
      (err) => {
        if (prevMode !== 'studio') {
          setShadingMode(prevMode);
        }
        btnExportGlb.disabled = !checkSceneCompleteness().ok;
        console.error('GLTFExporter error:', err);
        showToast('GLB export failed.', 4000);
        resolve({ ok: false, reason: err?.message || 'GLTFExporter error' });
      },
      { binary: true }
    );
  });
}

// Reference Photos & Scene Guide Toggles
function setRefPanelOpen(open) {
  refPanel.classList.toggle('is-collapsed', !open);
  refPanel.setAttribute('aria-hidden', String(!open));
  btnToggleRefs.setAttribute('aria-expanded', String(open));
}

function setInfoCardOpen(open) {
  if (!sceneInfoCard || !btnToggleInfo) return;
  sceneInfoCard.classList.toggle('is-collapsed', !open);
  sceneInfoCard.setAttribute('aria-hidden', String(!open));
  btnToggleInfo.setAttribute('aria-expanded', String(open));
}

// Keep mobile viewport unobstructed on load while showing the guide on desktop
if (window.innerWidth <= 900) {
  setInfoCardOpen(false);
}

btnToggleInfo?.addEventListener('click', () => {
  const isOpen = !sceneInfoCard.classList.contains('is-collapsed');
  setInfoCardOpen(!isOpen);
});
btnCloseInfo?.addEventListener('click', () => setInfoCardOpen(false));

btnToggleRefs.addEventListener('click', () => {
  const isOpen = !refPanel.classList.contains('is-collapsed');
  setRefPanelOpen(!isOpen);
});
btnCloseRefs.addEventListener('click', () => setRefPanelOpen(false));
btnExportGlb.addEventListener('click', () => exportGLB({ triggerDownload: true }));

// Keyboard shortcuts: 1-7 camera presets, S/C/W shading, R reference photos, I scene guide
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const key = e.key.toLowerCase();
  const presetIndex = Number(e.key) - 1;
  if (e.key >= '1' && e.key <= '7' && presetButtons[presetIndex]) {
    setCameraPreset(presetButtons[presetIndex].dataset.preset);
    return;
  }
  if (key === 's') setShadingMode('studio');
  else if (key === 'c') setShadingMode('clay');
  else if (key === 'w') setShadingMode('wireframe');
  else if (key === 'r') setRefPanelOpen(refPanel.classList.contains('is-collapsed'));
  else if (key === 'i' && sceneInfoCard) {
    setInfoCardOpen(sceneInfoCard.classList.contains('is-collapsed'));
  }
});

for (const btn of presetButtons) {
  btn.addEventListener('click', () => setCameraPreset(btn.dataset.preset));
}
for (const btn of zoneButtons) {
  btn.addEventListener('click', () => setCameraPreset(btn.dataset.focusPreset));
}
for (const btn of shadingButtons) {
  btn.addEventListener('click', () => setShadingMode(btn.dataset.shading));
}

// Aspect-Aware Resize Handler
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = Math.max(window.innerHeight, 1);
  const aspect = w / h;
  camera.aspect = aspect;
  if (!userHasManuallyMoved && activePresetName) {
    const preset = getPresetForAspect(activePresetName, aspect);
    camera.position.copy(preset.pos);
    controls.target.copy(preset.target);
    camera.fov = preset.fov;
  }
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  controls.update();
  constrainCameraToRoom();
});

function showFatalLoadError(messages) {
  const spinner = loadingOverlay.querySelector('.spinner');
  if (spinner) spinner.style.display = 'none';
  loadingText.textContent = `Scene load error: ${messages.join(' · ')}`;
  loadingOverlay.classList.remove('is-hidden');
  btnExportGlb.disabled = true;
  showToast('Some 3D scene modules failed to load. Export disabled.', 5000);
}

// Load & Mount All 7 Required Scene Modules with Strict Readiness Verification
async function loadSceneModules() {
  const moduleSpecs = [
    { path: './room-shell.js', fn: 'buildRoomShell', expectedGroup: 'RoomShell' },
    { path: './ceiling-lights.js', fn: 'buildCeilingAndLights', expectedGroup: 'CeilingAndLights' },
    { path: './conference-furniture.js', fn: 'buildConferenceFurniture', expectedGroup: 'ConferenceFurniture' },
    { path: './table-props.js', fn: 'buildTableProps', expectedGroup: 'TableProps' },
    { path: './right-furniture-plants.js', fn: 'buildRightFurnitureAndPlants', expectedGroup: 'RightFurnitureAndPlants' },
    { path: './person-head.js', fn: 'buildPersonHead', expectedGroup: 'PersonHead', isHead: true },
    { path: './person-body.js', fn: 'buildPersonBody', expectedGroup: 'PersonBody', isBody: true }
  ];

  let headGroup = null;
  let bodyGroup = null;

  await Promise.all(
    moduleSpecs.map(async (spec) => {
      try {
        const mod = await import(spec.path);
        const builder = mod[spec.fn];
        if (typeof builder !== 'function') {
          throw new Error(`Missing export ${spec.fn} in ${spec.path}`);
        }
        const group = builder();
        if (!group || !group.isObject3D) {
          throw new Error(`${spec.fn} returned invalid object`);
        }
        if (group.name !== spec.expectedGroup) {
          group.name = spec.expectedGroup;
        }
        if (spec.isHead) {
          group.position.set(-2.40, 1.102, 0.75);
          group.rotation.set(0.02, Math.PI / 2, 0);
          group.scale.set(0.96, 0.78, 0.86);
          headGroup = group;
        }
        if (spec.isBody) {
          bodyGroup = group;
        }
        sceneRoot.add(group);
        sceneState.loadedGroups.add(spec.expectedGroup);
      } catch (err) {
        const msg = `${spec.expectedGroup}: ${err?.message || err}`;
        console.error('Required scene module failed:', msg);
        sceneState.errors.push(msg);
      }
    })
  );

  // Wait for portrait texture readiness and sync hand/wrist skin tone to sampled portrait skin
  if (headGroup?.userData?.ready instanceof Promise) {
    loadingText.textContent = 'Applying portrait textures…';
    try {
      const sampledColors = await headGroup.userData.ready;
      if (!headGroup.userData.portraitLoaded) {
        throw new Error('Portrait texture did not finish compositing');
      }
      sceneState.portraitLoaded = true;
      if (bodyGroup?.userData?.applySkinColor && sampledColors?.skin) {
        bodyGroup.userData.applySkinColor(sampledColors.skin);
      }
    } catch (err) {
      const msg = `Portrait texture: ${err?.message || err}`;
      console.error('Portrait readiness failed:', msg);
      sceneState.portraitLoaded = false;
      sceneState.errors.push(msg);
    }
  } else {
    sceneState.errors.push('PersonHead missing portrait readiness promise');
  }

  let meshCount = 0;
  sceneRoot.traverse((obj) => {
    if (obj.isMesh) {
      meshCount += 1;
      if (!obj.userData.__origMaterial) {
        obj.userData.__origMaterial = obj.material;
      }
    }
  });

  if (currentShadingMode !== 'studio') {
    setShadingMode(currentShadingMode);
  }

  sceneState.ready = true;
  const completeness = checkSceneCompleteness();

  if (!completeness.ok) {
    sceneState.ready = false;
    if (sceneStatsValue) {
      sceneStatsValue.textContent = 'Incomplete · Export locked';
    }
    const issues = [
      ...completeness.errors,
      ...(completeness.missingGroups.length ? [`Missing groups: ${completeness.missingGroups.join(', ')}`] : [])
    ];
    showFatalLoadError(issues);
    return;
  }

  if (sceneStatsValue) {
    sceneStatsValue.textContent = `${sceneState.loadedGroups.size} Groups · ${meshCount} Meshes`;
  }
  btnExportGlb.disabled = false;
  loadingOverlay.classList.add('is-hidden');
}

// Render Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (camAnim) {
    camAnim.elapsed += dt;
    const rawT = Math.min(camAnim.elapsed / camAnim.duration, 1);
    const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, t);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, t);
    camera.fov = THREE.MathUtils.lerp(camAnim.startFov, camAnim.endFov, t);
    camera.updateProjectionMatrix();

    if (rawT >= 1) {
      camAnim = null;
    }
  }

  controls.update();
  constrainCameraToRoom();
  renderer.render(scene, camera);
}

// Expose Public API
window.__OFFICE_APP__ = {
  scene,
  camera,
  controls,
  sceneRoot,
  setCameraPreset,
  setShadingMode,
  exportGLB,
  getReadiness: checkSceneCompleteness,
  constrainCameraToRoom,
  CAM_BOUNDS,
  TARGET_BOUNDS
};

animate();
loadSceneModules();
