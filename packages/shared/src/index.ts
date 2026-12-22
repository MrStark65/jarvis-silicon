export type UserMode = "beginner" | "expert" | "researcher";

export type WorkflowMode = "design" | "research" | "optimize";

export type DesignSubMode = "beginner" | "expert";

export type FeasibilityStatus = "possible" | "impossible" | "needs_optimization";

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
  type: BlockType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  power_mw?: number;
  area_mm2?: number;
}

export type BlockType =
  | "cpu"
  | "gpu"
  | "npu"
  | "tensor_core"
  | "dsp"
  | "isp"
  | "memory_controller"
  | "pcie"
  | "usb"
  | "ethernet"
  | "security"
  | "noc"
  | "cache"
  | "io";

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
}

export interface FeasibilityCheck {
  category: string;
  status: FeasibilityStatus;
  message: string;
  details?: string;
}

export interface FeasibilityReport {
  overall: FeasibilityStatus;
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

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface ResearchRequest {
  topic: string;
  constraints?: string[];
  compare_to?: string[];
}

export interface ResearchIdea {
  id: string;
  title: string;
  description: string;
  novelty_score: number;
  power_improvement_percent?: number;
  performance_improvement_percent?: number;
  architecture: ChipArchitecture;
}

export interface ResearchReport {
  id: string;
  topic: string;
  ideas: ResearchIdea[];
  papers_referenced: string[];
  patent_notes: string[];
  disclaimer: string;
}

export interface OptimizeRequest {
  existing_spec: ChipSpec;
  objectives: ("lowest_power" | "highest_speed" | "lowest_cost" | "smallest_area" | "highest_yield")[];
}

export interface OptimizeResult {
  original: ChipSpec;
  optimized: ChipSpec;
  improvements: Record<string, number>;
  architecture: ChipArchitecture;
}
