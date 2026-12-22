"""Local, content-addressed component meshes. The input image is temporary."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from typing import Literal
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool
from routers.package_model import LOCAL_SLOT

router = APIRouter(prefix="/chips",tags=["device assembly"])
ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / ".local-models" / "components"


def build(engine, image):
    identity = hashlib.sha256(b"v1"+engine.encode()+image).hexdigest()
    CACHE.mkdir(parents=True,exist_ok=True)
    target = CACHE / (identity+".glb")
    meta = target.with_suffix(".json")
    if target.exists() and meta.exists():
        return json.loads(meta.read_text())
    python = ROOT/".venv-mesh/bin/python"
    if not python.exists():
        raise HTTPException(503,"The local mesh environment is missing.")
    if not LOCAL_SLOT.acquire(blocking=False):
        raise HTTPException(503,"Local worker busy. Retry after the current generation.")
    try:
        with TemporaryDirectory(dir=CACHE) as directory:
            source = Path(directory)/"input"
            source.write_bytes(image)
            output = Path(directory)/"mesh.glb"
            result = subprocess.run([python, ROOT/"lab/component_mesh.py", engine, source, output],
                cwd=ROOT,env={**os.environ,"HF_HUB_OFFLINE":"1","TRANSFORMERS_OFFLINE":"1"},
                capture_output=True,text=True,timeout=900,check=True)
            details = dict(json.loads(result.stdout.strip().splitlines()[-1]),id=identity,engine=engine)
            temporary = Path(directory)/"meta.json"
            temporary.write_text(json.dumps(details))
            output.replace(target)
            temporary.replace(meta)
            return details
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(504,"Reconstruction timed out.") from exc
    except (subprocess.CalledProcessError, ValueError, IndexError) as exc:
        raise HTTPException(422,"Reconstruction failed. Check the local weights and use a single visible object under 16 megapixels.") from exc
    finally:
        LOCAL_SLOT.release()


@router.post("/meshes")
async def reconstruct(request:Request, engine:Literal["tripo","mini"]="tripo"):
    image = bytearray()
    async for chunk in request.stream():
        if len(image)+len(chunk)>8*1024*1024:
            raise HTTPException(413,"Use an image under 8 MiB.")
        image.extend(chunk)
    if not image.startswith((b"\x89PNG\r\n\x1a\n",b"\xff\xd8\xff",b"RIFF")):
        raise HTTPException(415,"Expected PNG, JPEG or WebP.")
    return await run_in_threadpool(build,engine,bytes(image))


@router.get("/meshes/{identity}")
def retrieve(identity:str):
    if not re.fullmatch("[0-9a-f]{64}",identity):
        raise HTTPException(404,"Invalid component ID.")
    path = CACHE/(identity+".glb")
    if not path.exists():
        raise HTTPException(404,"Component is no longer cached.")
    return FileResponse(path,media_type="model/gltf-binary")

from fastapi.responses import Response
from pydantic import BaseModel, Field
from routers.device import Piece


class SolidBlock(BaseModel):
    copies: int = Field(ge=1,le=16)
    pieces: list[Piece] = Field(min_length=1,max_length=10)
    asset: bool = False


class SolidRequest(BaseModel):
    scale: float = Field(ge=.01,le=1000)
    blocks: list[SolidBlock] = Field(min_length=1,max_length=24)


@router.post("/solids")
def solids(request:SolidRequest, export:bool=False):
    if sum(b.copies*len(b.pieces) for b in request.blocks)>512:
        raise HTTPException(422,"Too many instances.")
    python=ROOT/"services/api/.venv-lab/bin/python"
    if not python.exists():
        raise HTTPException(503,"Install the local CadQuery environment.")
    if not LOCAL_SLOT.acquire(blocking=False):
        raise HTTPException(503,"Local worker busy. Retry when generation finishes.")
    try:
        with TemporaryDirectory() as directory:
            path=Path(directory)/"assembly.step"
            args=[python,ROOT/"scripts/device_solids.py"]
            if export:
                args.append(path)
            result=subprocess.run(args,input=request.model_dump_json(),text=True,
                                  capture_output=True,check=True,timeout=180)
            summary=json.loads(result.stdout.strip().splitlines()[-1])
            if not export:
                return summary
            if not path.exists():
                raise HTTPException(422,"Cannot export all parts. Run the solid check to identify unsupported or invalid geometry.")
            return Response(path.read_bytes(),media_type="application/step")
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(504,"CAD check timed out. Try a smaller assembly.") from exc
    except (subprocess.CalledProcessError, ValueError, IndexError) as exc:
        raise HTTPException(422,"CAD kernel could not process this geometry.") from exc
    finally:
        LOCAL_SLOT.release()
