import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import InterviewFlow from "@/components/InterviewFlow";

export default function BeginnerDesignPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <Link
        href="/design"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200 mb-8 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Design
      </Link>
      <InterviewFlow />
    </div>
  );
}
