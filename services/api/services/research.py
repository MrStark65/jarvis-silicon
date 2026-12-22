"""Research mode — architecture exploration and novelty assessment."""

import asyncio
import uuid

from engines.architecture import generate_architecture
from engines.manufacturing import run_manufacturing_validation
from engines.physics import run_physics_validation
from engines.simulation import simulate
from models.schemas import ChipSpec, ResearchIdea, ResearchReport, ResearchRequest
from services.llm.gemini import is_gemini_available, research_with_gemini

DISCLAIMER = (
    "These are AI-generated research directions for exploration purposes. "
    "Novelty assessment is preliminary — only human experts, patent professionals, "
    "and experimental validation can determine whether a design is truly novel."
)


def _clamp(value: float | int, lo: float | int, hi: float | int) -> float | int:
    return max(lo, min(hi, value))


def _chip_spec_from_gemini_item(item: dict, topic: str) -> ChipSpec:
    """Build ChipSpec from Gemini JSON, clamping out-of-range values."""
    return ChipSpec(
        name=str(item.get("title", "Research Idea"))[:48],
        process_nm=int(_clamp(int(item.get("process_nm", 5)), 1, 180)),
        cores=int(_clamp(int(item.get("cores", 8)), 1, 256)),
        memory=str(item.get("memory", "HBM3E")),
        tops=int(_clamp(int(item.get("tops", 128)), 1, 10000)),
        power_w=float(_clamp(float(item.get("power_w", 100)), 0.1, 1000)),
        needs_ai=True,
        use_case=topic,
    )


def _build_idea(
    spec: ChipSpec,
    title: str,
    description: str,
    novelty: float,
    power_imp: float | None,
    perf_imp: float | None,
    topic: str = "",
    variant: int = 0,
) -> ResearchIdea:
    architecture = generate_architecture(spec, topic=topic, variant=variant)
    physics = run_physics_validation(spec)
    manufacturing = run_manufacturing_validation(spec)
    simulation = simulate(spec)
    return ResearchIdea(
        id=str(uuid.uuid4())[:8],
        title=title,
        description=description,
        novelty_score=novelty,
        power_improvement_percent=power_imp,
        performance_improvement_percent=perf_imp,
        spec=spec,
        architecture=architecture,
        simulation=simulation,
        feasibility={
            "physics": physics.model_dump(),
            "manufacturing": manufacturing.model_dump(),
        },
    )


def _generate_variant(base: ChipSpec, variant: int) -> tuple[str, str, ChipSpec]:
    variants = [
        (
            "Sparse Tensor Accelerator",
            "Novel sparse-aware tensor core architecture with dynamic precision scaling (INT4/INT8/FP16)",
            ChipSpec(
                name=f"Sparse-TA v{variant}",
                process_nm=max(3, base.process_nm - 1),
                cores=base.cores,
                memory=base.memory,
                tops=int(base.tops * 1.3),
                power_w=round(base.power_w * 0.7, 1),
                needs_ai=True,
                use_case="datacenter AI inference accelerator",
            ),
        ),
        (
            "Neuromorphic Event Processor",
            "Brain-inspired event-driven architecture with spiking neural network support",
            ChipSpec(
                name=f"Neuro-EP v{variant}",
                process_nm=base.process_nm,
                cores=base.cores * 2,
                memory="LPDDR5X",
                tops=int(base.tops * 0.8),
                power_w=round(base.power_w * 0.4, 1),
                needs_ai=True,
                use_case="neuromorphic spiking edge processor",
            ),
        ),
        (
            "Optical Interconnect NPU",
            "NPU with integrated silicon photonics for chip-to-chip and on-die communication",
            ChipSpec(
                name=f"Optical-NPU v{variant}",
                process_nm=base.process_nm,
                cores=base.cores,
                memory="HBM3E",
                tops=int(base.tops * 1.5),
                power_w=round(base.power_w * 0.85, 1),
                needs_ai=True,
                use_case="silicon photonic datacenter AI",
            ),
        ),
        (
            "In-Memory Compute Array",
            "Processing-in-memory architecture eliminating data movement bottleneck",
            ChipSpec(
                name=f"PIM-Array v{variant}",
                process_nm=base.process_nm + 2,
                cores=4,
                memory="HBM4",
                tops=int(base.tops * 1.1),
                power_w=round(base.power_w * 0.55, 1),
                needs_ai=True,
                use_case="in-memory compute HBM processing",
            ),
        ),
        (
            "Adaptive Dataflow Engine",
            "Runtime-reconfigurable dataflow fabric optimized for transformer workloads",
            ChipSpec(
                name=f"Dataflow-AE v{variant}",
                process_nm=max(5, base.process_nm),
                cores=base.cores,
                memory=base.memory,
                tops=int(base.tops * 1.2),
                power_w=round(base.power_w * 0.75, 1),
                needs_ai=True,
                use_case="mobile edge AI transformer chip",
            ),
        ),
    ]
    return variants[variant % len(variants)]


def _run_research_fallback(request: ResearchRequest) -> ResearchReport:
    topic = request.topic.lower()
    # Topic-aware baseline so different queries start from different specs
    if any(k in topic for k in ("mobile", "phone", "fps")):
        base = ChipSpec(
            name="Mobile Research Base",
            process_nm=4,
            cores=4,
            memory="LPDDR5X",
            tops=32,
            power_w=3.5,
            needs_ai=True,
            use_case=request.topic,
            has_camera=True,
        )
    elif any(k in topic for k in ("datacenter", "server", "nvidia", "training")):
        base = ChipSpec(
            name="Datacenter Research Base",
            process_nm=5,
            cores=16,
            memory="HBM3E",
            tops=800,
            power_w=300.0,
            needs_ai=True,
            use_case=request.topic,
            pcie="PCIe Gen5",
        )
    else:
        base = ChipSpec(
            name="Research Base",
            process_nm=5,
            cores=8,
            memory="HBM3E",
            tops=256,
            power_w=200.0,
            needs_ai=True,
            use_case=request.topic,
        )

    ideas: list[ResearchIdea] = []
    for i in range(5):
        title, description, spec = _generate_variant(base, i)
        novelty = round(0.55 + (i * 0.08) + (0.05 if "Optical" in title or "Neuromorphic" in title else 0), 2)
        ideas.append(
            _build_idea(
                spec,
                title,
                description,
                novelty,
                round((1 - spec.power_w / base.power_w) * 100, 1),
                round((spec.tops / base.tops - 1) * 100, 1),
                topic=request.topic,
                variant=i,
            )
        )

    ideas.sort(key=lambda x: x.novelty_score, reverse=True)

    return ResearchReport(
        id=str(uuid.uuid4()),
        topic=request.topic,
        ideas=ideas,
        papers_referenced=[
            "Attention Is All You Need (Vaswani et al., 2017)",
            "In-Datacenter Performance Analysis of Tensor Processing Unit (Jouppi et al., 2017)",
            "Eyeriss: An Energy-Efficient Reconfigurable Accelerator (Chen et al., 2016)",
        ],
        patent_notes=[
            "Review US patents in CPC class G06N3/08 (neural network hardware)",
            "Check WIPO for recent filings on in-memory compute architectures",
        ],
        disclaimer=DISCLAIMER,
    )


def _report_from_gemini(request: ResearchRequest, data: dict) -> ResearchReport:
    ideas: list[ResearchIdea] = []
    for item in data.get("ideas", [])[:5]:
        try:
            spec = _chip_spec_from_gemini_item(item, request.topic)
        except (TypeError, ValueError):
            continue
        ideas.append(
            _build_idea(
                spec,
                item.get("title", "Untitled"),
                item.get("description", ""),
                float(item.get("novelty_score", 0.5)),
                item.get("power_improvement_percent"),
                item.get("performance_improvement_percent"),
                topic=f"{request.topic} {item.get('description', '')}",
                variant=len(ideas),
            )
        )

    if not ideas:
        raise ValueError("No valid ideas from Gemini response")

    ideas.sort(key=lambda x: x.novelty_score, reverse=True)

    return ResearchReport(
        id=str(uuid.uuid4()),
        topic=request.topic,
        ideas=ideas,
        papers_referenced=data.get("papers_referenced", []),
        patent_notes=data.get("patent_notes", []),
        disclaimer=DISCLAIMER,
    )


async def run_research(request: ResearchRequest) -> ResearchReport:
    if is_gemini_available():
        try:
            result = await asyncio.to_thread(
                research_with_gemini, request.topic, request.constraints
            )
            if result and result.get("ideas"):
                return _report_from_gemini(request, result)
        except Exception:
            pass

    return _run_research_fallback(request)
