"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { api, saveDesignResult } from "@/lib/api";

const MEMORY_OPTIONS = ["HBM4", "HBM3E", "HBM3", "LPDDR5X", "LPDDR5", "DDR5"];
const PCIE_OPTIONS = ["PCIe Gen6", "PCIe Gen5", "PCIe Gen4", "PCIe Gen3"];

export default function ExpertForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    process_nm: 5,
    tops: 256,
    memory: "HBM3E",
    pcie: "PCIe Gen5",
    power_w: 200,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const result = await api.expertDesign(form);
      saveDesignResult(result);
      router.push("/results");
    } catch {
      alert("Failed to connect to API. Make sure the backend is running on port 8001.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-lg mx-auto space-y-6">
      <div>
        <label className="block text-sm font-medium text-zinc-300 mb-2">
          Process Node (nm)
        </label>
        <input
          type="number"
          value={form.process_nm}
          onChange={(e) => setForm({ ...form, process_nm: Number(e.target.value) })}
          min={3}
          max={180}
          className="w-full px-4 py-3 rounded-xl bg-zinc-800 border border-zinc-700 text-zinc-100 focus:outline-none focus:border-cyan-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-300 mb-2">
          Performance (TOPS)
        </label>
        <input
          type="number"
          value={form.tops}
          onChange={(e) => setForm({ ...form, tops: Number(e.target.value) })}
          min={1}
          className="w-full px-4 py-3 rounded-xl bg-zinc-800 border border-zinc-700 text-zinc-100 focus:outline-none focus:border-cyan-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-300 mb-2">Memory</label>
        <select
          value={form.memory}
          onChange={(e) => setForm({ ...form, memory: e.target.value })}
          className="w-full px-4 py-3 rounded-xl bg-zinc-800 border border-zinc-700 text-zinc-100 focus:outline-none focus:border-cyan-500"
        >
          {MEMORY_OPTIONS.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-300 mb-2">PCIe</label>
        <select
          value={form.pcie}
          onChange={(e) => setForm({ ...form, pcie: e.target.value })}
          className="w-full px-4 py-3 rounded-xl bg-zinc-800 border border-zinc-700 text-zinc-100 focus:outline-none focus:border-cyan-500"
        >
          {PCIE_OPTIONS.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-300 mb-2">
          Power Budget (W)
        </label>
        <input
          type="number"
          value={form.power_w}
          onChange={(e) => setForm({ ...form, power_w: Number(e.target.value) })}
          min={0.1}
          step={0.1}
          className="w-full px-4 py-3 rounded-xl bg-zinc-800 border border-zinc-700 text-zinc-100 focus:outline-none focus:border-cyan-500"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-3.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        Generate Architecture
      </button>
    </form>
  );
}
