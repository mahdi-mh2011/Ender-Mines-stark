import * as THREE from 'three';
import { OreDefinition, SkinId, ZoneDefinition } from '../types/game';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function createOreTextures(
  ore: OreDefinition,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 64;
  const grid = 16;
  const cell = size / grid;
  const rand = seededRandom(hashString(ore.id));

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const baseColor = new THREE.Color(ore.baseColor);
  const veinColor = new THREE.Color(ore.veinColor);
  const emissiveColor = new THREE.Color(ore.emissiveColor || '#000000');

  // Fill stone/matrix background with subtle pixel noise
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const shade = (rand() - 0.5) * 0.14;
      const col = baseColor.clone().offsetHSL(0, 0, shade);
      cCtx.fillStyle = `#${col.getHexString()}`;
      cCtx.fillRect(x * cell, y * cell, cell, cell);

      eCtx.fillStyle = '#000000';
      eCtx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  // Border bevel for crisp voxel block feel
  cCtx.fillStyle = 'rgba(255,255,255,0.08)';
  cCtx.fillRect(0, 0, size, cell);
  cCtx.fillRect(0, 0, cell, size);
  cCtx.fillStyle = 'rgba(0,0,0,0.22)';
  cCtx.fillRect(0, size - cell, size, cell);
  cCtx.fillRect(size - cell, 0, cell, size);

  // Generate 5-7 clustered ore veins
  const clusterCount = ore.isAltarRare ? 8 : 6;
  for (let c = 0; c < clusterCount; c++) {
    const cx = Math.floor(2 + rand() * (grid - 4));
    const cy = Math.floor(2 + rand() * (grid - 4));
    const spots = [
      [0, 0],
      [1, 0],
      [0, 1],
      [rand() > 0.4 ? -1 : 1, 1],
    ];

    spots.forEach(([dx, dy], idx) => {
      const px = THREE.MathUtils.clamp(cx + dx, 1, grid - 2);
      const py = THREE.MathUtils.clamp(cy + dy, 1, grid - 2);
      const vCol = veinColor.clone().offsetHSL(0, 0, idx === 0 ? 0.14 : (rand() - 0.5) * 0.1);
      cCtx.fillStyle = `#${vCol.getHexString()}`;
      cCtx.fillRect(px * cell, py * cell, cell, cell);

      // Subtle dark socket around vein
      if (idx === 0 && px > 1) {
        cCtx.fillStyle = 'rgba(0,0,0,0.32)';
        cCtx.fillRect((px - 1) * cell, py * cell, cell * 0.35, cell);
      }

      if (ore.emissiveColor) {
        const eCol = emissiveColor.clone().offsetHSL(0, 0, idx === 0 ? 0.12 : 0);
        eCtx.fillStyle = `#${eCol.getHexString()}`;
        eCtx.fillRect(px * cell, py * cell, cell, cell);
      }
    });
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.NearestMipmapLinearFilter;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.magFilter = THREE.NearestFilter;
  emissiveMap.minFilter = THREE.NearestMipmapLinearFilter;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

export function createCrackTexture(stage: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (stage <= 0) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const rand = seededRandom(9900 + stage * 37);
  const branches = stage * 3 + 2;

  ctx.lineCap = 'square';
  for (let b = 0; b < branches; b++) {
    let x = size * (0.35 + rand() * 0.3);
    let y = size * (0.35 + rand() * 0.3);
    const angle = (b / branches) * Math.PI * 2 + rand() * 0.5;
    const segments = 3 + stage;

    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < segments; s++) {
      const len = 8 + rand() * 14;
      const jitter = (rand() - 0.5) * 1.1;
      x += Math.cos(angle + jitter) * len;
      y += Math.sin(angle + jitter) * len;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(8, 8, 12, 0.88)';
    ctx.lineWidth = 2.5 + stage * 0.7;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

export function createPedestalTopTexture(zone: ZoneDefinition, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1c20';
  ctx.fillRect(0, 0, size, size);

  // Subtle tile grid
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Glowing carved rune square
  ctx.strokeStyle = zone.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, size - 28, size - 28);

  ctx.strokeStyle = zone.glowHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, size - 56, size - 56);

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

  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.3)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkinFaceTexture(skinId: SkinId): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (skinId === 'steve') {
    ctx.fillStyle = '#d39f79';
    ctx.fillRect(0, 0, size, size);
    // Hair top
    ctx.fillStyle = '#3b2414';
    ctx.fillRect(0, 0, size, 16);
    ctx.fillRect(0, 16, 8, 8);
    ctx.fillRect(size - 8, 16, 8, 8);
    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12, 26, 12, 8);
    ctx.fillRect(40, 26, 12, 8);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(18, 26, 6, 8);
    ctx.fillRect(40, 26, 6, 8);
    // Beard / mouth
    ctx.fillStyle = '#7c4a2d';
    ctx.fillRect(20, 42, 24, 14);
    ctx.fillStyle = '#5b341f';
    ctx.fillRect(24, 46, 16, 6);
  } else if (skinId === 'villager') {
    ctx.fillStyle = '#c88d65';
    ctx.fillRect(0, 0, size, size);
    // Unibrow
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(10, 20, 44, 6);
    // Green eyes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12, 26, 12, 8);
    ctx.fillRect(40, 26, 12, 8);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(16, 26, 6, 8);
    ctx.fillRect(42, 26, 6, 8);
    // Mouth line
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(22, 48, 20, 5);
  } else if (skinId === 'enderman') {
    ctx.fillStyle = '#111116';
    ctx.fillRect(0, 0, size, size);
    // Glowing purple eyes
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(8, 26, 18, 8);
    ctx.fillRect(38, 26, 18, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, 28, 6, 4);
    ctx.fillRect(44, 28, 6, 4);
  } else {
    // Dragon face
    ctx.fillStyle = '#16161d';
    ctx.fillRect(0, 0, size, size);
    // Scales
    ctx.fillStyle = '#272733';
    ctx.fillRect(0, 0, size, 12);
    // Glowing ender violet eyes
    ctx.fillStyle = '#d946ef';
    ctx.fillRect(8, 24, 16, 8);
    ctx.fillRect(40, 24, 16, 8);
    ctx.fillStyle = '#fdf4ff';
    ctx.fillRect(14, 26, 6, 4);
    ctx.fillRect(44, 26, 6, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}
