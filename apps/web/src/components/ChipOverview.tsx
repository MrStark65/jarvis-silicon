"use client";

import type { DesignPipelineResult } from "@/lib/api";
import { Thermometer, Zap, Cpu, DollarSign, TrendingUp } from "lucide-react";

interface ChipOverviewProps {
  result: DesignPipelineResult;
  onOpenMarket?: () => void;
}

export default function ChipOverview({ result, onOpenMarket }: ChipOverviewProps) {
  const { spec, architecture, simulation, report, market_research } = result;
  const topsPerW = spec.power_w > 0 ? (spec.tops / spec.power_w).toFixed(1) : "0";

  const gauges = [
    {
      label: "Performance",
      value: spec.tops,
      unit: "TOPS",
      max: Math.max(spec.tops * 1.5, 50),
      color: "from-cyan-500 to-blue-500",
      icon: Cpu,
    },
    {
      label: "Power",
      value: spec.power_w,
      unit: "W",
      max: Math.max(spec.power_w * 2, 20),
      color: "from-yellow-500 to-orange-500",
      icon: Zap,
    },
    {
      label: "Temperature",
      value: simulation.heat_c,
      unit: "°C",
      max: 125,
      color: simulation.heat_c > 85 ? "from-red-500 to-orange-500" : "from-green-500 to-emerald-500",
      icon: Thermometer,
    },
    {
      label: "Yield",
      value: simulation.yield_percent,
      unit: "%",
      max: 100,
      color: "from-purple-500 to-violet-500",
      icon: TrendingUp,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Status banner */}
      <div
        className={`rounded-xl px-5 py-3 border flex items-center justify-between ${
          report.summary.includes("passes")
            ? "bg-green-950/30 border-green-800/40"
            : report.summary.includes("optimizations")
              ? "bg-yellow-950/30 border-yellow-800/40"
              : "bg-red-950/30 border-red-800/40"
        }`}
      >
        <p className="text-sm text-zinc-300">{report.summary}</p>
        <div className="flex gap-4 text-xs text-zinc-400 shrink-0 ml-4">
          <span>{spec.process_nm}nm</span>
          <span>{architecture.total_area_mm2} mm²</span>
          <span>{topsPerW} TOPS/W</span>
        </div>
      </div>

      {/* Visual gauges */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {gauges.map((g) => {
          const pct = Math.min((g.value / g.max) * 100, 100);
          return (
            <div
              key={g.label}
              className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 relative overflow-hidden"
            >
              <div className="flex items-center gap-2 mb-3">
                <g.icon className="w-4 h-4 text-zinc-500" />
                <span className="text-xs text-zinc-500 uppercase tracking-wider">{g.label}</span>
              </div>
              <div className="text-2xl font-bold text-zinc-100">
                {g.value}
                <span className="text-sm font-normal text-zinc-500 ml-1">{g.unit}</span>
              </div>
              <div className="mt-3 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${g.color}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick specs strip */}
      <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
        {[
          { label: "Process", value: `${spec.process_nm}nm` },
          { label: "Cores", value: `${spec.cores}` },
          { label: "Memory", value: spec.memory },
          { label: "Clock", value: `${simulation.clock_ghz} GHz` },
          { label: "Cost", value: `$${simulation.cost_usd}` },
          { label: "Bandwidth", value: `${simulation.bandwidth_gbps} GB/s` },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-zinc-900/30 border border-zinc-800/50 rounded-lg px-3 py-2 text-center"
          >
            <div className="text-[10px] text-zinc-600 uppercase">{item.label}</div>
            <div className="text-sm font-semibold text-zinc-300 mt-0.5">{item.value}</div>
          </div>
        ))}
      </div>

      {/* Market snapshot */}
      {market_research && (
        <button
          onClick={onOpenMarket}
          className="w-full bg-gradient-to-r from-indigo-950/40 to-cyan-950/40 border border-indigo-800/30 rounded-xl p-4 hover:border-indigo-600/50 transition-colors text-left group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-indigo-400" />
              <span className="text-sm font-semibold text-zinc-200">Market Research</span>
              <span className="text-xs text-zinc-500">— {market_research.target_segment}</span>
            </div>
            <span className="text-xs text-indigo-400 group-hover:text-indigo-300">
              View full analysis →
            </span>
          </div>
          <div className="grid grid-cols-4 gap-4 mt-3">
            <div>
              <div className="text-lg font-bold text-zinc-100">${market_research.market_size_usd_b}B</div>
              <div className="text-[10px] text-zinc-500">Market Size</div>
            </div>
            <div>
              <div className="text-lg font-bold text-zinc-100">${market_research.pricing_recommendation_usd}</div>
              <div className="text-[10px] text-zinc-500">Target Price</div>
            </div>
            <div>
              <div className="text-lg font-bold text-green-400">{market_research.market_growth_cagr}%</div>
              <div className="text-[10px] text-zinc-500">CAGR</div>
            </div>
            <div>
              <div className="text-lg font-bold text-zinc-100">{market_research.competitors.length}</div>
              <div className="text-[10px] text-zinc-500">Competitors</div>
            </div>
          </div>
        </button>
      )}
    </div>
  );
}
