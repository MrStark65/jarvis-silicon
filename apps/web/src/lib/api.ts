const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  return res.json();
}

export const api = {
  health: () => request<{ status: string }>("/health"),

  startInterview: () =>
    request<InterviewSession>("/api/v1/design/interview/start", { method: "POST" }),

  submitAnswer: (sessionId: string, answer: InterviewAnswer) =>
    request<InterviewSession>(`/api/v1/design/interview/${sessionId}/answer`, {
      method: "POST",
      body: JSON.stringify(answer),
    }),

  completeInterview: (sessionId: string) =>
    request<DesignPipelineResult>(`/api/v1/design/interview/${sessionId}/complete`, {
      method: "POST",
    }),

  parseRequirements: (text: string) =>
    request<DesignPipelineResult>("/api/v1/design/parse", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),

  expertDesign: (data: ExpertDesignInput) =>
    request<DesignPipelineResult>("/api/v1/design/expert", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  research: (topic: string, constraints: string[] = []) =>
    request<ResearchReport>("/api/v1/research/explore", {
      method: "POST",
      body: JSON.stringify({ topic, constraints }),
    }),

  optimize: (spec: ChipSpec, objectives: string[]) =>
    request<OptimizeResult>("/api/v1/research/optimize", {
      method: "POST",
      body: JSON.stringify({ existing_spec: spec, objectives }),
    }),

  suggestFloorplan: (spec: ChipSpec, blocks: ArchitectureBlock[], die_area_mm2: number) =>
    request<FloorplanSuggestResponse>("/api/v1/design/floorplan/suggest", {
      method: "POST",
      body: JSON.stringify({ spec, blocks, die_area_mm2 }),
    }),
};

export interface ChipSpec {
  name: string;
  process_nm: number;
  cores: number;
  memory: string;
  tops: number;
  power_w: number;
  pcie?: string;
  interfaces?: string[];
  use_case?: string;
  budget?: string;
  lifetime?: string;
  temperature_range?: string;
  has_camera?: boolean;
  needs_ai?: boolean;
}

export interface ArchitectureBlock {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  power_mw?: number;
  area_mm2?: number;
}

export interface ArchitectureConnection {
  id: string;
  source: string;
  target: string;
  bandwidth_gbps?: number;
}

export interface ChipArchitecture {
  blocks: ArchitectureBlock[];
  connections: ArchitectureConnection[];
  total_area_mm2: number;
  total_power_w: number;
  layout_profile?: string;
}

export interface FeasibilityCheck {
  category: string;
  status: "possible" | "impossible" | "needs_optimization";
  message: string;
  details?: string;
}

export interface FeasibilityReport {
  overall: "possible" | "impossible" | "needs_optimization";
  checks: FeasibilityCheck[];
}

export interface SimulationMetrics {
  heat_c: number;
  latency_ns: number;
  clock_ghz: number;
  bandwidth_gbps: number;
  yield_percent: number;
  cost_usd: number;
}

export interface DesignReport {
  id: string;
  created_at: string;
  spec: ChipSpec;
  architecture: ChipArchitecture;
  feasibility: FeasibilityReport;
  simulation: SimulationMetrics;
  summary: string;
  recommendations: string[];
}

export interface InterviewQuestion {
  id: string;
  question: string;
  type: "choice" | "text" | "number" | "boolean";
  options?: string[];
  required: boolean;
}

export interface InterviewAnswer {
  question_id: string;
  value: string | number | boolean;
}

export interface InterviewSession {
  session_id: string;
  current_question: InterviewQuestion | null;
  answers: InterviewAnswer[];
  complete: boolean;
}

export interface CompetitorChip {
  name: string;
  vendor: string;
  tops: number;
  power_w: number;
  process_nm: number;
  price_usd: number;
  memory: string;
  tops_per_watt: number;
  strengths: string[];
  weaknesses: string[];
}

export interface MarketResearch {
  market_size_usd_b: number;
  market_growth_cagr: number;
  target_segment: string;
  competitors: CompetitorChip[];
  positioning: string;
  pricing_recommendation_usd: number;
  competitive_advantages: string[];
  risks: string[];
  market_opportunity: string;
  efficiency_vs_market_percent: number;
}

export interface DesignPipelineResult {
  spec: ChipSpec;
  architecture: ChipArchitecture;
  feasibility: {
    physics: FeasibilityReport;
    manufacturing: FeasibilityReport;
  };
  simulation: SimulationMetrics;
  report: DesignReport;
  market_research?: MarketResearch;
}

export interface ExpertDesignInput {
  process_nm: number;
  tops: number;
  memory: string;
  pcie?: string;
  power_w: number;
  interfaces?: string[];
}

export interface ResearchIdea {
  id: string;
  title: string;
  description: string;
  novelty_score: number;
  power_improvement_percent?: number;
  performance_improvement_percent?: number;
  spec: ChipSpec;
  architecture: ChipArchitecture;
  simulation: SimulationMetrics;
  feasibility: {
    physics: FeasibilityReport;
    manufacturing: FeasibilityReport;
  };
}

export interface ResearchReport {
  id: string;
  topic: string;
  ideas: ResearchIdea[];
  papers_referenced: string[];
  patent_notes: string[];
  disclaimer: string;
}

export interface OptimizeResult {
  original: ChipSpec;
  optimized: ChipSpec;
  improvements: Record<string, number>;
  architecture: ChipArchitecture;
}

export interface FloorplanSuggestion {
  block_id: string;
  action: string;
  x?: number | null;
  y?: number | null;
  width?: number | null;
  height?: number | null;
  reason: string;
}

export interface FloorplanSuggestResponse {
  summary: string;
  suggestions: FloorplanSuggestion[];
  source: string;
}

export function saveDesignResult(result: DesignPipelineResult) {
  sessionStorage.setItem("jarvis_design_result", JSON.stringify(result));
}

export function loadDesignResult(): DesignPipelineResult | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem("jarvis_design_result");
  return raw ? JSON.parse(raw) : null;
}
