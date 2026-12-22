"""AI + heuristic floorplan placement suggestions."""

from __future__ import annotations

import json
import logging

from services.llm.gemini import generate_json, is_gemini_available

logger = logging.getLogger(__name__)

FLOORPLAN_SYSTEM = """You are a semiconductor physical design engineer.
Given a chip die floorplan (blocks with types, positions, power), suggest improvements.
Return JSON:
{
  "summary": "1-2 sentence overview",
  "suggestions": [
    {
      "block_id": "string",
      "action": "move|resize|add_neighbor",
      "x": number or null,
      "y": number or null,
      "width": number or null,
      "height": number or null,
      "reason": "short engineering rationale"
    }
  ]
}
Focus on: NoC centrality, memory near controllers, thermal spreading, signal path length."""


def _heuristic_suggestions(blocks: list[dict], die_area_mm2: float) -> dict:
    suggestions = []
    noc = next((b for b in blocks if b.get("type") == "noc"), None)
    cpu = next((b for b in blocks if b.get("type") == "cpu"), None)
    npu = next((b for b in blocks if b.get("type") == "npu"), None)
    mem = next((b for b in blocks if b.get("type") == "memory_controller"), None)

    if noc and cpu:
        suggestions.append(
            {
                "block_id": cpu["id"],
                "action": "move",
                "x": max(80, cpu.get("x", 100) - 40),
                "y": max(60, cpu.get("y", 100) - 20),
                "width": None,
                "height": None,
                "reason": "Place CPU adjacent to NoC hub to minimize interconnect latency.",
            }
        )
    if npu and noc:
        suggestions.append(
            {
                "block_id": npu["id"],
                "action": "move",
                "x": noc.get("x", 200) + 120,
                "y": noc.get("y", 180),
                "width": None,
                "height": None,
                "reason": "NPU should flank NoC for wide systolic array data paths.",
            }
        )
    if mem:
        suggestions.append(
            {
                "block_id": mem["id"],
                "action": "move",
                "x": mem.get("x", 300),
                "y": max(40, mem.get("y", 80) - 30),
                "width": None,
                "height": None,
                "reason": "Memory controller near die edge improves PHY routing to package balls.",
            }
        )

    hot = max(blocks, key=lambda b: b.get("power_mw", 0), default=None)
    if hot and hot.get("power_mw", 0) > 500:
        suggestions.append(
            {
                "block_id": hot["id"],
                "action": "move",
                "x": hot.get("x", 200),
                "y": hot.get("y", 200) + 60,
                "width": None,
                "height": None,
                "reason": f"{hot.get('label', 'Block')} is highest power — spread from center for thermal uniformity.",
            }
        )

    return {
        "summary": f"Heuristic floorplan review for {die_area_mm2:.1f} mm² die — {len(suggestions)} placement tweaks.",
        "suggestions": suggestions[:5],
        "source": "heuristic",
    }


async def suggest_floorplan(
    spec: dict,
    blocks: list[dict],
    die_area_mm2: float,
) -> dict:
    if is_gemini_available() and blocks:
        prompt = json.dumps(
            {
                "chip": spec,
                "die_area_mm2": die_area_mm2,
                "blocks": blocks,
            },
            indent=2,
        )
        result = generate_json(prompt, FLOORPLAN_SYSTEM)
        if result and result.get("suggestions"):
            result["source"] = "gemini"
            return result

    return _heuristic_suggestions(blocks, die_area_mm2)
