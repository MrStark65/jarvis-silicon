from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class FeasibilityStatus(str, Enum):
    POSSIBLE = "possible"
    IMPOSSIBLE = "impossible"
    NEEDS_OPTIMIZATION = "needs_optimization"


class BlockType(str, Enum):
    CPU = "cpu"
    GPU = "gpu"
    NPU = "npu"
    TENSOR_CORE = "tensor_core"
    DSP = "dsp"
    ISP = "isp"
    MEMORY_CONTROLLER = "memory_controller"
    PCIE = "pcie"
    USB = "usb"
    ETHERNET = "ethernet"
    SECURITY = "security"
    NOC = "noc"
    CACHE = "cache"
    IO = "io"


class ChipSpec(BaseModel):
    name: str = "AI SoC"
    process_nm: int = Field(ge=1, le=180)
    cores: int = Field(ge=1, le=256)
    memory: str = "LPDDR5"
    tops: int = Field(ge=1, le=10000)
    power_w: float = Field(ge=0.1, le=1000)
    pcie: Optional[str] = None
    interfaces: list[str] = []
    use_case: Optional[str] = None
    budget: Optional[str] = None
    lifetime: Optional[str] = None
    temperature_range: Optional[str] = None
    has_camera: Optional[bool] = None
    needs_ai: Optional[bool] = None


class ArchitectureBlock(BaseModel):
    id: str
    type: BlockType
    label: str
    x: float
    y: float
    width: float
    height: float
    power_mw: Optional[float] = None
    area_mm2: Optional[float] = None


class ArchitectureConnection(BaseModel):
    id: str
    source: str
    target: str
    bandwidth_gbps: Optional[float] = None


class ChipArchitecture(BaseModel):
    blocks: list[ArchitectureBlock]
    connections: list[ArchitectureConnection]
    total_area_mm2: float
    total_power_w: float
    layout_profile: Optional[str] = None


class FeasibilityCheck(BaseModel):
    category: str
    status: FeasibilityStatus
    message: str
    details: Optional[str] = None


class FeasibilityReport(BaseModel):
    overall: FeasibilityStatus
    checks: list[FeasibilityCheck]


class SimulationMetrics(BaseModel):
    heat_c: float
    latency_ns: float
    clock_ghz: float
    bandwidth_gbps: float
    yield_percent: float
    cost_usd: float


class DesignReport(BaseModel):
    id: str
    created_at: str
    spec: ChipSpec
    architecture: ChipArchitecture
    feasibility: FeasibilityReport
    simulation: SimulationMetrics
    summary: str
    recommendations: list[str]


class InterviewQuestion(BaseModel):
    id: str
    question: str
    type: str  # choice | text | number | boolean
    options: Optional[list[str]] = None
    required: bool = True


class InterviewAnswer(BaseModel):
    question_id: str
    value: str | int | float | bool


class InterviewSession(BaseModel):
    session_id: str
    current_question: Optional[InterviewQuestion] = None
    answers: list[InterviewAnswer] = []
    complete: bool = False


class ParseRequest(BaseModel):
    text: str


class ExpertDesignRequest(BaseModel):
    process_nm: int
    tops: int
    memory: str
    pcie: Optional[str] = None
    power_w: float
    interfaces: list[str] = []


class FloorplanSuggestRequest(BaseModel):
    spec: ChipSpec
    blocks: list[ArchitectureBlock]
    die_area_mm2: float


class FloorplanSuggestion(BaseModel):
    block_id: str
    action: str
    x: Optional[float] = None
    y: Optional[float] = None
    width: Optional[float] = None
    height: Optional[float] = None
    reason: str


class FloorplanSuggestResponse(BaseModel):
    summary: str
    suggestions: list[FloorplanSuggestion]
    source: str = "heuristic"


class ResearchRequest(BaseModel):
    topic: str
    constraints: list[str] = []
    compare_to: list[str] = []


class ResearchIdea(BaseModel):
    id: str
    title: str
    description: str
    novelty_score: float
    power_improvement_percent: Optional[float] = None
    performance_improvement_percent: Optional[float] = None
    spec: ChipSpec
    architecture: ChipArchitecture
    simulation: SimulationMetrics
    feasibility: dict  # {physics: FeasibilityReport, manufacturing: FeasibilityReport}


class ResearchReport(BaseModel):
    id: str
    topic: str
    ideas: list[ResearchIdea]
    papers_referenced: list[str]
    patent_notes: list[str]
    disclaimer: str


class OptimizeRequest(BaseModel):
    existing_spec: ChipSpec
    objectives: list[str]


class OptimizeResult(BaseModel):
    original: ChipSpec
    optimized: ChipSpec
    improvements: dict[str, float]
    architecture: ChipArchitecture


class CompetitorChip(BaseModel):
    name: str
    vendor: str
    tops: int
    power_w: float
    process_nm: int
    price_usd: float
    memory: str
    tops_per_watt: float
    strengths: list[str]
    weaknesses: list[str]


class MarketResearch(BaseModel):
    market_size_usd_b: float
    market_growth_cagr: float
    target_segment: str
    competitors: list[CompetitorChip]
    positioning: str
    pricing_recommendation_usd: float
    competitive_advantages: list[str]
    risks: list[str]
    market_opportunity: str
    efficiency_vs_market_percent: float
