"use client";

import { useMemo, useState } from "react";
import {
  Cpu,
  Brain,
  Grid3x3,
  MemoryStick,
  Database,
  Camera,
  Cable,
  Usb,
  Network,
  Shield,
  Zap,
} from "lucide-react";
import type { ChipArchitecture, ArchitectureBlock } from "@/lib/api";

const BLOCK_STYLE: Record<
  string,
  { fill: string; stroke: string; icon: typeof Cpu; group: string }
> = {
  cpu: { fill: "#1e3a5f", stroke: "#3b82f6", icon: Cpu, group: "compute" },
  npu: { fill: "#164e63", stroke: "#06b6d4", icon: Brain, group: "compute" },
  tensor_core: { fill: "#134e4a", stroke: "#14b8a6", icon: Grid3x3, group: "compute" },
  isp: { fill: "#78350f", stroke: "#f59e0b", icon: Camera, group: "compute" },
  memory_controller: { fill: "#831843", stroke: "#ec4899", icon: MemoryStick, group: "memory" },
  cache: { fill: "#581c87", stroke: "#a855f7", icon: Database, group: "memory" },
  noc: { fill: "#14532d", stroke: "#22c55e", icon: Network, group: "interconnect" },
  pcie: { fill: "#334155", stroke: "#64748b", icon: Cable, group: "io" },
  usb: { fill: "#44403c", stroke: "#78716c", icon: Usb, group: "io" },
  ethernet: { fill: "#0c4a6e", stroke: "#0ea5e9", icon: Network, group: "io" },
  security: { fill: "#7f1d1d", stroke: "#ef4444", icon: Shield, group: "io" },
  default: { fill: "#27272a", stroke: "#71717a", icon: Cpu, group: "io" },
};

const GROUP_LABELS: Record<string, { label: string; color: string }> = {
  compute: { label: "Compute Cluster", color: "#3b82f6" },
  memory: { label: "Memory Subsystem", color: "#ec4899" },
  io: { label: "I/O & Security", color: "#64748b" },
  interconnect: { label: "Interconnect", color: "#22c55e" },
};

function BlockNode({
  block,
  selected,
  onSelect,
}: {
  block: ArchitectureBlock;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const style = BLOCK_STYLE[block.type] || BLOCK_STYLE.default;
  const Icon = style.icon;
  const powerLabel =
    block.power_mw && block.power_mw >= 1000
      ? `${(block.power_mw / 1000).toFixed(1)}W`
      : block.power_mw
        ? `${block.power_mw.toFixed(0)}mW`
        : "";

  return (
    <g
      onClick={() => onSelect(block.id)}
      className="cursor-pointer"
      style={{ filter: selected ? "drop-shadow(0 0 8px rgba(6,182,212,0.6))" : undefined }}
    >
      {/* Block body */}
      <rect
        x={block.x}
        y={block.y}
        width={block.width}
        height={block.height}
        rx="6"
        fill={style.fill}
        stroke={selected ? "#06b6d4" : style.stroke}
        strokeWidth={selected ? 2.5 : 1.5}
        opacity="0.95"
      />
      {/* Top accent bar */}
      <rect
        x={block.x}
        y={block.y}
        width={block.width}
        height="4"
        rx="6"
        fill={style.stroke}
        opacity="0.9"
      />
      <rect x={block.x} y={block.y + 2} width={block.width} height="4" fill={style.stroke} />

      {/* Icon */}
      <foreignObject
        x={block.x + block.width / 2 - 10}
        y={block.y + 14}
        width="20"
        height="20"
      >
        <div className="flex items-center justify-center">
          <Icon size={16} color={style.stroke} strokeWidth={2} />
        </div>
      </foreignObject>

      {/* Label */}
      <text
        x={block.x + block.width / 2}
        y={block.y + block.height / 2 + 6}
        textAnchor="middle"
        fill="white"
        fontSize="10"
        fontWeight="600"
      >
        {block.label.split("(")[0].trim()}
      </text>
      {block.label.includes("(") && (
        <text
          x={block.x + block.width / 2}
          y={block.y + block.height / 2 + 18}
          textAnchor="middle"
          fill="rgba(255,255,255,0.55)"
          fontSize="8"
        >
          {block.label.match(/\(([^)]+)\)/)?.[1]}
        </text>
      )}
      {powerLabel && (
        <text
          x={block.x + block.width / 2}
          y={block.y + block.height - 8}
          textAnchor="middle"
          fill="rgba(255,255,255,0.4)"
          fontSize="7"
        >
          ⚡ {powerLabel}
        </text>
      )}
    </g>
  );
}

function ConnectionLine({
  x1,
  y1,
  x2,
  y2,
  bandwidth,
  highlight,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  bandwidth?: number;
  highlight: boolean;
}) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const isHighBw = (bandwidth || 0) >= 32;

  return (
    <g opacity={highlight ? 1 : 0.35}>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={isHighBw ? "#06b6d4" : "#475569"}
        strokeWidth={isHighBw ? 2 : 1}
        strokeDasharray={isHighBw ? undefined : "5 3"}
        markerEnd="url(#arrowhead)"
      />
      {bandwidth && (
        <text x={mx} y={my - 4} textAnchor="middle" fill="#64748b" fontSize="7">
          {bandwidth} GB/s
        </text>
      )}
    </g>
  );
}

interface BlockDiagramProps {
  architecture: ChipArchitecture;
  chipName?: string;
}

export default function BlockDiagram({ architecture, chipName }: BlockDiagramProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  const noc = architecture.blocks.find((b) => b.type === "noc");

  const groups = useMemo(() => {
    const result: Record<string, ArchitectureBlock[]> = {
      compute: [],
      memory: [],
      io: [],
      interconnect: [],
    };
    for (const block of architecture.blocks) {
      const g = BLOCK_STYLE[block.type]?.group || "io";
      result[g].push(block);
    }
    return result;
  }, [architecture.blocks]);

  const groupBounds = useMemo(() => {
    const bounds: Record<string, { x: number; y: number; w: number; h: number } | null> = {};
    for (const [group, blocks] of Object.entries(groups)) {
      if (group === "interconnect" || blocks.length === 0) {
        bounds[group] = null;
        continue;
      }
      const minX = Math.min(...blocks.map((b) => b.x)) - 12;
      const minY = Math.min(...blocks.map((b) => b.y)) - 22;
      const maxX = Math.max(...blocks.map((b) => b.x + b.width)) + 12;
      const maxY = Math.max(...blocks.map((b) => b.y + b.height)) + 12;
      bounds[group] = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    return bounds;
  }, [groups]);

  const selectedBlock = architecture.blocks.find((b) => b.id === selected);

  // Deduplicate connections (backend sends bidirectional pairs)
  const uniqueConnections = useMemo(() => {
    const seen = new Set<string>();
    return architecture.connections.filter((conn) => {
      const key = [conn.source, conn.target].sort().join("-");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [architecture.connections]);

  return (
    <div className="space-y-3">
      <div className="w-full rounded-xl border border-zinc-800 bg-[#080810] overflow-hidden relative">
        {/* Title bar */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800 bg-zinc-900/50">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-semibold text-zinc-200">
              {chipName ? `${chipName} — ` : ""}Architecture Block Diagram
            </span>
          </div>
          <div className="text-xs text-zinc-500">
            {architecture.blocks.length} blocks · {architecture.total_area_mm2} mm² ·{" "}
            {architecture.total_power_w}W
          </div>
        </div>

        <svg
          viewBox="30 30 780 480"
          className="w-full"
          style={{ minHeight: 480 }}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <marker id="arrowhead" markerWidth="6" markerHeight="4" refX="5" refY="2" orient="auto">
              <polygon points="0 0, 6 2, 0 4" fill="#475569" />
            </marker>
            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1a1a2e" strokeWidth="0.5" />
            </pattern>
          </defs>

          {/* Background grid */}
          <rect x="30" y="30" width="780" height="480" fill="url(#grid)" />

          {/* Die outline */}
          <rect
            x="50"
            y="50"
            width="740"
            height="440"
            rx="12"
            fill="none"
            stroke="#312e81"
            strokeWidth="1.5"
            strokeDasharray="8 4"
            opacity="0.5"
          />
          <text x="60" y="65" fill="#4338ca" fontSize="9" opacity="0.7">
            SOC DIE · {architecture.total_area_mm2} mm²
          </text>

          {/* Group region boxes */}
          {Object.entries(groupBounds).map(([group, bounds]) => {
            if (!bounds || group === "interconnect") return null;
            const gl = GROUP_LABELS[group];
            const active = hoveredGroup === group;
            return (
              <g
                key={group}
                onMouseEnter={() => setHoveredGroup(group)}
                onMouseLeave={() => setHoveredGroup(null)}
              >
                <rect
                  x={bounds.x}
                  y={bounds.y}
                  width={bounds.w}
                  height={bounds.h}
                  rx="8"
                  fill={gl.color}
                  opacity={active ? 0.12 : 0.06}
                  stroke={gl.color}
                  strokeWidth="1"
                  strokeDasharray="6 3"
                />
                <text
                  x={bounds.x + 8}
                  y={bounds.y + 12}
                  fill={gl.color}
                  fontSize="9"
                  fontWeight="600"
                  opacity="0.8"
                >
                  {gl.label.toUpperCase()}
                </text>
              </g>
            );
          })}

          {/* Connections (drawn under blocks) */}
          {uniqueConnections.map((conn) => {
            const src = architecture.blocks.find((b) => b.id === conn.source);
            const tgt = architecture.blocks.find((b) => b.id === conn.target);
            if (!src || !tgt) return null;
            const highlight =
              selected === conn.source ||
              selected === conn.target ||
              (!selected && conn.target === noc?.id);
            return (
              <ConnectionLine
                key={conn.id}
                x1={src.x + src.width / 2}
                y1={src.y + src.height / 2}
                x2={tgt.x + tgt.width / 2}
                y2={tgt.y + tgt.height / 2}
                bandwidth={conn.bandwidth_gbps}
                highlight={highlight}
              />
            );
          })}

          {/* NoC crossbar visual */}
          {noc && (
            <g opacity="0.3">
              <line
                x1={noc.x + noc.width / 2}
                y1={noc.y}
                x2={noc.x + noc.width / 2}
                y2={noc.y + noc.height}
                stroke="#22c55e"
                strokeWidth="1"
              />
              <line
                x1={noc.x}
                y1={noc.y + noc.height / 2}
                x2={noc.x + noc.width}
                y2={noc.y + noc.height / 2}
                stroke="#22c55e"
                strokeWidth="1"
              />
            </g>
          )}

          {/* Blocks */}
          {architecture.blocks.map((block) => (
            <BlockNode
              key={block.id}
              block={block}
              selected={selected === block.id}
              onSelect={setSelected}
            />
          ))}
        </svg>

        {/* Selected block detail panel */}
        {selectedBlock && (
          <div className="absolute bottom-3 right-3 bg-zinc-900/95 backdrop-blur border border-zinc-700 rounded-xl p-4 w-52 shadow-xl">
            <div className="text-xs text-zinc-500 uppercase tracking-wider mb-1">Selected Block</div>
            <div className="font-semibold text-zinc-100 text-sm">{selectedBlock.label}</div>
            <div className="mt-2 space-y-1 text-xs text-zinc-400">
              <div>Type: <span className="text-zinc-300 capitalize">{selectedBlock.type.replace("_", " ")}</span></div>
              {selectedBlock.power_mw && (
                <div>Power: <span className="text-yellow-400">{selectedBlock.power_mw >= 1000 ? `${(selectedBlock.power_mw/1000).toFixed(1)}W` : `${selectedBlock.power_mw}mW`}</span></div>
              )}
              {selectedBlock.area_mm2 && (
                <div>Area: <span className="text-zinc-300">{selectedBlock.area_mm2.toFixed(2)} mm²</span></div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 px-1">
        {Object.entries(BLOCK_STYLE)
          .filter(([k]) => k !== "default")
          .map(([type, style]) => {
            const exists = architecture.blocks.some((b) => b.type === type);
            if (!exists) return null;
            return (
              <div key={type} className="flex items-center gap-1.5 text-xs text-zinc-500">
                <div
                  className="w-3 h-3 rounded-sm border"
                  style={{ background: style.fill, borderColor: style.stroke }}
                />
                <span className="capitalize">{type.replace("_", " ")}</span>
              </div>
            );
          })}
        <div className="ml-auto text-xs text-zinc-600">Click a block for details</div>
      </div>
    </div>
  );
}
