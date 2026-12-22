"""Requirement parser — converts natural language to structured chip spec."""

import asyncio
import re

from models.schemas import ChipSpec, ExpertDesignRequest, ParseRequest
from services.llm.gemini import is_gemini_available, parse_requirements_with_gemini


def _extract_number(text: str, patterns: list[str]) -> int | float | None:
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            val = match.group(1).replace(",", "")
            return float(val) if "." in val else int(val)
    return None


def _dict_to_chip_spec(data: dict, fallback_text: str = "") -> ChipSpec:
    return ChipSpec(
        name=data.get("name", "AI SoC"),
        process_nm=int(data.get("process_nm", 7)),
        cores=int(data.get("cores", 8)),
        memory=data.get("memory", "LPDDR5X"),
        tops=int(data.get("tops", 128)),
        power_w=float(data.get("power_w", 25.0)),
        pcie=data.get("pcie"),
        use_case=data.get("use_case", fallback_text or data.get("name", "AI SoC")),
        needs_ai=data.get("needs_ai", True),
        has_camera=data.get("has_camera"),
    )


def _parse_rule_based(text: str) -> ChipSpec:
    process = _extract_number(text, [
        r"(\d+)\s*nm",
        r"process[:\s]+(\d+)",
    ])

    tops = _extract_number(text, [
        r"(\d+)\s*TOPS",
        r"(\d+)\s*tops",
    ])

    power = _extract_number(text, [
        r"(\d+(?:\.\d+)?)\s*W",
        r"power[:\s]+(\d+(?:\.\d+)?)",
    ])

    cores = _extract_number(text, [
        r"(\d+)\s*cores?",
        r"(\d+)\s*CPU",
    ])

    memory = None
    for mem in ["HBM4", "HBM3E", "HBM3", "LPDDR5X", "LPDDR5", "DDR5", "DDR4"]:
        if mem.lower() in text.lower():
            memory = mem
            break

    pcie = None
    for gen in ["Gen6", "Gen5", "Gen4", "Gen3"]:
        if gen.lower() in text.lower() or f"pcie {gen[-1]}".lower() in text.lower():
            pcie = f"PCIe {gen}"
            break

    use_case = "AI SoC"
    keywords = {
        "drone": "AI SoC for Drone",
        "robot": "AI SoC for Robotics",
        "automotive": "AI SoC for Automotive",
        "data center": "AI Accelerator",
        "edge": "Edge AI Processor",
        "phone": "Mobile SoC",
        "inference": "AI Inference Chip",
        "training": "AI Training Accelerator",
    }
    for kw, name in keywords.items():
        if kw in text.lower():
            use_case = name
            break

    return ChipSpec(
        name=use_case,
        process_nm=int(process) if process else 7,
        cores=int(cores) if cores else 8,
        memory=memory or "LPDDR5X",
        tops=int(tops) if tops else 128,
        power_w=float(power) if power else 25.0,
        pcie=pcie,
        use_case=use_case,
        needs_ai=True,
    )


async def parse_natural_language(request: ParseRequest) -> ChipSpec:
    text = request.text

    if is_gemini_available():
        result = await asyncio.to_thread(parse_requirements_with_gemini, text)
        if result:
            return _dict_to_chip_spec(result, text)

    return _parse_rule_based(text)


def parse_expert_request(request: ExpertDesignRequest) -> ChipSpec:
    return ChipSpec(
        name="Custom AI SoC",
        process_nm=request.process_nm,
        cores=max(4, request.tops // 32),
        memory=request.memory,
        tops=request.tops,
        power_w=request.power_w,
        pcie=request.pcie,
        interfaces=request.interfaces,
        needs_ai=True,
    )
