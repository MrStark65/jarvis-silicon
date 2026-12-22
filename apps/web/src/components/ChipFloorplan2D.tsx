"use client";

import type { ChipArchitecture, ChipSpec } from "@/lib/api";

const BLOCK_COLORS: Record<string, string> = {
  cpu: "#3b82f6",
  npu: "#06b6d4",
  tensor_core: "#14b8a6",
  memory_controller: "#ec4899",
  noc: "#22c55e",
  cache: "#a855f7",
  isp: "#f59e0b",
  pcie: "#64748b",
  usb: "#78716c",
  ethernet: "#0ea5e9",
  security: "#ef4444",
  default: "#475569",
};

interface ChipFloorplan2DProps {
  architecture: ChipArchitecture;
  spec: ChipSpec;
  showPower?: boolean;
}

export default function ChipFloorplan2D({
  architecture,
  spec,
  showPower = false,
}: ChipFloorplan2DProps) {
  const blocks = architecture.blocks;
  const minX = Math.min(...blocks.map((b) => b.x));
  const minY = Math.min(...blocks.map((b) => b.y));
  const maxX = Math.max(...blocks.map((b) => b.x + b.width));
  const maxY = Math.max(...blocks.map((b) => b.y + b.height));
  const pad = 40;
  const vbW = maxX - minX + pad * 2;
  const vbH = maxY - minY + pad * 2;
  const dieSide = Math.sqrt(architecture.total_area_mm2 || 4).toFixed(1);
  const maxPower = Math.max(...blocks.map((b) => b.power_mw || 0), 1);

  return (
    <div className="relative w-full h-full min-h-[400px] bg-gradient-to-br from-[#0c0a14] via-[#12101c] to-[#0a0a0f] rounded-xl overflow-hidden">
      {/* Wafer edge glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(99,102,241,0.08)_0%,_transparent_70%)]" />

      <svg
        viewBox={`${minX - pad} ${minY - pad} ${vbW} ${vbH}`}
        className="w-full h-full"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <pattern id="circuit" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M0 10h8M12 10h8M10 0v8M10 12v8" stroke="#1e1b2e" strokeWidth="0.5" fill="none" />
          </pattern>
          <linearGradient id="dieGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1a1528" />
            <stop offset="50%" stopColor="#0f0d18" />
            <stop offset="100%" stopColor="#1a1528" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Die substrate */}
        <rect
          x={minX - pad + 10}
          y={minY - pad + 10}
          width={maxX - minX + pad * 2 - 20}
          height={maxY - minY + pad * 2 - 20}
          rx="8"
          fill="url(#dieGrad)"
          stroke="#4338ca"
          strokeWidth="1.5"
          opacity="0.9"
        />
        <rect
          x={minX - pad + 15}
          y={minY - pad + 15}
          width={maxX - minX + pad * 2 - 30}
          height={maxY - minY + pad * 2 - 30}
          fill="url(#circuit)"
          opacity="0.4"
        />

        {/* Metal routing traces between blocks */}
        {architecture.connections.slice(0, 20).map((conn) => {
          const src = blocks.find((b) => b.id === conn.source);
          const tgt = blocks.find((b) => b.id === conn.target);
          if (!src || !tgt) return null;
          const sx = src.x + src.width / 2;
          const sy = src.y + src.height / 2;
          const tx = tgt.x + tgt.width / 2;
          const ty = tgt.y + tgt.height / 2;
          return (
            <line
              key={conn.id}
              x1={sx}
              y1={sy}
              x2={tx}
              y2={ty}
              stroke="#c9a227"
              strokeWidth="0.8"
              opacity="0.25"
              strokeDasharray="4 2"
            />
          );
        })}

        {/* Floorplan blocks */}
        {blocks.map((block) => {
          const color = BLOCK_COLORS[block.type] || BLOCK_COLORS.default;
          const powerRatio = (block.power_mw || 0) / maxPower;
          const opacity = showPower ? 0.5 + powerRatio * 0.5 : 0.85;

          return (
            <g key={block.id}>
              <rect
                x={block.x + 2}
                y={block.y + 2}
                width={block.width}
                height={block.height}
                rx="4"
                fill={color}
                opacity={opacity * 0.3}
                filter="url(#glow)"
              />
              <rect
                x={block.x}
                y={block.y}
                width={block.width}
                height={block.height}
                rx="4"
                fill={color}
                opacity={opacity}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="1"
              />
              {/* Gold metal layer on top */}
              <rect
                x={block.x + 3}
                y={block.y + 3}
                width={block.width - 6}
                height={block.height - 6}
                rx="2"
                fill="none"
                stroke="#c9a227"
                strokeWidth="0.5"
                opacity="0.4"
              />
              <text
                x={block.x + block.width / 2}
                y={block.y + block.height / 2 - 4}
                textAnchor="middle"
                fill="white"
                fontSize="9"
                fontWeight="600"
                opacity="0.95"
              >
                {block.label.split("(")[0].trim()}
              </text>
              {block.power_mw && (
                <text
                  x={block.x + block.width / 2}
                  y={block.y + block.height / 2 + 8}
                  textAnchor="middle"
                  fill="rgba(255,255,255,0.7)"
                  fontSize="7"
                >
                  {block.power_mw >= 1000
                    ? `${(block.power_mw / 1000).toFixed(1)}W`
                    : `${block.power_mw.toFixed(0)}mW`}
                </text>
              )}
            </g>
          );
        })}

        {/* Scale bar */}
        <g transform={`translate(${minX}, ${maxY + pad - 25})`}>
          <line x1="0" y1="0" x2="60" y2="0" stroke="#71717a" strokeWidth="1.5" />
          <line x1="0" y1="-3" x2="0" y2="3" stroke="#71717a" strokeWidth="1.5" />
          <line x1="60" y1="-3" x2="60" y2="3" stroke="#71717a" strokeWidth="1.5" />
          <text x="30" y="12" textAnchor="middle" fill="#71717a" fontSize="8">
            ~{dieSide} mm
          </text>
        </g>
      </svg>

      {/* Info overlay */}
      <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md rounded-lg px-3 py-2 border border-zinc-700/50">
        <div className="text-xs font-semibold text-zinc-100">{spec.name}</div>
        <div className="text-[10px] text-zinc-400">
          {spec.process_nm}nm · {architecture.total_area_mm2} mm² · Floorplan
        </div>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 right-3 bg-black/70 backdrop-blur-md rounded-lg px-3 py-2 border border-zinc-700/50 max-w-[180px]">
        <div className="text-[9px] text-zinc-500 uppercase tracking-wider mb-1.5">Components</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          {[...new Set(blocks.map((b) => b.type))].slice(0, 6).map((type) => (
            <div key={type} className="flex items-center gap-1.5">
              <div
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ background: BLOCK_COLORS[type] || BLOCK_COLORS.default }}
              />
              <span className="text-[9px] text-zinc-400 capitalize">{type.replace("_", " ")}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
