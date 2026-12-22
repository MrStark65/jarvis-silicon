"use client";

import { useMemo, useState, useRef } from "react";
import { Canvas, useFrame, ThreeEvent } from "@react-three/fiber";
import {
  OrbitControls,
  Environment,
  ContactShadows,
  Html,
  RoundedBox,
  Cylinder,
  Line,
} from "@react-three/drei";
import * as THREE from "three";
import type { ChipArchitecture, ArchitectureBlock } from "@/lib/api";

const COLORS: Record<string, { base: string; accent: string; emissive: string }> = {
  cpu: { base: "#1e3a8a", accent: "#3b82f6", emissive: "#1d4ed8" },
  npu: { base: "#0e4f5c", accent: "#06b6d4", emissive: "#0891b2" },
  tensor_core: { base: "#115e59", accent: "#2dd4bf", emissive: "#14b8a6" },
  memory_controller: { base: "#831843", accent: "#ec4899", emissive: "#db2777" },
  cache: { base: "#4c1d95", accent: "#a855f7", emissive: "#7c3aed" },
  noc: { base: "#14532d", accent: "#4ade80", emissive: "#22c55e" },
  isp: { base: "#92400e", accent: "#fbbf24", emissive: "#d97706" },
  pcie: { base: "#334155", accent: "#94a3b8", emissive: "#64748b" },
  usb: { base: "#44403c", accent: "#a8a29e", emissive: "#78716c" },
  ethernet: { base: "#0c4a6e", accent: "#38bdf8", emissive: "#0ea5e9" },
  security: { base: "#7f1d1d", accent: "#f87171", emissive: "#dc2626" },
  default: { base: "#27272a", accent: "#71717a", emissive: "#52525b" },
};

interface Layout3D {
  id: string;
  type: string;
  label: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  powerMw: number;
}

function computeLayout3D(architecture: ChipArchitecture): Layout3D[] {
  const blocks = architecture.blocks;
  if (!blocks.length) return [];

  const minX = Math.min(...blocks.map((b) => b.x));
  const minY = Math.min(...blocks.map((b) => b.y));
  const maxX = Math.max(...blocks.map((b) => b.x + b.width));
  const maxY = Math.max(...blocks.map((b) => b.y + b.height));
  const lw = maxX - minX || 1;
  const lh = maxY - minY || 1;
  const scale = 4.5;
  const maxPower = Math.max(...blocks.map((b) => b.power_mw || 100), 1);

  return blocks.map((b) => {
    const nx = (b.x - minX) / lw;
    const ny = (b.y - minY) / lh;
    const nw = b.width / lw;
    const nd = b.height / lh;
    const powerMw = b.power_mw || 100;

    return {
      id: b.id,
      type: b.type,
      label: b.label,
      x: (nx + nw / 2) * scale - scale / 2,
      z: (ny + nd / 2) * scale - scale / 2,
      w: nw * scale * 0.88,
      d: nd * scale * 0.88,
      h: 0.08 + (powerMw / maxPower) * 0.25,
      powerMw,
    };
  });
}

/* ─── Realistic 3D component geometries ─── */

function CoreGrid({ cols, rows, color }: { cols: number; rows: number; color: string }) {
  const cells = [];
  const cw = 0.85 / cols;
  const ch = 0.85 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push(
        <mesh
          key={`${r}-${c}`}
          position={[(c - (cols - 1) / 2) * cw, 0.04, (r - (rows - 1) / 2) * ch]}
        >
          <boxGeometry args={[cw * 0.7, 0.06, ch * 0.7]} />
          <meshStandardMaterial color={color} metalness={0.8} roughness={0.2} />
        </mesh>
      );
    }
  }
  return <group>{cells}</group>;
}

function CPUComponent({ w, d, h, colors, selected }: { w: number; d: number; h: number; colors: typeof COLORS.cpu; selected: boolean }) {
  const cols = Math.min(4, Math.max(2, Math.floor(w * 2)));
  const rows = Math.min(4, Math.max(2, Math.floor(d * 2)));
  return (
    <group>
      <RoundedBox args={[w, h * 0.4, d]} radius={0.02} smoothness={4} castShadow>
        <meshPhysicalMaterial color={colors.base} metalness={0.85} roughness={0.15} clearcoat={0.8} emissive={selected ? colors.emissive : "#000"} emissiveIntensity={selected ? 0.3 : 0} />
      </RoundedBox>
      <group position={[0, h * 0.25, 0]} scale={[w * 0.9, 1, d * 0.9]}>
        <CoreGrid cols={cols} rows={rows} color={colors.accent} />
      </group>
    </group>
  );
}

function NPUComponent({ w, d, h, colors, selected }: { w: number; d: number; h: number; colors: typeof COLORS.npu; selected: boolean }) {
  const units = Math.min(64, Math.floor(w * d * 8));
  const gridSize = Math.ceil(Math.sqrt(units));
  return (
    <group>
      <RoundedBox args={[w, h * 0.35, d]} radius={0.02} smoothness={4} castShadow>
        <meshPhysicalMaterial color={colors.base} metalness={0.9} roughness={0.1} emissive={selected ? colors.emissive : "#000"} emissiveIntensity={selected ? 0.4 : 0} />
      </RoundedBox>
      {/* Systolic array */}
      {Array.from({ length: Math.min(units, 36) }, (_, i) => {
        const c = i % gridSize;
        const r = Math.floor(i / gridSize);
        const spacing = 0.8 / gridSize;
        return (
          <mesh key={i} position={[(c - gridSize / 2) * spacing, h * 0.2 + 0.02, (r - gridSize / 2) * spacing]}>
            <boxGeometry args={[spacing * 0.55, 0.04, spacing * 0.55]} />
            <meshStandardMaterial color={colors.accent} metalness={0.9} roughness={0.1} emissive={colors.emissive} emissiveIntensity={0.15} />
          </mesh>
        );
      })}
    </group>
  );
}

function TensorCoreComponent({ w, d, h, colors }: { w: number; d: number; h: number; colors: typeof COLORS.tensor_core }) {
  return (
    <group>
      <RoundedBox args={[w, h * 0.5, d]} radius={0.015} smoothness={4} castShadow>
        <meshPhysicalMaterial color={colors.base} metalness={0.9} roughness={0.1} emissive={colors.emissive} emissiveIntensity={0.2} />
      </RoundedBox>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, h * 0.3 + i * 0.03, 0]}>
          <boxGeometry args={[w * 0.85, 0.015, d * 0.85]} />
          <meshStandardMaterial color={colors.accent} metalness={1} roughness={0.05} />
        </mesh>
      ))}
    </group>
  );
}

function NoCComponent({ w, d, h, colors, selected }: { w: number; d: number; h: number; colors: typeof COLORS.noc; selected: boolean }) {
  return (
    <group>
      <RoundedBox args={[w, h * 0.3, d]} radius={0.02} smoothness={4} castShadow>
        <meshPhysicalMaterial color={colors.base} metalness={0.8} roughness={0.2} emissive={selected ? colors.emissive : "#000"} emissiveIntensity={selected ? 0.3 : 0} />
      </RoundedBox>
      {/* Crossbar rails */}
      {[0.2, 0.5, 0.8].map((t, i) => (
        <group key={i}>
          <mesh position={[0, h * 0.2, (t - 0.5) * d * 0.9]}>
            <boxGeometry args={[w * 0.95, 0.012, 0.012]} />
            <meshStandardMaterial color={colors.accent} metalness={1} roughness={0.05} />
          </mesh>
          <mesh position={[(t - 0.5) * w * 0.9, h * 0.2, 0]}>
            <boxGeometry args={[0.012, 0.012, d * 0.95]} />
            <meshStandardMaterial color={colors.accent} metalness={1} roughness={0.05} />
          </mesh>
        </group>
      ))}
      {/* Router nodes at intersections */}
      {[-1, 0, 1].flatMap((xi) =>
        [-1, 0, 1].map((zi) => (
          <mesh key={`${xi}-${zi}`} position={[xi * w * 0.3, h * 0.25, zi * d * 0.3]}>
            <sphereGeometry args={[0.025, 8, 8]} />
            <meshStandardMaterial color={colors.accent} emissive={colors.emissive} emissiveIntensity={0.5} metalness={0.9} />
          </mesh>
        ))
      )}
    </group>
  );
}

function MemoryControllerComponent({ w, d, h, colors }: { w: number; d: number; h: number; colors: typeof COLORS.memory_controller }) {
  return (
    <group>
      <RoundedBox args={[w, h * 0.4, d]} radius={0.02} smoothness={4} castShadow>
        <meshPhysicalMaterial color={colors.base} metalness={0.85} roughness={0.15} />
      </RoundedBox>
      {/* HBM stack chips on edge */}
      {[0, 1, 2, 3].map((i) => (
        <RoundedBox key={i} args={[w * 0.15, 0.04 + i * 0.01, d * 0.7]} radius={0.005} position={[w * 0.38, h * 0.25 + i * 0.045, 0]}>
          <meshStandardMaterial color={colors.accent} metalness={0.9} roughness={0.1} />
        </RoundedBox>
      ))}
      {/* Memory pins */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[-w * 0.42, h * 0.15, (i - 2.5) * d * 0.15]}>
          <boxGeometry args={[0.015, 0.03, 0.01]} />
          <meshStandardMaterial color="#c9a227" metalness={1} roughness={0.05} />
        </mesh>
      ))}
    </group>
  );
}

function CacheComponent({ w, d, h, colors }: { w: number; d: number; h: number; colors: typeof COLORS.cache }) {
  return (
    <group>
      {[0, 1, 2].map((layer) => (
        <RoundedBox key={layer} args={[w * (1 - layer * 0.05), 0.05, d * (1 - layer * 0.05)]} radius={0.01} position={[0, h * 0.15 + layer * 0.055, 0]} castShadow>
          <meshPhysicalMaterial color={layer === 2 ? colors.accent : colors.base} metalness={0.8} roughness={0.2} transparent opacity={0.85 - layer * 0.1} />
        </RoundedBox>
      ))}
    </group>
  );
}

function ISPComponent({ w, d, h, colors }: { w: number; d: number; h: number; colors: typeof COLORS.isp }) {
  return (
    <group>
      <RoundedBox args={[w, h * 0.35, d]} radius={0.02} smoothness={4} castShadow>
        <meshPhysicalMaterial color={colors.base} metalness={0.8} roughness={0.2} />
      </RoundedBox>
      <Cylinder args={[w * 0.2, w * 0.25, 0.06, 16]} position={[0, h * 0.25, 0]} castShadow>
        <meshPhysicalMaterial color="#1e293b" metalness={0.95} roughness={0.05} clearcoat={1} />
      </Cylinder>
      <mesh position={[0, h * 0.32, 0]}>
        <sphereGeometry args={[w * 0.12, 16, 16]} />
        <meshPhysicalMaterial color={colors.accent} metalness={0.5} roughness={0.1} transparent opacity={0.6} transmission={0.3} />
      </mesh>
    </group>
  );
}

function IOComponent({ w, d, h, colors, type }: { w: number; d: number; h: number; colors: typeof COLORS.pcie; type: string }) {
  return (
    <group>
      <RoundedBox args={[w, h * 0.45, d]} radius={0.015} smoothness={4} castShadow>
        <meshPhysicalMaterial color={colors.base} metalness={0.85} roughness={0.15} />
      </RoundedBox>
      {/* Connector pins on front edge */}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[0, h * 0.1, d * 0.48]} rotation={[Math.PI / 2, 0, (i - 2) * 0.15]}>
          <boxGeometry args={[0.008, 0.04, 0.015]} />
          <meshStandardMaterial color="#c9a227" metalness={1} roughness={0.05} />
        </mesh>
      ))}
      {type === "security" && (
        <mesh position={[0, h * 0.35, 0]}>
          <sphereGeometry args={[w * 0.25, 12, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={colors.accent} metalness={0.9} roughness={0.1} emissive={colors.emissive} emissiveIntensity={0.2} />
        </mesh>
      )}
    </group>
  );
}

function Component3D({
  block,
  selected,
  onSelect,
}: {
  block: Layout3D;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const colors = COLORS[block.type] || COLORS.default;
  const { w, d, h } = block;
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (selected && groupRef.current) {
      groupRef.current.position.y = h / 2 + Math.sin(state.clock.elapsedTime * 2) * 0.01;
    }
  });

  const renderGeometry = () => {
    const props = { w, d, h, colors, selected };
    switch (block.type) {
      case "cpu": return <CPUComponent {...props} />;
      case "npu": return <NPUComponent {...props} />;
      case "tensor_core": return <TensorCoreComponent {...props} />;
      case "noc": return <NoCComponent {...props} />;
      case "memory_controller": return <MemoryControllerComponent {...props} />;
      case "cache": return <CacheComponent {...props} />;
      case "isp": return <ISPComponent {...props} />;
      case "security": return <IOComponent {...props} type="security" />;
      default: return <IOComponent {...props} type={block.type} />;
    }
  };

  return (
    <group
      ref={groupRef}
      position={[block.x, h / 2, block.z]}
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(block.id); }}
    >
      {renderGeometry()}
      {/* Selection ring */}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -h / 2 + 0.005, 0]}>
          <ringGeometry args={[Math.max(w, d) * 0.55, Math.max(w, d) * 0.6, 32]} />
          <meshBasicMaterial color="#06b6d4" transparent opacity={0.6} />
        </mesh>
      )}
      {/* Label */}
      <Html position={[0, h + 0.08, 0]} center distanceFactor={6} style={{ pointerEvents: "none" }}>
        <div className={`text-[9px] whitespace-nowrap px-2 py-1 rounded-md border ${selected ? "bg-cyan-950/90 border-cyan-500 text-cyan-200" : "bg-black/75 border-zinc-700 text-zinc-300"}`}>
          {block.label.split("(")[0].trim()}
        </div>
      </Html>
    </group>
  );
}

function Interconnect({
  from,
  to,
  bandwidth,
}: {
  from: Layout3D;
  to: Layout3D;
  bandwidth?: number;
}) {
  const isHigh = (bandwidth || 0) >= 32;
  const y = Math.max(from.h, to.h) * 0.3 + 0.05;

  const points = useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(from.x, y, from.z),
      new THREE.Vector3((from.x + to.x) / 2, y + 0.15, (from.z + to.z) / 2),
      new THREE.Vector3(to.x, y, to.z)
    );
    return curve.getPoints(20);
  }, [from, to, y]);

  const linePoints = useMemo(
    () => points.map((p) => [p.x, p.y, p.z] as [number, number, number]),
    [points]
  );

  return (
    <group>
      <Line
        points={linePoints}
        color={isHigh ? "#06b6d4" : "#c9a227"}
        lineWidth={isHigh ? 2 : 1}
        transparent
        opacity={isHigh ? 0.7 : 0.4}
      />
      {/* Data packet animation dots */}
      {isHigh && [0.3, 0.6].map((t, i) => {
        const idx = Math.floor(t * (points.length - 1));
        const p = points[idx];
        return (
          <mesh key={i} position={[p.x, p.y, p.z]}>
            <sphereGeometry args={[0.015, 6, 6]} />
            <meshStandardMaterial color="#06b6d4" emissive="#06b6d4" emissiveIntensity={1} />
          </mesh>
        );
      })}
    </group>
  );
}

function Scene3D({
  architecture,
  selected,
  onSelect,
}: {
  architecture: ChipArchitecture;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const layout = useMemo(() => computeLayout3D(architecture), [architecture]);

  const uniqueConns = useMemo(() => {
    const seen = new Set<string>();
    return architecture.connections.filter((c) => {
      const key = [c.source, c.target].sort().join("-");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [architecture.connections]);

  return (
    <>
      <color attach="background" args={["#06060a"]} />
      <fog attach="fog" args={["#06060a", 8, 18]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 10, 4]} intensity={1.4} castShadow shadow-mapSize={[2048, 2048]} />
      <directionalLight position={[-4, 5, -3]} intensity={0.3} color="#818cf8" />
      <pointLight position={[0, 5, 0]} intensity={0.4} color="#06b6d4" />
      <Environment preset="city" />

      {/* Silicon substrate */}
      <RoundedBox args={[5.2, 0.06, 5.2]} radius={0.04} position={[0, -0.03, 0]} receiveShadow>
        <meshPhysicalMaterial color="#0a0814" metalness={0.95} roughness={0.08} clearcoat={1} reflectivity={0.6} />
      </RoundedBox>
      {/* Substrate surface shimmer */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow>
        <planeGeometry args={[5, 5]} />
        <meshPhysicalMaterial color="#12101f" metalness={0.9} roughness={0.05} clearcoat={1} />
      </mesh>

      {/* Interconnects */}
      {uniqueConns.map((conn) => {
        const from = layout.find((l) => l.id === conn.source);
        const to = layout.find((l) => l.id === conn.target);
        if (!from || !to) return null;
        return <Interconnect key={conn.id} from={from} to={to} bandwidth={conn.bandwidth_gbps} />;
      })}

      {/* 3D Components */}
      {layout.map((block) => (
        <Component3D
          key={block.id}
          block={block}
          selected={selected === block.id}
          onSelect={onSelect}
        />
      ))}

      <ContactShadows position={[0, 0, 0]} opacity={0.6} scale={12} blur={2.5} far={4} />
      <OrbitControls
        enablePan
        enableZoom
        minDistance={3}
        maxDistance={12}
        autoRotate
        autoRotateSpeed={0.35}
        target={[0, 0.1, 0]}
        maxPolarAngle={Math.PI / 2.2}
      />
    </>
  );
}

interface BlockDiagram3DProps {
  architecture: ChipArchitecture;
  chipName?: string;
}

export default function BlockDiagram3D({ architecture, chipName }: BlockDiagram3DProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const selectedBlock = architecture.blocks.find((b) => b.id === selected);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <div className="text-sm text-zinc-400">
          {chipName && <span className="text-zinc-200 font-semibold">{chipName} · </span>}
          3D Architecture · {architecture.blocks.length} components
        </div>
        <div className="text-xs text-zinc-600">Click component · Drag to rotate</div>
      </div>

      <div className="w-full h-[580px] rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden relative">
        <Canvas shadows="percentage" camera={{ position: [4, 3.5, 4], fov: 42 }}>
          <Scene3D
            architecture={architecture}
            selected={selected}
            onSelect={setSelected}
          />
        </Canvas>

        {selectedBlock && (
          <div className="absolute bottom-4 right-4 bg-zinc-900/95 backdrop-blur border border-cyan-800/50 rounded-xl p-4 w-56 shadow-2xl">
            <div className="text-[10px] text-cyan-500 uppercase tracking-wider mb-1">Component</div>
            <div className="font-semibold text-zinc-100">{selectedBlock.label}</div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div className="bg-zinc-800/50 rounded-lg p-2 text-center">
                <div className="text-zinc-500 text-[9px]">Type</div>
                <div className="text-zinc-200 capitalize">{selectedBlock.type.replace("_", " ")}</div>
              </div>
              <div className="bg-zinc-800/50 rounded-lg p-2 text-center">
                <div className="text-zinc-500 text-[9px]">Power</div>
                <div className="text-yellow-400">
                  {selectedBlock.power_mw && selectedBlock.power_mw >= 1000
                    ? `${(selectedBlock.power_mw / 1000).toFixed(1)}W`
                    : `${selectedBlock.power_mw?.toFixed(0)}mW`}
                </div>
              </div>
              {selectedBlock.area_mm2 && (
                <div className="bg-zinc-800/50 rounded-lg p-2 text-center col-span-2">
                  <div className="text-zinc-500 text-[9px]">Silicon Area</div>
                  <div className="text-zinc-200">{selectedBlock.area_mm2.toFixed(2)} mm²</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stats overlay */}
        <div className="absolute top-3 left-3 bg-black/70 backdrop-blur rounded-lg px-3 py-2 text-xs border border-zinc-800 space-y-0.5">
          <div className="text-zinc-500">Die</div>
          <div className="text-zinc-200 font-medium">{architecture.total_area_mm2} mm² · {architecture.total_power_w}W</div>
        </div>
      </div>

      {/* Component legend */}
      <div className="flex flex-wrap gap-2">
        {architecture.blocks.map((b) => {
          const c = COLORS[b.type] || COLORS.default;
          return (
            <button
              key={b.id}
              onClick={() => setSelected(b.id === selected ? null : b.id)}
              className={`flex items-center gap-1.5 text-[10px] px-2 py-1 rounded-lg border transition-colors ${
                selected === b.id
                  ? "border-cyan-500 bg-cyan-950/50 text-cyan-300"
                  : "border-zinc-800 bg-zinc-900/50 text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <div className="w-2 h-2 rounded-sm" style={{ background: c.accent }} />
              {b.label.split("(")[0].trim()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
