"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import type { ChipSpec, OptimizeResult } from "@/lib/api";

const OBJECTIVES = [
  { id: "lowest_power", label: "Lowest Power", icon: TrendingDown },
  { id: "highest_speed", label: "Highest Speed", icon: TrendingUp },
  { id: "lowest_cost", label: "Lowest Cost", icon: TrendingDown },
  { id: "smallest_area", label: "Smallest Area", icon: TrendingDown },
  { id: "highest_yield", label: "Highest Yield", icon: TrendingUp },
];

export default function OptimizePage() {
  const [loading, setLoading] = useState(false);
  const [selectedObjectives, setSelectedObjectives] = useState<string[]>(["lowest_power"]);
  const [result, setResult] = useState<OptimizeResult | null>(null);
  const [spec, setSpec] = useState<ChipSpec>({
    name: "Existing AI SoC",
    process_nm: 5,
    cores: 8,
    memory: "HBM3E",
    tops: 256,
    power_w: 200,
    needs_ai: true,
  });

  const toggleObjective = (id: string) => {
    setSelectedObjectives((prev) =>
      prev.includes(id) ? prev.filter((o) => o !== id) : [...prev, id]
    );
  };

  const runOptimize = async () => {
    if (selectedObjectives.length === 0) return;
    setLoading(true);
    try {
      const res = await api.optimize(spec, selectedObjectives);
      setResult(res);
    } catch {
      alert("Failed to connect to API. Make sure the backend is running on port 8001.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-16">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200 mb-8 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </Link>

      <h1 className="text-3xl font-bold text-zinc-100 mb-3">Optimize Chip</h1>
      <p className="text-zinc-400 mb-8">
        Take an existing design and optimize for your objectives.
      </p>

      {/* Current Spec */}
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Current Design</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { key: "process_nm", label: "Process (nm)" },
            { key: "tops", label: "TOPS" },
            { key: "power_w", label: "Power (W)" },
            { key: "cores", label: "Cores" },
          ].map(({ key, label }) => (
            <div key={key}>
              <label className="text-xs text-zinc-500">{label}</label>
              <input
                type="number"
                value={spec[key as keyof ChipSpec] as number}
                onChange={(e) =>
                  setSpec({ ...spec, [key]: Number(e.target.value) })
                }
                className="w-full mt-1 px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-100 text-sm focus:outline-none focus:border-cyan-500"
              />
            </div>
          ))}
          <div>
            <label className="text-xs text-zinc-500">Memory</label>
            <select
              value={spec.memory}
              onChange={(e) => setSpec({ ...spec, memory: e.target.value })}
              className="w-full mt-1 px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-100 text-sm focus:outline-none focus:border-cyan-500"
            >
              {["HBM4", "HBM3E", "HBM3", "LPDDR5X", "LPDDR5"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Objectives */}
      <div className="mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Optimization Objectives</h2>
        <div className="flex flex-wrap gap-3">
          {OBJECTIVES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => toggleObjective(id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                selectedObjectives.includes(id)
                  ? "border-amber-500 bg-amber-500/10 text-amber-400"
                  : "border-zinc-700 bg-zinc-800/50 text-zinc-400 hover:border-zinc-600"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={runOptimize}
        disabled={loading || selectedObjectives.length === 0}
        className="px-8 py-3 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-medium transition-colors disabled:opacity-50 flex items-center gap-2"
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        Run Optimization
      </button>

      {/* Results */}
      {result && (
        <div className="mt-12 space-y-6">
          <h2 className="text-xl font-semibold text-zinc-100">Optimization Results</h2>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6">
              <h3 className="text-sm font-medium text-zinc-500 mb-4">Original</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Process</span>
                  <span className="text-zinc-200">{result.original.process_nm}nm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">TOPS</span>
                  <span className="text-zinc-200">{result.original.tops}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Power</span>
                  <span className="text-zinc-200">{result.original.power_w}W</span>
                </div>
              </div>
            </div>

            <div className="bg-zinc-900/50 border border-green-500/20 rounded-2xl p-6">
              <h3 className="text-sm font-medium text-green-400 mb-4">Optimized</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Process</span>
                  <span className="text-zinc-200">{result.optimized.process_nm}nm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">TOPS</span>
                  <span className="text-zinc-200">{result.optimized.tops}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Power</span>
                  <span className="text-zinc-200">{result.optimized.power_w}W</span>
                </div>
              </div>
            </div>
          </div>

          {Object.keys(result.improvements).length > 0 && (
            <div className="flex flex-wrap gap-3">
              {Object.entries(result.improvements).map(([key, value]) => (
                <span
                  key={key}
                  className="px-3 py-1.5 rounded-full bg-green-500/10 text-green-400 text-xs font-medium"
                >
                  {key.replace(/_/g, " ")}: {value.toFixed(1)}%
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
