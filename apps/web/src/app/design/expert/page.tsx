import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import ExpertForm from "@/components/ExpertForm";

export default function ExpertDesignPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <Link
        href="/design"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200 mb-8 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Design
      </Link>

      <h1 className="text-3xl font-bold text-zinc-100 mb-3">Expert Mode</h1>
      <p className="text-zinc-400 mb-10">
        Enter your design constraints. We&apos;ll generate architecture, validate
        physics, and simulate performance.
      </p>

      <ExpertForm />
    </div>
  );
}
