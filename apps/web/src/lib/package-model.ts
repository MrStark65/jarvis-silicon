import { BoxGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

export const materials = {
  silicon: { color: "#586b94", metalness: 0.45, roughness: 0.28 },
  substrate: { color: "#245a4c", metalness: 0.12, roughness: 0.62 },
  copper: { color: "#cc8654", metalness: 0.53, roughness: 0.29 },
  solder: { color: "#a9b2bf", metalness: 0.6, roughness: 0.36 },
  epoxy: { color: "#453a48", metalness: 0.08, roughness: 0.7 },
  ceramic: { color: "#d6cbb4", metalness: 0.04, roughness: 0.48 },
} as const;

export type Material = keyof typeof materials;
export const dimensionFields = ["x_mm", "y_mm", "z_mm", "width_mm", "depth_mm", "thickness_mm"] as const;
export interface PackageLayer {
  name: string;
  kind: "solid" | "bga";
  material: Material;
  x_mm: number;
  y_mm: number;
  z_mm: number;
  width_mm: number;
  depth_mm: number;
  thickness_mm: number;
  rows?: number | null;
  columns?: number | null;
  pitch_mm?: number | null;
}

export interface PackageModel {
  name: string;
  layers: PackageLayer[];
}
export type DraftOperation = "generate" | "add" | "edit";

export function checkPackage(input: unknown): PackageModel {
  if (!input || typeof input !== "object") throw new Error("Choose a Jarvis package JSON file.");
  const model = input as PackageModel;
  const isName = (name: unknown): name is string => typeof name === "string" && !!name.trim() && name.trim().length <= 80;
  if (!isName(model.name) || !Array.isArray(model.layers) || !model.layers.length || model.layers.length > 16) {
    throw new Error("A model needs a name and between 1 and 16 layers.");
  }
  const layers = model.layers.map((layer, index) => {
    const at = `Layer ${index + 1}`;
    if (!layer || !isName(layer.name) || !Object.hasOwn(materials, layer.material) || !["solid", "bga"].includes(layer.kind)) {
      throw new Error(`${at} needs a name, a supported material, and a geometry type.`);
    }
    const size = (value: number) => Number.isFinite(value) && value >= 0.001 && value <= 200;
    if (![layer.width_mm, layer.depth_mm, layer.thickness_mm].every(size)
      || ![layer.x_mm, layer.y_mm, layer.z_mm].every(value => Number.isFinite(value) && Math.abs(value) <= 200)) {
      throw new Error(`${at} needs valid millimeter dimensions and offsets within the 200 mm limit.`);
    }
    const clean = { name: layer.name.trim(), kind: layer.kind, material: layer.material,
      x_mm: layer.x_mm, y_mm: layer.y_mm, z_mm: layer.z_mm, width_mm: layer.width_mm,
      depth_mm: layer.depth_mm, thickness_mm: layer.thickness_mm };
    if (layer.kind === "solid") return clean;
    const { rows, columns, pitch_mm: pitch } = layer;
    if (rows == null || columns == null || pitch == null || ![rows, columns].every(value => Number.isInteger(value) && value >= 1 && value <= 64)
      || !size(pitch) || pitch < layer.thickness_mm) {
      throw new Error(`${at} needs a 1–64 × 1–64 grid and pitch at least as large as the ball diameter.`);
    }
    if ((columns - 1) * pitch + layer.thickness_mm > layer.width_mm + 1e-8 ||
      (rows - 1) * pitch + layer.thickness_mm > layer.depth_mm + 1e-8) {
      throw new Error(`${at}'s ball grid exceeds its footprint.`);
    }
    return { ...clean, rows, columns, pitch_mm: pitch };
  });
  return { name: model.name.trim(), layers };
}

export async function draftPackage(prompt: string, operation: DraftOperation, current?: PackageModel, index?: number, provider = "gemini") {
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";
  const response = await fetch(`${api}/api/v1/package-models/draft`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, operation, current, provider, layer_index: index }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Unable to generate geometry.");
  return checkPackage(data);
}

export function ballCenters(layer: PackageLayer): [number, number][] {
  const rows = layer.rows ?? 1;
  const columns = layer.columns ?? 1;
  const pitch = layer.pitch_mm ?? 0;
  return Array.from({ length: rows * columns }, (_, i) => [
    (i % columns - (columns - 1) / 2) * pitch,
    (Math.floor(i / columns) - (rows - 1) / 2) * pitch,
  ]);
}

export async function exportPackageGlb(model: PackageModel) {
  const root = new Group();
  root.name = model.name;
  root.userData = { sourceUnits: "mm" };
  root.scale.setScalar(0.001);
  for (const layer of model.layers) {
    const group = new Group();
    group.name = layer.name;
    group.userData = layer;
    group.position.set(layer.x_mm, layer.z_mm, -layer.y_mm);
    const material = new MeshStandardMaterial(materials[layer.material]);
    const geometry = layer.kind === "solid"
      ? new BoxGeometry(layer.width_mm, layer.thickness_mm, layer.depth_mm)
      : new SphereGeometry(layer.thickness_mm / 2, 12, 8);
    const centers = layer.kind === "solid" ? [[0, 0]] : ballCenters(layer);
    for (const [x, y] of centers) {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, layer.thickness_mm / 2, -y);
      group.add(mesh);
    }
    root.add(group);
  }
  try {
    const output = await new GLTFExporter().parseAsync(root, { binary: true, trs: true });
    if (!(output instanceof ArrayBuffer)) throw new Error("The 3D export failed.");
    return output;
  } finally {
    const assets = new Set<Mesh["geometry"] | MeshStandardMaterial>();
    root.traverse(object => {
      if (object instanceof Mesh) {
        assets.add(object.geometry);
        assets.add(object.material);
      }
    });
    assets.forEach(asset => asset.dispose());
  }
}

export function exportPackageScad(model: PackageModel): string {
  const layers = model.layers.map((layer, i) => {
    const header = `translate([${layer.x_mm}, ${layer.y_mm}, ${layer.z_mm}]) color("${materials[layer.material].color}")`;
    const body = layer.kind === "solid"
      ? `translate([${-layer.width_mm / 2}, ${-layer.depth_mm / 2}, 0]) cube([${layer.width_mm}, ${layer.depth_mm}, ${layer.thickness_mm}]);`
      : `for (r = [0:${(layer.rows ?? 1) - 1}], c = [0:${(layer.columns ?? 1) - 1}])\n    translate([(c - ${((layer.columns ?? 1) - 1) / 2}) * ${layer.pitch_mm}, (r - ${((layer.rows ?? 1) - 1) / 2}) * ${layer.pitch_mm}, ${layer.thickness_mm / 2}]) sphere(d=${layer.thickness_mm}, $fn=32);`;
    return `module layer_${i + 1}() {\n  ${header}\n    ${body}\n}\nlayer_${i + 1}();`;
  });
  return "// Jarvis Silicon package assembly. Units: millimeters.\n\n" + layers.join("\n\n") + "\n";
}
