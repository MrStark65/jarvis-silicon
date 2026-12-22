"use client";

import dynamic from "next/dynamic";
import { Box, Crosshair, Layers3, Upload } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  inspectMaskLayout, layerId, readProcessStack, sliceIntervals,
  type Bounds, type LayoutLayer, type LayoutShape, type MaskLayout, type Point, type ProcessStack,
} from "@/lib/layout";

const StackScene = dynamic(() => import("./StackScene"), { ssr: false });
const layerColors = ["#d4a666", "#70a7c6", "#9aa3bf", "#9ab784", "#c88783", "#b69acf"];
const button = "rounded border border-[var(--panel-border)] px-3 py-1.5 text-sm hover:border-accent disabled:cursor-not-allowed disabled:opacity-40";
const field = "min-w-0 rounded border border-[var(--panel-border)] bg-background px-2 py-1.5 text-sm text-foreground";
const format = (value: number) => Number(value.toPrecision(8)).toString();
type View = "top" | "3d" | "section";
type PaintedLayer = LayoutLayer & { color: string; title: string };

function pathData(shape: LayoutShape) {
  return [shape.hull, ...shape.holes]
    .map(ring => `M${ring.map(([x, y]) => `${x},${-y}`).join("L")}Z`)
    .join("");
}

function TopView({ layers, bounds, picked, onPick, sectionY }: {
  layers: PaintedLayer[];
  bounds: Bounds;
  picked: number | null;
  onPick: (id: number) => void;
  sectionY: number;
}) {
  const clipId = useId();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>([0, 0]);
  const [left, bottom, right, top] = bounds;
  const width = Math.max(right - left, 1) / zoom;
  const height = Math.max(top - bottom, 1) / zoom;
  const x = (left + right - width) / 2 + pan[0];
  const y = (-top - bottom - height) / 2 + pan[1];

  return (
    <div className="relative size-full">
      <svg className="size-full" viewBox={`${x} ${y} ${width} ${height}`} aria-label="Top view of layout">
        <defs>
          <clipPath id={clipId}><rect x={left} y={-top} width={right - left} height={top - bottom} /></clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {layers.map(layer => (
            <g key={layer.key} fill={layer.color} stroke={layer.color} fillOpacity={0.54}>
              {layer.shapes.map(shape => (
                <path
                  key={shape.id}
                  d={pathData(shape)}
                  className="cursor-crosshair"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={shape.id === picked ? 1.8 : 0.45}
                  stroke={shape.id === picked ? "white" : undefined}
                  fillRule="evenodd"
                  onClick={() => onPick(shape.id)}
                />
              ))}
            </g>
          ))}
        </g>
        <line x1={left} x2={right} y1={-sectionY} y2={-sectionY} stroke="#d7dbe3"
          strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity=".6" pointerEvents="none" />
      </svg>
      <div className="absolute bottom-3 right-3 flex gap-1 bg-background/90 p-1">
        <button className={button} onClick={() => setZoom(Math.min(zoom * 1.6, 100))} aria-label="Zoom in">+</button>
        <button className={button} onClick={() => setZoom(Math.max(zoom / 1.6, 0.4))} aria-label="Zoom out">−</button>
        <button className={button} onClick={() => setPan([pan[0] - width / 4, pan[1]])} aria-label="Pan left">←</button>
        <button className={button} onClick={() => setPan([pan[0] + width / 4, pan[1]])} aria-label="Pan right">→</button>
        <button className={button} onClick={() => setPan([pan[0], pan[1] - height / 4])} aria-label="Pan up">↑</button>
        <button className={button} onClick={() => setPan([pan[0], pan[1] + height / 4])} aria-label="Pan down">↓</button>
        <button className={button} onClick={() => { setZoom(1); setPan([0, 0]); }}>Fit</button>
      </div>
    </div>
  );
}

export default function LayoutExplorer() {
  const [file, setFile] = useState<File | null>(null);
  const [layout, setLayout] = useState<MaskLayout | null>(null);
  const [stack, setStack] = useState<ProcessStack | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [stackError, setStackError] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<number | null>(null);
  const [view, setView] = useState<View>("top");
  const [regionValues, setRegionValues] = useState(["", "", "", ""]);
  const [sectionOffset, setSectionOffset] = useState(0.5);
  const [exaggeration, setExaggeration] = useState(1);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function load(source: File, cell?: string, region?: Bounds) {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setPending(true);
    setError("");
    try {
      const result = await inspectMaskLayout(source, cell, region, controller.signal);
      if (controller.signal.aborted) return;
      const top = result.topCells.find(item => item.name === result.cell);
      setLayout(result);
      setRegionValues((result.region ?? top?.bounds ?? []).map(String));
      setHidden(new Set());
      setPicked(null);
      setSectionOffset(0.5);
      setView("top");
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Layout import failed.");
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  async function loadStack(source: File) {
    setStackError("");
    try {
      if (source.size > 1024 * 1024) throw new Error("Stack JSON must be 1 MiB or smaller.");
      setStack(readProcessStack(await source.text()));
    } catch (err) {
      setStackError(err instanceof Error ? err.message : "Stack import failed.");
    }
  }

  function applyRegion(event: FormEvent) {
    event.preventDefault();
    if (!file || !layout?.cell) return;
    if (regionValues.some(value => !/^-?\d+$/.test(value)) || regionValues.length !== 4) {
      setError("Enter four integer coordinates in layout database units.");
      return;
    }
    void load(file, layout.cell, regionValues.map(Number) as Bounds);
  }

  const bounds = layout?.region ?? layout?.topCells.find(item => item.name === layout.cell)?.bounds;
  const center = useMemo<Point>(() => bounds
    ? [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2] : [0, 0], [bounds]);
  const dbu = layout?.dbuUm ?? 1;
  const sectionY = bounds ? bounds[1] + sectionOffset * (bounds[3] - bounds[1]) : 0;
  const stackById = useMemo(() => new Map(stack?.layers.map(layer => [layerId(layer), layer])), [stack]);
  const layers = useMemo<PaintedLayer[]>(() => (layout?.layers ?? []).map((layer, index) => {
    const entry = stackById.get(layerId(layer));
    return { ...layer, color: entry?.color ?? layerColors[index % layerColors.length],
      title: entry?.name || layer.name || `Layer ${layerId(layer)}` };
  }), [layout, stackById]);
  const visible = useMemo(() => layers.filter(layer => !hidden.has(layer.key)), [layers, hidden]);
  const mapped = useMemo(() => visible.flatMap(layer => {
    const entry = stackById.get(layerId(layer));
    return entry ? [{ ...layer, stack: entry }] : [];
  }), [visible, stackById]);
  const selectedLayer = visible.find(layer => layer.shapes.some(shape => shape.id === picked));
  const selected = selectedLayer?.shapes.find(shape => shape.id === picked);
  const selectedStack = selectedLayer && stackById.get(layerId(selectedLayer));
  const sectionRects = useMemo(() => view === "section" && bounds
    ? mapped.flatMap(layer => layer.shapes.flatMap(shape => sliceIntervals(shape, sectionY)
      .map(([x1, x2], index) => ({
        x1: Math.max(x1, bounds[0]), x2: Math.min(x2, bounds[2]),
        index, shape, entry: layer.stack, color: layer.color,
      }))
      .filter(rect => rect.x1 < rect.x2)))
    : [], [view, mapped, bounds, sectionY]);
  const zScale = exaggeration / dbu;
  const zMin = mapped.reduce((min, layer) => Math.min(min, layer.stack.zUm), Infinity);
  const zMax = mapped.reduce((max, layer) => Math.max(max, layer.stack.zUm + layer.stack.thicknessUm), -Infinity);

  return (
    <main className="mx-auto max-w-[1680px] space-y-4 px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Layout Explorer</h1>
          <p className="mt-1 text-sm text-zinc-400">Inspect mask geometry from GDSII and OASIS files.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className={`${button} inline-flex cursor-pointer items-center gap-2`}>
            <Upload size={15} /> Open layout
            <input className="sr-only" type="file" accept=".gds,.gdsii,.oas,.oasis" onChange={event => {
              const source = event.target.files?.[0];
              event.target.value = "";
              if (!source) return;
              if (source.size > 16 * 1024 * 1024) { setError("Layout files must be 16 MiB or smaller."); return; }
              setFile(source);
              setLayout(null);
              void load(source);
            }} />
          </label>
          <label className={`${button} inline-flex cursor-pointer items-center gap-2`}>
            <Layers3 size={15} /> Load process stack
            <input className="sr-only" type="file" accept=".json,application/json" onChange={event => {
              const source = event.target.files?.[0];
              event.target.value = "";
              if (source) void loadStack(source);
            }} />
          </label>
        </div>
      </header>

      {(error || stackError) && <p role="alert" className="rounded border border-red-800 px-3 py-2 text-sm text-red-300">{error || stackError}</p>}
      {pending && <p role="status" className="text-sm text-accent">Reading {file?.name}…</p>}

      {layout && <div className="flex flex-wrap items-center gap-3 rounded border border-[var(--panel-border)] px-3 py-2 text-sm">
        <span className="break-all font-mono text-zinc-300">{file?.name}</span>
        <label className="flex items-center gap-2 text-zinc-400">
          Top cell
          <select aria-label="Top cell" className={field} disabled={pending} value={layout.cell ?? ""}
            onChange={event => { if (file) void load(file, event.target.value); }}>
            {!layout.cell && <option value="" disabled>Select cell</option>}
            {layout.topCells.map(cell => <option key={cell.name}>{cell.name}</option>)}
          </select>
        </label>
        <span className="font-mono text-zinc-400">{format(dbu)} µm / DBU</span>
        {layout.cell && !layout.regionRequired && <span className="text-zinc-400">{layout.shapeCount.toLocaleString()} shapes</span>}
      </div>}

      {layout?.cell && <form onSubmit={applyRegion} className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-zinc-400">Region (DBU)</span>
        {["Min X", "Min Y", "Max X", "Max Y"].map((label, index) => (
          <input key={label} aria-label={label} placeholder={label} className={`${field} w-24 font-mono`}
            value={regionValues[index] ?? ""} onChange={event => {
              const value = event.target.value;
              setRegionValues(values => Array.from({ length: 4 }, (_, i) => i === index ? value : values[i] ?? ""));
            }} />
        ))}
        <button className={button} disabled={pending}>Load region</button>
        {layout.region && <button type="button" className={button} disabled={pending}
          onClick={() => { if (file && layout.cell) void load(file, layout.cell); }}>Clear region</button>}
      </form>}

      <div className="grid overflow-hidden rounded-xl border border-[var(--panel-border)] lg:grid-cols-[215px_minmax(0,1fr)_240px]">
        <aside className="max-h-[72vh] overflow-auto border-b border-[var(--panel-border)] bg-panel p-4 lg:border-r lg:border-b-0">
          <h2 className="font-medium">Layers</h2>
          {!layers.length && <p className="mt-3 text-sm text-zinc-500">Layers appear after import.</p>}
          {layers.map(layer => (
            <label key={layer.key} className="mt-2 flex cursor-pointer items-start gap-2 rounded p-1.5 text-sm hover:bg-white/5">
              <input type="checkbox" className="mt-1 accent-amber-400" checked={!hidden.has(layer.key)}
                onChange={() => setHidden(previous => {
                  const next = new Set(previous);
                  if (next.has(layer.key)) next.delete(layer.key); else next.add(layer.key);
                  return next;
                })} />
              <span className="mt-1.5 size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: layer.color }} />
              <span className="min-w-0 break-words">
                {layer.title}
                <span className="block font-mono text-xs text-zinc-400">{layerId(layer)} · {layer.shapes.length}</span>
              </span>
            </label>
          ))}
        </aside>

        <section className="min-w-0 bg-[#080a0e]">
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--panel-border)] bg-panel px-3 py-2">
            {([["top", "Top"], ["3d", "3D"], ["section", "Section"]] as const).map(([id, label]) => (
              <button key={id} className={`${button} ${view === id ? "eda-tab-active" : ""}`}
                aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-xs text-zinc-400">
              Vertical scale
              <select className={field} value={exaggeration} disabled={view === "top"} onChange={event => setExaggeration(Number(event.target.value))}>
                {[1, 5, 20, 100].map(value => <option key={value} value={value}>{value}×</option>)}
              </select>
            </label>
          </div>
          <div className="relative h-[min(62vh,720px)] min-h-[360px]">
            {!layout?.shapeCount || !bounds ? (
              <div className="grid size-full place-content-center px-8 text-center text-zinc-400">
                <Box size={34} className="mx-auto mb-3 text-zinc-500" />
                <p>{layout?.regionRequired ? "This cell or region exceeds the browser geometry limit. Enter a smaller region above."
                  : layout?.cell ? "No polygon geometry in this selection."
                  : layout ? "Select a top cell to inspect." : "Open a GDSII or OASIS file to inspect its geometry."}</p>
              </div>
            ) : view === "top" ? (
              <TopView key={`${file?.name}:${layout.cell}:${bounds.join(",")}`} layers={visible} bounds={bounds} picked={picked} onPick={setPicked} sectionY={sectionY} />
            ) : !mapped.length ? (
              <div className="grid size-full place-content-center px-8 text-center text-zinc-400">
                Load a process stack with height and thickness for at least one visible layer.
              </div>
            ) : view === "3d" ? (
              <StackScene layers={mapped} center={center} dbuUm={dbu} bounds={bounds}
                exaggeration={exaggeration} selected={picked} onSelect={setPicked} />
            ) : !sectionRects.length ? (
              <p className="grid size-full place-content-center px-8 text-center text-sm text-zinc-400">
                No visible shapes cross this section. Move Section Y to a different position.
              </p>
            ) : (
              <svg className="size-full p-4" viewBox={`${bounds[0]} 0 ${Math.max(1, bounds[2] - bounds[0])} ${(zMax - zMin) * zScale}`} aria-label="Layout cross-section">
                {sectionRects.map(({ x1, x2, index, shape, entry, color }) => (
                  <rect key={`${shape.id}:${index}`} x={x1} y={(zMax - entry.zUm - entry.thicknessUm) * zScale}
                    width={x2 - x1} height={entry.thicknessUm * zScale} fill={color}
                    stroke={picked === shape.id ? "white" : "none"} strokeWidth={1}
                    vectorEffect="non-scaling-stroke" className="cursor-crosshair" onClick={() => setPicked(shape.id)} />
                ))}
              </svg>
            )}
          </div>
          {bounds && layout?.shapeCount ? <label className="flex items-center gap-3 border-t border-[var(--panel-border)] px-4 py-3 text-xs text-zinc-400">
            <Crosshair size={15} className="shrink-0" /> Section Y
            <input aria-label="Section Y" type="range" min={0} max={0.9999} step={0.0001}
              className="min-w-0 grow accent-amber-400" value={sectionOffset}
              onChange={event => setSectionOffset(Number(event.target.value))} />
            <span className="font-mono">{format(sectionY * dbu)} µm</span>
          </label> : null}
        </section>

        <aside className="space-y-4 border-t border-[var(--panel-border)] bg-panel p-4 lg:border-t-0 lg:border-l">
          <div>
            <h2 className="font-medium">Properties</h2>
            {selected && selectedLayer ? (
              <dl className="mt-3 space-y-2 break-words text-sm text-zinc-300">
                <div><dt className="text-zinc-500">Layer</dt><dd>{selectedLayer.title} · {layerId(selectedLayer)}</dd></div>
                <div><dt className="text-zinc-500">Source cell</dt><dd className="font-mono">{selected.sourceCell}</dd></div>
                <div><dt className="text-zinc-500">Bounds (µm)</dt><dd className="font-mono">{selected.bounds.map(value => format(value * dbu)).join(", ")}</dd></div>
                <div><dt className="text-zinc-500">Bounds (DBU)</dt><dd className="font-mono">{selected.bounds.join(", ")}</dd></div>
                <div><dt className="text-zinc-500">Width × height (µm)</dt><dd className="font-mono">{format((selected.bounds[2] - selected.bounds[0]) * dbu)} × {format((selected.bounds[3] - selected.bounds[1]) * dbu)}</dd></div>
                <div><dt className="text-zinc-500">Polygon area</dt><dd className="font-mono">{format(selected.areaDbu2 * dbu ** 2)} µm²</dd></div>
                <div><dt className="text-zinc-500">Vertical position and thickness</dt>
                  <dd>{selectedStack ? `${selectedStack.zUm} µm · ${selectedStack.thicknessUm} µm` : "Unknown"}</dd></div>
              </dl>
            ) : <p className="mt-2 text-sm text-zinc-400">Select a shape to see its source and dimensions.</p>}
          </div>
          <div className="border-t border-[var(--panel-border)] pt-4 text-sm">
            <h2 className="font-medium">Process stack</h2>
            {stack ? <>
              <p className="mt-2 break-words">{stack.process}</p>
              <p className="mt-1 break-all text-zinc-400">{stack.source}</p>
              <button className={`${button} mt-2`} onClick={() => { setStack(null); setStackError(""); }}>Remove stack</button>
            </> : <p className="mt-2 text-zinc-400">Load authorized layer heights and thicknesses to enable the vertical views.</p>}
            {mapped.length < visible.length && <p className="mt-2 text-xs text-zinc-400">
              {visible.length - mapped.length} visible layers have unknown vertical dimensions and appear in Top only.
            </p>}
            {view !== "top" && exaggeration !== 1 && <p className="mt-2 font-mono text-xs text-accent">Z exaggerated {exaggeration}×</p>}
          </div>
        </aside>
      </div>
    </main>
  );
}
