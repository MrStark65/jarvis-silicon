"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import DesignResults from "@/components/DesignResults";
import { loadDesignResult } from "@/lib/api";
import type { DesignPipelineResult } from "@/lib/api";

export default function ResultsPage() {
  const router = useRouter();
  const [result, setResult] = useState<DesignPipelineResult | null>(null);

  useEffect(() => {
    const data = loadDesignResult();
    if (!data) {
      router.push("/design");
    } else {
      setResult(data);
    }
  }, [router]);

  if (!result) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <Link
        href="/design"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200 mb-8 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Design Another Chip
      </Link>
      <DesignResults result={result} />
    </div>
  );
}
