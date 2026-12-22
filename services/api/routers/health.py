from fastapi import APIRouter

from services.llm.gemini import is_gemini_available
from config import settings

router = APIRouter(tags=["health"])


@router.get("/health")
async def health():
    return {
        "status": "healthy",
        "service": "jarvis-silicon-api",
        "version": "0.1.0",
        "ai": {
            "gemini": is_gemini_available(),
            "model": settings.gemini_model if is_gemini_available() else None,
            "project_id": settings.google_project_id or None,
        },
        "agents": [
            "requirement", "architecture", "physics", "power", "thermal",
            "timing", "manufacturing", "cost", "innovation", "verification",
            "research", "patent", "3d", "report", "simulation", "learning",
        ],
    }
