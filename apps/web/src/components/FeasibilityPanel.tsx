"use client";

import { CheckCircle, AlertTriangle, XCircle } from "lucide-react";
import type { FeasibilityCheck } from "@/lib/api";

const STATUS_CONFIG = {
  possible: {
    icon: CheckCircle,
    color: "text-green-400",
    bg: "bg-green-500/10 border-green-500/20",
  },
  needs_optimization: {
    icon: AlertTriangle,
    color: "text-yellow-400",
    bg: "bg-yellow-500/10 border-yellow-500/20",
  },
  impossible: {
    icon: XCircle,
    color: "text-red-400",
    bg: "bg-red-500/10 border-red-500/20",
  },
};

interface FeasibilityPanelProps {
  checks: FeasibilityCheck[];
  title: string;
}

export default function FeasibilityPanel({ checks, title }: FeasibilityPanelProps) {
  return (
    <div>
      <h3 className="text-lg font-semibold text-zinc-100 mb-4">{title}</h3>
      <div className="space-y-3">
        {checks.map((check, i) => {
          const config = STATUS_CONFIG[check.status];
          const Icon = config.icon;
          return (
            <div
              key={i}
              className={`flex gap-3 p-4 rounded-xl border ${config.bg}`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${config.color}`} />
              <div>
                <div className="text-sm font-medium text-zinc-200">
                  {check.category}
                </div>
                <div className="text-sm text-zinc-400 mt-0.5">{check.message}</div>
                {check.details && (
                  <div className="text-xs text-zinc-500 mt-1">{check.details}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
