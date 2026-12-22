"use client";

import { useState, useMemo, useCallback, Suspense, useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import * as THREE from "three";
import {
  Plus,
  Trash2,
  Download,
  Layers,
  Ruler,
  Move,
  Eye,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Info,
} from "lucide-react";
import type { ChipArchitecture, ChipSpec, SimulationMetrics, FloorplanSuggestResponse } from "@/lib/api";
import { api } from "@/lib/api";
import { PhotorealPackageScene, type LayerVisibility } from "./chip3d/PhotorealPackageScene";
import { SceneErrorBoundary } from "./chip3d/SceneErrorBoundary";
import {
  computePackageDimensions,
  blockToDieMm,
  mmCenterToBlockXY,
  ADDABLE_TYPES,
  type EditableBlock,
  type AddableType,
} from "./chip3d/constants";
import { LAYER_STACK, REALISM_LIMITS, layersForStep } from "./chip3d/layerStack";

interface ChipPackageViewerProps {
  architecture: ChipArchitecture;
  spec: ChipSpec;
  simulation: SimulationMetrics;
}

const TYPE_LABELS: Record<string, string> = {
  cpu: "CPU Core",
  npu: "NPU Accelerator",
  tensor_core: "Tensor Core",
  memory_controller: "Memory Controller",
  cache: "L3 Cache",
  noc: "Network-on-Chip",
  isp: "Image Signal Processor",
  pcie: "PCIe Controller",
  usb: "USB 3.2",
  ethernet: "Ethernet MAC",
  security: "Security Engine",
};

export default function ChipPackageViewer({
  architecture,
  spec,
  simulation,
}: ChipPackageViewerProps) {
  const [blocks, setBlocks] = useState<EditableBlock[]>(
    architecture.blocks.map((b) => ({ ...b }))
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(true);
  const [assemblyStep, setAssemblyStep] = useState(LAYER_STACK.length - 1);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<FloorplanSuggestResponse | null>(null);
  const [showLimits, setShowLimits] = useState(false);
  const playRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const dims = useMemo(
    () => computePackageDimensions(architecture.total_area_mm2, spec.process_nm),
    [architecture.total_area_mm2, spec.process_nm]
  );

  const layers = useMemo(() => layersForStep(assemblyStep), [assemblyStep]);
  const selectedBlock = blocks.find((b) => b.id === selectedId);

  const playAssembly = useCallback(() => {
    setIsPlaying(true);
    setAssemblyStep(-1);
    let step = -1;
    playRef.current = setInterval(() => {
      step += 1;
      setAssemblyStep(step);
      if (step >= LAYER_STACK.length - 1) {
        if (playRef.current) clearInterval(playRef.current);
        setIsPlaying(false);
      }
    }, 700);
  }, []);

  const stopAssembly = useCallback(() => {
    if (playRef.current) clearInterval(playRef.current);
    setIsPlaying(false);
  }, []);

  useEffect(() => () => {
    if (playRef.current) clearInterval(playRef.current);
  }, []);

  const addBlock = (type: AddableType) => {
    const id = Math.random().toString(36).slice(2, 10);
    setBlocks((prev) => [
      ...prev,
      {
        id,
        type,
        label: TYPE_LABELS[type] || type,
        x: 300 + Math.random() * 80,
        y: 200 + Math.random() * 80,
        width: 100,
        height: 80,
        power_mw: 200,
        area_mm2: 0.5,
      },
    ]);
    setSelectedId(id);
    setEditMode(true);
  };

  const deleteBlock = () => {
    if (!selectedId) return;
    setBlocks((prev) => prev.filter((b) => b.id !== selectedId));
    setSelectedId(null);
  };

  const updateBlock = (field: keyof EditableBlock, value: number) => {
    if (!selectedId) return;
    setBlocks((prev) =>
      prev.map((b) => (b.id === selectedId ? { ...b, [field]: value } : b))
    );
  };

  const handleBlockDrag = useCallback(
    (id: string, xMm: number, zMm: number) => {
      const block = blocks.find((b) => b.id === id);
      if (!block) return;
      const { x, y } = mmCenterToBlockXY(xMm, zMm, block, dims.dieSideMm, blocks);
      setBlocks((prev) =>
        prev.map((b) => (b.id === id ? { ...b, x, y } : b))
      );
    },
    [blocks, dims.dieSideMm]
  );

  const applyAiSuggestion = (s: FloorplanSuggestResponse["suggestions"][0]) => {
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== s.block_id) return b;
        return {
          ...b,
          ...(s.x != null ? { x: s.x } : {}),
          ...(s.y != null ? { y: s.y } : {}),
          ...(s.width != null ? { width: s.width } : {}),
          ...(s.height != null ? { height: s.height } : {}),
        };
      })
    );
    setSelectedId(s.block_id);
  };

  const fetchAiSuggestions = async () => {
    setAiLoading(true);
    try {
      const result = await api.suggestFloorplan(spec, blocks, architecture.total_area_mm2);
      setAiResult(result);
    } catch {
      setAiResult({
        summary: "AI unavailable — using local heuristics.",
        suggestions: [],
        source: "offline",
      });
    } finally {
      setAiLoading(false);
    }
  };

  const exportGLB = useCallback(() => {
    const exporter = new GLTFExporter();
    const group = new THREE.Group();
    group.name = spec.name;
    const s = 0.1;
    const dieSide = dims.dieSideMm * s;
    const dieGeo = new THREE.BoxGeometry(dieSide, dims.dieThicknessMm * s, dieSide);
    const dieMesh = new THREE.Mesh(
      dieGeo,
      new THREE.MeshStandardMaterial({ color: 0x0a0818, roughness: 0.15, metalness: 0 })
    );
    dieMesh.name = "SiliconDie";
    group.add(dieMesh);
    blocks.forEach((block) => {
      const pos = blockToDieMm(block, dims.dieSideMm, blocks);
      const geo = new THREE.BoxGeometry(pos.wMm * s, dims.dieThicknessMm * s * 0.12, pos.dMm * s);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1e3a8a }));
      mesh.name = block.label;
      mesh.position.set(pos.xMm * s, dims.dieThicknessMm * s * 0.5, pos.zMm * s);
      group.add(mesh);
    });
    exporter.parse(
      group,
      (result) => {
        const blob = new Blob([result as ArrayBuffer], { type: "model/gltf-binary" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${spec.name.replace(/\s+/g, "-")}.glb`;
        a.click();
        URL.revokeObjectURL(url);
      },
      (err) => console.error("GLB export failed:", err),
      { binary: true }
    );
  }, [blocks, dims, spec.name]);

  return (
    <div className="eda-panel rounded-lg overflow-hidden flex flex-col h-[780px]">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#1e2230] bg-[#0a0b0f]">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-[#6b7280] uppercase tracking-widest">Package Editor</span>
          <span className="text-[#1e2230]">|</span>
          <span className="text-xs font-mono text-[#e8a838]">{spec.name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setEditMode(!editMode)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono border transition-colors ${
              editMode ? "eda-tab-active border" : "border-[#1e2230] text-[#9ca3af] hover:text-[#e8e6e3]"
            }`}
          >
            <Move className="w-3 h-3" /> MOVE
          </button>
          <button
            onClick={fetchAiSuggestions}
            disabled={aiLoading}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono border border-[#1e2230] text-[#9ca3af] hover:text-[#e8a838] hover:border-[#e8a838]/40 disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3" />
            {aiLoading ? "ANALYZING…" : "AI SUGGEST"}
          </button>
          <button
            onClick={exportGLB}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-mono border border-[#1e2230] text-[#9ca3af] hover:text-[#e8e6e3]"
          >
            <Download className="w-3 h-3" /> GLB
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Outliner — layer stack */}
        <div className="w-52 shrink-0 border-r border-[#1e2230] flex flex-col bg-[#0a0b0f]">
          <div className="px-3 py-2 border-b border-[#1e2230] text-[10px] font-mono text-[#6b7280] uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3 h-3" /> Stack Order
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {LAYER_STACK.map((layer) => {
              const active = layer.order <= assemblyStep;
              return (
                <button
                  key={layer.key}
                  onClick={() => setAssemblyStep(layer.order)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left text-[10px] font-mono transition-colors ${
                    active ? "bg-[#e8a838]/10 text-[#e8a838] border border-[#e8a838]/25" : "text-[#6b7280] hover:bg-[#12141c]"
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? layer.color : "#2a2d38" }}
                  />
                  <span className="truncate">{layer.short}</span>
                  <span className="ml-auto text-[#4b5563]">{layer.order + 1}</span>
                </button>
              );
            })}
          </div>

          <div className="p-2 border-t border-[#1e2230]">
            <button
              onClick={() => setShowLimits(!showLimits)}
              className="flex items-center gap-1 w-full text-[10px] font-mono text-[#6b7280] hover:text-[#9ca3af]"
            >
              {showLimits ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <Info className="w-3 h-3" /> Realism limits
            </button>
            {showLimits && (
              <div className="mt-2 space-y-2 max-h-36 overflow-y-auto">
                {REALISM_LIMITS.map((l) => (
                  <div key={l.title} className="text-[9px] text-[#6b7280] leading-relaxed">
                    <div className="text-[#9ca3af] font-medium">{l.title}</div>
                    {l.detail}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Viewport */}
        <div className="flex-1 relative eda-viewport min-w-0">
          <SceneErrorBoundary>
            <Canvas
              shadows="percentage"
              camera={{ position: [1.8, 1.4, 2.2], fov: 28, near: 0.01, far: 50 }}
              gl={{
                antialias: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.35,
                powerPreference: "high-performance",
              }}
              onPointerMissed={() => setSelectedId(null)}
            >
              <Suspense
                fallback={
                  <Html center>
                    <div className="text-[#9ca3af] text-xs font-mono bg-black/90 px-4 py-2 rounded border border-[#1e2230]">
                      Initializing renderer…
                    </div>
                  </Html>
                }
              >
                <PhotorealPackageScene
                  blocks={blocks}
                  dims={dims}
                  chipName={spec.name}
                  layers={layers}
                  selectedId={selectedId}
                  editMode={editMode}
                  assemblyStep={assemblyStep}
                  explodeFactor={explodeFactor}
                  onSelectBlock={setSelectedId}
                  onBlockDrag={handleBlockDrag}
                  onDragStart={() => setDragging(true)}
                  onDragEnd={() => setDragging(false)}
                />
              </Suspense>
              <OrbitControls
                enablePan
                enableZoom
                enabled={!dragging}
                minDistance={0.8}
                maxDistance={6}
                autoRotate={!editMode && !dragging && !isPlaying}
                autoRotateSpeed={0.2}
                target={[0, 0.2, 0]}
                maxPolarAngle={Math.PI / 2.05}
                minPolarAngle={0.2}
              />
            </Canvas>
          </SceneErrorBoundary>

          <div className="absolute bottom-3 left-3 font-mono text-[10px] text-[#6b7280] bg-black/70 px-2 py-1 rounded border border-[#1e2230]">
            {simulation.heat_c}°C · {spec.power_w}W · {spec.process_nm}nm
          </div>
          {editMode && (
            <div className="absolute top-3 left-3 font-mono text-[10px] text-[#e8a838] bg-black/70 px-2 py-1 rounded border border-[#e8a838]/30">
              Drag selected block on die (X/Z)
            </div>
          )}
        </div>

        {/* Properties */}
        <div className="w-64 shrink-0 border-l border-[#1e2230] flex flex-col bg-[#0a0b0f] overflow-y-auto">
          {/* Dimensions */}
          <div className="p-3 border-b border-[#1e2230]">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#6b7280] uppercase mb-2">
              <Ruler className="w-3 h-3" /> Dimensions (mm)
            </div>
            <div className="space-y-1 text-[10px] font-mono">
              {[
                ["Die", `${dims.dieSideMm}² × ${dims.dieThicknessMm}`],
                ["Package", `${dims.packageSideMm}²`],
                ["IHS", `${dims.ihsSideMm} × ${dims.ihsThicknessMm}`],
                ["Height", `${dims.totalHeightMm}`],
                ["BGA", `${dims.bgaBallCount} @ ${dims.bgaPitchMm}mm`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span className="text-[#6b7280]">{k}</span>
                  <span className="text-[#c4c4cc]">{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* AI suggestions */}
          {aiResult && (
            <div className="p-3 border-b border-[#1e2230]">
              <div className="text-[10px] font-mono text-[#e8a838] uppercase mb-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> AI · {aiResult.source}
              </div>
              <p className="text-[10px] text-[#9ca3af] mb-2 leading-relaxed">{aiResult.summary}</p>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {aiResult.suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => applyAiSuggestion(s)}
                    className="w-full text-left p-2 rounded border border-[#1e2230] hover:border-[#e8a838]/40 text-[9px] text-[#9ca3af] hover:text-[#e8e6e3] transition-colors"
                  >
                    <div className="text-[#e8a838] font-mono mb-0.5">{s.action.toUpperCase()}</div>
                    {s.reason}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Add components */}
          <div className="p-3 border-b border-[#1e2230]">
            <div className="text-[10px] font-mono text-[#6b7280] uppercase mb-2">Add Block</div>
            <div className="flex flex-wrap gap-1">
              {ADDABLE_TYPES.slice(0, 6).map((type) => (
                <button
                  key={type}
                  onClick={() => addBlock(type)}
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono border border-[#1e2230] text-[#9ca3af] hover:border-[#e8a838]/40 hover:text-[#e8a838]"
                >
                  <Plus className="w-2.5 h-2.5 inline mr-0.5" />
                  {type.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          {/* Selected block */}
          {selectedBlock && (
            <div className="p-3 border-b border-[#1e2230]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono text-[#e8e6e3]">{selectedBlock.label.split("(")[0].trim()}</span>
                <button onClick={deleteBlock} className="text-red-400/80 hover:text-red-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              {(["x", "y", "width", "height"] as const).map((field) => (
                <div key={field} className="mb-1.5">
                  <label className="text-[9px] font-mono text-[#6b7280] uppercase">{field}</label>
                  <input
                    type="number"
                    value={selectedBlock[field]}
                    onChange={(e) => updateBlock(field, Number(e.target.value))}
                    className="w-full mt-0.5 px-2 py-1 rounded bg-[#12141c] border border-[#1e2230] text-[#e8e6e3] text-[10px] font-mono"
                  />
                </div>
              ))}
              {(() => {
                const pos = blockToDieMm(selectedBlock, dims.dieSideMm, blocks);
                return (
                  <div className="text-[9px] font-mono text-[#6b7280] mt-1">
                    On-die: {pos.wMm}×{pos.dMm}mm @ ({pos.xMm}, {pos.zMm})
                  </div>
                );
              })()}
            </div>
          )}

          {/* Component list */}
          <div className="p-3 flex-1">
            <div className="text-[10px] font-mono text-[#6b7280] uppercase mb-2">
              Die Blocks ({blocks.length})
            </div>
            <div className="space-y-0.5">
              {blocks.map((b) => {
                const pos = blockToDieMm(b, dims.dieSideMm, blocks);
                return (
                  <button
                    key={b.id}
                    onClick={() => setSelectedId(b.id)}
                    className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded text-left text-[10px] font-mono transition-colors ${
                      selectedId === b.id
                        ? "bg-[#e8a838]/10 border border-[#e8a838]/30 text-[#e8a838]"
                        : "hover:bg-[#12141c] text-[#9ca3af]"
                    }`}
                  >
                    <GripVertical className="w-3 h-3 opacity-40" />
                    <span className="truncate flex-1">{b.label.split("(")[0].trim()}</span>
                    <span className="text-[#4b5563]">{pos.wMm}mm</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Assembly timeline */}
      <div className="border-t border-[#1e2230] px-3 py-2 eda-timeline-track">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            {isPlaying ? (
              <button onClick={stopAssembly} className="p-1.5 rounded eda-btn-primary">
                <Pause className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button onClick={playAssembly} className="p-1.5 rounded eda-btn-primary">
                <Play className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => { stopAssembly(); setAssemblyStep(LAYER_STACK.length - 1); setExplodeFactor(0); }}
              className="p-1.5 rounded border border-[#1e2230] text-[#9ca3af] hover:text-[#e8e6e3]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 flex items-center gap-1 overflow-x-auto">
            {LAYER_STACK.map((layer) => (
              <button
                key={layer.key}
                onClick={() => setAssemblyStep(layer.order)}
                className={`shrink-0 px-2 py-1 rounded text-[9px] font-mono border transition-colors ${
                  layer.order <= assemblyStep
                    ? "border-[#e8a838]/40 bg-[#e8a838]/10 text-[#e8a838]"
                    : "border-[#1e2230] text-[#4b5563]"
                }`}
              >
                {layer.short}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0 w-40">
            <Eye className="w-3 h-3 text-[#6b7280]" />
            <input
              type="range"
              min={0}
              max={100}
              value={explodeFactor * 100}
              onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
              className="flex-1 h-1 accent-[#e8a838]"
            />
            <span className="text-[9px] font-mono text-[#6b7280] w-6">{(explodeFactor * 100).toFixed(0)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
