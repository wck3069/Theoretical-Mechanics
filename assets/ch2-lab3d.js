import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Custom "Observatory Dome" PMREM environment (zero per-frame cost, baked once at init).
 * Warm overhead brass softbox + cool twilight sky rim + dark slate floor -> museum brass highlights & deep bronze shadows.
 */
function createObservatoryDomeEnv(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x06070c);

  const addPanel = (w, h, color, intensity, pos) => {
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })
    );
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };

  // Overhead warm brass observatory strip light
  addPanel(14, 3.2, 0xffe2b0, 5.6, [1.5, 10, 2]);
  // Cool twilight sky backlight panel
  addPanel(12, 4.0, 0x6494dc, 1.7, [-9, 6, -9]);
  // Subtle warm side fill
  addPanel(8, 3.0, 0xffcc88, 1.4, [10, 3.5, 4]);
  // Deep dark warm-slate ground bounce
  addPanel(16, 16, 0x0d0b09, 0.8, [0, -8, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();
  return envTex;
}

function createObservatorySkyTexture(bgHex) {
  const base = new THREE.Color(bgHex);
  const top = base.clone().multiplyScalar(0.55);
  const hor = base.clone().lerp(new THREE.Color(0x181b26), 0.58);
  const bot = base.clone().multiplyScalar(0.45);
  const cv = document.createElement('canvas');
  cv.width = 16;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.00, '#' + top.getHexString());
  g.addColorStop(0.48, '#' + hor.getHexString());
  g.addColorStop(0.62, '#' + hor.getHexString());
  g.addColorStop(1.00, '#' + bot.getHexString());
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarSpriteTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,244,220,0.85)');
  g.addColorStop(0.68, 'rgba(180,210,255,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function detectSoftwareGl() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createBrushedMetalTexture(size = 256) {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const v = 112 + Math.floor((Math.sin(y * 1.7) * 0.5 + 0.5) * 28 + (Math.sin(y * 13.3) * 0.5 + 0.5) * 14);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createFoundryGrainTexture(size = 256) {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3600; i++) {
    const x = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * size;
    const y = ((Math.sin(i * 78.233) * 24634.6345) % 1 + 1) % 1 * size;
    const v = 90 + (i % 70);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export function createBenchGridTexture(renderer, cellsX = 16, cellsZ = 10) {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 640;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1024, 640);
  g.addColorStop(0, '#0d172d');
  g.addColorStop(0.5, '#091124');
  g.addColorStop(1, '#070c1b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 640);

  const dx = 1024 / cellsX;
  const dz = 640 / cellsZ;
  ctx.strokeStyle = 'rgba(130, 178, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= cellsX; i++) {
    const x = i * dx;
    ctx.moveTo(x, 0); ctx.lineTo(x, 640);
  }
  for (let j = 0; j <= cellsZ; j++) {
    const y = j * dz;
    ctx.moveTo(0, y); ctx.lineTo(1024, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  return tex;
}

export function createPolarArenaTexture(renderer, rings = 6, sectors = 12, palette = 'arena') {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 1024;
  const ctx = cv.getContext('2d');
  const cx = 512, cy = 512, maxR = 492;

  const isWorkshop = palette === 'workshop';
  const rad = ctx.createRadialGradient(cx, cy, 12, cx, cy, maxR);
  if (isWorkshop) {
    rad.addColorStop(0, '#1f242e');
    rad.addColorStop(0.65, '#161a22');
    rad.addColorStop(1, '#0e1117');
  } else {
    rad.addColorStop(0, '#0d1834');
    rad.addColorStop(0.65, '#081024');
    rad.addColorStop(1, '#040814');
  }
  ctx.fillStyle = rad;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.fill();

  const lineCol = isWorkshop ? 'rgba(232, 182, 118, 0.18)' : 'rgba(127, 224, 255, 0.16)';
  const majorCol = isWorkshop ? 'rgba(242, 198, 132, 0.34)' : 'rgba(255, 210, 122, 0.30)';

  for (let r = 1; r <= rings; r++) {
    const rr = (r / rings) * (maxR - 14);
    ctx.strokeStyle = r === rings ? majorCol : lineCol;
    ctx.lineWidth = r === rings ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.1;
  for (let s = 0; s < sectors; s++) {
    const a = (s / sectors) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28);
    ctx.lineTo(cx + Math.cos(a) * (maxR - 14), cy + Math.sin(a) * (maxR - 14));
    ctx.stroke();
  }

  // Degree vernier ticks around perimeter
  ctx.strokeStyle = majorCol;
  ctx.lineWidth = 1.6;
  for (let d = 0; d < 72; d++) {
    const a = (d / 72) * Math.PI * 2;
    const r0 = d % 6 === 0 ? maxR - 26 : maxR - 18;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (maxR - 8), cy + Math.sin(a) * (maxR - 8));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  return tex;
}

export function createGlowSpriteTexture(innerHex = '#ffffff', outerRgba = 'rgba(127,224,255,0)') {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.24, innerHex);
  g.addColorStop(0.62, outerRgba.replace(/0\)$/, '0.26)'));
  g.addColorStop(1, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowDisc(radiusX = 1.0, radiusZ = 1.0, opacity = 0.44) {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, `rgba(0,0,0,${opacity})`);
  g.addColorStop(0.6, `rgba(0,0,0,${(opacity * 0.45).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Procedural 8-panel pebble-leather basketball albedo + bump textures (zero external file dependency).
 */
export function createBasketballTextureSet(renderer) {
  const W = 1024, H = 512;
  const cvCol = document.createElement('canvas');
  cvCol.width = W; cvCol.height = H;
  const ctx = cvCol.getContext('2d');

  const cvBump = document.createElement('canvas');
  cvBump.width = W; cvBump.height = H;
  const bctx = cvBump.getContext('2d');

  // Rich vulcanized orange pebble leather base
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#c8531b');
  grad.addColorStop(0.5, '#d95f22');
  grad.addColorStop(1, '#c44f19');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  bctx.fillStyle = '#9a9a9a';
  bctx.fillRect(0, 0, W, H);

  // Deterministic pebble grain micro-relief
  for (let i = 0; i < 6400; i++) {
    const u = ((Math.sin(i * 12.9898 + 0.7) * 43758.5453) % 1 + 1) % 1;
    const v = ((Math.sin(i * 78.233 + 1.9) * 24634.6345) % 1 + 1) % 1;
    const x = u * W, y = v * H;
    ctx.fillStyle = (i % 2 === 0) ? 'rgba(255, 168, 102, 0.14)' : 'rgba(92, 28, 6, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, 1.7, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = (i % 2 === 0) ? '#dcdcdc' : '#747474';
    bctx.beginPath();
    bctx.arc(x, y, 1.8, 0, Math.PI * 2);
    bctx.fill();
  }

  // Draw classical 8-panel basketball black rubber seams in equirectangular (lambda, phi) coordinates:
  // 1) Equatorial seam (y = H/2)
  // 2) Prime/antipodal meridian seam (x = 0, W/2, W)
  // 3) Classic curved figure-8 basketball channel ribs
  function strokeSeams(targetCtx, color, width) {
    targetCtx.strokeStyle = color;
    targetCtx.lineWidth = width;
    targetCtx.lineCap = 'round';

    // Equator
    targetCtx.beginPath();
    targetCtx.moveTo(0, H * 0.5);
    targetCtx.lineTo(W, H * 0.5);
    targetCtx.stroke();

    // Vertical meridian great circle at lon = 90 deg & 270 deg (x = W*0.25, W*0.75)
    for (const xf of [0.25, 0.75]) {
      targetCtx.beginPath();
      targetCtx.moveTo(W * xf, 0);
      targetCtx.lineTo(W * xf, H);
      targetCtx.stroke();
    }

    // Two opposing curved lateral basketball lobes
    for (const sign of [-1, 1]) {
      targetCtx.beginPath();
      for (let k = 0; k <= 180; k++) {
        const t = (k / 180) * Math.PI * 2;
        const lon = (sign > 0 ? 0 : Math.PI) + 0.62 * Math.sin(t);
        const lat = 1.12 * Math.cos(t);
        let px = ((lon / (Math.PI * 2) + 1) % 1) * W;
        const py = (0.5 - lat / Math.PI) * H;
        if (k === 0 || Math.abs(px - targetCtx._prevX) > W * 0.4) {
          targetCtx.moveTo(px, py);
        } else {
          targetCtx.lineTo(px, py);
        }
        targetCtx._prevX = px;
      }
      targetCtx.stroke();
    }
  }

  strokeSeams(ctx, '#1b1716', 7.5);
  strokeSeams(bctx, '#181818', 9.0);

  const map = new THREE.CanvasTexture(cvCol);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;

  const bumpMap = new THREE.CanvasTexture(cvBump);
  bumpMap.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;

  return { map, bumpMap };
}

/**
 * Resilient Earth daymap texture: immediate procedural continent/ocean CanvasTexture fallback,
 * seamlessly upgraded with local 2k_earth_daymap.webp when loaded (zero black-globe flash, zero 404 failure).
 */
export function createEarthTexture(renderer, url = '../../assets/textures/2k_earth_daymap.webp', onReady = null) {
  const W = 1024, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Deep ocean gradient
  const ocean = ctx.createLinearGradient(0, 0, 0, H);
  ocean.addColorStop(0, '#dceeff');
  ocean.addColorStop(0.10, '#133d72');
  ocean.addColorStop(0.50, '#0c2f5e');
  ocean.addColorStop(0.90, '#133d72');
  ocean.addColorStop(1, '#e6f2ff');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, W, H);

  // Stylized recognizable continents fallback + graticule
  const blobs = [
    [0.22, 0.30, 0.10, 0.11, '#3d7a52'], // N America
    [0.29, 0.62, 0.06, 0.14, '#448254'], // S America
    [0.53, 0.30, 0.08, 0.09, '#558758'], // Europe
    [0.55, 0.54, 0.08, 0.14, '#8b7e4c'], // Africa
    [0.71, 0.32, 0.15, 0.12, '#4e8055'], // Asia
    [0.83, 0.68, 0.06, 0.06, '#9c7848']  // Australia
  ];
  for (const [ux, uy, rx, ry, col] of blobs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(ux * W, uy * H, rx * W, ry * H, 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  // Polar ice caps
  ctx.fillStyle = 'rgba(236, 246, 255, 0.88)';
  ctx.fillRect(0, 0, W, H * 0.065);
  ctx.fillRect(0, H * 0.925, W, H * 0.075);

  // Subtle meridian/parallel graticule
  ctx.strokeStyle = 'rgba(180, 225, 255, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 12; i++) {
    const x = (i / 12) * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let j = 1; j < 6; j++) {
    const y = (j / 6) * H;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  const fallbackTex = new THREE.CanvasTexture(cv);
  fallbackTex.colorSpace = THREE.SRGBColorSpace;
  fallbackTex.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;

  if (url && typeof Image !== 'undefined') {
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
        if (typeof onReady === 'function') onReady(loaded);
      },
      undefined,
      () => { /* keep procedural fallback silently */ }
    );
  }
  return fallbackTex;
}

export function createLabMaterials(renderer, isSoftwareGl) {
  const brushedBump = createBrushedMetalTexture(256);
  const foundryBump = createFoundryGrainTexture(256);
  const benchGrid = createBenchGridTexture(renderer);

  return {
    brushedBump,
    foundryBump,
    benchGrid,
    brass: isSoftwareGl ? new THREE.MeshStandardMaterial({
      color: 0xd8a654,
      metalness: 0.92,
      roughness: 0.28,
      bumpMap: brushedBump,
      bumpScale: 0.008
    }) : new THREE.MeshPhysicalMaterial({
      color: 0xd8a654,
      metalness: 1.0,
      roughness: 0.30,
      roughnessMap: brushedBump,
      anisotropy: 0.70,
      anisotropyRotation: Math.PI / 2,
      clearcoat: 0.28,
      clearcoatRoughness: 0.42,
      bumpMap: brushedBump,
      bumpScale: 0.006
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xcf734a,
      metalness: 0.92,
      roughness: 0.26,
      bumpMap: brushedBump,
      bumpScale: 0.007
    }),
    agedBronze: new THREE.MeshStandardMaterial({
      color: 0x765e38,
      metalness: 0.84,
      roughness: 0.48,
      bumpMap: foundryBump,
      bumpScale: 0.011
    }),
    castIron: new THREE.MeshStandardMaterial({
      color: 0x262a33,
      metalness: 0.58,
      roughness: 0.62,
      bumpMap: foundryBump,
      bumpScale: 0.014
    }),
    warmStone: new THREE.MeshStandardMaterial({
      color: 0x363a45,
      metalness: 0.08,
      roughness: 0.84,
      bumpMap: foundryBump,
      bumpScale: 0.016
    }),
    matteBlackAlum: new THREE.MeshStandardMaterial({
      color: 0x111620,
      metalness: 0.45,
      roughness: 0.78,
      bumpMap: brushedBump,
      bumpScale: 0.005
    }),
    darkTitanium: new THREE.MeshStandardMaterial({
      color: 0x222e48,
      metalness: 0.72,
      roughness: 0.36,
      bumpMap: brushedBump,
      bumpScale: 0.006
    }),
    satinSteel: new THREE.MeshStandardMaterial({
      color: 0xb7c8e4,
      metalness: 0.88,
      roughness: 0.22,
      bumpMap: brushedBump,
      bumpScale: 0.006
    }),
    porcelainManifold: new THREE.MeshPhysicalMaterial({
      color: 0xc8dcff,
      metalness: 0.06,
      roughness: 0.32,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    }),
    benchTop: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: benchGrid,
      metalness: 0.22,
      roughness: 0.62
    }),
    opticalGlass: new THREE.MeshPhysicalMaterial({
      color: 0x8ad8ff,
      metalness: 0.05,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.92,
      ior: 1.52,
      thickness: 1.4,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false
    }),
    glowGold: new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xffb84a,
      emissiveIntensity: 0.85,
      metalness: 0.45,
      roughness: 0.22
    }),
    glowCyan: new THREE.MeshStandardMaterial({
      color: 0x7fe0ff,
      emissive: 0x3ec6ff,
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.22
    }),
    glowCoral: new THREE.MeshStandardMaterial({
      color: 0xff857a,
      emissive: 0xff5a52,
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.24
    }),
    glowEmerald: new THREE.MeshStandardMaterial({
      color: 0x6ef0c8,
      emissive: 0x2ed8a6,
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.22
    }),
    glowViolet: new THREE.MeshStandardMaterial({
      color: 0xb9a7ff,
      emissive: 0x8c70ff,
      emissiveIntensity: 0.80,
      metalness: 0.35,
      roughness: 0.24
    })
  };
}

/**
 * Legacy optical breadboard retained strictly for backward compatibility during staged migration.
 */
export function createOpticalBench(mats, width = 12, depth = 7.2, topSurfaceY = 0) {
  const group = new THREE.Group();
  const slabH = 0.26;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, slabH, depth), mats.benchTop);
  slab.position.y = topSurfaceY - slabH * 0.5;
  slab.receiveShadow = true;
  group.add(slab);
  return group;
}

/**
 * Five Subject-Native Spatial Stage Builders (replaces uniform rectangular optical bench!)
 * Themes:
 * - 'darkroom' : Matte-black narrow optical laser rail & dark absorber channel (M14, M19)
 * - 'manifold' : Zero-slab floating differential geometry reference rings & axes (M15, M17, M18)
 * - 'workshop' : Classical foundry cast-iron I-beam girder, rotary vernier turntable, or masonry piers (M13, M16, M20, M21, M23, M25, M27)
 * - 'arena'    : Open 360° polar dynamics compass ring, polar rolling floor, or circular shaker pad (M22, M24, M26, M28, M29, M30)
 * - 'lattice'  : Zero-table suspended microscopic optical-lattice standing-wave trap rings (M31, M32)
 */
export function createSpaceStage(engine, theme = 'arena', opts = {}) {
  const { renderer, materials: mats } = engine;
  const group = new THREE.Group();
  const cx = opts.centerX ?? 0;
  const cz = opts.centerZ ?? 0;
  const topY = opts.topY ?? 0;

  if (theme === 'darkroom') {
    const span = opts.span ?? 10.6;
    const width = opts.depth ?? 1.7;
    // Narrow matte-black anodized optical V-channel rail (no wide blue table!)
    const railBase = new THREE.Mesh(new THREE.BoxGeometry(span, 0.18, width), mats.matteBlackAlum);
    railBase.position.set(cx, topY - 0.09, cz);
    railBase.receiveShadow = true;
    const grooveL = new THREE.Mesh(new THREE.BoxGeometry(span + 0.06, 0.05, 0.07), mats.darkTitanium);
    grooveL.position.set(cx, topY - 0.015, cz + width * 0.5 - 0.06);
    const grooveR = grooveL.clone();
    grooveR.position.z = cz - width * 0.5 + 0.06;
    const scaleLine = new THREE.Mesh(
      new THREE.BoxGeometry(span - 0.4, 0.008, 0.025),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
    );
    scaleLine.position.set(cx, topY + 0.004, cz + width * 0.5 - 0.14);
    group.add(railBase, grooveL, grooveR, scaleLine);

    const podGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.48, 18);
    for (const px of [cx - span * 0.42, cx, cx + span * 0.42]) {
      const pod = new THREE.Mesh(podGeo, mats.matteBlackAlum);
      pod.position.set(px, topY - 0.42, cz);
      group.add(pod);
    }
    return group;
  }

  if (theme === 'manifold') {
    // Zero-slab floating differential manifold coordinate halo
    const radius = opts.radius ?? 4.2;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x7fb4ff, transparent: true, opacity: 0.20 });
    const eqRing = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.012, 8, 96), ringMat);
    eqRing.rotation.x = Math.PI * 0.5;
    eqRing.position.set(cx, topY, cz);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.18, 0.008, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.14 })
    );
    outerRing.rotation.x = Math.PI * 0.5;
    outerRing.position.set(cx, topY - 0.04, cz);

    const axisPts = [
      new THREE.Vector3(cx - radius * 1.15, topY, cz),
      new THREE.Vector3(cx + radius * 1.15, topY, cz),
      new THREE.Vector3(cx, topY, cz - radius * 1.15),
      new THREE.Vector3(cx, topY, cz + radius * 1.15)
    ];
    const axisGeo = new THREE.BufferGeometry().setFromPoints(axisPts);
    const axisLines = new THREE.LineSegments(
      axisGeo,
      new THREE.LineBasicMaterial({ color: 0x7fb4ff, transparent: true, opacity: 0.22 })
    );
    group.add(eqRing, outerRing, axisLines);
    return group;
  }

  if (theme === 'workshop') {
    const variant = opts.variant ?? 'beam';
    if (variant === 'beam') {
      // Narrow machined cast-iron I-beam girder on twin foundry trestle legs (M25, M27)
      const span = opts.span ?? 8.2;
      const depth = opts.depth ?? 1.52;
      const topFlange = new THREE.Mesh(new THREE.BoxGeometry(span, 0.11, depth), mats.castIron);
      topFlange.position.set(cx, topY - 0.055, cz);
      topFlange.receiveShadow = true;
      const web = new THREE.Mesh(new THREE.BoxGeometry(span - 0.24, 0.34, 0.26), mats.castIron);
      web.position.set(cx, topY - 0.28, cz);
      const botFlange = new THREE.Mesh(new THREE.BoxGeometry(span - 0.12, 0.09, depth * 0.82), mats.castIron);
      botFlange.position.set(cx, topY - 0.49, cz);
      const copperTrimF = new THREE.Mesh(new THREE.BoxGeometry(span + 0.04, 0.036, 0.036), mats.copper);
      copperTrimF.position.set(cx, topY - 0.02, cz + depth * 0.5 + 0.01);
      const copperTrimB = copperTrimF.clone();
      copperTrimB.position.z = cz - depth * 0.5 - 0.01;
      group.add(topFlange, web, botFlange, copperTrimF, copperTrimB);

      const legX = span * 0.40;
      for (const lx of [cx - legX, cx + legX]) {
        const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, depth * 0.92), mats.agedBronze);
        pedestal.position.set(lx, topY - 0.80, cz);
        group.add(pedestal);
      }
      return group;
    }

    if (variant === 'turntable') {
      // Circular rotary motor graduated platen (M23)
      const radius = opts.radius ?? 3.5;
      const tex = createPolarArenaTexture(renderer, 5, 12, 'workshop');
      const discMat = new THREE.MeshStandardMaterial({
        map: tex,
        metalness: 0.42,
        roughness: 0.52
      });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.08, 0.16, 64), discMat);
      disc.position.set(cx, topY - 0.08, cz);
      disc.receiveShadow = true;
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.03, 0.04, 14, 72), mats.copper);
      bezel.rotation.x = Math.PI * 0.5;
      bezel.position.set(cx, topY - 0.02, cz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, 0.52, 32), mats.castIron);
      hub.position.set(cx, topY - 0.42, cz);
      group.add(disc, bezel, hub);
      return group;
    }

    if (variant === 'corner') {
      // Architectural masonry floor strip + vertical wall corner (M20 Ladder statics)
      const floorW = opts.span ?? 6.8;
      const floorD = opts.depth ?? 2.8;
      const floor = new THREE.Mesh(new THREE.BoxGeometry(floorW, 0.18, floorD), mats.warmStone);
      floor.position.set(cx + floorW * 0.36, topY - 0.09, cz);
      floor.receiveShadow = true;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(floorW, 0.04, 0.06), mats.agedBronze);
      curb.position.set(cx + floorW * 0.36, topY - 0.01, cz + floorD * 0.5 + 0.01);
      group.add(floor, curb);
      return group;
    }

    if (variant === 'pit') {
      // Foundry floor collar framing an open vertical drop-pit beneath Atwood pulley tower (M21)
      const radius = opts.radius ?? 1.95;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.11, 16, 56), mats.castIron);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, topY - 0.04, cz);
      const innerTrim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.11, 0.03, 12, 56), mats.copper);
      innerTrim.rotation.x = Math.PI * 0.5;
      innerTrim.position.set(cx, topY + 0.01, cz);
      group.add(ring, innerTrim);
      return group;
    }

    // 'arch-piers': Twin masonry & bronze piers spanning an open gravitational valley (M13, M16)
    const span = opts.span ?? 7.4;
    const pierH = opts.pierH ?? 0.52;
    for (const sx of [-1, 1]) {
      const px = cx + sx * span * 0.5;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.95, pierH, 1.55), mats.warmStone);
      plinth.position.set(px, topY - pierH * 0.5, cz);
      plinth.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.07, 1.64), mats.agedBronze);
      cap.position.set(px, topY - 0.02, cz);
      group.add(plinth, cap);
    }
    const tieBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, span, 14), mats.castIron);
    tieBar.rotation.z = Math.PI * 0.5;
    tieBar.position.set(cx, topY - pierH + 0.12, cz - 0.52);
    group.add(tieBar);
    return group;
  }

  if (theme === 'lattice') {
    // Zero-table microscopic quantum optical-trap halo rings framing suspended atoms (M31, M32)
    const span = opts.span ?? 9.2;
    const ringR = opts.radius ?? 1.45;
    const count = opts.ringCount ?? 5;
    const haloMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.18 });
    const axisLine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.010, span + 1.2, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 })
    );
    axisLine.rotation.z = Math.PI * 0.5;
    axisLine.position.set(cx, topY, cz);
    group.add(axisLine);

    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : (i / (count - 1) - 0.5);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.010, 8, 56), haloMat);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(cx + u * span, topY, cz);
      group.add(ring);
    }
    return group;
  }

  if (theme === 'observatory') {
    // Deep-Space Celestial Observatory: zero floor slab; ecliptic great circle, degree vernier ticks & vernal equinox axis
    const radius = opts.radius ?? 4.1;
    const eclipticRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.015, 10, 108),
      new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.28 })
    );
    eclipticRing.rotation.x = Math.PI * 0.5;
    eclipticRing.position.set(cx, topY, cz);
    group.add(eclipticRing);

    const outerHalo = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.14, 0.008, 8, 108),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.16 })
    );
    outerHalo.rotation.x = Math.PI * 0.5;
    outerHalo.position.set(cx, topY, cz);
    group.add(outerHalo);

    // 36 celestial longitude vernier ticks (instanced for single draw call)
    const tickGeo = new THREE.BoxGeometry(0.11, 0.012, 0.018);
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x9ed8ff, transparent: true, opacity: 0.42 });
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, 36);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const lenScale = (i % 3 === 0) ? 1.85 : 1.0;
      dummy.position.set(cx + Math.cos(ang) * radius, topY, cz + Math.sin(ang) * radius);
      dummy.rotation.set(0, -ang, 0);
      dummy.scale.set(lenScale, 1, 1);
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    ticks.computeBoundingSphere();
    group.add(ticks);

    // Subtle cardinal celestial meridian crosshairs
    const crossPts = [
      new THREE.Vector3(cx - radius * 1.18, topY, cz),
      new THREE.Vector3(cx + radius * 1.18, topY, cz),
      new THREE.Vector3(cx, topY, cz - radius * 1.18),
      new THREE.Vector3(cx, topY, cz + radius * 1.18)
    ];
    group.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(crossPts),
      new THREE.LineBasicMaterial({ color: 0x7fb4ff, transparent: true, opacity: 0.18 })
    ));
    return group;
  }

  if (theme === 'attitude') {
    // Lie-Group Attitude SO(3) & Poinsot Manifold Space: zero floor slab; three orthogonal geodesic great circles
    const radius = opts.radius ?? 3.75;
    const rHoriz = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.013, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.24 })
    );
    rHoriz.rotation.x = Math.PI * 0.5;
    rHoriz.position.set(cx, topY, cz);

    const rFront = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.011, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0xb9a7ff, transparent: true, opacity: 0.17 })
    );
    rFront.position.set(cx, topY, cz);

    const rSide = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.011, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.16 })
    );
    rSide.rotation.y = Math.PI * 0.5;
    rSide.position.set(cx, topY, cz);

    const axesPts = [
      new THREE.Vector3(cx - radius * 1.12, topY, cz), new THREE.Vector3(cx + radius * 1.12, topY, cz),
      new THREE.Vector3(cx, topY - radius * 1.05, cz), new THREE.Vector3(cx, topY + radius * 1.05, cz),
      new THREE.Vector3(cx, topY, cz - radius * 1.12), new THREE.Vector3(cx, topY, cz + radius * 1.12)
    ];
    const axes = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(axesPts),
      new THREE.LineBasicMaterial({ color: 0xa5b4fc, transparent: true, opacity: 0.20 })
    );
    group.add(rHoriz, rFront, rSide, axes);
    return group;
  }

  if (theme === 'gyrofoundry') {
    const variant = opts.variant ?? 'pivot-pedestal';
    if (variant === 'pivot-pedestal') {
      // Turned cast-iron & brass conical pivot tower with azimuth vernier collar (M37 Heavy Top)
      const baseR = opts.radius ?? 2.35;
      const pedestalH = opts.pedestalH ?? 0.95;
      const baseY = topY - pedestalH;

      const tex = createPolarArenaTexture(renderer, 4, 12, 'workshop');
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(baseR, baseR + 0.08, 0.10, 64),
        new THREE.MeshStandardMaterial({ map: tex, metalness: 0.45, roughness: 0.52 })
      );
      dial.position.set(cx, baseY - 0.05, cz);
      dial.receiveShadow = true;

      const bezel = new THREE.Mesh(new THREE.TorusGeometry(baseR + 0.02, 0.028, 12, 64), mats.copper);
      bezel.rotation.x = Math.PI * 0.5;
      bezel.position.set(cx, baseY, cz);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.54, pedestalH * 0.66, 28), mats.castIron);
      plinth.position.set(cx, baseY + pedestalH * 0.33, cz);
      plinth.castShadow = true;

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.34, 0.11, 28), mats.agedBronze);
      collar.position.set(cx, baseY + pedestalH * 0.68, cz);

      const coneTip = new THREE.Mesh(new THREE.ConeGeometry(0.18, pedestalH * 0.30, 24), mats.satinSteel);
      coneTip.position.set(cx, topY - pedestalH * 0.15, cz);

      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), mats.brass);
      jewel.position.set(cx, topY, cz);

      group.add(dial, bezel, plinth, collar, coneTip, jewel);
      return group;
    }

    if (variant === 'sphere-cradle') {
      // Metrology 3-jaw lathe chuck ring cradle below sphere (M33 Spherical Cap)
      const ringR = opts.radius ?? 2.05;
      const floorY = opts.floorY ?? -2.25;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.075, 16, 64), mats.castIron);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, floorY, cz);
      const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.08, 0.022, 12, 64), mats.brass);
      brassTrim.rotation.x = Math.PI * 0.5;
      brassTrim.position.set(cx, floorY + 0.04, cz);
      group.add(ring, brassTrim);

      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + Math.PI / 6;
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.44), mats.agedBronze);
        foot.position.set(cx + Math.cos(ang) * ringR, floorY - 0.18, cz + Math.sin(ang) * ringR);
        foot.rotation.y = -ang;
        group.add(foot);
      }
      return group;
    }

    if (variant === 'knife-stand') {
      // Single-sided rear cast-iron metrology standard with forward-cantilevered agate knife-edge bracket (M39)
      const pivotY = opts.pivotY ?? 2.05;
      const floorY = opts.floorY ?? -2.05;
      const rearZ = cz - (opts.rearOffset ?? 0.56);
      const standH = pivotY - floorY;

      // Heavy counterweighted cast-iron base plinth resting on floorY (extends backward to balance cantilever)
      const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 0.96), mats.castIron);
      basePlate.position.set(cx, floorY - 0.06, rearZ - 0.04);
      basePlate.receiveShadow = true;
      const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 0.82), mats.agedBronze);
      baseTrim.position.set(cx, floorY + 0.01, rearZ - 0.04);
      group.add(basePlate, baseTrim);

      // Rear-only splayed A-frame twin uprights at z = rearZ (ZERO front legs blocking +Z view!)
      const splayX = 0.44;
      const legLen = Math.hypot(standH + 0.12, splayX);
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, legLen, 0.13), mats.castIron);
        leg.position.set(cx + sx * (splayX * 0.5), (pivotY + 0.10 + floorY) * 0.5, rearZ);
        leg.rotation.z = sx * Math.atan2(splayX, standH + 0.12);
        leg.castShadow = true;
        group.add(leg);
      }

      // Mid-height horizontal tie crossbar on the rear frame
      const midTie = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.10), mats.agedBronze);
      midTie.position.set(cx, (pivotY + floorY) * 0.52, rearZ);
      const topCrown = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.22), mats.castIron);
      topCrown.position.set(cx, pivotY + 0.06, rearZ);
      group.add(midTie, topCrown);

      // Forward-cantilevered overhang arm & diagonal compression strut projecting from rearZ to pivot z = cz
      const armSpan = Math.abs(cz - rearZ) + 0.06;
      const cantArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, armSpan), mats.castIron);
      cantArm.position.set(cx, pivotY + 0.11, rearZ + armSpan * 0.44);
      cantArm.castShadow = true;

      const braceLen = Math.hypot(armSpan * 0.78, 0.52);
      const cantBrace = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, braceLen), mats.agedBronze);
      cantBrace.position.set(cx, pivotY - 0.16, rearZ + armSpan * 0.34);
      cantBrace.rotation.x = -Math.atan2(0.52, armSpan * 0.78);

      // Precision brass & agate V-notch saddle suspended directly behind the pendulum bar (z = cz - 0.18)
      const saddleYoke = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.11, 0.30), mats.brass);
      saddleYoke.position.set(cx, pivotY - 0.045, cz - 0.18);
      const agatePadL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.26), mats.satinSteel);
      agatePadL.position.set(cx - 0.10, pivotY - 0.01, cz - 0.18);
      const agatePadR = agatePadL.clone();
      agatePadR.position.x = cx + 0.10;

      group.add(cantArm, cantBrace, saddleYoke, agatePadL, agatePadR);
      return group;
    }

    // 'incline-base': Heavy cast-iron foundry base skid for adjustable inclined plane (M38 Rolling Cylinder)
    const span = opts.span ?? 6.6;
    const width = opts.depth ?? 2.35;
    for (const dz of [-width * 0.44, width * 0.44]) {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, 0.18), mats.castIron);
      runner.position.set(cx, topY - 0.07, cz + dz);
      runner.receiveShadow = true;
      group.add(runner);
    }
    for (const dx of [-span * 0.44, 0, span * 0.44]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, width), mats.agedBronze);
      cross.position.set(cx + dx, topY - 0.08, cz);
      group.add(cross);
    }
    return group;
  }

  if (theme === 'contact') {
    const variant = opts.variant ?? 'friction-platen';
    if (variant === 'frictionless-ice') {
      // Ultra-low-friction sapphire air-table disc with fixed system-CM beacon at origin (M34 Beetle Free Ring)
      const radius = opts.radius ?? 3.85;
      const tex = createPolarArenaTexture(renderer, 6, 12, 'arena');
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 0.06, 0.12, 72),
        new THREE.MeshStandardMaterial({
          map: tex,
          metalness: 0.35,
          roughness: 0.22
        })
      );
      disc.position.set(cx, topY - 0.06, cz);
      disc.receiveShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.02, 0.026, 12, 72), mats.satinSteel);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.set(cx, topY - 0.01, cz);
      group.add(disc, rim);
      return group;
    }

    if (variant === 'hoop-court') {
      // Open court air-space reference halo below elevated basketball rim (M44 Basketball on Rim)
      const radius = opts.radius ?? 3.1;
      const floorY = opts.floorY ?? -1.65;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.020, 10, 72),
        new THREE.MeshBasicMaterial({ color: 0xffbe64, transparent: true, opacity: 0.26 })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, floorY, cz);
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.45, 0.012, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.20 })
      );
      inner.rotation.x = Math.PI * 0.5;
      inner.position.set(cx, floorY, cz);
      group.add(ring, inner);
      return group;
    }

    // Default 'friction-platen': High-grip micro-textured dark slate circular contact platen (M41 Spinning Egg)
    const radius = opts.radius ?? 3.45;
    const tex = createPolarArenaTexture(renderer, 5, 12, 'arena');
    const platenMat = new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: mats.foundryBump,
      bumpScale: 0.012,
      metalness: 0.22,
      roughness: 0.68
    });
    const platen = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.10, 0.16, 72), platenMat);
    platen.position.set(cx, topY - 0.08, cz);
    platen.receiveShadow = true;
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.03, 0.032, 14, 72), mats.brass);
    bezel.rotation.x = Math.PI * 0.5;
    bezel.position.set(cx, topY - 0.015, cz);
    group.add(platen, bezel);
    return group;
  }

  if (theme === 'emrig') {
    const variant = opts.variant ?? 'rotary-drive';
    if (variant === 'helmholtz-chamber') {
      // Open Helmholtz electromagnetic coil & pole-piece chamber (M46 Cyclotron Field)
      const radius = opts.radius ?? 3.95;
      const tex = createPolarArenaTexture(renderer, 6, 12, 'arena');
      const poleDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 0.14, radius - 0.08, 0.10, 72),
        new THREE.MeshStandardMaterial({
          map: tex,
          metalness: 0.36,
          roughness: 0.44
        })
      );
      poleDisc.position.set(cx, topY - 0.06, cz);
      poleDisc.receiveShadow = true;

      // Copper Helmholtz lower winding torus + satin-steel magnetic pole collar
      const lowerCoil = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.13, 18, 84),
        mats.copper
      );
      lowerCoil.rotation.x = Math.PI * 0.5;
      lowerCoil.position.set(cx, topY - 0.03, cz);

      const steelCollar = new THREE.Mesh(
        new THREE.TorusGeometry(radius - 0.14, 0.036, 14, 84),
        mats.satinSteel
      );
      steelCollar.rotation.x = Math.PI * 0.5;
      steelCollar.position.set(cx, topY + 0.015, cz);

      // Upper open Helmholtz flux-return halo ring (leaves center 100% open!)
      const upperH = opts.upperH ?? 2.35;
      const upperCoil = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.94, 0.068, 14, 84),
        mats.copper
      );
      upperCoil.rotation.x = Math.PI * 0.5;
      upperCoil.position.set(cx, topY + upperH, cz);

      const upperTrim = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.94 - 0.075, 0.020, 10, 84),
        mats.satinSteel
      );
      upperTrim.rotation.x = Math.PI * 0.5;
      upperTrim.position.set(cx, topY + upperH, cz);

      group.add(poleDisc, lowerCoil, steelCollar, upperCoil, upperTrim);

      // Two rear-flank titanium coil yoke stanchions (angled at 135° & 225° so front camera is 100% clear)
      for (const deg of [142, 218]) {
        const rad = (deg * Math.PI) / 180;
        const px = cx + Math.cos(rad) * (radius * 0.97);
        const pz = cz + Math.sin(rad) * (radius * 0.97);
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.068, upperH + 0.06, 16),
          mats.darkTitanium
        );
        post.position.set(px, topY + upperH * 0.5, pz);
        const lugBot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 16), mats.brass);
        lugBot.position.set(px, topY + 0.07, pz);
        const lugTop = lugBot.clone();
        lugTop.position.y = topY + upperH - 0.07;
        group.add(post, lugBot, lugTop);
      }
      return group;
    }

    // Default 'rotary-drive': Precision slip-ring motor pedestal & Vernier azimuth dial (M45 Rotating Hoop)
    const radius = opts.radius ?? 2.25;
    const baseY = topY;
    const tex = createPolarArenaTexture(renderer, 4, 12, 'workshop');
    const vernierPlaten = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius + 0.08, 0.12, 64),
      new THREE.MeshStandardMaterial({ map: tex, metalness: 0.44, roughness: 0.48 })
    );
    vernierPlaten.position.set(cx, baseY - 0.06, cz);
    vernierPlaten.receiveShadow = true;

    const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.02, 0.032, 14, 72), mats.brass);
    outerBezel.rotation.x = Math.PI * 0.5;
    outerBezel.position.set(cx, baseY - 0.01, cz);

    const motorHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.34, 32), mats.castIron);
    motorHousing.position.set(cx, baseY + 0.14, cz);

    const slipRing1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 28), mats.copper);
    slipRing1.position.set(cx, baseY + 0.34, cz);
    const slipRing2 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 28), mats.brass);
    slipRing2.position.set(cx, baseY + 0.43, cz);

    const bearingCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 24), mats.satinSteel);
    bearingCollar.position.set(cx, baseY + 0.52, cz);

    // 3 radially splayed cast-iron leveling feet
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI * 2 + Math.PI / 6;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.48), mats.agedBronze);
      foot.position.set(cx + Math.cos(ang) * (radius - 0.08), baseY - 0.14, cz + Math.sin(ang) * (radius - 0.08));
      foot.rotation.y = -ang;
      group.add(foot);
    }

    group.add(vernierPlaten, outerBezel, motorHousing, slipRing1, slipRing2, bearingCollar);
    return group;
  }

  if (theme === 'phaseland') {
    // Hamiltonian Energy Topography & Phase-Flow Theater (M47, M48, M50):
    // Zero opaque floor slab — suspended optical phase-datum grid & concentric symplectic norm rings
    const spanQ = opts.spanQ ?? 6.8;
    const spanP = opts.spanP ?? 5.2;
    const gridPts = [];
    const nQ = 8, nP = 6;
    for (let i = 0; i <= nQ; i++) {
      const x = cx + (i / nQ - 0.5) * spanQ;
      gridPts.push(new THREE.Vector3(x, topY, cz - spanP * 0.5), new THREE.Vector3(x, topY, cz + spanP * 0.5));
    }
    for (let j = 0; j <= nP; j++) {
      const z = cz + (j / nP - 0.5) * spanP;
      gridPts.push(new THREE.Vector3(cx - spanQ * 0.5, topY, z), new THREE.Vector3(cx + spanQ * 0.5, topY, z));
    }
    const gridLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(gridPts),
      new THREE.LineBasicMaterial({ color: 0x7fb4ff, transparent: true, opacity: 0.16 })
    );
    group.add(gridLines);

    // Principal q & p datum rails
    const qAxis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, spanQ + 0.5, 10),
      new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.36 })
    );
    qAxis.rotation.z = Math.PI * 0.5;
    qAxis.position.set(cx, topY + 0.004, cz);

    const pAxis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, spanP + 0.5, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.34 })
    );
    pAxis.rotation.x = Math.PI * 0.5;
    pAxis.position.set(cx, topY + 0.004, cz);

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(spanQ, spanP) * 0.56, 0.012, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.20 })
    );
    haloRing.rotation.x = Math.PI * 0.5;
    haloRing.position.set(cx, topY - 0.02, cz);

    group.add(qAxis, pAxis, haloRing);
    return group;
  }

  if (theme === 'sympwave') {
    // Dual Manifolds & Symplectic Wavefront Hall (M49, M51, M52):
    // Zero floor slab — suspended dual-manifold calibration rings & conjugate crosshairs
    const radius = opts.radius ?? 4.35;
    const outerGold = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.014, 10, 108),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.22 })
    );
    outerGold.rotation.x = Math.PI * 0.5;
    outerGold.position.set(cx, topY, cz);

    const innerCyan = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.72, 0.010, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.18 })
    );
    innerCyan.rotation.x = Math.PI * 0.5;
    innerCyan.position.set(cx, topY - 0.015, cz);

    const archViolet = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.96, 0.009, 8, 96, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xb9a7ff, transparent: true, opacity: 0.16 })
    );
    archViolet.position.set(cx, topY, cz - radius * 0.18);

    const crossPts = [
      new THREE.Vector3(cx - radius * 1.12, topY, cz), new THREE.Vector3(cx + radius * 1.12, topY, cz),
      new THREE.Vector3(cx, topY, cz - radius * 1.12), new THREE.Vector3(cx, topY, cz + radius * 1.12)
    ];
    const cross = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(crossPts),
      new THREE.LineBasicMaterial({ color: 0xa5b4fc, transparent: true, opacity: 0.20 })
    );
    group.add(outerGold, innerCyan, archViolet, cross);
    return group;
  }

  if (theme === 'minkowski') {
    // Minkowski Spacetime Light-Cone & Horizon Hall (M53, M56):
    // Zero opaque floor slab — open circular t=0 spatial hypersurface rings, x/y spatial rails & ct vernier axis
    const radius = opts.radius ?? 4.6;
    const tMin = opts.tMin ?? -4.4;
    const tMax = opts.tMax ?? 4.4;
    const ringCount = opts.rings ?? 4;

    for (let r = 1; r <= ringCount; r++) {
      const rr = (r / ringCount) * radius;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rr, r === ringCount ? 0.015 : 0.009, 10, 96),
        new THREE.MeshBasicMaterial({
          color: r === ringCount ? 0xffd27a : 0x7fb4ff,
          transparent: true,
          opacity: r === ringCount ? 0.28 : 0.14
        })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, topY, cz);
      group.add(ring);
    }

    // Radial spokes on t=0 spatial hypersurface
    const spokePts = [];
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2;
      spokePts.push(
        new THREE.Vector3(cx + Math.cos(ang) * 0.18, topY, cz + Math.sin(ang) * 0.18),
        new THREE.Vector3(cx + Math.cos(ang) * radius, topY, cz + Math.sin(ang) * radius)
      );
    }
    const spokes = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(spokePts),
      new THREE.LineBasicMaterial({ color: 0x7fb4ff, transparent: true, opacity: 0.15 })
    );

    // Principal x-axis (cyan), y-axis (indigo), and vertical ct-axis (warm gold)
    const xRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, radius * 2.12, 12),
      new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.42 })
    );
    xRail.rotation.z = Math.PI * 0.5;
    xRail.position.set(cx, topY, cz);

    const yRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, radius * 2.08, 10),
      new THREE.MeshBasicMaterial({ color: 0x93a6ce, transparent: true, opacity: 0.24 })
    );
    yRail.rotation.x = Math.PI * 0.5;
    yRail.position.set(cx, topY, cz);

    const ctSpan = tMax - tMin;
    const ctRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, ctSpan + 0.5, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.48 })
    );
    ctRail.position.set(cx, topY + (tMax + tMin) * 0.5, cz);

    const ctTip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 14), mats.glowGold);
    ctTip.position.set(cx, topY + tMax + 0.28, cz);

    const xTip = new THREE.Mesh(new THREE.ConeGeometry(0.050, 0.15, 14), mats.glowCyan);
    xTip.rotation.z = -Math.PI * 0.5;
    xTip.position.set(cx + radius * 1.06 + 0.07, topY, cz);

    // Origin spacetime event collar
    const originHub = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 12, 32), mats.brass);
    originHub.rotation.x = Math.PI * 0.5;
    originHub.position.set(cx, topY, cz);

    // Vernier integer ticks along ct axis
    for (let t = Math.ceil(tMin); t <= Math.floor(tMax); t++) {
      if (t === 0) continue;
      const tick = new THREE.Mesh(
        new THREE.TorusGeometry(0.075, 0.010, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.34 })
      );
      tick.rotation.x = Math.PI * 0.5;
      tick.position.set(cx, topY + t, cz);
      group.add(tick);
    }

    group.add(spokes, xRail, yRail, ctRail, ctTip, xTip, originHub);
    return group;
  }

  if (theme === 'celestial') {
    // Relativistic Radiation & Aberration Celestial Hall (M54):
    // 360° open deep-space celestial graticule rings around observer spacecraft at origin
    const radius = opts.radius ?? 6.8;
    const eqRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.016, 10, 128),
      new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.24 })
    );
    eqRing.rotation.x = Math.PI * 0.5;
    eqRing.position.set(cx, topY, cz);

    const merXY = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.013, 10, 128),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.18 })
    );
    merXY.position.set(cx, topY, cz);

    const merYZ = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.011, 10, 128),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.14 })
    );
    merYZ.rotation.y = Math.PI * 0.5;
    merYZ.position.set(cx, topY, cz);

    // Flight axis reference line (-X rear -> +X apex)
    const axisPts = [
      new THREE.Vector3(cx - radius * 1.06, topY, cz),
      new THREE.Vector3(cx + radius * 1.06, topY, cz)
    ];
    const flightAxis = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(axisPts),
      new THREE.LineBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.26 })
    );

    // Subtle 15-degree tick marks on equatorial celestial ring
    const tickPts = [];
    for (let d = 0; d < 24; d++) {
      const a = (d / 24) * Math.PI * 2;
      const r0 = d % 6 === 0 ? radius - 0.26 : radius - 0.14;
      tickPts.push(
        new THREE.Vector3(cx + Math.cos(a) * r0, topY, cz + Math.sin(a) * r0),
        new THREE.Vector3(cx + Math.cos(a) * (radius + 0.06), topY, cz + Math.sin(a) * (radius + 0.06))
      );
    }
    const ticks = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(tickPts),
      new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.25 })
    );

    // Apex (+X, alpha_obs = 0) & Antapex (-X, alpha_obs = 180) machined beacons
    const apexRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 12, 32), mats.brass);
    apexRing.rotation.y = Math.PI * 0.5;
    apexRing.position.set(cx + radius, topY, cz);

    const antapexRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 12, 32), mats.copper);
    antapexRing.rotation.y = Math.PI * 0.5;
    antapexRing.position.set(cx - radius, topY, cz);

    group.add(eqRing, merXY, merYZ, flightAxis, ticks, apexRing, antapexRing);
    return group;
  }

  if (theme === 'beamline') {
    // High-Energy Scattering & Particle Collider Beamline Chamber (M55, M57, M58)
    const variant = opts.variant ?? 'single-collider';

    function buildQuadrupoleYoke(xPos, yPos, zPos, boreR = 0.42) {
      const yoke = new THREE.Group();
      yoke.position.set(xPos, yPos, zPos);
      const outer = new THREE.Mesh(new THREE.TorusGeometry(boreR + 0.11, 0.065, 14, 36), mats.darkTitanium);
      outer.rotation.y = Math.PI * 0.5;
      const coil = new THREE.Mesh(new THREE.TorusGeometry(boreR + 0.03, 0.032, 12, 36), mats.copper);
      coil.rotation.y = Math.PI * 0.5;
      yoke.add(outer, coil);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.12), mats.satinSteel);
        pole.position.set(0, Math.sin(a) * (boreR - 0.02), Math.cos(a) * (boreR - 0.02));
        pole.rotation.x = -a;
        yoke.add(pole);
      }
      const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.34, 12), mats.castIron);
      stanchion.position.set(0, -boreR - 0.24, 0);
      yoke.add(stanchion);
      return yoke;
    }

    if (variant === 'scattering-table') {
      // M57 Compton Scattering Precision Goniometer Stage
      const radius = opts.radius ?? 3.6;
      const tex = createPolarArenaTexture(renderer, 5, 12, 'arena');
      const goniometerDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 0.08, 0.11, 72),
        new THREE.MeshStandardMaterial({ map: tex, metalness: 0.38, roughness: 0.46 })
      );
      goniometerDisc.position.set(cx, topY - 0.06, cz);
      goniometerDisc.receiveShadow = true;

      const trackRing = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.16, 0.032, 14, 96), mats.satinSteel);
      trackRing.rotation.x = Math.PI * 0.5;
      trackRing.position.set(cx, topY + 0.015, cz);

      const brassRim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.03, 0.026, 12, 96), mats.brass);
      brassRim.rotation.x = Math.PI * 0.5;
      brassRim.position.set(cx, topY - 0.01, cz);

      // Incident gamma-ray lead/copper collimator barrel on -X
      const collimator = new THREE.Group();
      collimator.position.set(cx - radius - 0.35, topY + 0.42, cz);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.82, 24), mats.darkTitanium);
      barrel.rotation.z = Math.PI * 0.5;
      const aperture = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.034, 12, 28), mats.copper);
      aperture.rotation.y = Math.PI * 0.5;
      aperture.position.x = 0.42;
      const mountPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.44, 16), mats.castIron);
      mountPost.position.y = -0.24;
      collimator.add(barrel, aperture, mountPost);

      // Central target pedestal
      const targetPed = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.28, 0.38, 24), mats.darkTitanium);
      targetPed.position.set(cx, topY + 0.18, cz);
      const targetCap = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.022, 10, 28), mats.brass);
      targetCap.rotation.x = Math.PI * 0.5;
      targetCap.position.set(cx, topY + 0.37, cz);

      group.add(goniometerDisc, trackRing, brassRim, collimator, targetPed, targetCap);
      return group;
    }

    if (variant === 'dual-beamline') {
      // M58 Fixed-Target vs Collider Twin Parallel Beamline Chambers
      const spanX = opts.spanX ?? 8.4;
      const zFixed = opts.zFixed ?? 1.65;
      const zColl = opts.zColl ?? -1.65;
      const beamY = topY + 0.52;

      for (const zOff of [zFixed, zColl]) {
        const rail1 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, spanX, 12), mats.satinSteel);
        rail1.rotation.z = Math.PI * 0.5;
        rail1.position.set(cx, beamY - 0.24, cz + zOff - 0.18);
        const rail2 = rail1.clone();
        rail2.position.z = cz + zOff + 0.18;

        const vacuumTube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.26, spanX - 0.4, 24, 1, true),
          new THREE.MeshPhysicalMaterial({
            color: 0x8ec5ff,
            metalness: 0.1,
            roughness: 0.15,
            transparent: true,
            opacity: 0.14,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        vacuumTube.rotation.z = Math.PI * 0.5;
        vacuumTube.position.set(cx, beamY, cz + zOff);

        const vertexRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.034, 12, 40), mats.brass);
        vertexRing.rotation.y = Math.PI * 0.5;
        vertexRing.position.set(cx, beamY, cz + zOff);

        group.add(rail1, rail2, vacuumTube, vertexRing);
        group.add(buildQuadrupoleYoke(cx - spanX * 0.36, beamY, cz + zOff, 0.34));
        if (zOff === zColl) {
          // Collider has symmetric right-hand counter-propagating quadrupole yoke
          group.add(buildQuadrupoleYoke(cx + spanX * 0.36, beamY, cz + zOff, 0.34));
        } else {
          // Fixed-target has stationary target station block at x = 0 and downstream spectrometer collar
          const targetHolder = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.30, 0.76), mats.agedBronze);
          targetHolder.position.set(cx, beamY - 0.34, cz + zOff);
          group.add(targetHolder);
          group.add(buildQuadrupoleYoke(cx + spanX * 0.36, beamY, cz + zOff, 0.34));
        }
      }

      // Cross-tie floor deck frame connecting the two beamlines
      for (const xTie of [-2.8, 0, 2.8]) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, Math.abs(zFixed - zColl) + 1.2), mats.castIron);
        tie.position.set(cx + xTie, topY - 0.02, cz);
        group.add(tie);
      }
      return group;
    }

    // Default 'single-collider' (M55 Relativistic Collisions & Invariant Mass)
    const spanX = opts.spanX ?? 8.8;
    const beamY = opts.beamY ?? (topY + 0.55);

    const railFront = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, spanX, 14), mats.satinSteel);
    railFront.rotation.z = Math.PI * 0.5;
    railFront.position.set(cx, beamY - 0.30, cz + 0.24);
    const railBack = railFront.clone();
    railBack.position.z = cz - 0.24;

    const glassPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, spanX - 0.3, 28, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0x93d5ff,
        metalness: 0.08,
        roughness: 0.14,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    glassPipe.rotation.z = Math.PI * 0.5;
    glassPipe.position.set(cx, beamY, cz);

    // Central collision vertex detector barrel
    const detectorRingL = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.036, 14, 48), mats.brass);
    detectorRingL.rotation.y = Math.PI * 0.5;
    detectorRingL.position.set(cx - 0.38, beamY, cz);
    const detectorRingR = detectorRingL.clone();
    detectorRingR.position.x = cx + 0.38;

    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const stave = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.76, 8), mats.satinSteel);
      stave.rotation.z = Math.PI * 0.5;
      stave.position.set(cx, beamY + Math.sin(a) * 0.56, cz + Math.cos(a) * 0.56);
      group.add(stave);
    }

    group.add(railFront, railBack, glassPipe, detectorRingL, detectorRingR);
    for (const xQ of [-3.2, -1.75, 1.75, 3.2]) {
      group.add(buildQuadrupoleYoke(cx + xQ, beamY, cz, 0.40));
    }
    return group;
  }

  if (theme === 'gravwell') {
    // Chapter 1 Central-Force Orbital Well & Scattering Dome (M1..M5):
    // Open 360° celestial ecliptic graticule rings + apsidal compass vernier (zero opaque floor slab)
    const radius = opts.radius ?? 5.4;
    const rings = opts.rings ?? 4;
    for (let r = 1; r <= rings; r++) {
      const rr = (r / rings) * radius;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rr, r === rings ? 0.018 : 0.009, 10, 108),
        new THREE.MeshBasicMaterial({
          color: r === rings ? 0xffd27a : 0x7fb4ff,
          transparent: true,
          opacity: r === rings ? 0.28 : 0.14
        })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, topY, cz);
      group.add(ring);
    }
    const spokePts = [];
    for (let s = 0; s < 12; s++) {
      const a = (s / 12) * Math.PI * 2;
      spokePts.push(
        new THREE.Vector3(cx + Math.cos(a) * 0.35, topY, cz + Math.sin(a) * 0.35),
        new THREE.Vector3(cx + Math.cos(a) * radius, topY, cz + Math.sin(a) * radius)
      );
    }
    const spokes = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(spokePts),
      new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.14 })
    );
    const periBezel = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.16, 0.010, 8, 96, Math.PI * 0.4), mats.brass);
    periBezel.rotation.x = Math.PI * 0.5;
    periBezel.rotation.z = -Math.PI * 0.2;
    periBezel.position.set(cx, topY, cz);
    group.add(spokes, periBezel);
    return group;
  }

  if (theme === 'propulsion') {
    // Chapter 1 Momentum, Accretion & Propulsion Bay (M6..M8)
    const variant = opts.variant ?? 'air-table';
    if (variant === 'cloud-column') {
      // Vertical atmospheric condensation chamber with altimeter vernier rings (M7 Raindrop Accretion)
      const radius = opts.radius ?? 2.65;
      const height = opts.height ?? 6.2;
      for (let k = 0; k <= 4; k++) {
        const yy = topY + (k / 4) * height;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(radius, k === 0 || k === 4 ? 0.022 : 0.011, 10, 72),
          k === 0 ? mats.satinSteel : new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.22 })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(cx, yy, cz);
        group.add(ring);
      }
      for (const deg of [135, 225]) {
        const a = (deg * Math.PI) / 180;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, height, 12), mats.darkTitanium);
        post.position.set(cx + Math.cos(a) * radius, topY + height * 0.5, cz + Math.sin(a) * radius);
        group.add(post);
      }
      return group;
    }

    if (variant === 'test-gantry') {
      // Vertical rocket propulsion test stand & flame deflector platen (M8 Rocket Mass-Flow)
      const radius = opts.radius ?? 2.8;
      const towerH = opts.towerH ?? 5.4;
      const tex = createPolarArenaTexture(renderer, 4, 12, 'workshop');
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 0.14, 0.16, 64),
        new THREE.MeshStandardMaterial({ map: tex, metalness: 0.42, roughness: 0.50 })
      );
      pad.position.set(cx, topY - 0.08, cz);
      pad.receiveShadow = true;
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.02, 0.030, 12, 64), mats.brass);
      bezel.rotation.x = Math.PI * 0.5;
      bezel.position.set(cx, topY - 0.01, cz);

      const deflector = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.36, 24), mats.castIron);
      deflector.position.set(cx, topY + 0.14, cz);

      // Single-sided rear launch umbilical tower at z = cz - 1.15 (front view 100% unobstructed)
      const tz = cz - 1.15;
      for (const sx of [-0.26, 0.26]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, towerH, 12), mats.darkTitanium);
        mast.position.set(cx + sx, topY + towerH * 0.5, tz);
        group.add(mast);
      }
      for (let k = 1; k <= 5; k++) {
        const yy = topY + (k / 5) * (towerH - 0.3);
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.05, 0.08), mats.agedBronze);
        rung.position.set(cx, yy, tz);
        group.add(rung);
      }
      group.add(pad, bezel, deflector);
      return group;
    }

    // Default 'air-table' (M6 2D Smooth Sphere Collision)
    const radius = opts.radius ?? 4.6;
    const tex = createPolarArenaTexture(renderer, 6, 12, 'arena');
    const platen = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius + 0.10, 0.14, 72),
      new THREE.MeshStandardMaterial({ map: tex, metalness: 0.38, roughness: 0.24 })
    );
    platen.position.set(cx, topY - 0.07, cz);
    platen.receiveShadow = true;
    const brassRim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.03, 0.036, 14, 72), mats.brass);
    brassRim.rotation.x = Math.PI * 0.5;
    brassRim.position.set(cx, topY + 0.01, cz);
    group.add(platen, brassRim);
    return group;
  }

  if (theme === 'rotframe') {
    // Chapter 1 Constrained Kinematics & Rotating-Frame Observatory (M9..M12)
    const variant = opts.variant ?? 'bench-cradle';
    if (variant === 'pantheon-dome') {
      // Foucault Pendulum Observatory (M11): brass azimuth vernier compass floor + open rear suspension arch
      const radius = opts.radius ?? 3.1;
      const archH = opts.archH ?? 4.2;
      const tex = createPolarArenaTexture(renderer, 5, 24, 'workshop');
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 0.12, 0.14, 72),
        new THREE.MeshStandardMaterial({ map: tex, metalness: 0.46, roughness: 0.42 })
      );
      dial.position.set(cx, topY - 0.07, cz);
      dial.receiveShadow = true;
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.03, 0.038, 14, 72), mats.brass);
      bezel.rotation.x = Math.PI * 0.5;
      bezel.position.set(cx, topY + 0.01, cz);

      // Rear twin-rib dome arch (spans X at z = cz, curving overhead to apex (cx, topY + archH, cz))
      const archRib = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.055, 14, 72, Math.PI),
        mats.agedBronze
      );
      archRib.position.set(cx, topY, cz);
      archRib.scale.set(1, archH / radius, 1);

      const crownHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.16, 24), mats.brass);
      crownHub.position.set(cx, topY + archH, cz);
      group.add(dial, bezel, archRib, crownHub);
      return group;
    }

    if (variant === 'synodic-frame') {
      // Co-rotating Synodic Barycentric Frame (M12 Lagrange Points CR3BP)
      const radius = opts.radius ?? 4.8;
      for (let r = 1; r <= 3; r++) {
        const rr = (r / 3) * radius;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(rr, r === 3 ? 0.018 : 0.009, 10, 96),
          new THREE.MeshBasicMaterial({
            color: r === 3 ? 0xf0c27b : 0x7fb4ff,
            transparent: true,
            opacity: r === 3 ? 0.28 : 0.14
          })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(cx, topY, cz);
        group.add(ring);
      }
      const xAxis = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, radius * 2.08, 10),
        new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.30 })
      );
      xAxis.rotation.z = Math.PI * 0.5;
      xAxis.position.set(cx, topY, cz);
      group.add(xAxis);
      return group;
    }

    // Default 'bench-cradle' (M9 Cylinder Detachment & M10 Two-Link Robotic Manipulator)
    const radius = opts.radius ?? 3.8;
    const tex = createPolarArenaTexture(renderer, 5, 12, 'workshop');
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius + 0.10, 0.14, 72),
      new THREE.MeshStandardMaterial({ map: tex, metalness: 0.42, roughness: 0.48 })
    );
    base.position.set(cx, topY - 0.07, cz);
    base.receiveShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.02, 0.030, 12, 72), mats.agedBronze);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(cx, topY - 0.01, cz);
    group.add(base, collar);
    return group;
  }

  // Default 'arena': Open 360° dynamical arena (polar floor, shaker pad, or minimal pendulum projection compass)
  const variant = opts.variant ?? 'pendulum-ring';
  if (variant === 'polar-floor' || variant === 'shaker-pad') {
    const radius = opts.radius ?? (variant === 'polar-floor' ? 4.4 : 2.3);
    const tex = createPolarArenaTexture(renderer, variant === 'polar-floor' ? 6 : 4, 12, 'arena');
    const floorMat = new THREE.MeshStandardMaterial({
      map: tex,
      metalness: 0.30,
      roughness: 0.58
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.08, 0.14, 72), floorMat);
    disc.position.set(cx, topY - 0.07, cz);
    disc.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.02, 0.028, 12, 72), mats.satinSteel);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.set(cx, topY - 0.01, cz);
    group.add(disc, rim);
    return group;
  }

  // 'pendulum-ring': Ultra-clean open ground projection compass ring (no rectangular slab!)
  const radius = opts.radius ?? 2.35;
  const baseHub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.08, 32), mats.darkTitanium);
  baseHub.position.set(cx, topY - 0.04, opts.anchorZ ?? -0.82);

  const compassDisc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 64),
    new THREE.MeshStandardMaterial({
      color: 0x080f24,
      metalness: 0.25,
      roughness: 0.72,
      transparent: true,
      opacity: 0.62
    })
  );
  compassDisc.rotation.x = -Math.PI * 0.5;
  compassDisc.position.set(cx, topY - 0.004, cz);
  compassDisc.receiveShadow = true;

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.016, 10, 84),
    new THREE.MeshBasicMaterial({ color: 0x6ea8ff, transparent: true, opacity: 0.32 })
  );
  outerRing.rotation.x = Math.PI * 0.5;
  outerRing.position.set(cx, topY + 0.002, cz);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.5, 0.010, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.20 })
  );
  innerRing.rotation.x = Math.PI * 0.5;
  innerRing.position.set(cx, topY + 0.002, cz);

  group.add(baseHub, compassDisc, outerRing, innerRing);
  return group;
}

/**
 * Composite 3-part 3D machined vector arrow with zero-allocation setEndpoints().
 */
export function createVectorArrow3D(colorOrOpts = 0x7fe0ff, shaftRadiusArg = 0.042) {
  const isObj = colorOrOpts && typeof colorOrOpts === 'object';
  const colorHex = isObj ? (colorOrOpts.color ?? 0x7fe0ff) : colorOrOpts;
  const shaftRadius = isObj ? (colorOrOpts.shaftRadius ?? 0.042) : shaftRadiusArg;
  const headRadius = isObj ? (colorOrOpts.headRadius ?? shaftRadius * 2.5) : shaftRadius * 2.5;
  const headLen = isObj ? (colorOrOpts.headLength ?? shaftRadius * 6.2) : shaftRadius * 6.2;

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.45,
    metalness: 0.5,
    roughness: 0.25
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xe6bc6c,
    metalness: 0.88,
    roughness: 0.24
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftRadius, shaftRadius, 1, 12), mat);
  shaft.position.y = 0.5;
  const head = new THREE.Mesh(new THREE.ConeGeometry(headRadius, headLen, 14), mat);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(shaftRadius * 1.45, shaftRadius * 1.45, shaftRadius * 1.4, 12), collarMat);
  group.add(shaft, head, collar);

  const _dir = new THREE.Vector3();
  const _end = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _quat = new THREE.Quaternion();

  group.setEndpoints = (p1, p2) => {
    _dir.subVectors(p2, p1);
    const len = _dir.length();
    if (len < 0.03) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.position.copy(p1);
    _dir.divideScalar(len);
    _quat.setFromUnitVectors(_up, _dir);
    group.quaternion.copy(_quat);
    const sLen = Math.max(0.01, len - headLen);
    shaft.scale.set(1, sLen, 1);
    shaft.position.y = sLen * 0.5;
    collar.position.y = sLen;
    head.position.y = sLen + headLen * 0.5;
  };

  group.update = (origin, dirVec, length) => {
    const dLen = dirVec.length();
    if (!isFinite(length) || length < 0.03 || dLen < 1e-8) {
      group.visible = false;
      return;
    }
    _end.copy(dirVec).multiplyScalar(length / dLen).add(origin);
    group.setEndpoints(origin, _end);
  };

  group.group = group;
  return group;
}

/**
 * Deep-space subtle starfield dome (zero-404 procedural points).
 */
export function createStarfield(count = 420, radiusMin = 28, radiusMax = 65) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const u = ((Math.sin(i * 12.9898 + 1.37) * 43758.5453) % 1 + 1) % 1;
    const v = ((Math.sin(i * 78.233 + 4.19) * 24634.6345) % 1 + 1) % 1;
    const w = ((Math.sin(i * 39.425 + 7.11) * 19134.9173) % 1 + 1) % 1;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = radiusMin + w * (radiusMax - radiusMin);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = (i % 5 === 0) ? 0xffe4b0 : (i % 3 === 0 ? 0xa8d8ff : 0xdbe6ff);
    c.setHex(tint);
    const bright = 0.45 + 0.55 * w;
    colors[i * 3] = c.r * bright;
    colors[i * 3 + 1] = c.g * bright;
    colors[i * 3 + 2] = c.b * bright;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.42,
    map: createStarSpriteTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/**
 * 3D-to-2D DOM projection manager for crisp labels with automatic vertical overlap deconfliction.
 */
export function createLabelManager(layerEl) {
  const entries = new Map();
  const framePlaced = [];
  let lastFrameStamp = -1;
  const _proj = new THREE.Vector3();
  let autoId = 0;

  function ensure(key, text, cls) {
    let el = entries.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'lbl3d' + (cls ? ' ' + cls : '');
      if (layerEl) layerEl.appendChild(el);
      entries.set(key, el);
    }
    if (text !== undefined && el.textContent !== text) {
      el.textContent = text;
    }
    if (cls !== undefined) {
      const targetClass = 'lbl3d' + (cls ? ' ' + cls : '');
      if (el.className !== targetClass) el.className = targetClass;
    }
    return el;
  }

  function add(text, opts = {}) {
    const key = `lbl_auto_${++autoId}`;
    const el = ensure(key, text, opts.cls);
    if (opts.color) el.style.color = opts.color;
    return key;
  }

  function update(key, worldPos, camera, width, height, text, cls, visible = true) {
    const nowStamp = Math.floor(performance.now() / 12);
    if (nowStamp !== lastFrameStamp) {
      lastFrameStamp = nowStamp;
      framePlaced.length = 0;
    }
    const el = ensure(key, text, cls);
    if (!visible) {
      el.style.display = 'none';
      return;
    }
    _proj.copy(worldPos).project(camera);
    if (_proj.z < -1 || _proj.z > 1) {
      el.style.display = 'none';
      return;
    }
    const sx = (_proj.x * 0.5 + 0.5) * width;
    let sy = (-_proj.y * 0.5 + 0.5) * height;
    if (sx < -40 || sx > width + 40 || sy < -30 || sy > height + 30) {
      el.style.display = 'none';
      return;
    }
    const clampedX = Math.max(72, Math.min(Math.max(72, width - 72), sx));
    // Gentle collision avoidance against already-placed labels in the same frame
    for (let pass = 0; pass < 3; pass++) {
      let bumped = false;
      for (let i = 0; i < framePlaced.length; i++) {
        const p = framePlaced[i];
        if (Math.abs(clampedX - p.x) < 126 && Math.abs(sy - p.y) < 22) {
          sy = p.y + 23;
          bumped = true;
        }
      }
      if (!bumped) break;
    }
    sy = Math.max(24, Math.min(height - 24, sy));
    framePlaced.push({ x: clampedX, y: sy });
    el.style.display = 'block';
    el.style.transform = `translate(${clampedX.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -108%)`;
  }

  function hide(key) {
    const el = entries.get(key);
    if (el) el.style.display = 'none';
  }

  return { add, ensure, update, hide };
}

/**
 * Collapsible 2D Mini Scope & Segmented Energy Conservation Bar HUD.
 * Replaces repetitive right-side 3D glass billboards & 4 vertical cylinders with a razor-sharp,
 * toggleable 2D instrument panel (toggle via 'G' key or stage-tools button).
 */
export function createMiniScope(arg1 = {}, arg2 = null) {
  const opts = (arg2 && typeof arg2 === 'object')
    ? Object.assign({}, arg2, { stageEl: arg1 || arg2.stageEl })
    : (arg1 || {});
  const stageEl = opts.stageEl || document.querySelector('.stage');
  const toolsEl = opts.toolsEl || opts.toolsContainer || document.querySelector('.stage-tools');
  const isMobileInit = typeof window !== 'undefined' && window.innerWidth <= 820;
  const initialOpen = opts.defaultOpen !== undefined ? Boolean(opts.defaultOpen) : !isMobileInit;
  let userToggled = false;

  const root = document.createElement('aside');
  root.className = 'mini-scope';
  root.hidden = !initialOpen;

  const head = document.createElement('div');
  head.className = 'mini-scope-head';
  const titleEl = document.createElement('span');
  titleEl.className = 'mini-scope-title';
  titleEl.textContent = opts.title || '实时示波器';
  const metaEl = document.createElement('span');
  metaEl.className = 'mini-scope-meta';
  metaEl.textContent = opts.meta || '';
  head.append(titleEl, metaEl);

  const cv = document.createElement('canvas');
  const cssW = opts.width || 268;
  const cssH = opts.height || 132;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(cssW * dpr);
  cv.height = Math.round(cssH * dpr);
  cv.style.height = `${cssH}px`;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);

  const energyBox = document.createElement('div');
  energyBox.className = 'mini-energy';
  energyBox.hidden = true;
  const track = document.createElement('div');
  track.className = 'mini-energy-track';
  const legend = document.createElement('div');
  legend.className = 'mini-energy-legend';
  energyBox.append(track, legend);

  root.append(head, cv, energyBox);
  if (stageEl) stageEl.appendChild(root);

  let toggleBtn = null;
  if (toolsEl) {
    const seg = document.createElement('div');
    seg.className = 'seg seg-cyan';
    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent = opts.buttonLabel || '示波 (G)';
    toggleBtn.setAttribute('aria-pressed', String(initialOpen));
    seg.appendChild(toggleBtn);
    toolsEl.appendChild(seg);
  }

  function setOpen(open, fromUser = false) {
    if (fromUser) userToggled = true;
    root.hidden = !open;
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', String(open));
    if (open && typeof opts.onOpen === 'function') opts.onOpen();
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => setOpen(root.hidden, true));
  }
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === 'g' || e.key === 'G') setOpen(root.hidden, true);
  });
  if (opts.defaultOpen === undefined) {
    window.addEventListener('resize', () => {
      if (!userToggled) setOpen(window.innerWidth > 820, false);
    });
  }

  const segEls = [];
  const itemTextEls = [];

  function setEnergyBars(items, totalOverride) {
    if (!items || !items.length) {
      energyBox.hidden = true;
      return;
    }
    energyBox.hidden = false;
    while (segEls.length < items.length) {
      const s = document.createElement('div');
      s.className = 'mini-energy-seg';
      track.appendChild(s);
      segEls.push(s);

      const it = document.createElement('span');
      it.className = 'mini-energy-item';
      const sw = document.createElement('span');
      sw.className = 'mini-energy-swatch';
      const tx = document.createElement('span');
      it.append(sw, tx);
      legend.appendChild(it);
      itemTextEls.push({ it, sw, tx });
    }
    let sum = 0;
    for (let i = 0; i < items.length; i++) sum += Math.max(0, items[i].value || 0);
    const denom = Math.max(1e-6, totalOverride !== undefined ? totalOverride : sum);

    for (let i = 0; i < segEls.length; i++) {
      if (i >= items.length) {
        segEls[i].style.width = '0%';
        itemTextEls[i].it.style.display = 'none';
        continue;
      }
      const item = items[i];
      const pct = Math.min(100, Math.max(0, (Math.max(0, item.value || 0) / denom) * 100));
      segEls[i].style.width = `${pct.toFixed(1)}%`;
      segEls[i].style.background = item.color;
      itemTextEls[i].it.style.display = 'inline-flex';
      itemTextEls[i].sw.style.background = item.color;
      itemTextEls[i].tx.textContent = item.text || `${item.label} ${pct.toFixed(0)}%`;
    }
  }

  return {
    root,
    canvas: cv,
    ctx,
    width: cssW,
    height: cssH,
    isOpen: () => !root.hidden,
    setOpen,
    setTitle: (t) => { if (titleEl.textContent !== t) titleEl.textContent = t; },
    setMeta: (m) => { if (metaEl.textContent !== m) metaEl.textContent = m; },
    setEnergyBars
  };
}

/**
 * Unified Zero-Allocation Raycaster 3D Direct Manipulator.
 * Enables tactile mouse/touch grabbing, dragging, and plucking directly on 3D physics bodies
 * constrained to an analytical plane or generalized-coordinate manifold.
 */
export function createDirectManipulator(engine, opts = {}) {
  const { camera, controls, requestRender } = engine;
  const canvas = opts.canvas || engine.canvas || (engine.renderer && engine.renderer.domElement);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane();
  const hitPoint = new THREE.Vector3();
  const planeNormal = new THREE.Vector3();
  const camDir = new THREE.Vector3();

  let tipEl = null;
  if (opts.tipText && canvas) {
    const stageEl = canvas.parentElement;
    const hostEl = (stageEl && stageEl.querySelector('.brand')) || stageEl;
    if (hostEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'drag-tip';
      tipEl.textContent = '✦ ' + opts.tipText;
      hostEl.appendChild(tipEl);
    }
  }

  let hovered = null;
  let active = null;
  let activeId = null;
  let lastHoverCheck = 0;

  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  function resolveTarget(hitObj, targets) {
    let cur = hitObj;
    while (cur) {
      for (let i = 0; i < targets.length; i++) {
        if (targets[i].mesh === cur) return targets[i];
      }
      cur = cur.parent;
    }
    return null;
  }

  function pickTarget(e) {
    const targets = typeof opts.getTargets === 'function' ? opts.getTargets() : (opts.targets || []);
    if (!targets.length) return null;
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const meshes = [];
    for (let i = 0; i < targets.length; i++) {
      if (targets[i].mesh && targets[i].mesh.visible !== false) meshes.push(targets[i].mesh);
    }
    const hits = raycaster.intersectObjects(meshes, true);
    if (!hits.length) return null;
    const t = resolveTarget(hits[0].object, targets);
    return t ? { target: t, point: hits[0].point } : null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const picked = pickTarget(e);
    if (!picked) return;

    active = picked.target;
    activeId = e.pointerId;
    controls.enabled = false;
    canvas.classList.add('is-dragging');
    if (tipEl) tipEl.classList.add('is-active');
    try { canvas.setPointerCapture(e.pointerId); } catch {}

    if (typeof active.getPlane === 'function') {
      active.getPlane(dragPlane, picked.point, camera);
    } else if (active.planeNormal) {
      planeNormal.copy(active.planeNormal).normalize();
      const refPt = active.planeOrigin || picked.point;
      dragPlane.setFromNormalAndCoplanarPoint(planeNormal, refPt);
    } else {
      camera.getWorldDirection(camDir);
      dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), picked.point);
    }

    if (typeof active.onDragStart === 'function') active.onDragStart(picked.point, active, e);
    if (typeof opts.onDragStart === 'function') opts.onDragStart(picked.point, active, e);
    requestRender();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (active) {
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        if (typeof active.onDrag === 'function') active.onDrag(hitPoint, active, e);
        if (typeof opts.onDrag === 'function') opts.onDrag(hitPoint, active, e);
        requestRender();
      }
      return;
    }

    const now = performance.now();
    if (now - lastHoverCheck < 36) return;
    lastHoverCheck = now;

    const picked = pickTarget(e);
    const nextHover = picked ? picked.target : null;
    if (nextHover !== hovered) {
      hovered = nextHover;
      canvas.classList.toggle('is-drag-hover', Boolean(hovered));
      if (tipEl) {
        tipEl.classList.toggle('is-active', Boolean(hovered));
        if (hovered && hovered.hint) tipEl.textContent = '✦ ' + hovered.hint;
        else if (opts.tipText) tipEl.textContent = '✦ ' + opts.tipText;
      }
      if (typeof opts.onHover === 'function') opts.onHover(hovered);
    }
  });

  function finishDrag(e) {
    if (!active) return;
    const ended = active;
    active = null;
    controls.enabled = true;
    canvas.classList.remove('is-dragging');
    if (tipEl && !hovered) tipEl.classList.remove('is-active');
    if (activeId !== null) {
      try { canvas.releasePointerCapture(activeId); } catch {}
      activeId = null;
    }
    if (typeof ended.onDragEnd === 'function') ended.onDragEnd(ended, e);
    if (typeof opts.onDragEnd === 'function') opts.onDragEnd(ended, e);
    requestRender();
  }

  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);

  return {
    isDragging: () => Boolean(active),
    setTip: (txt) => { if (tipEl) tipEl.textContent = txt; }
  };
}

const THEME_LIGHTING = {
  darkroom: {
    bg: 0x020409, fog: 0.011, exposure: 1.18, stars: false,
    hemiSky: 0x5ea8ff, hemiGround: 0x05070d, hemiInt: 0.48,
    keyCol: 0xe6f4ff, keyInt: 2.05, keyPos: [7, 13, 8],
    rimCol: 0x38bdf8, rimInt: 1.45, rimPos: [-10, 6, -9]
  },
  manifold: {
    bg: 0x050a17, fog: 0.013, exposure: 1.14, stars: true,
    hemiSky: 0xb8d4ff, hemiGround: 0x101a30, hemiInt: 0.95,
    keyCol: 0xfff5e4, keyInt: 2.15, keyPos: [8, 15, 11],
    rimCol: 0x7dd3fc, rimInt: 1.25, rimPos: [-11, 8, -10]
  },
  workshop: {
    bg: 0x0a0d13, fog: 0.014, exposure: 1.15, stars: false,
    hemiSky: 0xd6c7b2, hemiGround: 0x1b1d24, hemiInt: 0.90,
    keyCol: 0xffe6c2, keyInt: 2.45, keyPos: [9, 15, 9],
    rimCol: 0x8fb3d9, rimInt: 1.05, rimPos: [-10, 7, -9]
  },
  arena: {
    bg: 0x040714, fog: 0.014, exposure: 1.14, stars: true,
    hemiSky: 0x9ec5ff, hemiGround: 0x12182e, hemiInt: 0.84,
    keyCol: 0xfff0d4, keyInt: 2.28, keyPos: [9, 14, 10],
    rimCol: 0x60a5fa, rimInt: 1.25, rimPos: [-11, 7, -10]
  },
  lattice: {
    bg: 0x060412, fog: 0.013, exposure: 1.16, stars: true,
    hemiSky: 0xc4b5fd, hemiGround: 0x120d28, hemiInt: 0.88,
    keyCol: 0xf5f0ff, keyInt: 2.15, keyPos: [8, 13, 10],
    rimCol: 0x38bdf8, rimInt: 1.45, rimPos: [-11, 6, -9]
  },
  observatory: {
    bg: 0x030613, fog: 0.009, exposure: 1.16, stars: true,
    hemiSky: 0x9ac8ff, hemiGround: 0x0b1329, hemiInt: 0.90,
    keyCol: 0xfff0cc, keyInt: 2.38, keyPos: [11, 12, 10],
    rimCol: 0x38bdf8, rimInt: 1.35, rimPos: [-12, 7, -10]
  },
  attitude: {
    bg: 0x050a17, fog: 0.011, exposure: 1.15, stars: true,
    hemiSky: 0xc5d4ff, hemiGround: 0x111933, hemiInt: 0.94,
    keyCol: 0xf8f6ff, keyInt: 2.20, keyPos: [9, 14, 11],
    rimCol: 0x818cf8, rimInt: 1.40, rimPos: [-11, 8, -9]
  },
  gyrofoundry: {
    bg: 0x0b0d12, fog: 0.013, exposure: 1.16, stars: false,
    hemiSky: 0xdccbb5, hemiGround: 0x1c1e26, hemiInt: 0.92,
    keyCol: 0xffe5bd, keyInt: 2.48, keyPos: [9, 15, 9],
    rimCol: 0x8fb5dc, rimInt: 1.12, rimPos: [-10, 7, -9]
  },
  contact: {
    bg: 0x040815, fog: 0.013, exposure: 1.15, stars: false,
    hemiSky: 0xa2c9ff, hemiGround: 0x121930, hemiInt: 0.86,
    keyCol: 0xfff0d6, keyInt: 2.32, keyPos: [9, 14, 10],
    rimCol: 0x38bdf8, rimInt: 1.28, rimPos: [-11, 7, -10]
  },
  emrig: {
    bg: 0x040914, fog: 0.012, exposure: 1.16, stars: false,
    hemiSky: 0x99e6dc, hemiGround: 0x111a28, hemiInt: 0.88,
    keyCol: 0xfff1d6, keyInt: 2.38, keyPos: [9, 14, 10],
    rimCol: 0x38bdf8, rimInt: 1.32, rimPos: [-11, 7, -9]
  },
  phaseland: {
    bg: 0x050816, fog: 0.011, exposure: 1.15, stars: true,
    hemiSky: 0xaacbff, hemiGround: 0x101830, hemiInt: 0.92,
    keyCol: 0xfff3de, keyInt: 2.25, keyPos: [9, 15, 11],
    rimCol: 0x60a5fa, rimInt: 1.35, rimPos: [-11, 8, -10]
  },
  sympwave: {
    bg: 0x060613, fog: 0.011, exposure: 1.16, stars: true,
    hemiSky: 0xc5c4ff, hemiGround: 0x12122b, hemiInt: 0.92,
    keyCol: 0xf7f2ff, keyInt: 2.22, keyPos: [8, 14, 11],
    rimCol: 0x38bdf8, rimInt: 1.42, rimPos: [-11, 7, -9]
  },
  minkowski: {
    bg: 0x050814, fog: 0.010, exposure: 1.16, stars: true,
    hemiSky: 0xb6ccff, hemiGround: 0x10162d, hemiInt: 0.92,
    keyCol: 0xfff1d0, keyInt: 2.26, keyPos: [9, 14, 11],
    rimCol: 0x38bdf8, rimInt: 1.38, rimPos: [-11, 7, -10]
  },
  celestial: {
    bg: 0x03050c, fog: 0.005, exposure: 1.18, stars: false,
    hemiSky: 0x9ac8ff, hemiGround: 0x090e1f, hemiInt: 0.90,
    keyCol: 0xfff4dc, keyInt: 2.34, keyPos: [10, 12, 10],
    rimCol: 0x60a5fa, rimInt: 1.44, rimPos: [-11, 6, -9]
  },
  beamline: {
    bg: 0x070b16, fog: 0.012, exposure: 1.16, stars: false,
    hemiSky: 0xaad4ff, hemiGround: 0x141b2c, hemiInt: 0.90,
    keyCol: 0xffeed2, keyInt: 2.40, keyPos: [9, 15, 10],
    rimCol: 0x38bdf8, rimInt: 1.32, rimPos: [-11, 7, -9]
  },
  gravwell: {
    bg: 0x040713, fog: 0.009, exposure: 1.16, stars: true,
    hemiSky: 0xa6cbff, hemiGround: 0x0d152c, hemiInt: 0.92,
    keyCol: 0xfff2d2, keyInt: 2.34, keyPos: [10, 14, 10],
    rimCol: 0x38bdf8, rimInt: 1.38, rimPos: [-11, 7, -9]
  },
  propulsion: {
    bg: 0x070c16, fog: 0.012, exposure: 1.16, stars: false,
    hemiSky: 0xaed6ff, hemiGround: 0x131b2c, hemiInt: 0.90,
    keyCol: 0xffefd4, keyInt: 2.42, keyPos: [9, 15, 10],
    rimCol: 0x38bdf8, rimInt: 1.32, rimPos: [-11, 7, -9]
  },
  rotframe: {
    bg: 0x080b14, fog: 0.012, exposure: 1.16, stars: true,
    hemiSky: 0xd0c8b8, hemiGround: 0x161a26, hemiInt: 0.90,
    keyCol: 0xffe9c6, keyInt: 2.44, keyPos: [9, 15, 9],
    rimCol: 0x7dd3fc, rimInt: 1.24, rimPos: [-11, 7, -9]
  }
};

/**
 * Core 3D Laboratory Engine with Subject-Native Spatial Theme Support.
 */
export function createLabEngine(canvas, opts = {}) {
  const isSoftwareGl = detectSoftwareGl();
  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 768;
  const savedPerfMode = (typeof localStorage !== 'undefined' && localStorage.getItem('tm_home_perf_mode')) || '';
  const isEco = savedPerfMode === 'eco';
  const lowPower = isSoftwareGl || isMobileViewport || isEco;
  const themeKey = opts.theme && THEME_LIGHTING[opts.theme] ? opts.theme : 'arena';
  const preset = THEME_LIGHTING[themeKey];
  if (opts.theme && typeof document !== 'undefined' && document.body) {
    document.body.dataset.labTheme = themeKey;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lowPower,
      powerPreference: lowPower ? 'default' : 'high-performance'
    });
  } catch (err) {
    const fb = typeof document !== 'undefined' && document.getElementById('webglFallback');
    if (fb) fb.hidden = false;
    throw err;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.exposure ?? Math.min(1.08, preset.exposure * 0.93);
  const dprCap = (isSoftwareGl || isEco) ? 1 : (isMobileViewport ? 1.5 : 2);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const bgHex = opts.bgColor ?? preset.bg;
  scene.background = opts.bgColor !== undefined ? new THREE.Color(bgHex) : createObservatorySkyTexture(bgHex);
  scene.fog = new THREE.FogExp2(bgHex, opts.fogDensity ?? Math.max(preset.fog, 0.014));

  if (!isSoftwareGl && !isEco) {
    scene.environment = createObservatoryDomeEnv(renderer);
    scene.environmentIntensity = 0.92;
  }

  // Camera
  const camera = new THREE.PerspectiveCamera(
    opts.fov ?? 42,
    Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight),
    0.1,
    180
  );
  const initPos = opts.cameraPos ?? [0, 6.2, 13.5];
  const initTarget = opts.cameraTarget ?? [0, 1.0, 0];
  camera.position.set(initPos[0], initPos[1], initPos[2]);

  // OrbitControls
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(initTarget[0], initTarget[1], initTarget[2]);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.075;
  const isFreeSpaceTheme = (
    themeKey === 'observatory' ||
    themeKey === 'attitude' ||
    themeKey === 'manifold' ||
    themeKey === 'lattice' ||
    themeKey === 'phaseland' ||
    themeKey === 'sympwave' ||
    themeKey === 'minkowski' ||
    themeKey === 'celestial' ||
    themeKey === 'gravwell'
  );
  controls.minDistance = opts.minDistance ?? 3.0;
  controls.maxDistance = opts.maxDistance ?? 34;
  controls.maxPolarAngle = opts.maxPolarAngle ?? (isFreeSpaceTheme ? Math.PI * 0.92 : Math.PI * 0.56);
  controls.update();

  // Sculpted observatory three-point lighting: lower ambient wash, stronger warm key + crisp sky rim
  const hemi = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, Math.min(0.46, preset.hemiInt * 0.48));
  scene.add(hemi);

  const key = new THREE.DirectionalLight(preset.keyCol, preset.keyInt * 1.24);
  key.position.set(preset.keyPos[0], preset.keyPos[1], preset.keyPos[2]);
  if (!lowPower) {
    key.castShadow = true;
    const d = opts.shadowExtent ?? 10;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 38;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
  }
  scene.add(key);

  const rim = new THREE.DirectionalLight(preset.rimCol, preset.rimInt * 1.52);
  rim.position.set(-9, 10, -11);
  scene.add(rim);

  if (opts.showStars ?? preset.stars) {
    const stars = createStarfield(themeKey === 'lattice' ? 280 : 360, 32, 72);
    scene.add(stars);
  }

  const materials = createLabMaterials(renderer, lowPower);

  let camGoalPos = null;
  let camGoalTarget = null;
  controls.addEventListener('start', () => {
    camGoalPos = null;
    camGoalTarget = null;
  });

  function setCameraPreset(posArr, targetArr, instant = false) {
    if (instant || isSoftwareGl) {
      camera.position.set(posArr[0], posArr[1], posArr[2]);
      controls.target.set(targetArr[0], targetArr[1], targetArr[2]);
      camGoalPos = null;
      camGoalTarget = null;
      controls.update();
      requestRender();
      return;
    }
    camGoalPos = new THREE.Vector3(posArr[0], posArr[1], posArr[2]);
    camGoalTarget = new THREE.Vector3(targetArr[0], targetArr[1], targetArr[2]);
    requestRender();
  }

  function stepCameraTransition(dt) {
    if (!camGoalPos || !camGoalTarget) return false;
    const k = 1 - Math.exp(-6.5 * dt);
    camera.position.lerp(camGoalPos, k);
    controls.target.lerp(camGoalTarget, k);
    if (
      camera.position.distanceToSquared(camGoalPos) < 0.0004 &&
      controls.target.distanceToSquared(camGoalTarget) < 0.0004
    ) {
      camera.position.copy(camGoalPos);
      controls.target.copy(camGoalTarget);
      camGoalPos = null;
      camGoalTarget = null;
    }
    return Boolean(camGoalPos);
  }

  let viewW = 1, viewH = 1;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    viewW = Math.max(120, Math.floor(rect.width));
    viewH = Math.max(120, Math.floor(rect.height));
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
    renderer.setSize(viewW, viewH, false);
    requestRender();
  }
  window.addEventListener('resize', resize);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    resize();
    requestRender();
  });

  let frameId = 0;
  let renderBusy = false;
  let renderDirty = false;
  let onDemandHook = null;

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 90);
    }
  }

  function requestRender() {
    if (!onDemandHook) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    frameId = requestAnimationFrame(() => {
      renderDirty = false;
      const transitioning = stepCameraTransition(0.032);
      controls.update();
      onDemandHook(0);
      renderer.render(scene, camera);
      const done = () => {
        renderBusy = false;
        if (renderDirty || transitioning) requestRender();
      };
      if (isSoftwareGl) afterDraw(done);
      else done();
    });
  }

  function startOnDemand(onRender) {
    onDemandHook = onRender;
    controls.addEventListener('change', requestRender);
    resize();
    requestRender();
  }

  function startLoop(onTick) {
    let last = performance.now();
    resize();
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        last = performance.now();
        frameId = requestAnimationFrame(tick);
        return;
      }
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - last) / 1000);
      last = now;
      // Under softwareGL (80ms throttle), step in <=0.04s substeps up to 0.12s so physics stays real-time
      let rem = isSoftwareGl ? Math.min(0.12, rawDt) : Math.min(0.05, rawDt);
      while (rem > 1e-4) {
        const step = Math.min(0.04, rem);
        rem -= step;
        stepCameraTransition(step);
        controls.update();
        onTick(step, viewW, viewH);
      }
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();
  }

  function getSize() {
    return { width: viewW, height: viewH };
  }

  return {
    THREE,
    canvas,
    theme: themeKey,
    isSoftwareGl,
    renderer,
    scene,
    camera,
    controls,
    materials,
    setCameraPreset,
    requestRender,
    startOnDemand,
    startLoop,
    resize,
    getSize
  };
}

export function wireDockCollapse(dockEl, toggleBtn, eqBtn, eqPop) {
  if (dockEl && toggleBtn) {
    const sync = () => {
      const collapsed = dockEl.classList.contains('is-collapsed');
      toggleBtn.textContent = collapsed ? '▴ 展开控制台 (H)' : '▾ 收起控制台 (H)';
      toggleBtn.setAttribute('aria-expanded', String(!collapsed));
    };
    toggleBtn.addEventListener('click', () => {
      dockEl.classList.toggle('is-collapsed');
      sync();
    });
    window.addEventListener('keydown', (e) => {
      if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'h' || e.key === 'H') {
        dockEl.classList.toggle('is-collapsed');
        sync();
      }
    });
    sync();
  }
  if (eqBtn && eqPop) {
    eqBtn.addEventListener('click', () => {
      const nextHidden = !eqPop.hidden;
      eqPop.hidden = nextHidden;
      eqBtn.setAttribute('aria-pressed', String(!nextHidden));
    });
  }
}
