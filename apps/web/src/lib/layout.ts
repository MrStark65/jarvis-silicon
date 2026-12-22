export type Point = [number, number];
export type Bounds = [number, number, number, number];

export interface LayoutShape {
  id: number;
  sourceCell: string;
  bounds: Bounds;
  areaDbu2: number;
  hull: Point[];
  holes: Point[][];
}

export interface LayoutLayer {
  key: string;
  layer: number;
  datatype: number;
  name: string;
  shapes: LayoutShape[];
}

export interface MaskLayout {
  dbuUm: number;
  topCells: { name: string; bounds: Bounds }[];
  cell: string | null;
  region: Bounds | null;
  layers: LayoutLayer[];
  shapeCount: number;
  regionRequired: boolean;
}

export interface StackLayer {
  layer: number;
  datatype: number;
  name: string;
  zUm: number;
  thicknessUm: number;
  color?: string;
}

export interface ProcessStack {
  process: string;
  source: string;
  layers: StackLayer[];
}

export const layerId = (layer: { layer: number; datatype: number }) =>
  `${layer.layer}/${layer.datatype}`;

export function readProcessStack(text: string): ProcessStack {
  const stack = JSON.parse(text) as ProcessStack | null;
  if (!stack || typeof stack.process !== "string" || !stack.process.trim() ||
    typeof stack.source !== "string" || !stack.source.trim() ||
    !Array.isArray(stack.layers) || !stack.layers.length) {
    throw new Error("The stack needs a process name, a source, and at least one layer.");
  }

  const ids = new Set<string>();
  for (const layer of stack.layers) {
    if (!layer || !Number.isSafeInteger(layer.layer) || layer.layer < 0 ||
      !Number.isSafeInteger(layer.datatype) || layer.datatype < 0 ||
      typeof layer.name !== "string" || !layer.name.trim() ||
      !Number.isFinite(layer.zUm) || !Number.isFinite(layer.thicknessUm) ||
      layer.thicknessUm <= 0 || !Number.isFinite(layer.zUm + layer.thicknessUm) ||
      layer.zUm + layer.thicknessUm <= layer.zUm ||
      (layer.color !== undefined && (typeof layer.color !== "string" || !/^#[\da-f]{6}$/i.test(layer.color)))) {
      throw new Error("Each layer needs a layer number, datatype, name, finite zUm, and positive thicknessUm. Colors use #RRGGBB.");
    }
    const id = layerId(layer);
    if (ids.has(id)) throw new Error(`The stack repeats layer ${id}.`);
    ids.add(id);
  }
  return stack;
}

// Use a half-open edge test to count a shared vertex only once. Pairing the
// intersections from all contours implements the same even-odd fill as the top view.
export function sliceIntervals(shape: LayoutShape, y: number): [number, number][] {
  if (y < shape.bounds[1] || y >= shape.bounds[3]) return [];
  const intersections: number[] = [];
  for (const ring of [shape.hull, ...shape.holes]) {
    ring.forEach(([x, startY], index) => {
      const [endX, endY] = ring[(index + 1) % ring.length];
      if ((startY <= y && y < endY) || (endY <= y && y < startY)) {
        intersections.push(x + (y - startY) * (endX - x) / (endY - startY));
      }
    });
  }
  intersections.sort((a, b) => a - b);
  const sections: [number, number][] = [];
  for (let i = 0; i + 1 < intersections.length; i += 2) {
    if (intersections[i] < intersections[i + 1]) sections.push([intersections[i], intersections[i + 1]]);
  }
  return sections;
}

export async function inspectMaskLayout(file: File, cell?: string, region?: Bounds, signal?: AbortSignal) {
  const query = new URLSearchParams({ filename: file.name });
  if (cell) query.set("cell", cell);
  region?.forEach(value => query.append("region", String(value)));
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";
  const response = await fetch(`${api}/api/v1/layouts/inspect?${query}`, {
    method: "POST", body: file, signal, cache: "no-store",
    headers: { "Content-Type": "application/octet-stream" },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(typeof data?.detail === "string" ? data.detail : `Import failed (HTTP ${response.status}).`);
  }
  return response.json() as Promise<MaskLayout>;
}
