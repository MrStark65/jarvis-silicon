import Link from "next/link";
import { ArrowLeft, GraduationCap, Wrench } from "lucide-react";

export default function DesignPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-16">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200 mb-8 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </Link>

      <h1 className="text-3xl font-bold text-zinc-100 mb-3">Design a Chip</h1>
      <p className="text-zinc-400 mb-12">
        Choose how you&apos;d like to specify your requirements.
      </p>

      <div className="grid md:grid-cols-2 gap-6">
        <Link
          href="/design/beginner"
          className="group rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 hover:border-cyan-500/50 transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-cyan-500/10 flex items-center justify-center mb-5">
            <GraduationCap className="w-6 h-6 text-cyan-400" />
          </div>
          <h2 className="text-xl font-semibold text-zinc-100 mb-2">Beginner Mode</h2>
          <p className="text-zinc-400 text-sm leading-relaxed">
            Just tell us what you want — &quot;I want an AI chip for a drone.&quot;
            Our AI will interview you and handle the engineering.
          </p>
          <div className="mt-4 text-cyan-400 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
            Start interview →
          </div>
        </Link>

        <Link
          href="/design/expert"
          className="group rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 hover:border-blue-500/50 transition-all"
        >
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center mb-5">
            <Wrench className="w-6 h-6 text-blue-400" />
          </div>
          <h2 className="text-xl font-semibold text-zinc-100 mb-2">Expert Mode</h2>
          <p className="text-zinc-400 text-sm leading-relaxed">
            Enter your constraints directly — process node, TOPS, memory, PCIe, power.
            No interview, straight to architecture.
          </p>
          <div className="mt-4 text-blue-400 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
            Enter specs →
          </div>
        </Link>
      </div>
    </div>
  );
}
