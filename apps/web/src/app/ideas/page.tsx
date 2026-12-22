"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { ResearchReport } from "@/lib/api";
import ResearchResults from "@/components/ResearchResults";

export default function ResearchPage() {
  const [topic, setTopic] = useState(
    "Invent an AI chip that runs on mobile phones with high FPS and 4 CPU cores"
  );
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ResearchReport | null>(null);

  const runResearch = async () => {
    setLoading(true);
    try {
      const result = await api.research(topic);
      setReport(result);
    } catch {
      alert("Failed to connect to API. Make sure the backend is running on port 8001.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-8">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-mono text-[#6b7280] hover:text-[#e8a838] mb-6 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        BACK
      </Link>

      <div className="eda-panel rounded-lg p-6 mb-8">
        <h1 className="text-2xl font-mono font-semibold text-[#e8e6e3] mb-1">Research Mode</h1>
        <p className="text-[#6b7280] text-sm font-mono mb-6">
          Explore novel architectures — each idea includes 3D block diagram, package assembly, and feasibility.
        </p>

        <div className="flex gap-3">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="flex-1 px-4 py-3 rounded-lg bg-[#12141c] border border-[#1e2230] text-[#e8e6e3] font-mono text-sm focus:outline-none focus:border-[#e8a838]/50"
            placeholder="Describe your research topic..."
            onKeyDown={(e) => e.key === "Enter" && runResearch()}
          />
          <button
            onClick={runResearch}
            disabled={loading || !topic.trim()}
            className="px-6 py-3 eda-btn-primary rounded-lg text-sm font-mono flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            EXPLORE
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-[#e8a838]" />
          <p className="text-sm font-mono text-[#6b7280]">
            Generating architectures · running physics sim · building 3D models…
          </p>
        </div>
      )}

      {report && !loading && <ResearchResults report={report} />}
    </div>
  );
}
