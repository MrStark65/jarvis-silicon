"""Beginner interview flow — guided Q&A to build chip spec."""

import asyncio
import uuid

from models.schemas import ChipSpec, InterviewAnswer, InterviewQuestion, InterviewSession
from services.llm.gemini import build_spec_from_answers_with_gemini, is_gemini_available

INTERVIEW_FLOW: list[InterviewQuestion] = [
    InterviewQuestion(
        id="use_case",
        question="What do you want to build a chip for?",
        type="text",
        required=True,
    ),
    InterviewQuestion(
        id="robot_type",
        question="What type of application?",
        type="choice",
        options=["Industrial", "Home", "Medical", "Military", "Drone", "Robotics", "Custom"],
        required=True,
    ),
    InterviewQuestion(
        id="battery",
        question="Will it be battery powered?",
        type="boolean",
        required=True,
    ),
    InterviewQuestion(
        id="budget",
        question="What's your budget range?",
        type="choice",
        options=["<$10", "$10-$50", "$50-$200", "$200-$1000", ">$1000", "No limit"],
        required=True,
    ),
    InterviewQuestion(
        id="lifetime",
        question="Expected product lifetime?",
        type="choice",
        options=["1-2 years", "3-5 years", "5-10 years", "10+ years"],
        required=True,
    ),
    InterviewQuestion(
        id="temperature",
        question="Operating temperature range?",
        type="choice",
        options=["0-40°C (Consumer)", "-20-70°C (Industrial)", "-40-85°C (Automotive)", "Custom"],
        required=True,
    ),
    InterviewQuestion(
        id="camera",
        question="Does it need a camera / image processing?",
        type="boolean",
        required=True,
    ),
    InterviewQuestion(
        id="needs_ai",
        question="Does it need on-chip AI acceleration?",
        type="boolean",
        required=True,
    ),
]

_sessions: dict[str, InterviewSession] = {}


def start_interview() -> InterviewSession:
    session_id = str(uuid.uuid4())
    session = InterviewSession(
        session_id=session_id,
        current_question=INTERVIEW_FLOW[0],
        answers=[],
        complete=False,
    )
    _sessions[session_id] = session
    return session


def submit_answer(session_id: str, answer: InterviewAnswer) -> InterviewSession:
    session = _sessions.get(session_id)
    if not session:
        raise ValueError(f"Session {session_id} not found")

    session.answers.append(answer)
    answered_ids = {a.question_id for a in session.answers}
    next_q = next((q for q in INTERVIEW_FLOW if q.id not in answered_ids), None)

    if next_q:
        session.current_question = next_q
    else:
        session.current_question = None
        session.complete = True

    return session


def _answer_map(session: InterviewSession) -> dict:
    return {a.question_id: a.value for a in session.answers}


def build_spec_from_interview(session: InterviewSession) -> ChipSpec:
    """Sync fallback — prefer build_spec_from_interview_async in routes."""
    return _build_spec_rule_based(session)


async def build_spec_from_interview_async(session: InterviewSession) -> ChipSpec:
    answers = _answer_map(session)

    if is_gemini_available():
        result = await asyncio.to_thread(build_spec_from_answers_with_gemini, answers)
        if result:
            return ChipSpec(
                name=result.get("name", "AI SoC"),
                process_nm=int(result.get("process_nm", 7)),
                cores=int(result.get("cores", 8)),
                memory=result.get("memory", "LPDDR5"),
                tops=int(result.get("tops", 60)),
                power_w=float(result.get("power_w", 15.0)),
                use_case=str(answers.get("use_case", result.get("use_case", "AI SoC"))),
                budget=str(answers.get("budget", "")),
                lifetime=str(answers.get("lifetime", "")),
                temperature_range=str(answers.get("temperature", "")),
                has_camera=bool(answers.get("camera", result.get("has_camera", False))),
                needs_ai=bool(answers.get("needs_ai", result.get("needs_ai", True))),
            )

    return _build_spec_rule_based(session)


def _build_spec_rule_based(session: InterviewSession) -> ChipSpec:
    answers = _answer_map(session)
    use_case = str(answers.get("use_case", "AI SoC"))
    robot_type = str(answers.get("robot_type", "Custom"))
    battery = answers.get("battery", True)
    needs_ai = answers.get("needs_ai", True)
    has_camera = answers.get("camera", False)
    budget = str(answers.get("budget", "$50-$200"))
    lifetime = str(answers.get("lifetime", "3-5 years"))
    temperature = str(answers.get("temperature", "0-40°C (Consumer)"))

    # Derive specs from answers
    if battery:
        power_w = 5.0 if robot_type in ("Drone", "Home") else 15.0
        process_nm = 6 if budget in (">$1000", "No limit", "$200-$1000") else 12
    else:
        power_w = 40.0 if needs_ai else 15.0
        process_nm = 5 if budget in (">$1000", "No limit") else 7

    tops = 0
    cores = 4
    memory = "LPDDR5"

    if needs_ai:
        if robot_type in ("Industrial", "Military"):
            tops = 256
            cores = 16
            memory = "LPDDR5X"
        elif robot_type == "Drone":
            tops = 30
            cores = 4
            memory = "LPDDR5"
        elif robot_type in ("Medical", "Home"):
            tops = 60
            cores = 8
        else:
            tops = 120
            cores = 8
            memory = "LPDDR5X"

    name = f"AI SoC for {robot_type}"
    if use_case and use_case != "AI SoC":
        name = use_case[:60]

    return ChipSpec(
        name=name,
        process_nm=process_nm,
        cores=cores,
        memory=memory,
        tops=tops,
        power_w=power_w,
        use_case=use_case,
        budget=budget,
        lifetime=lifetime,
        temperature_range=temperature,
        has_camera=bool(has_camera),
        needs_ai=bool(needs_ai),
    )
