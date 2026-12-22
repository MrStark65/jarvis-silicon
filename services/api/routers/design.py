from fastapi import APIRouter, HTTPException

from engines.architecture import generate_architecture
from engines.manufacturing import run_manufacturing_validation
from engines.physics import run_physics_validation
from engines.simulation import simulate
from models.schemas import (
    ExpertDesignRequest,
    FloorplanSuggestRequest,
    InterviewAnswer,
    InterviewSession,
    ParseRequest,
)
from services.floorplan_advisor import suggest_floorplan
from services.interview import build_spec_from_interview_async, start_interview, submit_answer
from services.market_research import run_market_research
from services.report import generate_report
from services.requirement_parser import parse_expert_request, parse_natural_language

router = APIRouter(prefix="/design", tags=["design"])


@router.post("/interview/start", response_model=InterviewSession)
async def interview_start():
    return start_interview()


@router.post("/interview/{session_id}/answer", response_model=InterviewSession)
async def interview_answer(session_id: str, answer: InterviewAnswer):
    try:
        return submit_answer(session_id, answer)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/interview/{session_id}/complete")
async def interview_complete(session_id: str):
    from services.interview import _sessions

    session = _sessions.get(session_id)
    if not session or not session.complete:
        raise HTTPException(status_code=400, detail="Interview not complete")

    spec = await build_spec_from_interview_async(session)
    return await _run_full_pipeline(spec)


@router.post("/parse")
async def parse_requirements(request: ParseRequest):
    spec = await parse_natural_language(request)
    return await _run_full_pipeline(spec)


@router.post("/expert")
async def expert_design(request: ExpertDesignRequest):
    spec = parse_expert_request(request)
    return await _run_full_pipeline(spec)


@router.post("/floorplan/suggest")
async def floorplan_suggest(request: FloorplanSuggestRequest):
    blocks = [b.model_dump() for b in request.blocks]
    spec = request.spec.model_dump()
    result = await suggest_floorplan(spec, blocks, request.die_area_mm2)
    return result


async def _run_full_pipeline(spec):
    architecture = generate_architecture(spec, topic=spec.use_case or spec.name)
    physics = run_physics_validation(spec)
    manufacturing = run_manufacturing_validation(spec)
    simulation = simulate(spec)
    report = generate_report(spec, architecture, physics, manufacturing, simulation)
    market = await run_market_research(spec, simulation)

    return {
        "spec": spec,
        "architecture": architecture,
        "feasibility": {
            "physics": physics,
            "manufacturing": manufacturing,
        },
        "simulation": simulation,
        "report": report,
        "market_research": market,
    }
