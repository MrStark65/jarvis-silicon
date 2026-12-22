"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Download,
  BarChart3,
  Layers,
  Box,
  TrendingUp,
} from "lucide-react";
import FeasibilityPanel from "./FeasibilityPanel";
import ChipOverview from "./ChipOverview";
import type { DesignPipelineResult } from "@/lib/api";

const BlockDiagram3D = dynamic(() => import("./BlockDiagram3D"), { ssr: false });
const ChipPackageViewer = dynamic(() => import("./ChipPackageViewer"), { ssr: false });
const MarketResearchPanel = dynamic(() => import("./MarketResearchPanel"), { ssr: false });

interface DesignResultsProps {
  result: DesignPipelineResult;
}

export default function DesignResults({ result }: DesignResultsProps) {
  const [activeTab, setActiveTab] = useState<
    "diagram" | "3d" | "market" | "feasibility" | "report"
  >("diagram");
  const { spec, architecture, feasibility, simulation, report, market_research } = result;

  const downloadReport = () => {
    const content = generateMarkdownReport(result);
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jarvis-design-${report.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs = [
    { id: "diagram" as const, label: "3D Block Diagram", icon: Layers },
    { id: "3d" as const, label: "Package Assembly", icon: Box },
    { id: "market" as const, label: "Market Research", icon: TrendingUp },
    { id: "feasibility" as const, label: "Feasibility", icon: BarChart3 },
    { id: "report" as const, label: "Report", icon: Download },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-mono font-semibold text-[#e8e6e3] tracking-tight">{spec.name}</h1>
          <p className="text-[#6b7280] text-xs font-mono mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{spec.process_nm}nm · {spec.tops} TOPS · {spec.memory} · {spec.power_w}W TDP</span>
            {architecture.layout_profile && (
              <span className="text-[#e8a838] uppercase tracking-wide">
                {architecture.layout_profile.replace(/_/g, " ")}
              </span>
            )}
          </p>
        </div>
        <button
          onClick={downloadReport}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#12141c] hover:bg-[#1a1d28] text-[#e8e6e3] rounded text-xs font-mono transition-colors border border-[#1e2230] shrink-0"
        >
          <Download className="w-4 h-4" />
          Export Report
        </button>
      </div>

      {/* Visual overview dashboard */}
      <ChipOverview
        result={result}
        onOpenMarket={() => setActiveTab("market")}
      />

      {/* Tabs — EDA style */}
      <div className="border-b border-[#1e2230] bg-[#0a0b0f]">
        <div className="flex gap-0.5 px-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-[11px] font-mono uppercase tracking-wide border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-[#e8a838] text-[#e8a838] bg-[#e8a838]/5"
                  : "border-transparent text-[#6b7280] hover:text-[#e8e6e3] hover:bg-[#12141c]"
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === "diagram" && (
        <BlockDiagram3D architecture={architecture} chipName={spec.name} />
      )}
      {activeTab === "3d" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-zinc-400">Package concept</span>
            <Link href="/layout-explorer" className="text-accent underline underline-offset-4">Inspect a physical layout</Link>
          </div>
          <ChipPackageViewer architecture={architecture} spec={spec} simulation={simulation} />
        </div>
      )}
      {activeTab === "market" && market_research && (
        <MarketResearchPanel market={market_research} spec={spec} />
      )}
      {activeTab === "market" && !market_research && (
        <div className="text-center py-16 text-zinc-500">
          <TrendingUp className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>Market research not available for this design.</p>
          <p className="text-sm mt-1">Run a new design to generate market analysis.</p>
        </div>
      )}
      {activeTab === "feasibility" && (
        <div className="grid md:grid-cols-2 gap-8">
          <FeasibilityPanel
            checks={feasibility.physics.checks}
            title="Physics Validation"
          />
          <FeasibilityPanel
            checks={feasibility.manufacturing.checks}
            title="Manufacturing Validation"
          />
        </div>
      )}
      {activeTab === "report" && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-zinc-100 mb-2">Summary</h3>
            <p className="text-zinc-300">{report.summary}</p>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-zinc-100 mb-3">Recommendations</h3>
            <ul className="space-y-2">
              {report.recommendations.map((rec, i) => (
                <li key={i} className="flex gap-2 text-zinc-300 text-sm">
                  <span className="text-cyan-400 shrink-0">→</span>
                  {rec}
                </li>
              ))}
            </ul>
          </div>
          <div className="text-xs text-zinc-500 pt-4 border-t border-zinc-800">
            Report ID: {report.id} · Generated: {new Date(report.created_at).toLocaleString()}
          </div>
        </div>
      )}
    </div>
  );
}

function generateMarkdownReport(result: DesignPipelineResult): string {
  const { spec, architecture, feasibility, simulation, report } = result;
  return `# ${spec.name} — Design Report

**Generated:** ${report.created_at}
**Report ID:** ${report.id}

## Summary

${report.summary}

## Specifications

| Parameter | Value |
|-----------|-------|
| Process | ${spec.process_nm}nm |
| TOPS | ${spec.tops} |
| Cores | ${spec.cores} |
| Memory | ${spec.memory} |
| Power | ${spec.power_w}W |
| Die Area | ${architecture.total_area_mm2} mm² |

## Simulation Results

| Metric | Value |
|--------|-------|
| Junction Temperature | ${simulation.heat_c}°C |
| Clock Frequency | ${simulation.clock_ghz} GHz |
| Latency | ${simulation.latency_ns} ns |
| Memory Bandwidth | ${simulation.bandwidth_gbps} GB/s |
| Yield | ${simulation.yield_percent}% |
| Est. Cost (1K units) | $${simulation.cost_usd} |

## Physics Validation

${feasibility.physics.checks.map((c) => `- **${c.category}** [${c.status}]: ${c.message}`).join("\n")}

## Manufacturing Validation

${feasibility.manufacturing.checks.map((c) => `- **${c.category}** [${c.status}]: ${c.message}`).join("\n")}

## Recommendations

${report.recommendations.map((r) => `- ${r}`).join("\n")}

---
*Generated by Jarvis Silicon*
`;
}
