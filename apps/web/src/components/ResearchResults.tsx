"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  Lightbulb,
  BookOpen,
  Shield,
  Layers,
  Box,
  BarChart3,
  FileText,
} from "lucide-react";
import FeasibilityPanel from "./FeasibilityPanel";
import ChipOverview from "./ChipOverview";
import type { ResearchReport, ResearchIdea, DesignPipelineResult } from "@/lib/api";

const BlockDiagram3D = dynamic(() => import("./BlockDiagram3D"), { ssr: false });
const ChipPackageViewer = dynamic(() => import("./ChipPackageViewer"), { ssr: false });

function ideaToPipeline(idea: ResearchIdea): DesignPipelineResult {
  return {
    spec: idea.spec,
    architecture: idea.architecture,
    simulation: idea.simulation,
    feasibility: idea.feasibility,
    report: {
      id: idea.id,
      created_at: new Date().toISOString(),
      spec: idea.spec,
      architecture: idea.architecture,
      feasibility: idea.feasibility.physics,
      simulation: idea.simulation,
      summary: idea.description,
      recommendations: [
        `Novelty score: ${(idea.novelty_score * 100).toFixed(0)}%`,
        idea.power_improvement_percent != null
          ? `Estimated power reduction: ${idea.power_improvement_percent}%`
          : "",
        idea.performance_improvement_percent != null
          ? `Estimated performance gain: +${idea.performance_improvement_percent}%`
          : "",
      ].filter(Boolean),
    },
  };
}

interface ResearchResultsProps {
  report: ResearchReport;
}

export default function ResearchResults({ report }: ResearchResultsProps) {
  const [selectedId, setSelectedId] = useState(report.ideas[0]?.id ?? "");
  const [activeTab, setActiveTab] = useState<
    "diagram" | "3d" | "feasibility" | "papers"
  >("diagram");

  const selected = report.ideas.find((i) => i.id === selectedId) ?? report.ideas[0];
  if (!selected) return null;

  const pipeline = ideaToPipeline(selected);

  const tabs = [
    { id: "diagram" as const, label: "3D Block Diagram", icon: Layers },
    { id: "3d" as const, label: "Package Assembly", icon: Box },
    { id: "feasibility" as const, label: "Feasibility", icon: BarChart3 },
    { id: "papers" as const, label: "References", icon: FileText },
  ];

  return (
    <div className="space-y-6">
      {/* Idea selector */}
      <div>
        <h2 className="text-sm font-mono text-[#6b7280] uppercase tracking-wider mb-3 flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-[#e8a838]" />
          Architecture Ideas — select to visualize
        </h2>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {report.ideas.map((idea) => (
            <button
              key={idea.id}
              onClick={() => {
                setSelectedId(idea.id);
                setActiveTab("diagram");
              }}
              className={`text-left p-4 rounded-lg border transition-all ${
                selectedId === idea.id
                  ? "border-[#e8a838]/50 bg-[#e8a838]/8 ring-1 ring-[#e8a838]/30"
                  : "border-[#1e2230] bg-[#0a0b0f] hover:border-[#2a3040] hover:bg-[#12141c]"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3 className="text-sm font-mono text-[#e8e6e3] leading-snug">{idea.title}</h3>
                <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-mono bg-[#e8a838]/15 text-[#e8a838] border border-[#e8a838]/25">
                  {(idea.novelty_score * 100).toFixed(0)}%
                </span>
              </div>
              <p className="text-[11px] text-[#6b7280] line-clamp-2 mb-2">{idea.description}</p>
              <div className="flex flex-wrap gap-2 text-[9px] font-mono text-[#4b5563]">
                <span>{idea.spec.process_nm}nm</span>
                <span>{idea.spec.tops} TOPS</span>
                <span>{idea.architecture.total_area_mm2} mm²</span>
                <span>{idea.simulation.heat_c}°C</span>
                {idea.architecture.layout_profile && (
                  <span className="text-[#e8a838]">{idea.architecture.layout_profile.replace("_", " ")}</span>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Selected idea header + metrics */}
      <div className="eda-panel rounded-lg p-4">
        <h1 className="text-xl font-mono font-semibold text-[#e8e6e3]">{selected.spec.name}</h1>
        <p className="text-[#6b7280] text-xs font-mono mt-1">
          {selected.spec.process_nm}nm · {selected.spec.tops} TOPS · {selected.spec.memory} · {selected.spec.power_w}W
        </p>
        <p className="text-[#9ca3af] text-sm mt-3 leading-relaxed">{selected.description}</p>
      </div>

      <ChipOverview result={pipeline} onOpenMarket={() => setActiveTab("feasibility")} />

      {/* Visual tabs */}
      <div className="border-b border-[#1e2230] bg-[#0a0b0f] rounded-t-lg">
        <div className="flex gap-0.5 px-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-[11px] font-mono uppercase tracking-wide border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-[#e8a838] text-[#e8a838] bg-[#e8a838]/5"
                  : "border-transparent text-[#6b7280] hover:text-[#e8e6e3]"
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "diagram" && (
        <BlockDiagram3D architecture={selected.architecture} chipName={selected.spec.name} />
      )}
      {activeTab === "3d" && (
        <ChipPackageViewer
          architecture={selected.architecture}
          spec={selected.spec}
          simulation={selected.simulation}
        />
      )}
      {activeTab === "feasibility" && (
        <div className="grid md:grid-cols-2 gap-6">
          <FeasibilityPanel checks={selected.feasibility.physics.checks} title="Physics Validation" />
          <FeasibilityPanel checks={selected.feasibility.manufacturing.checks} title="Manufacturing Validation" />
          <div className="md:col-span-2 eda-panel rounded-lg p-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            {[
              ["Junction Temp", `${selected.simulation.heat_c}°C`],
              ["Clock", `${selected.simulation.clock_ghz} GHz`],
              ["Bandwidth", `${selected.simulation.bandwidth_gbps} GB/s`],
              ["Yield", `${selected.simulation.yield_percent}%`],
            ].map(([k, v]) => (
              <div key={k}>
                <div className="text-[10px] font-mono text-[#6b7280] uppercase">{k}</div>
                <div className="text-lg font-mono text-[#e8a838] mt-1">{v}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {activeTab === "papers" && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="eda-panel rounded-lg p-5">
            <h3 className="text-sm font-mono text-[#e8e6e3] mb-3 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-400" /> Papers Referenced
            </h3>
            <ul className="space-y-2">
              {report.papers_referenced.map((paper, i) => (
                <li key={i} className="text-xs text-[#9ca3af] flex gap-2 font-mono">
                  <span className="text-[#4b5563]">{i + 1}.</span>
                  {paper}
                </li>
              ))}
            </ul>
          </div>
          <div className="eda-panel rounded-lg p-5">
            <h3 className="text-sm font-mono text-[#e8e6e3] mb-3 flex items-center gap-2">
              <Shield className="w-4 h-4 text-red-400" /> Patent Landscape
            </h3>
            <ul className="space-y-2">
              {report.patent_notes.map((note, i) => (
                <li key={i} className="text-xs text-[#9ca3af] flex gap-2">
                  <span className="text-[#e8a838]">→</span>
                  {note}
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-2 bg-yellow-500/5 border border-yellow-500/20 rounded-lg p-4 text-xs text-yellow-200/80">
            {report.disclaimer}
          </div>
        </div>
      )}
    </div>
  );
}
