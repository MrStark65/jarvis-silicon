"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

interface CounterSpec {
  width: number;
  direction: "up" | "down";
  overflow: "wrap" | "saturate";
  reset_value: number;
}

interface BuildResult {
  rtl: string;
  synthesized: string;
  verification: { passed: boolean; depth: number; tool: string; cells: number };
  log: string;
}

const defaultSpec: CounterSpec = { width: 8, direction: "up", overflow: "wrap", reset_value: 0 };
const inputClass = "w-full rounded border border-[#2a3040] bg-[#0a0c11] px-3 py-2 text-sm text-zinc-100";
const actionClass = "rounded px-3 py-2 text-sm font-medium disabled:opacity-45";

async function callComponent<T>(operation: string, payload: unknown): Promise<T> {
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";
  const response = await fetch(`${api}/api/v1/components/counter/${operation}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "The component request could not be processed.");
  return result as T;
}

function downloadVerilog(filename: string, source: string) {
  const url = URL.createObjectURL(new Blob([source], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ComponentBuilder() {
  const [requirements, setRequirements] = useState("");
  const [spec, setSpec] = useState<CounterSpec>(defaultSpec);
  const [width, setWidth] = useState(String(defaultSpec.width));
  const [reset, setReset] = useState(String(defaultSpec.reset_value));
  const [drafted, setDrafted] = useState(false);
  const [pending, setPending] = useState<"draft" | "build" | null>(null);
  const [error, setError] = useState("");
  const [build, setBuild] = useState<BuildResult | null>(null);
  const [artifact, setArtifact] = useState<"rtl" | "synthesized" | "log">("rtl");

  async function draft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("draft");
    setError("");
    try {
      const candidate = await callComponent<CounterSpec>("draft", { requirements });
      setSpec(candidate);
      setWidth(String(candidate.width));
      setReset(String(candidate.reset_value));
      setBuild(null);
      setDrafted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI draft failed.");
    } finally {
      setPending(null);
    }
  }

  async function compile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("build");
    setError("");
    setBuild(null);
    try {
      const result = await callComponent<BuildResult>("build", { ...spec, width: Number(width), reset_value: Number(reset) });
      setBuild(result);
      setArtifact("rtl");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The RTL build failed.");
    } finally {
      setPending(null);
    }
  }

  return (
    <main className="mx-auto max-w-[1260px] space-y-5 px-4 py-8 md:px-8">
      <header>
        <h1 className="text-2xl font-semibold">AI Components</h1>
        <p className="mt-1 text-sm text-zinc-400">Draft, verify, and synthesize a synchronous digital counter.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <form onSubmit={draft} className="eda-panel flex flex-col gap-3 rounded-xl p-5">
          <h2 className="font-medium">Describe the counter</h2>
          <label htmlFor="requirements" className="text-sm text-zinc-400">Requirements sent to Gemini</label>
          <textarea id="requirements" className={`${inputClass} min-h-28`} required minLength={4} maxLength={3000}
            placeholder="12-bit up counter that saturates at its maximum and resets to 3"
            value={requirements} onChange={event => setRequirements(event.target.value)} />
          <button disabled={Boolean(pending)} className={`${actionClass} self-start border border-[#66502b] text-accent`}>
            {pending === "draft" ? "Drafting…" : "Draft with AI"}
          </button>
        </form>
        <form onSubmit={compile} className="eda-panel space-y-3 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium">Review the specification</h2>
            <span className="text-xs text-zinc-400">{drafted ? "Gemini draft · editable" : "Manual specification"}</span>
          </div>
          <p className="text-sm text-zinc-400">Active-high synchronous reset takes priority over load, then enable.</p>
          <fieldset disabled={Boolean(pending)} className="grid grid-cols-2 gap-3">
            <label className="text-sm text-zinc-400">Width (bits)
              <input className={inputClass} type="number" min={2} max={32} value={width} required
                onChange={event => { setWidth(event.target.value); setBuild(null); }} />
            </label>
            <label className="text-sm text-zinc-400">Reset value
              <input className={inputClass} type="number" min={0} max={2 ** Number(width || 2) - 1} value={reset} required
                onChange={event => { setReset(event.target.value); setBuild(null); }} />
            </label>
            <label className="text-sm text-zinc-400">Direction
              <select className={inputClass} value={spec.direction} onChange={event => {
                setSpec({ ...spec, direction: event.target.value as CounterSpec["direction"] }); setBuild(null);
              }}><option value="up">Up</option><option value="down">Down</option></select>
            </label>
            <label className="text-sm text-zinc-400">Overflow behavior
              <select className={inputClass} value={spec.overflow} onChange={event => {
                setSpec({ ...spec, overflow: event.target.value as CounterSpec["overflow"] }); setBuild(null);
              }}><option value="wrap">Wrap</option><option value="saturate">Saturate</option></select>
            </label>
          </fieldset>
          <button disabled={Boolean(pending)} className={`${actionClass} eda-btn-primary`}>
            {pending === "build" ? "Verifying and synthesizing…" : "Verify and synthesize"}
          </button>
        </form>
      </div>
      {error && <p role="alert" className="max-h-60 overflow-auto whitespace-pre-wrap rounded border border-red-800 p-3 text-sm text-red-300">{error}</p>}
      {build && (
        <section className="eda-panel space-y-4 rounded-xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-medium">Build results</h2>
              <p className="mt-1 text-sm text-emerald-300">
                Bounded comparison passed at depth {build.verification.depth} · {build.verification.cells} generic synthesized cells
              </p>
              <p className="mt-1 text-xs text-zinc-400">{build.verification.tool}</p>
            </div>
            <Link href="/layout-explorer" className="text-sm text-accent underline underline-offset-4">Open a routed layout</Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {([["rtl", "Generated RTL"], ["synthesized", "Synthesized Verilog"], ["log", "Tool log"]] as const).map(([key, label]) => (
              <button key={key} aria-pressed={artifact === key} className={`${actionClass} border border-[#2a3040] ${artifact === key ? "eda-tab-active" : ""}`}
                onClick={() => setArtifact(key)}>{label}</button>
            ))}
            {artifact !== "log" && <button className={`${actionClass} ml-auto text-accent`} onClick={() => {
              downloadVerilog(artifact === "rtl" ? "counter.v" : "counter_synth.v", build[artifact]);
            }}>Download Verilog</button>}
          </div>
          <pre className="max-h-96 overflow-auto rounded bg-[#08090c] p-4 text-xs text-zinc-200">{build[artifact]}</pre>
        </section>
      )}
    </main>
  );
}
