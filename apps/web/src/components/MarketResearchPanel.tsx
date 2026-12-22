"use client";

import { useMemo } from "react";
import {
  TrendingUp,
  DollarSign,
  Target,
  AlertTriangle,
  Zap,
  Award,
  BarChart3,
} from "lucide-react";
import type { MarketResearch, ChipSpec } from "@/lib/api";

interface MarketResearchPanelProps {
  market: MarketResearch;
  spec: ChipSpec;
}

function HorizontalBarChart({
  items,
  maxVal,
  unit,
  highlightIndex,
}: {
  items: { label: string; value: number; sub?: string }[];
  maxVal: number;
  unit: string;
  highlightIndex: number;
}) {
  return (
    <div className="space-y-2.5">
      {items.map((item, i) => {
        const pct = (item.value / maxVal) * 100;
        const isHighlight = i === highlightIndex;
        return (
          <div key={item.label}>
            <div className="flex justify-between text-xs mb-1">
              <span className={isHighlight ? "text-cyan-400 font-semibold" : "text-zinc-400"}>
                {item.label}
              </span>
              <span className={isHighlight ? "text-cyan-300 font-medium" : "text-zinc-500"}>
                {item.value}{unit} {item.sub && <span className="text-zinc-600">({item.sub})</span>}
              </span>
            </div>
            <div className="h-2.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  isHighlight
                    ? "bg-gradient-to-r from-cyan-600 to-cyan-400"
                    : "bg-zinc-600"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ScatterPlot({
  points,
  xLabel,
  yLabel,
}: {
  points: { x: number; y: number; label: string; highlight?: boolean }[];
  xLabel: string;
  yLabel: string;
}) {
  const W = 340;
  const H = 220;
  const pad = { t: 20, r: 20, b: 35, l: 45 };
  const maxX = Math.max(...points.map((p) => p.x), 1) * 1.15;
  const maxY = Math.max(...points.map((p) => p.y), 1) * 1.15;

  const sx = (v: number) => pad.l + (v / maxX) * (W - pad.l - pad.r);
  const sy = (v: number) => H - pad.b - (v / maxY) * (H - pad.t - pad.b);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {/* Grid */}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line
            x1={pad.l}
            y1={sy(maxY * t)}
            x2={W - pad.r}
            y2={sy(maxY * t)}
            stroke="#27272a"
            strokeWidth="0.5"
          />
          <line
            x1={sx(maxX * t)}
            y1={pad.t}
            x2={sx(maxX * t)}
            y2={H - pad.b}
            stroke="#27272a"
            strokeWidth="0.5"
          />
        </g>
      ))}
      {/* Axes labels */}
      <text x={W / 2} y={H - 5} textAnchor="middle" fill="#71717a" fontSize="9">
        {xLabel}
      </text>
      <text
        x={12}
        y={H / 2}
        textAnchor="middle"
        fill="#71717a"
        fontSize="9"
        transform={`rotate(-90, 12, ${H / 2})`}
      >
        {yLabel}
      </text>
      {/* Points */}
      {points.map((p) => (
        <g key={p.label}>
          <circle
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={p.highlight ? 8 : 5}
            fill={p.highlight ? "#06b6d4" : "#52525b"}
            stroke={p.highlight ? "#67e8f9" : "#71717a"}
            strokeWidth={p.highlight ? 2 : 1}
            opacity={p.highlight ? 1 : 0.8}
          />
          <text
            x={sx(p.x)}
            y={sy(p.y) - (p.highlight ? 12 : 9)}
            textAnchor="middle"
            fill={p.highlight ? "#67e8f9" : "#a1a1aa"}
            fontSize={p.highlight ? 8 : 7}
            fontWeight={p.highlight ? "600" : "400"}
          >
            {p.label.length > 14 ? p.label.slice(0, 12) + "…" : p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function MarketGrowthChart({ sizeB, cagr }: { sizeB: number; cagr: number }) {
  const years = [2024, 2025, 2026, 2027, 2028, 2029];
  const baseYear = 2024;
  const values = years.map((y) => sizeB * Math.pow(1 + cagr / 100, y - baseYear));
  const maxV = Math.max(...values);

  return (
    <div className="flex items-end gap-2 h-32">
      {years.map((year, i) => {
        const h = (values[i] / maxV) * 100;
        return (
          <div key={year} className="flex-1 flex flex-col items-center gap-1">
            <span className="text-[9px] text-zinc-500">${values[i].toFixed(1)}B</span>
            <div
              className="w-full rounded-t-md bg-gradient-to-t from-indigo-600 to-indigo-400 transition-all"
              style={{ height: `${h}%`, minHeight: 4 }}
            />
            <span className="text-[9px] text-zinc-600">{year}</span>
          </div>
        );
      })}
    </div>
  );
}

function TamSamSomFunnel({ tam, sam, som }: { tam: number; sam: number; som: number }) {
  const layers = [
    { label: "TAM", value: tam, color: "from-purple-600/30 to-purple-500/10", width: "100%" },
    { label: "SAM", value: sam, color: "from-cyan-600/30 to-cyan-500/10", width: "72%" },
    { label: "SOM", value: som, color: "from-green-600/30 to-green-500/10", width: "45%" },
  ];
  return (
    <div className="flex flex-col items-center gap-1 py-2">
      {layers.map((l) => (
        <div
          key={l.label}
          className={`relative rounded-lg bg-gradient-to-r ${l.color} border border-zinc-700/50 py-3 px-4 text-center`}
          style={{ width: l.width }}
        >
          <div className="text-xs font-semibold text-zinc-200">{l.label}</div>
          <div className="text-lg font-bold text-zinc-100">${l.value.toFixed(2)}B</div>
        </div>
      ))}
    </div>
  );
}

function PositioningMatrix({
  chips,
}: {
  chips: { name: string; price: number; tops: number; highlight?: boolean }[];
}) {
  const maxPrice = Math.max(...chips.map((c) => c.price), 1);
  const maxTops = Math.max(...chips.map((c) => c.tops), 1);

  return (
    <div className="relative w-full aspect-square max-w-[280px] mx-auto">
      <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-px bg-zinc-700 rounded-xl overflow-hidden">
        <div className="bg-zinc-900/80 p-2 flex items-start justify-center">
          <span className="text-[8px] text-zinc-600 text-center">Premium<br />Low Perf</span>
        </div>
        <div className="bg-zinc-900/80 p-2 flex items-start justify-center">
          <span className="text-[8px] text-zinc-600 text-center">Premium<br />High Perf</span>
        </div>
        <div className="bg-zinc-900/80 p-2 flex items-end justify-center">
          <span className="text-[8px] text-zinc-600 text-center">Budget<br />Low Perf</span>
        </div>
        <div className="bg-green-950/30 p-2 flex items-end justify-center border border-green-500/20">
          <span className="text-[8px] text-green-600/80 text-center font-medium">Sweet Spot<br />Value + Perf</span>
        </div>
      </div>
      {chips.map((chip) => {
        const x = 8 + (chip.price / maxPrice) * 84;
        const y = 92 - (chip.tops / maxTops) * 84;
        return (
          <div
            key={chip.name}
            className={`absolute w-3 h-3 rounded-full -translate-x-1/2 -translate-y-1/2 ${
              chip.highlight
                ? "bg-cyan-400 ring-2 ring-cyan-300 ring-offset-1 ring-offset-zinc-900"
                : "bg-zinc-500"
            }`}
            style={{ left: `${x}%`, top: `${y}%` }}
            title={`${chip.name}: $${chip.price}, ${chip.tops} TOPS`}
          />
        );
      })}
      <div className="absolute -bottom-5 left-0 right-0 text-center text-[9px] text-zinc-500">
        Price →
      </div>
      <div
        className="absolute -left-1 top-0 bottom-0 flex items-center text-[9px] text-zinc-500"
        style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
      >
        Performance →
      </div>
    </div>
  );
}

export default function MarketResearchPanel({ market, spec }: MarketResearchPanelProps) {
  const ourTopsW = spec.power_w > 0 ? spec.tops / spec.power_w : 0;

  const efficiencyData = useMemo(() => {
    const all = [
      { label: `${spec.name} ★`, value: parseFloat(ourTopsW.toFixed(2)), sub: "yours" },
      ...market.competitors.map((c) => ({
        label: c.name,
        value: c.tops_per_watt,
        sub: c.vendor,
      })),
    ].sort((a, b) => b.value - a.value);
    const highlightIndex = all.findIndex((d) => d.label.includes("★"));
    return { all, maxVal: Math.max(...all.map((d) => d.value), 1), highlightIndex };
  }, [market.competitors, spec.name, ourTopsW]);

  const scatterPoints = useMemo(
    () => [
      {
        x: market.pricing_recommendation_usd,
        y: spec.tops,
        label: spec.name,
        highlight: true,
      },
      ...market.competitors
        .filter((c) => c.price_usd > 0)
        .map((c) => ({
          x: c.price_usd,
          y: c.tops,
          label: c.name,
          highlight: false,
        })),
    ],
    [market, spec]
  );

  const positioningChips = useMemo(
    () => [
      { name: spec.name, price: market.pricing_recommendation_usd, tops: spec.tops, highlight: true },
      ...market.competitors
        .filter((c) => c.price_usd > 0)
        .map((c) => ({
          name: c.name,
          price: c.price_usd,
          tops: c.tops,
          highlight: false,
        })),
    ],
    [market, spec]
  );

  const tam = market.market_size_usd_b;
  const sam = tam * 0.35;
  const som = tam * 0.08;

  return (
    <div className="space-y-6">
      {/* Hero stats */}
      <div className="grid md:grid-cols-4 gap-4">
        {[
          {
            icon: TrendingUp,
            label: "Market Size",
            value: `$${market.market_size_usd_b}B`,
            sub: `${market.market_growth_cagr}% CAGR`,
            color: "text-green-400",
          },
          {
            icon: DollarSign,
            label: "Target Price",
            value: `$${market.pricing_recommendation_usd}`,
            sub: "Dev kit / module",
            color: "text-yellow-400",
          },
          {
            icon: Zap,
            label: "Efficiency",
            value: `${ourTopsW.toFixed(1)} TOPS/W`,
            sub: `${market.efficiency_vs_market_percent >= 0 ? "+" : ""}${market.efficiency_vs_market_percent}% vs market`,
            color: market.efficiency_vs_market_percent >= 0 ? "text-cyan-400" : "text-orange-400",
          },
          {
            icon: Target,
            label: "Segment",
            value: market.target_segment.split(" ").slice(0, 2).join(" "),
            sub: market.target_segment,
            color: "text-purple-400",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="relative overflow-hidden bg-zinc-900/60 border border-zinc-800 rounded-xl p-5"
          >
            <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-zinc-700/20 to-transparent rounded-bl-full" />
            <stat.icon className={`w-5 h-5 ${stat.color} mb-2`} />
            <div className="text-xs text-zinc-500 uppercase tracking-wider">{stat.label}</div>
            <div className="text-2xl font-bold text-zinc-100 mt-1">{stat.value}</div>
            <div className={`text-xs mt-1 ${stat.color} truncate`}>{stat.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* TOPS/W comparison */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-cyan-400" />
            <h3 className="font-semibold text-zinc-100">Efficiency Comparison (TOPS/W)</h3>
          </div>
          <HorizontalBarChart
            items={efficiencyData.all}
            maxVal={efficiencyData.maxVal}
            unit=""
            highlightIndex={efficiencyData.highlightIndex}
          />
        </div>

        {/* Price vs Performance scatter */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <Target className="w-4 h-4 text-purple-400" />
            <h3 className="font-semibold text-zinc-100">Price vs Performance</h3>
          </div>
          <ScatterPlot
            points={scatterPoints}
            xLabel="Price (USD)"
            yLabel="TOPS"
          />
        </div>
      </div>

      {/* Second charts row */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Market growth */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-indigo-400" />
            <h3 className="font-semibold text-zinc-100 text-sm">Market Growth Forecast</h3>
          </div>
          <MarketGrowthChart sizeB={market.market_size_usd_b} cagr={market.market_growth_cagr} />
        </div>

        {/* TAM SAM SOM */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <h3 className="font-semibold text-zinc-100 text-sm mb-3">Addressable Market</h3>
          <TamSamSomFunnel tam={tam} sam={sam} som={som} />
        </div>

        {/* Positioning matrix */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <h3 className="font-semibold text-zinc-100 text-sm mb-3">Competitive Positioning</h3>
          <PositioningMatrix chips={positioningChips} />
        </div>
      </div>

      {/* Opportunity statement */}
      <div className="bg-gradient-to-r from-cyan-950/40 to-indigo-950/40 border border-cyan-800/30 rounded-xl p-6">
        <h3 className="text-lg font-semibold text-zinc-100 mb-2">{market.target_segment}</h3>
        <p className="text-zinc-300 text-sm leading-relaxed">{market.market_opportunity}</p>
        <p className="text-cyan-400/80 text-sm mt-3 font-medium">{market.positioning}</p>
      </div>

      {/* Competitor cards with visual bars */}
      <div>
        <h3 className="text-lg font-semibold text-zinc-100 mb-4">Competitor Landscape</h3>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {/* Your chip card */}
          <div className="relative bg-gradient-to-br from-cyan-950/50 to-zinc-900/50 border-2 border-cyan-500/40 rounded-xl p-5">
            <div className="absolute top-2 right-2 text-[10px] bg-cyan-500 text-white px-2 py-0.5 rounded-full font-medium">
              YOUR CHIP
            </div>
            <div className="font-bold text-cyan-400 text-lg">{spec.name}</div>
            <div className="text-xs text-zinc-500 mb-3">Jarvis Silicon · {spec.process_nm}nm</div>
            <div className="grid grid-cols-3 gap-2 text-center mb-3">
              <div className="bg-zinc-800/50 rounded-lg py-2">
                <div className="text-lg font-bold text-zinc-100">{spec.tops}</div>
                <div className="text-[9px] text-zinc-500">TOPS</div>
              </div>
              <div className="bg-zinc-800/50 rounded-lg py-2">
                <div className="text-lg font-bold text-zinc-100">{spec.power_w}W</div>
                <div className="text-[9px] text-zinc-500">Power</div>
              </div>
              <div className="bg-zinc-800/50 rounded-lg py-2">
                <div className="text-lg font-bold text-cyan-400">{ourTopsW.toFixed(1)}</div>
                <div className="text-[9px] text-zinc-500">TOPS/W</div>
              </div>
            </div>
            <div className="text-sm font-semibold text-zinc-200">
              ${market.pricing_recommendation_usd}
            </div>
          </div>

          {market.competitors.map((comp) => (
            <div
              key={comp.name}
              className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 hover:border-zinc-700 transition-colors"
            >
              <div className="font-medium text-zinc-100">{comp.name}</div>
              <div className="text-xs text-zinc-500 mb-3">{comp.vendor} · {comp.memory}</div>
              <div className="grid grid-cols-3 gap-2 text-center mb-3">
                <div className="bg-zinc-800/50 rounded-lg py-2">
                  <div className="text-lg font-bold text-zinc-300">{comp.tops}</div>
                  <div className="text-[9px] text-zinc-500">TOPS</div>
                </div>
                <div className="bg-zinc-800/50 rounded-lg py-2">
                  <div className="text-lg font-bold text-zinc-300">{comp.power_w}W</div>
                  <div className="text-[9px] text-zinc-500">Power</div>
                </div>
                <div className="bg-zinc-800/50 rounded-lg py-2">
                  <div className="text-lg font-bold text-zinc-300">{comp.tops_per_watt}</div>
                  <div className="text-[9px] text-zinc-500">TOPS/W</div>
                </div>
              </div>
              <div className="text-sm text-zinc-400">
                {comp.price_usd > 0 ? `$${comp.price_usd}` : "Not sold standalone"}
              </div>
              <div className="flex flex-wrap gap-1 mt-2">
                {comp.strengths.slice(0, 2).map((s) => (
                  <span key={s} className="text-[9px] px-1.5 py-0.5 rounded bg-green-500/10 text-green-400">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Advantages & Risks */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-green-950/20 border border-green-800/30 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Award className="w-5 h-5 text-green-400" />
            <h3 className="font-semibold text-zinc-100">Competitive Advantages</h3>
          </div>
          <ul className="space-y-2">
            {market.competitive_advantages.map((adv, i) => (
              <li key={i} className="flex gap-2 text-sm text-zinc-300">
                <span className="text-green-400 shrink-0 font-bold">✓</span>
                {adv}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-yellow-950/20 border border-yellow-800/30 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-yellow-400" />
            <h3 className="font-semibold text-zinc-100">Market Risks</h3>
          </div>
          <ul className="space-y-2">
            {market.risks.map((risk, i) => (
              <li key={i} className="flex gap-2 text-sm text-zinc-300">
                <span className="text-yellow-400 shrink-0">⚠</span>
                {risk}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
