import type { LayerVisibility } from "./PhotorealPackageScene";

/** Bottom → top assembly order (real semiconductor build sequence) */
export const LAYER_STACK: {
  key: keyof LayerVisibility;
  label: string;
  short: string;
  order: number;
  color: string;
}[] = [
  { key: "pcb", label: "Printed Circuit Board", short: "PCB", order: 0, color: "#1a4d2e" },
  { key: "passives", label: "Passives (MLCC / Resistors)", short: "Passives", order: 1, color: "#334155" },
  { key: "bga", label: "BGA Solder Ball Array", short: "BGA", order: 2, color: "#a1a1aa" },
  { key: "substrate", label: "Organic Substrate", short: "Substrate", order: 3, color: "#3d2817" },
  { key: "bumps", label: "Microbump Array (C4)", short: "Bumps", order: 4, color: "#c9a227" },
  { key: "die", label: "Silicon Die + Logic Blocks", short: "Die", order: 5, color: "#0c0a14" },
  { key: "wires", label: "Gold Bond Wires", short: "Wires", order: 6, color: "#f5d060" },
  { key: "mold", label: "Epoxy Mold Compound", short: "Mold", order: 7, color: "#141210" },
  { key: "ihs", label: "IHS + TIM", short: "IHS", order: 8, color: "#8b8b8f" },
];

export const REALISM_LIMITS = [
  {
    title: "WebGL vs offline ray tracing",
    detail: "Browser uses real-time rasterization (~2M triangles). Blender Cycles traces billions of light paths — needed for per-pixel micro-detail.",
  },
  {
    title: "No displacement / scan maps",
    detail: "Real packages use 4K normal, roughness, and displacement maps from microscopy. We use procedural approximations.",
  },
  {
    title: "Screen resolution cap",
    detail: "Zoom in and you hit texture texel limits. For die-level pixels you need SEM imagery baked into UV maps.",
  },
  {
    title: "No path-traced caustics",
    detail: "Solder wetting, silicon thin-film iridescence, and anisotropic IHS need offline or RTX path tracing.",
  },
];

export function layersForStep(step: number): LayerVisibility {
  const vis = {} as LayerVisibility;
  LAYER_STACK.forEach(({ key, order }) => {
    vis[key] = order <= step;
  });
  return vis;
}

export function explodeOffset(order: number, factor: number): number {
  return order * factor * 0.14;
}
