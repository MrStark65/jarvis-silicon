from fastapi import APIRouter

from services.optimization import optimize_design
from services.research import run_research
from models.schemas import OptimizeRequest, ResearchRequest

router = APIRouter(prefix="/research", tags=["research"])


@router.post("/explore")
async def explore_architectures(request: ResearchRequest):
    return await run_research(request)


@router.post("/optimize")
async def optimize_chip(request: OptimizeRequest):
    return optimize_design(request)
