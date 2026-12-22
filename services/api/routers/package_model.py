"""Draft dimensioned chip package geometry from a natural-language request."""

import asyncio
from pathlib import Path
import subprocess
import tempfile
from fastapi.responses import Response
import json
from threading import BoundedSemaphore
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, model_validator

from services.llm.gemini import generate_json, is_gemini_available

router = APIRouter(prefix="/package-models", tags=["package models"])
AI_SLOTS = BoundedSemaphore(2)
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Size = Annotated[float, Field(ge=0.001, le=200, allow_inf_nan=False)]
Offset = Annotated[float, Field(ge=-200, le=200, allow_inf_nan=False)]


class PackageLayer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Text
    material: Literal["silicon", "substrate", "copper", "solder", "epoxy", "ceramic"]
    kind: Literal["solid", "bga"]
    x_mm: Offset
    y_mm: Offset
    z_mm: Offset
    width_mm: Size
    depth_mm: Size
    thickness_mm: Size
    rows: int | None = Field(default=None, ge=1, le=64, strict=True)
    columns: int | None = Field(default=None, ge=1, le=64, strict=True)
    pitch_mm: Size | None = None

    @model_validator(mode="after")
    def validate_shape(self):
        grid = (self.rows, self.columns, self.pitch_mm)
        if self.kind == "solid":
            if any(value is not None for value in grid):
                raise ValueError("Solid layers do not use grid parameters.")
            return self

        if self.rows is None or self.columns is None or self.pitch_mm is None:
            raise ValueError("A BGA layer needs rows, columns, and pitch.")
        diameter = self.thickness_mm
        if self.pitch_mm < diameter:
            raise ValueError("BGA pitch must be at least the ball diameter.")
        if (
            (self.columns - 1) * self.pitch_mm + diameter > self.width_mm + 1e-8
            or (self.rows - 1) * self.pitch_mm + diameter > self.depth_mm + 1e-8
        ):
            raise ValueError("The BGA grid does not fit within the layer footprint.")
        return self


class PackageModel(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Text
    layers: list[PackageLayer] = Field(min_length=1, max_length=16)


LOCAL_SLOT = BoundedSemaphore(1)


def local_worker(action, payload):
    root = Path(__file__).resolve().parents[1]
    python = root / ".venv-lab/bin/python"
    if not python.exists():
        raise HTTPException(503, "Install the Jarvis local package tools first.")
    if action == "draft":
        path = root.parents[1] / ".local-models/qwen.gguf"
        if not path.exists() or path.stat().st_size != 4683073536:
            raise HTTPException(503, "Qwen 7B download is missing or incomplete.")
    if not LOCAL_SLOT.acquire(blocking=False):
        raise HTTPException(503, "Local CAD worker is busy.")
    try:
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "package.step"
            result = subprocess.run([python, root / "local_package.py", action, target],
                                    input=json.dumps(payload), text=True, capture_output=True,
                                    check=True, timeout=900, cwd=root)
            return json.loads(result.stdout) if action == "draft" else target.read_bytes()
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "Local generation timed out. Try a simpler package.")
    except subprocess.CalledProcessError as exc:
        if action == "draft":
            details = exc.stderr or ""
            if "JSONDecodeError" in details:
                raise HTTPException(502,"Qwen returned incomplete JSON. Try a smaller assembly.")
            if "FileNotFoundError" in details:
                raise HTTPException(503,"The local llama.cpp executable or model file is missing.")
            if "UnicodeDecodeError" in details:
                raise HTTPException(502,"Qwen output encoding error. Check local UTF-8 settings.")
            if "PermissionError" in details:
                raise HTTPException(503,"Permission denied starting the local Qwen worker.")
            import re
            code=re.search(r"(?:exit status |Signals[.])([A-Z0-9]+)", details)
            status=code.group(1) if code else exc.returncode
            raise HTTPException(502,f"Local Qwen worker stopped (status {status}).")
        raise HTTPException(502,"CAD export failed. Check CadQuery and package geometry.")
    except (OSError, ValueError):
        raise HTTPException(502, "Local CAD worker failed. Check model files and local dependencies.")
    finally:
        LOCAL_SLOT.release()


@router.post("/step")
def export_step(model: PackageModel):
    if sum(l.rows*l.columns for l in model.layers if l.kind == "bga") > 4096:
        raise HTTPException(422, "STEP export supports up to 4096 solder balls.")
    return Response(local_worker("step", model.model_dump()), media_type="model/step")


class ModelRequest(BaseModel):
    provider: Literal["gemini", "qwen"] = "gemini"
    prompt: str = Field(min_length=4, max_length=3000)
    current: PackageModel | None = None
    operation: Literal["generate", "add", "edit"] = "generate"
    layer_index: int | None = Field(default=None, ge=0, le=15, strict=True)


SYSTEM_PROMPT = """You design dimensioned 3D mechanical chip package assemblies.
Output valid JSON only. For generate, return {"name":"...", "layers":[...]}. For add or edit,
return exactly one layer object without wrapping. Each layer has:
name, material (silicon, substrate, copper, solder, epoxy, ceramic),
kind (solid or bga), x_mm, y_mm, z_mm, width_mm, depth_mm, thickness_mm.
Coordinates are in millimeters: x and y are the footprint center, z is the bottom.
A solid is a rectangular body. Use solid layers for the substrate, attachment material,
die, encapsulant only if explicitly requested as a solid layer, or heat spreader.
For a BGA layer add integer rows, integer columns and pitch_mm. Its ball diameter equals
thickness_mm and centered rows/columns must fit its width and depth. Rows/columns are 1–64.
Only BGA layers take rows, columns, and pitch_mm.
Use the user's stated dimensions. Choose physically plausible dimensions when omitted.
Place solids at touching surfaces or with stated clearance and avoid unintended intersections.
Treat the substrate bottom as z=0 unless the user says otherwise. Place solder balls below it.
Do not produce transistor, pin-mapping or routed interconnect geometry.
If the request requires unsupported geometry, return {"unsupported":true}.
Keep every dimension and offset within +/-200 mm and use at most 16 layers."""


@router.post("/draft", response_model=PackageModel, response_model_exclude_none=True)
async def draft_package(request: ModelRequest):
    if request.provider == "gemini" and not is_gemini_available():
        raise HTTPException(503, "Configure GOOGLE_API_KEY to generate a 3D package with AI.")

    current = request.current
    index = request.layer_index
    if request.operation != "generate" and current is None:
        raise HTTPException(422, "Open a package model before adding or editing a layer.")
    if request.operation == "add" and current and len(current.layers) == 16:
        raise HTTPException(422, "Remove a layer before adding another.")
    if request.operation == "edit" and (index is None or current is None or index >= len(current.layers)):
        raise HTTPException(422, "Select the layer to edit.")

    if not AI_SLOTS.acquire(blocking=False):
        raise HTTPException(503, "The 3D drafting service is busy. Try again shortly.")
    model_context = {
        "operation": request.operation,
        "layer_index": index,
        "request": request.prompt,
        "assembly": current.model_dump() if current else None,
    }
    try:
        if request.provider == "qwen":
            output = await asyncio.to_thread(local_worker, "draft", {
                "context": json.dumps(model_context), "instructions": SYSTEM_PROMPT})
        else:
            output = await asyncio.to_thread(generate_json, json.dumps(model_context), SYSTEM_PROMPT)
    finally:
        AI_SLOTS.release()

    if output is None:
        raise HTTPException(502, "AI did not return geometry. Retry or check the API model configuration.")
    if isinstance(output, dict) and output.get("unsupported") is True:
        raise HTTPException(422, "This editor supports rectangular package bodies and BGA ball grids.")

    try:
        if request.operation == "generate":
            return PackageModel.model_validate(output)

        layer = PackageLayer.model_validate(output)
        layers = list(current.layers)
        if request.operation == "add":
            layers.append(layer)
        else:
            layers[index] = layer
        return PackageModel(name=current.name, layers=layers)
    except ValidationError as error:
        issue = error.errors()[0]
        location = ".".join(map(str, issue["loc"]))
        suffix = f" ({location})" if location else ""
        raise HTTPException(502, f"AI returned invalid geometry{suffix}. Refine the dimensions and try again.") from error
