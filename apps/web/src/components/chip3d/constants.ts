/** PBR material presets for semiconductor package components */

export const PBR = {
  pcbFr4: {
    color: "#1a4d2e",
    roughness: 0.85,
    metalness: 0.05,
  },
  copperTrace: {
    color: "#b87333",
    roughness: 0.25,
    metalness: 1.0,
  },
  solderBall: {
    color: "#d4d4d8",
    roughness: 0.15,
    metalness: 0.98,
  },
  substrate: {
    color: "#2d1b0e",
    roughness: 0.6,
    metalness: 0.1,
  },
  silicon: {
    color: "#0a0818",
    roughness: 0.08,
    metalness: 0.92,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  },
  goldBump: {
    color: "#c9a227",
    roughness: 0.1,
    metalness: 1,
  },
  ihs: {
    color: "#8b8b8f",
    roughness: 0.12,
    metalness: 0.98,
  },
  moldCompound: {
    color: "#1c1917",
    roughness: 0.7,
    metalness: 0.05,
    transparent: true,
    opacity: 0.85,
  },
  tim: {
    color: "#52525b",
    roughness: 0.4,
    metalness: 0.3,
  },
  capacitor: {
    color: "#1e293b",
    roughness: 0.5,
    metalness: 0.6,
  },
  resistor: {
    color: "#292524",
    roughness: 0.6,
    metalness: 0.4,
  },
  bondWire: {
    color: "#fcd34d",
    roughness: 0.08,
    metalness: 1,
  },
} as const;

export const BLOCK_COLORS: Record<string, { base: string; emissive: string }> = {
  cpu: { base: "#1e3a8a", emissive: "#1d4ed8" },
  npu: { base: "#0e4f5c", emissive: "#0891b2" },
  tensor_core: { base: "#115e59", emissive: "#14b8a6" },
  memory_controller: { base: "#831843", emissive: "#db2777" },
  cache: { base: "#4c1d95", emissive: "#7c3aed" },
  noc: { base: "#14532d", emissive: "#22c55e" },
  isp: { base: "#92400e", emissive: "#d97706" },
  pcie: { base: "#334155", emissive: "#64748b" },
  usb: { base: "#44403c", emissive: "#78716c" },
  ethernet: { base: "#0c4a6e", emissive: "#0ea5e9" },
  security: { base: "#7f1d1d", emissive: "#dc2626" },
  default: { base: "#27272a", emissive: "#52525b" },
};

export const ADDABLE_TYPES = [
  "cpu", "npu", "tensor_core", "memory_controller", "cache",
  "noc", "isp", "pcie", "usb", "ethernet", "security",
] as const;

export type AddableType = (typeof ADDABLE_TYPES)[number];

export interface EditableBlock {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  power_mw?: number;
  area_mm2?: number;
}

export interface PackageDimensions {
  dieSideMm: number;
  dieThicknessMm: number;
  packageSideMm: number;
  pcbSideMm: number;
  pcbThicknessMm: number;
  substrateThicknessMm: number;
  ihsSideMm: number;
  ihsThicknessMm: number;
  totalHeightMm: number;
  bgaPitchMm: number;
  bgaBallDiameterMm: number;
  bgaBallCount: number;
  bumpPitchMm: number;
  processNm: number;
}

export function computePackageDimensions(
  dieAreaMm2: number,
  processNm: number
): PackageDimensions {
  const dieSideMm = Math.sqrt(dieAreaMm2);
  const dieThicknessMm = 0.775;
  const packageSideMm = Math.max(dieSideMm * 2.8, 15);
  const pcbSideMm = packageSideMm * 1.15;
  const pcbThicknessMm = 1.0;
  const substrateThicknessMm = 0.8;
  const ihsSideMm = packageSideMm * 0.92;
  const ihsThicknessMm = 0.9;
  const timMm = 0.05;
  const moldMm = 0.6;
  const totalHeightMm =
    pcbThicknessMm + 0.5 + substrateThicknessMm + dieThicknessMm + moldMm + timMm + ihsThicknessMm;

  const bgaPitchMm = dieSideMm > 10 ? 0.8 : 0.5;
  const bgaBallDiameterMm = bgaPitchMm * 0.5;
  const ballsPerSide = Math.floor(pcbSideMm / bgaPitchMm) - 2;
  const bgaBallCount = ballsPerSide * ballsPerSide;

  return {
    dieSideMm: round2(dieSideMm),
    dieThicknessMm,
    packageSideMm: round2(packageSideMm),
    pcbSideMm: round2(pcbSideMm),
    pcbThicknessMm,
    substrateThicknessMm,
    ihsSideMm: round2(ihsSideMm),
    ihsThicknessMm,
    totalHeightMm: round2(totalHeightMm),
    bgaPitchMm,
    bgaBallDiameterMm,
    bgaBallCount,
    bumpPitchMm: processNm < 10 ? 0.04 : 0.08,
    processNm,
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Convert architecture block layout to die-local mm coords */
export function blockToDieMm(
  block: EditableBlock,
  dieSideMm: number,
  allBlocks: EditableBlock[]
) {
  const minX = Math.min(...allBlocks.map((b) => b.x));
  const minY = Math.min(...allBlocks.map((b) => b.y));
  const maxX = Math.max(...allBlocks.map((b) => b.x + b.width));
  const maxY = Math.max(...allBlocks.map((b) => b.y + b.height));
  const lw = maxX - minX || 1;
  const lh = maxY - minY || 1;
  const margin = dieSideMm * 0.06;
  const usable = dieSideMm - margin * 2;

  return {
    xMm: round2(margin + ((block.x - minX) / lw) * usable + ((block.width / lw) * usable) / 2 - dieSideMm / 2),
    zMm: round2(margin + ((block.y - minY) / lh) * usable + ((block.height / lh) * usable) / 2 - dieSideMm / 2),
    wMm: round2((block.width / lw) * usable * 0.92),
    dMm: round2((block.height / lh) * usable * 0.92),
  };
}

/** Inverse: die mm center → floorplan layout x/y */
export function mmCenterToBlockXY(
  xMm: number,
  zMm: number,
  block: EditableBlock,
  dieSideMm: number,
  allBlocks: EditableBlock[]
) {
  const minX = Math.min(...allBlocks.map((b) => b.x));
  const minY = Math.min(...allBlocks.map((b) => b.y));
  const maxX = Math.max(...allBlocks.map((b) => b.x + b.width));
  const maxY = Math.max(...allBlocks.map((b) => b.y + b.height));
  const lw = maxX - minX || 1;
  const lh = maxY - minY || 1;
  const margin = dieSideMm * 0.06;
  const usable = dieSideMm - margin * 2;
  const wMm = (block.width / lw) * usable * 0.92;
  const dMm = (block.height / lh) * usable * 0.92;

  const relX = (xMm + dieSideMm / 2 - margin - wMm / 2) / usable;
  const relZ = (zMm + dieSideMm / 2 - margin - dMm / 2) / usable;

  return {
    x: round2(minX + relX * lw),
    y: round2(minY + relZ * lh),
  };
}
