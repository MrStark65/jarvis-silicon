"""Google Gemini integration via Google AI Studio REST API."""

import json
import logging
import re

import httpx

from config import settings

logger = logging.getLogger(__name__)

GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


def is_gemini_available() -> bool:
    return bool(settings.google_api_key.strip())


def _extract_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\n?", "", text)
        text = re.sub(r"\n?```$", "", text)
    return json.loads(text)


def generate_json(prompt: str, system: str = "") -> dict | None:
    """Call Gemini and parse JSON response. Returns None on failure."""
    if not is_gemini_available():
        return None

    url = GEMINI_API_URL.format(model=settings.gemini_model)
    payload: dict = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }
    if system:
        payload["systemInstruction"] = {"parts": [{"text": system}]}

    try:
        with httpx.Client(timeout=60.0) as client:
            response = client.post(
                url,
                headers={"x-goog-api-key": settings.google_api_key},
                json=payload,
            )
            response.raise_for_status()
            data = response.json()

        candidates = data.get("candidates", [])
        if not candidates:
            logger.warning("Gemini returned no candidates: %s", data)
            return None

        text = candidates[0]["content"]["parts"][0]["text"]
        return _extract_json(text)
    except Exception as e:
        logger.warning("Gemini API call failed: %s", e)
        return None


CHIP_SPEC_SYSTEM = """You are a semiconductor chip design expert for Jarvis Silicon.
Convert user requirements into a structured chip specification JSON object.
Return ONLY valid JSON with these fields:
{
  "name": "string - descriptive chip name",
  "process_nm": "integer - process node in nm (3, 5, 7, 10, 14, 22, 28, etc.)",
  "cores": "integer - CPU core count",
  "memory": "string - one of HBM4, HBM3E, HBM3, LPDDR5X, LPDDR5, DDR5",
  "tops": "integer - AI performance in TOPS",
  "power_w": "number - power budget in watts",
  "pcie": "string or null - e.g. PCIe Gen5",
  "use_case": "string - application description",
  "needs_ai": "boolean",
  "has_camera": "boolean or null"
}
Use realistic values based on the use case. Battery-powered devices need lower power."""


def parse_requirements_with_gemini(text: str) -> dict | None:
    prompt = f"Parse these chip design requirements into a spec:\n\n{text}"
    return generate_json(prompt, CHIP_SPEC_SYSTEM)


INTERVIEW_SPEC_SYSTEM = """You are a semiconductor chip design expert.
Given interview answers from a non-technical user, generate an optimal chip specification.
Return ONLY valid JSON with fields: name, process_nm, cores, memory, tops, power_w, use_case, needs_ai, has_camera.
Choose realistic values — battery devices: 5-15W, industrial: 40-200W, drones: 10-30W."""


def build_spec_from_answers_with_gemini(answers: dict) -> dict | None:
    prompt = f"Generate a chip spec from these interview answers:\n{json.dumps(answers, indent=2)}"
    return generate_json(prompt, INTERVIEW_SPEC_SYSTEM)


RESEARCH_SYSTEM = """You are a semiconductor research scientist at Jarvis Silicon.
Generate novel AI chip architecture ideas that go beyond current NVIDIA/AMD designs.
Return ONLY valid JSON:
{
  "ideas": [
    {
      "title": "string",
      "description": "string - 2-3 sentences",
      "novelty_score": "float 0.0-1.0",
      "process_nm": "integer",
      "tops": "integer",
      "power_w": "number",
      "cores": "integer",
      "memory": "string",
      "power_improvement_percent": "number",
      "performance_improvement_percent": "number"
    }
  ],
  "papers_referenced": ["string"],
  "patent_notes": ["string"]
}
Generate exactly 5 ideas, sorted by novelty. Be creative but physically plausible."""


def research_with_gemini(topic: str, constraints: list[str]) -> dict | None:
    constraints_text = "\n".join(f"- {c}" for c in constraints) if constraints else "None"
    prompt = f"Research topic: {topic}\nConstraints:\n{constraints_text}"
    return generate_json(prompt, RESEARCH_SYSTEM)


MARKET_RESEARCH_SYSTEM = """You are a semiconductor market analyst at Jarvis Silicon.
Analyze the market for a proposed AI chip design. Use REAL competitor products and realistic market data.
Return ONLY valid JSON:
{
  "market_size_usd_b": "float - market size in billions USD",
  "market_growth_cagr": "float - CAGR percent",
  "target_segment": "string - market segment name",
  "competitors": [
    {
      "name": "string - real product name",
      "vendor": "string",
      "tops": "integer",
      "power_w": "number",
      "process_nm": "integer",
      "price_usd": "number",
      "memory": "string",
      "strengths": ["string"],
      "weaknesses": ["string"]
    }
  ],
  "positioning": "string - how this chip should be positioned",
  "pricing_recommendation_usd": "number - suggested retail/module price",
  "competitive_advantages": ["string"],
  "risks": ["string"],
  "market_opportunity": "string - 2-3 sentence market opportunity analysis",
  "efficiency_vs_market_percent": "number - TOPS/W vs best competitor, positive = better"
}
Include 4-6 REAL competitors (NVIDIA Jetson, Hailo, Qualcomm, Google Coral, Ambarella, Rockchip, etc.).
Use accurate specs where possible."""


def market_research_with_gemini(spec_json: str) -> dict | None:
    prompt = f"Analyze market opportunity for this chip design:\n{spec_json}"
    return generate_json(prompt, MARKET_RESEARCH_SYSTEM)
