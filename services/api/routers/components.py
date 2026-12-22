"""Draft an editable component contract and compile the reviewed version."""

import asyncio
from threading import BoundedSemaphore

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError

from services.llm.gemini import generate_json, is_gemini_available
from services.rtl_component import CounterSpec, build_counter

router = APIRouter(prefix="/components", tags=["components"])
DRAFT_SLOTS = BoundedSemaphore(2)
BUILD_SLOTS = BoundedSemaphore(1)


class CounterRequest(BaseModel):
    requirements: str = Field(min_length=4, max_length=3000)


COUNTER_PROMPT = """Translate the user's request into a draft for a single synchronous digital counter.
The interface has clk, active-high synchronous rst, enable, load and load_value, with count output.
Priority is reset > load > enable. Support width 2 through 32, direction up or down,
overflow wrap or saturate, and reset_value within the unsigned range.
Return only JSON with exactly: width (integer), direction ("up" or "down"),
overflow ("wrap" or "saturate"), reset_value (integer).
If the request cannot be expressed by this contract, return {"unsupported":true}.
Defaults for omitted fields: width 8, direction up, overflow wrap, reset_value 0.
Only return the draft, never claim verification or synthesis."""


@router.post("/counter/draft", response_model=CounterSpec)
async def draft_counter(request: CounterRequest):
    if not is_gemini_available():
        raise HTTPException(503, "Configure GOOGLE_API_KEY to use the Gemini draft. Manual spec editing is available.")
    if not DRAFT_SLOTS.acquire(blocking=False):
        raise HTTPException(503, "The AI draft service is busy. Try again shortly.")
    try:
        data = await asyncio.to_thread(generate_json, request.requirements, COUNTER_PROMPT)
    finally:
        DRAFT_SLOTS.release()
    if data is None:
        raise HTTPException(502, "Gemini did not return a draft. Check the provider configuration or try again.")
    if isinstance(data, dict) and data.get("unsupported") is True:
        raise HTTPException(422, "This workflow supports a single synchronous counter with reset, load, and enable.")
    try:
        spec = CounterSpec.model_validate(data)
        spec.check_reset()
    except (ValidationError, ValueError) as error:
        raise HTTPException(502, "Gemini returned a draft outside the supported counter contract.") from error
    return spec


@router.post("/counter/build")
async def compile_counter(spec: CounterSpec):
    if not BUILD_SLOTS.acquire(blocking=False):
        raise HTTPException(503, "The RTL build worker is busy. Try again shortly.")
    try:
        return await build_counter(spec)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except FileNotFoundError as error:
        raise HTTPException(503, "Install the API requirements to enable the Yosys verifier.") from error
    except TimeoutError as error:
        raise HTTPException(504, "Yosys did not finish within 90 seconds.") from error
    except RuntimeError as error:
        raise HTTPException(422, f"Yosys verification or synthesis failed.\n{error}") from error
    finally:
        BUILD_SLOTS.release()
