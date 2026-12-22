"use client";

import * as THREE from "three";

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function noise2D(x: number, y: number, seed = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 41.17) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, seed = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = noise2D(ix, iy, seed);
  const b = noise2D(ix + 1, iy, seed);
  const c = noise2D(ix, iy + 1, seed);
  const d = noise2D(ix + 1, iy + 1, seed);
  return a * (1 - ux) * (1 - uy) + b * ux * (1 - uy) + c * (1 - ux) * uy + d * ux * uy;
}

function fbm(x: number, y: number, octaves = 4, seed = 0) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * smoothNoise(x * freq, y * freq, seed + i);
    amp *= 0.5;
    freq *= 2;
  }
  return v;
}

/** CC0 Polyhaven assets — photoreal PBR */
export const POLYHAVEN = {
  hdr: "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr",
  nickel: {
    color: "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brushed_a/brushed_a_diff_1k.jpg",
    normal: "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brushed_a/brushed_a_nor_gl_1k.jpg",
    roughness: "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brushed_a/brushed_a_rough_1k.jpg",
    metalness: "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brushed_a/brushed_a_metal_1k.jpg",
  },
} as const;

export function createBrushedMetalNormalMap(size = 1024): THREE.CanvasTexture {
  const c = canvas(size, size);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grain = Math.sin(y * 0.28 + fbm(x * 0.01, y * 0.001, 2) * 6) * 0.5;
      const scratch = fbm(x * 0.05, y * 0.05, 2, 3) * 0.08;
      img.data[i] = 128 + grain * 35 + scratch * 20;
      img.data[i + 1] = 128 + scratch * 15;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 16;
  return tex;
}

export function createBrushedMetalRoughnessMap(size = 512): THREE.CanvasTexture {
  const c = canvas(size, size);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grain = 140 + Math.sin(y * 0.3) * 25;
      const dust = fbm(x * 0.008, y * 0.008, 4, 5) * 40;
      const fingerprint = fbm(x * 0.003 + 50, y * 0.003 + 50, 3, 9);
      const fp = fingerprint > 0.62 && fingerprint < 0.68 ? 30 : 0;
      const v = Math.min(220, grain + dust + fp);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export function createSiliconCircuitMap(size = 1024): THREE.CanvasTexture {
  const c = canvas(size, size);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#08060f";
  ctx.fillRect(0, 0, size, size);

  const grid = size / 64;
  for (let x = 0; x < size; x += grid) {
    ctx.strokeStyle = x % (grid * 4) === 0 ? "rgba(180,160,100,0.12)" : "rgba(120,110,80,0.06)";
    ctx.lineWidth = x % (grid * 4) === 0 ? 1.2 : 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = 0; y < size; y += grid) {
    ctx.strokeStyle = y % (grid * 4) === 0 ? "rgba(180,160,100,0.12)" : "rgba(120,110,80,0.06)";
    ctx.lineWidth = y % (grid * 4) === 0 ? 1.2 : 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  for (let i = 0; i < 120; i++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const w = grid * (1 + Math.random() * 3);
    const h = grid * (1 + Math.random() * 2);
    ctx.fillStyle = `rgba(${40 + Math.random() * 30},${35 + Math.random() * 25},${55 + Math.random() * 30},0.4)`;
    ctx.fillRect(cx, cy, w, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

export function createSiliconNormalMap(size = 512): THREE.CanvasTexture {
  const c = canvas(size, size);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const grid = size / 32;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const gx = x % grid < 1 || x % grid > grid - 2 ? 110 : 128;
      const gy = y % grid < 1 || y % grid > grid - 2 ? 110 : 128;
      img.data[i] = gx;
      img.data[i + 1] = gy;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export function createPcbMaps(size = 512) {
  const colorC = canvas(size, size);
  const normalC = canvas(size, size);
  const roughC = canvas(size, size);
  const colorCtx = colorC.getContext("2d")!;
  const normalCtx = normalC.getContext("2d")!;
  const roughCtx = roughC.getContext("2d")!;
  const colorImg = colorCtx.createImageData(size, size);
  const normalImg = normalCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const weave = Math.sin(x * 0.4) * Math.sin(y * 0.4) * 0.5 + 0.5;
      const n = fbm(x * 0.02, y * 0.02, 3, 2);

      colorImg.data[i] = 18 + weave * 12 + n * 8;
      colorImg.data[i + 1] = 55 + weave * 18 + n * 10;
      colorImg.data[i + 2] = 32 + weave * 8;
      colorImg.data[i + 3] = 255;

      normalImg.data[i] = 128 + weave * 20;
      normalImg.data[i + 1] = 128 + weave * 20;
      normalImg.data[i + 2] = 255;
      normalImg.data[i + 3] = 255;

      roughImg.data[i] = roughImg.data[i + 1] = roughImg.data[i + 2] = 180 + n * 50;
      roughImg.data[i + 3] = 255;
    }
  }
  colorCtx.putImageData(colorImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const wrap = (tex: THREE.CanvasTexture) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.anisotropy = 16;
    return tex;
  };
  return {
    map: wrap(new THREE.CanvasTexture(colorC)),
    normalMap: wrap(new THREE.CanvasTexture(normalC)),
    roughnessMap: wrap(new THREE.CanvasTexture(roughC)),
  };
}

export function createGoldMap(size = 256): THREE.CanvasTexture {
  const c = canvas(size, size);
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "#c9a227");
  grad.addColorStop(0.5, "#f0d875");
  grad.addColorStop(1, "#a8860a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 16;
  return tex;
}

export function createSolderRoughness(size = 128): THREE.CanvasTexture {
  const c = canvas(size, size);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const v = 80 + fbm(x * 0.08, y * 0.08, 3, 7) * 80;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

export const createBrushedMetalNormal = createBrushedMetalNormalMap;
export const createBrushedMetalRoughness = createBrushedMetalRoughnessMap;
export const createSiliconNormal = createSiliconNormalMap;
export function createPcbNormal() {
  return createPcbMaps().normalMap;
}
