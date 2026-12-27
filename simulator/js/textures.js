// Procedural PBR Texture Sets (Albedo SRGB + Sobel Normal Linear + Roughness Linear)
// Zero external hotlinks or 404 image assets. Supports graphics-tier resolution scaling.
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

// Fast deterministic PRNG so textures remain consistent across reloads
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildNormalMapFromHeight(heightCanvas, strength = 2.0, repeatX = 1, repeatY = 1, maxAnisotropy = 4) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [nCanvas, nCtx] = makeCanvas(w, h);
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function finalizeMap(canvas, repeatX, repeatY, isColor, maxAnisotropy) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createAsphaltPBR(maxAnisotropy = 4, res = 512, repeatX = 8, repeatY = 8) {
  const rng = mulberry32(104729);
  const [cCol, ctxC] = makeCanvas(res, res);
  const [cHgt, ctxH] = makeCanvas(res, res);
  const [cRgh, ctxR] = makeCanvas(res, res);

  ctxC.fillStyle = '#383d44';
  ctxC.fillRect(0, 0, res, res);
  ctxH.fillStyle = '#808080';
  ctxH.fillRect(0, 0, res, res);
  ctxR.fillStyle = '#d4d4d4'; // rough matte tarmac (~0.83)
  ctxR.fillRect(0, 0, res, res);

  // Subtle tonal patches (weathered moisture/patchwork)
  for (let i = 0; i < 42; i++) {
    const px = rng() * res;
    const py = rng() * res;
    const pr = 22 + rng() * (res * 0.14);
    const shade = 44 + Math.floor(rng() * 24);
    const grad = ctxC.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(0, `rgba(${shade},${shade + 2},${shade + 4},0.22)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxC.fillStyle = grad;
    ctxC.fillRect(px - pr, py - pr, pr * 2, pr * 2);

    const rVal = 195 + Math.floor(rng() * 35);
    const rGrad = ctxR.createRadialGradient(px, py, 2, px, py, pr);
    rGrad.addColorStop(0, `rgba(${rVal},${rVal},${rVal},0.35)`);
    rGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxR.fillStyle = rGrad;
    ctxR.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  // Crushed stone aggregate speckles
  const speckCount = Math.floor((res * res) / 14);
  for (let i = 0; i < speckCount; i++) {
    const x = rng() * res;
    const y = rng() * res;
    const sz = rng() < 0.8 ? 1 : 2;
    const v = 32 + Math.floor(rng() * 62);
    ctxC.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctxC.fillRect(x, y, sz, sz);

    const hv = 85 + Math.floor(rng() * 90);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(x, y, sz, sz);
  }

  // Fine hairline weathering cracks
  ctxC.strokeStyle = 'rgba(22,25,28,0.45)';
  ctxH.strokeStyle = 'rgba(30,30,30,0.65)';
  for (let k = 0; k < 5; k++) {
    let cx = rng() * res;
    let cy = rng() * res;
    ctxC.lineWidth = 1;
    ctxH.lineWidth = 1.2;
    ctxC.beginPath();
    ctxH.beginPath();
    ctxC.moveTo(cx, cy);
    ctxH.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rng() - 0.5) * (res * 0.12);
      cy += (rng() - 0.5) * (res * 0.12);
      ctxC.lineTo(cx, cy);
      ctxH.lineTo(cx, cy);
    }
    ctxC.stroke();
    ctxH.stroke();
  }

  return {
    map: finalizeMap(cCol, repeatX, repeatY, true, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(cHgt, 1.85, repeatX, repeatY, maxAnisotropy),
    roughnessMap: finalizeMap(cRgh, repeatX, repeatY, false, maxAnisotropy),
  };
}

export function createGrassPBR(maxAnisotropy = 4, res = 512, repeatX = 24, repeatY = 24) {
  const rng = mulberry32(208309);
  const [cCol, ctxC] = makeCanvas(res, res);
  const [cHgt, ctxH] = makeCanvas(res, res);

  ctxC.fillStyle = '#4e693b';
  ctxC.fillRect(0, 0, res, res);
  ctxH.fillStyle = '#7f7f7f';
  ctxH.fillRect(0, 0, res, res);

  // Subtle natural earth & sun-bleached grass blotches
  for (let i = 0; i < 48; i++) {
    const px = rng() * res;
    const py = rng() * res;
    const pr = 20 + rng() * (res * 0.16);
    const isSoil = rng() < 0.24;
    const grad = ctxC.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(
      0,
      isSoil ? 'rgba(104,88,62,0.34)' : (rng() < 0.5 ? 'rgba(92,120,58,0.28)' : 'rgba(60,84,42,0.28)'),
    );
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxC.fillStyle = grad;
    ctxC.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  // Dense organic blade texture
  const blades = Math.floor((res * res) / 11);
  for (let i = 0; i < blades; i++) {
    const x = rng() * res;
    const y = rng() * res;
    const r = 58 + Math.floor(rng() * 44);
    const g = 82 + Math.floor(rng() * 54);
    const b = 42 + Math.floor(rng() * 24);
    ctxC.fillStyle = `rgb(${r},${g},${b})`;
    ctxC.fillRect(x, y, 2, 3);

    const hv = 90 + Math.floor(rng() * 88);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(x, y, 2, 3);
  }

  return {
    map: finalizeMap(cCol, repeatX, repeatY, true, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(cHgt, 1.4, repeatX, repeatY, maxAnisotropy),
  };
}

export function createConcretePBR(maxAnisotropy = 4, res = 256, repeatX = 2, repeatY = 4) {
  const rng = mulberry32(319421);
  const [cCol, ctxC] = makeCanvas(res, res);
  const [cHgt, ctxH] = makeCanvas(res, res);
  const [cRgh, ctxR] = makeCanvas(res, res);

  ctxC.fillStyle = '#b9bcc0';
  ctxC.fillRect(0, 0, res, res);
  ctxH.fillStyle = '#808080';
  ctxH.fillRect(0, 0, res, res);
  ctxR.fillStyle = '#dcdcdc';
  ctxR.fillRect(0, 0, res, res);

  // Brushed PCC variation
  for (let y = 0; y < res; y += 2) {
    const v = 176 + Math.floor((rng() - 0.5) * 18);
    ctxC.fillStyle = `rgba(${v},${v},${v - 2},0.35)`;
    ctxC.fillRect(0, y, res, 2);
  }

  for (let i = 0; i < (res * res) / 14; i++) {
    const x = rng() * res;
    const y = rng() * res;
    const v = 148 + Math.floor(rng() * 54);
    ctxC.fillStyle = `rgb(${v},${v},${v - 3})`;
    ctxC.fillRect(x, y, 2, 2);
    const hv = 100 + Math.floor(rng() * 64);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(x, y, 2, 2);
  }

  // Slab expansion joints
  ctxC.strokeStyle = 'rgba(72,76,82,0.42)';
  ctxC.lineWidth = 2;
  ctxC.strokeRect(1, 1, res - 2, res * 0.5 - 2);
  ctxC.strokeRect(1, res * 0.5 + 1, res - 2, res * 0.5 - 2);

  ctxH.strokeStyle = 'rgba(35,35,35,0.85)';
  ctxH.lineWidth = 2;
  ctxH.strokeRect(1, 1, res - 2, res * 0.5 - 2);

  return {
    map: finalizeMap(cCol, repeatX, repeatY, true, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(cHgt, 1.6, repeatX, repeatY, maxAnisotropy),
    roughnessMap: finalizeMap(cRgh, repeatX, repeatY, false, maxAnisotropy),
  };
}

export function createWoodPlankPBR(maxAnisotropy = 4, res = 256) {
  const rng = mulberry32(419013);
  const [cCol, ctxC] = makeCanvas(res, res);
  const [cHgt, ctxH] = makeCanvas(res, res);

  ctxC.fillStyle = '#9c7852';
  ctxC.fillRect(0, 0, res, res);
  ctxH.fillStyle = '#808080';
  ctxH.fillRect(0, 0, res, res);

  for (let y = 0; y < res; y += 2) {
    const shade = 148 + Math.floor(Math.sin(y * 0.19) * 14 + (rng() - 0.5) * 16);
    ctxC.fillStyle = `rgb(${shade},${Math.floor(shade * 0.80)},${Math.floor(shade * 0.58)})`;
    ctxC.fillRect(0, y, res, 2);
    const hv = 112 + Math.floor(Math.sin(y * 0.19) * 20 + (rng() - 0.5) * 24);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(0, y, res, 2);
  }
  return {
    map: finalizeMap(cCol, 1, 6, true, maxAnisotropy),
    normalMap: buildNormalMapFromHeight(cHgt, 1.6, 1, 6, maxAnisotropy),
  };
}

export function createHumpStripeTexture(maxAnisotropy = 4) {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1f2329';
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 32 + 256, 256);
    ctx.lineTo(i + 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle aggregate dust so it looks painted on real tarmac
  const rng = mulberry32(55123);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  return finalizeMap(canvas, 1, 2, true, maxAnisotropy);
}

export function createCurbTexture(maxAnisotropy = 4) {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#e5b219';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(70,65,55,0.38)';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 3, 64);
  }
  const rng = mulberry32(88317);
  for (let i = 0; i < 1200; i++) {
    const a = rng() * 0.14;
    ctx.fillStyle = rng() < 0.7 ? `rgba(55,50,40,${a})` : `rgba(255,245,200,${a * 0.5})`;
    ctx.fillRect(rng() * 256, rng() * 64, 3, 2);
  }
  return finalizeMap(canvas, 1, 1, true, maxAnisotropy);
}

export function createStopDecalTexture(label = 'STOP', maxAnisotropy = 4) {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.clearRect(0, 0, 512, 256);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.90)';
  ctx.font = 'bold 148px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSkyDomeTexture() {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#4f82c4');
  grad.addColorStop(0.32, '#83b0e2');
  grad.addColorStop(0.50, '#c8dff2');
  grad.addColorStop(0.58, '#e3e8eb');
  grad.addColorStop(1.0, '#a6b39d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Delicate high-altitude cloud wisps (bright authentic morning daylight)
  const rng = mulberry32(99103);
  for (let i = 0; i < 28; i++) {
    const cx = rng() * 512;
    const cy = 38 + rng() * 88;
    const rx = 28 + rng() * 72;
    const ry = 6 + rng() * 14;
    const cGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, rx);
    cGrad.addColorStop(0, 'rgba(255,255,255,0.28)');
    cGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Backward-compatible single-map exports
export function createAsphaltTexture(maxAnisotropy = 4) {
  return createAsphaltPBR(maxAnisotropy, 512).map;
}
export function createGrassTexture(maxAnisotropy = 4) {
  return createGrassPBR(maxAnisotropy, 512).map;
}
export function createConcreteTexture(maxAnisotropy = 4) {
  return createConcretePBR(maxAnisotropy, 256).map;
}
export function createWoodPlankTexture(maxAnisotropy = 4) {
  return createWoodPlankPBR(maxAnisotropy, 256).map;
}
