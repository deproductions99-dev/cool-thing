import * as THREE from 'three';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createWetAsphaltTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base asphalt dark slate
  cCtx.fillStyle = '#14171f';
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, size, size);

  // Fine mineral grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 18 + Math.floor(Math.random() * 24);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    cCtx.fillRect(x, y, 2, 2);

    const rv = 70 + Math.floor(Math.random() * 95);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // Wet puddle streaks (smoother = darker on roughnessMap)
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = 24 + Math.random() * 75;
    const ry = 40 + Math.random() * 140;
    const grad = rCtx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(18, 18, 18, 0.85)');
    grad.addColorStop(1, 'rgba(92, 92, 92, 0)');
    rCtx.save();
    rCtx.translate(x, y);
    rCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  // Edge solid lane lines
  cCtx.fillStyle = '#d4dbe4';
  cCtx.fillRect(18, 0, 8, size);
  cCtx.fillRect(size - 26, 0, 8, size);

  // Subtle shoulder orange accent strip inside edges
  cCtx.fillStyle = 'rgba(255, 107, 26, 0.35)';
  cCtx.fillRect(30, 0, 4, size);
  cCtx.fillRect(size - 34, 0, 4, size);

  // Double center amber dashes (like street night circuit)
  cCtx.fillStyle = '#e5a93c';
  cCtx.fillRect(size / 2 - 7, 24, 4, 180);
  cCtx.fillRect(size / 2 + 3, 24, 4, 180);
  cCtx.fillRect(size / 2 - 7, 276, 4, 180);
  cCtx.fillRect(size / 2 + 3, 276, 4, 180);

  // Tire wear tracks
  const trackGradL = cCtx.createLinearGradient(size * 0.22, 0, size * 0.42, 0);
  trackGradL.addColorStop(0, 'rgba(0,0,0,0)');
  trackGradL.addColorStop(0.5, 'rgba(6,8,12,0.38)');
  trackGradL.addColorStop(1, 'rgba(0,0,0,0)');
  cCtx.fillStyle = trackGradL;
  cCtx.fillRect(size * 0.22, 0, size * 0.2, size);

  const trackGradR = cCtx.createLinearGradient(size * 0.58, 0, size * 0.78, 0);
  trackGradR.addColorStop(0, 'rgba(0,0,0,0)');
  trackGradR.addColorStop(0.5, 'rgba(6,8,12,0.38)');
  trackGradR.addColorStop(1, 'rgba(0,0,0,0)');
  cCtx.fillStyle = trackGradR;
  cCtx.fillRect(size * 0.58, 0, size * 0.2, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createBuildingFacadeTexture(maxAnisotropy: number, accentHex: string): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid
  const cols = 8;
  const rows = 20;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random();
      if (lit > 0.62) {
        const tone = lit > 0.9 ? accentHex : lit > 0.8 ? '#cfe8ff' : '#ffd8a8';
        ctx.globalAlpha = 0.35 + Math.random() * 0.55;
        ctx.fillStyle = tone;
        ctx.fillRect(c * cellW + 5, r * cellH + 5, cellW - 10, cellH - 11);
      } else {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#111827';
        ctx.fillRect(c * cellW + 5, r * cellH + 5, cellW - 10, cellH - 11);
      }
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCheckeredTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const size = 32;
  for (let y = 0; y < canvas.height; y += size) {
    for (let x = 0; x < canvas.width; x += size) {
      const dark = ((x / size) + (y / size)) % 2 === 0;
      ctx.fillStyle = dark ? '#0b0f17' : '#f1f5f9';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createGarageFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  for (let i = 0; i < 6000; i++) {
    const v = 10 + Math.floor(Math.random() * 14);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 7},0.4)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
