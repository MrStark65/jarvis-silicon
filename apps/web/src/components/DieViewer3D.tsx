"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Environment, ContactShadows, Html, RoundedBox } from "@react-three/drei";
import type { ChipArchitecture, ChipSpec, SimulationMetrics } from "@/lib/api";

const ChipFloorplan2D = dynamic(() => import("./ChipFloorplan2D"), { ssr: false });

const BLOCK_COLORS: Record<string, string> = {
  cpu: "#2563eb",
  npu: "#0891b2",
  tensor_core: "#0d9488",
  memory_controller: "#db2777",
  noc: "#16a34a",
  cache: "#9333ea",
  isp: "#d97706",
  pcie: "#64748b",
  usb: "#78716c",
  ethernet: "#0284c7",
  security: "#dc2626",
  default: "#475569",
};

function heatColor(powerMw: number, maxPower: number): string {
  const t = Math.min(powerMw / maxPower, 1);
  return `hsl(${220 - t * 200}, 80%, ${45 + t * 15}%)`;
}

interface LayoutBlock {
  id: string;
  type: string;
  label: string;
  x: number;
  z: number;
  w: number;
  d: number;
  powerMw: number;
  height: number;
}

function computeLayout(architecture: ChipArchitecture, dieSize: number): LayoutBlock[] {
  const blocks = architecture.blocks;
  if (blocks.length === 0) return [];

  const minX = Math.min(...blocks.map((b) => b.x));
  const minY = Math.min(...blocks.map((b) => b.y));
  const maxX = Math.max(...blocks.map((b) => b.x + b.width));
  const maxY = Math.max(...blocks.map((b) => b.y + b.height));
  const layoutW = maxX - minX || 1;
  const layoutH = maxY - minY || 1;
  const maxPower = Math.max(...blocks.map((b) => b.power_mw || 100), 1);
  const margin = dieSize * 0.06;
  const usable = dieSize - margin * 2;

  return blocks.map((block) => {
    const powerMw = block.power_mw || 100;
    const nx = (block.x - minX) / layoutW;
    const ny = (block.y - minY) / layoutH;
    const nw = block.width / layoutW;
    const nd = block.height / layoutH;

    return {
      id: block.id,
      type: block.type,
      label: block.label,
      x: -dieSize / 2 + margin + nx * usable + (nw * usable) / 2,
      z: -dieSize / 2 + margin + ny * usable + (nd * usable) / 2,
      w: nw * usable * 0.94,
      d: nd * usable * 0.94,
      powerMw,
      height: 0.015 + (powerMw / maxPower) * 0.045,
    };
  });
}

function MetalTraces({ blocks }: { blocks: LayoutBlock[] }) {
  const noc = blocks.find((b) => b.type === "noc");
  if (!noc) return null;

  return (
    <>
      {blocks
        .filter((b) => b.id !== noc.id)
        .map((block) => (
          <mesh
            key={`trace-${block.id}`}
            position={[
              (block.x + noc.x) / 2,
              0.005,
              (block.z + noc.z) / 2,
            ]}
            rotation={[0, Math.atan2(noc.z - block.z, noc.x - block.x), 0]}
          >
            <boxGeometry
              args={[
                Math.hypot(noc.x - block.x, noc.z - block.z) * 0.9,
                0.002,
                0.008,
              ]}
            />
            <meshStandardMaterial color="#d4a017" metalness={1} roughness={0.05} />
          </mesh>
        ))}
    </>
  );
}

function SiliconDie3D({
  dieSize,
  blocks,
  showHeatMap,
  yOffset = 0,
}: {
  dieSize: number;
  blocks: LayoutBlock[];
  showHeatMap: boolean;
  yOffset?: number;
}) {
  const maxPower = Math.max(...blocks.map((b) => b.powerMw), 1);
  const thickness = 0.06;

  return (
    <group position={[0, yOffset, 0]}>
      {/* Silicon substrate body */}
      <RoundedBox args={[dieSize, thickness, dieSize]} radius={0.01} smoothness={4} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#0c0820"
          metalness={0.95}
          roughness={0.1}
          clearcoat={1}
          reflectivity={0.8}
        />
      </RoundedBox>

      {/* Wafer surface shimmer */}
      <mesh position={[0, thickness / 2 + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[dieSize * 0.99, dieSize * 0.99]} />
        <meshPhysicalMaterial
          color="#1a1040"
          metalness={0.9}
          roughness={0.05}
          clearcoat={1}
          iridescence={0.3}
          iridescenceIOR={1.3}
        />
      </mesh>

      <MetalTraces blocks={blocks} />

      {blocks.map((block) => {
        const color = showHeatMap
          ? heatColor(block.powerMw, maxPower)
          : BLOCK_COLORS[block.type] || BLOCK_COLORS.default;

        return (
          <group
            key={block.id}
            position={[block.x, thickness / 2 + block.height / 2 + 0.001, block.z]}
          >
            <RoundedBox
              args={[block.w, block.height, block.d]}
              radius={0.003}
              smoothness={4}
              castShadow
            >
              <meshPhysicalMaterial
                color={color}
                metalness={0.8}
                roughness={0.15}
                clearcoat={0.8}
                emissive={showHeatMap ? color : "#000000"}
                emissiveIntensity={showHeatMap ? 0.25 : 0}
              />
            </RoundedBox>
            {/* Gold metal cap */}
            <mesh position={[0, block.height / 2 + 0.001, 0]}>
              <boxGeometry args={[block.w * 0.92, 0.002, block.d * 0.92]} />
              <meshStandardMaterial color="#c9a227" metalness={1} roughness={0.05} />
            </mesh>
            {block.w > 0.12 && (
              <Html
                position={[0, block.height + 0.015, 0]}
                center
                distanceFactor={5}
                style={{ pointerEvents: "none" }}
              >
                <div className="text-[7px] text-white/90 whitespace-nowrap bg-black/70 px-1.5 py-0.5 rounded border border-white/10">
                  {block.label.split("(")[0].trim()}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

function Package3D({
  dieSize,
  blocks,
  showHeatMap,
}: {
  dieSize: number;
  blocks: LayoutBlock[];
  showHeatMap: boolean;
}) {
  const pkgW = dieSize * 2.4;
  const dieY = -0.02 + 0.03;

  return (
    <group>
      {/* PCB */}
      <RoundedBox args={[pkgW, 0.05, pkgW]} radius={0.008} position={[0, -0.06, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#14532d" roughness={0.7} metalness={0.2} />
      </RoundedBox>

      {/* PCB traces */}
      {[-0.3, 0, 0.3].map((offset) => (
        <mesh key={offset} position={[offset, -0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.02, pkgW * 0.8]} />
          <meshStandardMaterial color="#c9a227" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}

      {/* BGA balls */}
      {Array.from({ length: 10 }, (_, row) =>
        Array.from({ length: 10 }, (_, col) => {
          const spacing = pkgW * 0.085;
          const x = -pkgW * 0.38 + col * spacing;
          const z = -pkgW * 0.38 + row * spacing;
          return (
            <mesh key={`${row}-${col}`} position={[x, -0.095, z]}>
              <sphereGeometry args={[0.01, 6, 6]} />
              <meshStandardMaterial color="#e4e4e7" metalness={0.95} roughness={0.1} />
            </mesh>
          );
        })
      )}

      {/* Die attach */}
      <mesh position={[0, dieY - 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[dieSize * 1.15, dieSize * 1.15]} />
        <meshStandardMaterial color="#92400e" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Bond wires */}
      {[0, 1, 2, 3].map((i) => {
        const angle = (i / 4) * Math.PI * 2;
        const r = dieSize * 0.55;
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * r * 0.5, dieY + 0.04, Math.sin(angle) * r * 0.5]}
            rotation={[0, angle, Math.PI / 6]}
          >
            <cylinderGeometry args={[0.001, 0.001, 0.06, 4]} />
            <meshStandardMaterial color="#fcd34d" metalness={1} roughness={0.1} />
          </mesh>
        );
      })}

      <SiliconDie3D dieSize={dieSize} blocks={blocks} showHeatMap={showHeatMap} yOffset={dieY} />

      {/* Mold compound */}
      <mesh position={[0, dieY + 0.15, 0]}>
        <boxGeometry args={[pkgW * 0.75, 0.25, pkgW * 0.75]} />
        <meshPhysicalMaterial
          color="#18181b"
          metalness={0.2}
          roughness={0.5}
          transparent
          opacity={0.7}
        />
      </mesh>

      {/* Heat spreader IHS */}
      <RoundedBox
        args={[pkgW * 0.7, 0.035, pkgW * 0.7]}
        radius={0.005}
        position={[0, dieY + 0.3, 0]}
        castShadow
      >
        <meshStandardMaterial color="#a1a1aa" metalness={0.98} roughness={0.08} />
      </RoundedBox>
    </group>
  );
}

function Scene3D({
  architecture,
  spec,
  viewMode,
  showHeatMap,
}: {
  architecture: ChipArchitecture;
  spec: ChipSpec;
  viewMode: string;
  showHeatMap: boolean;
}) {
  const dieSize = useMemo(() => {
    const area = architecture.total_area_mm2 || 25;
    return Math.max(0.6, Math.min(2.0, Math.sqrt(area) * 0.18));
  }, [architecture.total_area_mm2]);

  const blocks = useMemo(
    () => computeLayout(architecture, dieSize),
    [architecture, dieSize]
  );

  return (
    <>
      <color attach="background" args={["#050508"]} />
      <fog attach="fog" args={["#050508", 6, 18]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[4, 6, 4]} intensity={1.5} castShadow shadow-mapSize={[2048, 2048]} />
      <directionalLight position={[-4, 3, -2]} intensity={0.4} color="#818cf8" />
      <spotLight position={[0, 8, 0]} intensity={0.5} angle={0.4} penumbra={0.5} color="#06b6d4" />
      <Environment preset="city" />

      {viewMode === "package" && (
        <Package3D dieSize={dieSize} blocks={blocks} showHeatMap={showHeatMap} />
      )}
      {viewMode === "die" && (
        <SiliconDie3D dieSize={dieSize} blocks={blocks} showHeatMap={showHeatMap} yOffset={0} />
      )}

      <ContactShadows position={[0, -0.12, 0]} opacity={0.6} scale={12} blur={2.5} far={4} />
      <OrbitControls
        enablePan
        enableZoom
        minDistance={1.2}
        maxDistance={8}
        autoRotate={viewMode === "die"}
        autoRotateSpeed={0.4}
        target={[0, viewMode === "package" ? 0.1 : 0, 0]}
      />
    </>
  );
}

interface DieViewer3DProps {
  architecture: ChipArchitecture;
  spec: ChipSpec;
  simulation: SimulationMetrics;
}

export default function DieViewer3D({
  architecture,
  spec,
  simulation,
}: DieViewer3DProps) {
  const [viewMode, setViewMode] = useState<"die" | "package">("package");
  const [showHeatMap, setShowHeatMap] = useState(false);
  const [showFloorplan, setShowFloorplan] = useState(true);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["package", "3D Package View"],
            ["die", "3D Die Top"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            onClick={() => setViewMode(mode)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              viewMode === mode
                ? "bg-cyan-600 text-white"
                : "bg-zinc-800 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {label}
          </button>
        ))}
        <button
          onClick={() => setShowHeatMap(!showHeatMap)}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            showHeatMap ? "bg-orange-600 text-white" : "bg-zinc-800 text-zinc-400"
          }`}
        >
          {showHeatMap ? "🔥 Heat Map" : "Power Heat Map"}
        </button>
        <button
          onClick={() => setShowFloorplan(!showFloorplan)}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ml-auto ${
            showFloorplan ? "bg-purple-600 text-white" : "bg-zinc-800 text-zinc-400"
          }`}
        >
          {showFloorplan ? "Floorplan ON" : "Show Floorplan"}
        </button>
      </div>

      <div className={`grid gap-4 ${showFloorplan ? "lg:grid-cols-2" : ""}`}>
        {/* 3D Canvas */}
        <div className="w-full h-[520px] rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden relative">
          <div className="absolute top-3 right-3 z-10 bg-black/70 backdrop-blur-md rounded-lg px-3 py-2 text-xs border border-zinc-700/50 space-y-0.5">
            <div className="text-zinc-500">Junction Temp</div>
            <div className="text-lg font-bold text-zinc-100">{simulation.heat_c}°C</div>
            <div className="text-zinc-500">{spec.power_w}W TDP</div>
          </div>
          <Canvas shadows="percentage" camera={{ position: [2.2, 1.8, 2.2], fov: 42 }}>
            <Scene3D
              architecture={architecture}
              spec={spec}
              viewMode={viewMode}
              showHeatMap={showHeatMap}
            />
          </Canvas>
        </div>

        {/* 2D Floorplan */}
        {showFloorplan && (
          <div className="w-full h-[520px] rounded-xl border border-zinc-800 overflow-hidden">
            <ChipFloorplan2D
              architecture={architecture}
              spec={spec}
              showPower={showHeatMap}
            />
          </div>
        )}
      </div>

      {/* Power breakdown bar */}
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4">
        <div className="text-xs text-zinc-500 uppercase tracking-wider mb-3">Power Distribution</div>
        <div className="flex h-6 rounded-full overflow-hidden">
          {architecture.blocks.map((block) => {
            const totalPower = architecture.blocks.reduce((s, b) => s + (b.power_mw || 0), 0);
            const pct = ((block.power_mw || 0) / totalPower) * 100;
            if (pct < 1) return null;
            return (
              <div
                key={block.id}
                className="relative group h-full transition-all hover:brightness-125"
                style={{
                  width: `${pct}%`,
                  background: BLOCK_COLORS[block.type] || BLOCK_COLORS.default,
                  minWidth: pct > 3 ? undefined : "4px",
                }}
                title={`${block.label}: ${block.power_mw}mW (${pct.toFixed(0)}%)`}
              />
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 mt-2">
          {architecture.blocks.map((block) => (
            <div key={block.id} className="flex items-center gap-1.5 text-[10px] text-zinc-500">
              <div
                className="w-2 h-2 rounded-sm"
                style={{ background: BLOCK_COLORS[block.type] || BLOCK_COLORS.default }}
              />
              {block.label.split("(")[0].trim()}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
