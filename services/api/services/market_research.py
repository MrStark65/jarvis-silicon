"""Market research — competitor analysis and market positioning."""

import asyncio
import json

from models.schemas import (
    ChipSpec,
    CompetitorChip,
    MarketResearch,
    SimulationMetrics,
)
from services.llm.gemini import is_gemini_available, market_research_with_gemini

# Real-world competitor database for edge AI / SoC segments
COMPETITOR_DB: list[dict] = [
    {
        "name": "Jetson Orin Nano",
        "vendor": "NVIDIA",
        "tops": 40,
        "power_w": 15,
        "process_nm": 8,
        "price_usd": 499,
        "memory": "8GB LPDDR5",
        "segments": ["robotics", "drone", "edge", "industrial"],
        "strengths": ["CUDA ecosystem", "Strong software stack", "High AI performance"],
        "weaknesses": ["High power", "Expensive", "Large form factor"],
    },
    {
        "name": "Edge TPU Coral",
        "vendor": "Google",
        "tops": 4,
        "power_w": 2,
        "process_nm": 28,
        "price_usd": 25,
        "memory": "External",
        "segments": ["edge", "iot", "camera"],
        "strengths": ["Ultra low power", "Very cheap", "Easy integration"],
        "weaknesses": ["Limited TOPS", "TensorFlow only", "No CPU"],
    },
    {
        "name": "Hailo-8",
        "vendor": "Hailo",
        "tops": 26,
        "power_w": 2.5,
        "process_nm": 16,
        "price_usd": 70,
        "memory": "External DDR",
        "segments": ["edge", "automotive", "camera", "robotics"],
        "strengths": ["Best TOPS/W ratio", "Small die", "Low latency"],
        "weaknesses": ["Needs host CPU", "Limited ecosystem"],
    },
    {
        "name": "RB5 Robotics Platform",
        "vendor": "Qualcomm",
        "tops": 15,
        "power_w": 5,
        "process_nm": 7,
        "price_usd": 449,
        "memory": "LPDDR5",
        "segments": ["robotics", "drone", "industrial"],
        "strengths": ["Integrated 5G", "Good ISP", "Power efficient"],
        "weaknesses": ["Closed SDK", "Premium pricing"],
    },
    {
        "name": "Apple A17 Pro NPU",
        "vendor": "Apple",
        "tops": 35,
        "power_w": 6,
        "process_nm": 3,
        "price_usd": 0,
        "memory": "LPDDR5X",
        "segments": ["mobile", "edge"],
        "strengths": ["Leading process node", "Neural Engine", "Efficiency"],
        "weaknesses": ["Not available standalone", "Closed ecosystem"],
    },
    {
        "name": "RK3588 NPU",
        "vendor": "Rockchip",
        "tops": 6,
        "power_w": 3,
        "process_nm": 8,
        "price_usd": 45,
        "memory": "LPDDR4X",
        "segments": ["edge", "iot", "robotics", "home"],
        "strengths": ["Very low cost", "Integrated GPU", "Open Linux"],
        "weaknesses": ["Lower AI perf", "Limited support"],
    },
    {
        "name": "Ambarella CV52",
        "vendor": "Ambarella",
        "tops": 8,
        "power_w": 4,
        "process_nm": 5,
        "price_usd": 35,
        "memory": "LPDDR4X",
        "segments": ["camera", "drone", "security", "automotive"],
        "strengths": ["Best-in-class ISP", "CV optimized", "Low power vision"],
        "weaknesses": ["Limited general AI", "Narrow focus"],
    },
    {
        "name": "Intel Movidius Myriad X",
        "vendor": "Intel",
        "tops": 1,
        "power_w": 1,
        "process_nm": 16,
        "price_usd": 65,
        "memory": "External",
        "segments": ["edge", "iot", "camera"],
        "strengths": ["Ultra low power", "VPU architecture", "USB plug-and-play"],
        "weaknesses": ["Very low TOPS", "Legacy product"],
    },
    {
        "name": "Kendryte K230",
        "vendor": "Canaan",
        "tops": 6,
        "power_w": 1,
        "process_nm": 28,
        "price_usd": 8,
        "memory": "SIP",
        "segments": ["iot", "edge", "home"],
        "strengths": ["Extremely cheap", "RISC-V", "Low power"],
        "weaknesses": ["Limited performance", "Immature ecosystem"],
    },
    {
        "name": "AWS Inferentia2",
        "vendor": "Amazon",
        "tops": 380,
        "power_w": 60,
        "process_nm": 5,
        "price_usd": 1500,
        "memory": "HBM",
        "segments": ["datacenter", "cloud"],
        "strengths": ["Cloud scale", "High throughput", "AWS integration"],
        "weaknesses": ["Datacenter only", "Not edge deployable"],
    },
]

MARKET_SEGMENTS = {
    "drone": {"size_b": 8.2, "growth": 12.5, "segment": "Drone & UAV AI Processors"},
    "robotics": {"size_b": 14.7, "growth": 18.3, "segment": "Robotics & Automation AI"},
    "edge": {"size_b": 22.1, "growth": 21.4, "segment": "Edge AI Inference Market"},
    "automotive": {"size_b": 31.5, "growth": 24.8, "segment": "Automotive AI/ADAS Semiconductors"},
    "camera": {"size_b": 6.8, "growth": 15.2, "segment": "Smart Camera & Vision AI"},
    "iot": {"size_b": 18.3, "growth": 16.7, "segment": "IoT AI Chip Market"},
    "industrial": {"size_b": 11.2, "growth": 14.1, "segment": "Industrial AI Edge Computing"},
    "default": {"size_b": 15.6, "growth": 17.8, "segment": "AI Accelerator & SoC Market"},
}


def _detect_segment(spec: ChipSpec) -> str:
    text = f"{spec.name} {spec.use_case or ''}".lower()
    for key in MARKET_SEGMENTS:
        if key != "default" and key in text:
            return key
    if spec.power_w <= 5:
        return "iot"
    if spec.has_camera:
        return "camera"
    if spec.tops >= 100:
        return "industrial"
    return "edge"


def _score_competitor(comp: dict, spec: ChipSpec) -> float:
    """Lower score = more relevant competitor."""
    tops_diff = abs(comp["tops"] - spec.tops) / max(spec.tops, 1)
    power_diff = abs(comp["power_w"] - spec.power_w) / max(spec.power_w, 0.1)
    return tops_diff * 0.5 + power_diff * 0.3


def _find_relevant_competitors(spec: ChipSpec, limit: int = 5) -> list[dict]:
    segment = _detect_segment(spec)
    segment_comps = [
        c for c in COMPETITOR_DB
        if segment in c["segments"] or "edge" in c["segments"]
    ]
    scored = sorted(segment_comps, key=lambda c: _score_competitor(c, spec))
    return scored[:limit]


def _build_fallback_research(
    spec: ChipSpec, simulation: SimulationMetrics
) -> MarketResearch:
    segment_key = _detect_segment(spec)
    market = MARKET_SEGMENTS.get(segment_key, MARKET_SEGMENTS["default"])
    competitors_raw = _find_relevant_competitors(spec)

    competitors = [
        CompetitorChip(
            name=c["name"],
            vendor=c["vendor"],
            tops=c["tops"],
            power_w=c["power_w"],
            process_nm=c["process_nm"],
            price_usd=c["price_usd"],
            memory=c["memory"],
            tops_per_watt=round(c["tops"] / c["power_w"], 2),
            strengths=c["strengths"],
            weaknesses=c["weaknesses"],
        )
        for c in competitors_raw
    ]

    our_tops_w = spec.tops / spec.power_w if spec.power_w > 0 else 0
    best_comp_tops_w = max((c.tops_per_watt for c in competitors), default=1)
    efficiency_vs_market = round((our_tops_w / best_comp_tops_w - 1) * 100, 1)

    est_price = round(simulation.cost_usd * 2.5, 2) if simulation.cost_usd > 0 else 49.99
    if spec.tops >= 100:
        est_price = max(est_price, 199)
    elif spec.tops >= 30:
        est_price = max(est_price, 79)

    advantages = []
    if our_tops_w > best_comp_tops_w * 0.9:
        advantages.append(f"Competitive TOPS/W ratio ({our_tops_w:.1f} TOPS/W)")
    if spec.process_nm <= 7:
        advantages.append(f"Advanced {spec.process_nm}nm process node")
    if spec.has_camera:
        advantages.append("Integrated ISP for vision workloads")
    if spec.power_w <= 10:
        advantages.append("Battery-friendly power envelope")
    if not advantages:
        advantages.append("Custom-tuned for target application")

    return MarketResearch(
        market_size_usd_b=market["size_b"],
        market_growth_cagr=market["growth"],
        target_segment=market["segment"],
        competitors=competitors,
        positioning=f"{spec.name} targets the {market['segment']} with {spec.tops} TOPS at {spec.power_w}W",
        pricing_recommendation_usd=est_price,
        competitive_advantages=advantages,
        risks=[
            "Established vendors have mature software ecosystems",
            "New entrants face 18-24 month qualification cycles",
            "Price pressure from Chinese SoC vendors (Rockchip, Allwinner)",
        ],
        market_opportunity=(
            f"The {market['segment']} is valued at ${market['size_b']}B with "
            f"{market['growth']}% CAGR. A chip delivering {spec.tops} TOPS at "
            f"{spec.power_w}W addresses the mid-tier performance segment."
        ),
        efficiency_vs_market_percent=efficiency_vs_market,
    )


def _research_from_gemini(data: dict, spec: ChipSpec, simulation: SimulationMetrics) -> MarketResearch:
    fallback = _build_fallback_research(spec, simulation)

    competitors = []
    for c in data.get("competitors", [])[:6]:
        tops = int(c.get("tops", 1))
        power = float(c.get("power_w", 1))
        competitors.append(CompetitorChip(
            name=c.get("name", "Unknown"),
            vendor=c.get("vendor", "Unknown"),
            tops=tops,
            power_w=power,
            process_nm=int(c.get("process_nm", 7)),
            price_usd=float(c.get("price_usd", 0)),
            memory=c.get("memory", "Unknown"),
            tops_per_watt=round(tops / power, 2) if power > 0 else 0,
            strengths=c.get("strengths", []),
            weaknesses=c.get("weaknesses", []),
        ))

    if not competitors:
        competitors = fallback.competitors

    return MarketResearch(
        market_size_usd_b=float(data.get("market_size_usd_b", fallback.market_size_usd_b)),
        market_growth_cagr=float(data.get("market_growth_cagr", fallback.market_growth_cagr)),
        target_segment=data.get("target_segment", fallback.target_segment),
        competitors=competitors,
        positioning=data.get("positioning", fallback.positioning),
        pricing_recommendation_usd=float(
            data.get("pricing_recommendation_usd", fallback.pricing_recommendation_usd)
        ),
        competitive_advantages=data.get("competitive_advantages", fallback.competitive_advantages),
        risks=data.get("risks", fallback.risks),
        market_opportunity=data.get("market_opportunity", fallback.market_opportunity),
        efficiency_vs_market_percent=float(
            data.get("efficiency_vs_market_percent", fallback.efficiency_vs_market_percent)
        ),
    )


async def run_market_research(spec: ChipSpec, simulation: SimulationMetrics) -> MarketResearch:
    if is_gemini_available():
        spec_json = json.dumps({
            "name": spec.name,
            "process_nm": spec.process_nm,
            "tops": spec.tops,
            "power_w": spec.power_w,
            "memory": spec.memory,
            "use_case": spec.use_case,
            "has_camera": spec.has_camera,
            "cost_usd": simulation.cost_usd,
        })
        result = await asyncio.to_thread(market_research_with_gemini, spec_json)
        if result:
            return _research_from_gemini(result, spec, simulation)

    return _build_fallback_research(spec, simulation)
