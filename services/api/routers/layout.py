"""Temporary, bounded upload and conversion for the layout viewer."""

import asyncio
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/layouts", tags=["layouts"])
MAX_UPLOAD = 16 * 1024 * 1024
EXTENSIONS = {".gds": ".gds", ".gdsii": ".gds", ".oas": ".oas", ".oasis": ".oas"}
SIGNATURES = {".gds": b"\x00\x06\x00\x02", ".oas": b"%SEMI-OASIS\r\n"}
WORKER = Path(__file__).resolve().parents[1] / "services" / "layout_reader.py"
IMPORT_SLOTS = BoundedSemaphore(2)


@router.post("/inspect")
async def inspect_layout(
    request: Request,
    filename: str = Query(min_length=1, max_length=255),
    cell: str | None = Query(default=None, max_length=256),
    region: list[int] | None = Query(default=None, min_length=4, max_length=4),
):
    extension = EXTENSIONS.get(Path(filename).suffix.lower())
    if extension is None:
        raise HTTPException(415, "Choose a GDSII or OASIS layout file.")
    if region and (
        any(abs(value) > 2_147_483_647 for value in region)
        or region[0] >= region[2] or region[1] >= region[3]
    ):
        raise HTTPException(422, "Enter a region with increasing X and Y bounds in database units.")
    if not IMPORT_SLOTS.acquire(blocking=False):
        raise HTTPException(503, "Both layout import slots are busy. Try again shortly.")

    try:
        with TemporaryDirectory(prefix="jarvis-layout-") as directory:
            source = Path(directory) / f"layout{extension}"
            total = 0
            try:
                async with asyncio.timeout(30):
                    with source.open("wb") as file:
                        async for chunk in request.stream():
                            total += len(chunk)
                            if total > MAX_UPLOAD:
                                raise HTTPException(413, "Layout files must be 16 MiB or smaller.")
                            file.write(chunk)
            except TimeoutError as error:
                raise HTTPException(408, "Upload exceeded 30 seconds.") from error
            signature = SIGNATURES[extension]
            with source.open("rb") as file:
                if file.read(len(signature)) != signature:
                    raise HTTPException(422, "The file header does not match the selected layout format.")

            command = [sys.executable, "-I", "-B", str(WORKER), str(source)]
            if cell:
                command.append(f"--cell={cell}")
            if region:
                command.extend(["--region", *map(str, region)])
            # The worker does not need the application's credentials or environment.
            environment = {"LC_ALL": "C", "PATH": "/usr/bin:/bin", "HOME": directory}
            stderr_path = Path(directory) / "worker.stderr"
            with stderr_path.open("wb") as stderr:
                process = await asyncio.create_subprocess_exec(
                    *command, cwd=directory, env=environment,
                    stdout=asyncio.subprocess.PIPE, stderr=stderr,
                )
                try:
                    output, _ = await asyncio.wait_for(process.communicate(), timeout=25)
                except TimeoutError as error:
                    raise HTTPException(422, "Import exceeded 25 seconds. Try a smaller layout file.") from error
                finally:
                    if process.returncode is None:
                        try:
                            process.kill()
                        except ProcessLookupError:
                            pass
                        await process.wait()
            if process.returncode:
                with stderr_path.open("rb") as file:
                    diagnostics = file.read(4096)
                if b"No module named 'klayout'" in diagnostics:
                    raise HTTPException(503, "The server needs KLayout. Install the API requirements.")
                raise HTTPException(422, "The layout could not be read within the worker's limits.")
            try:
                result = json.loads(output)
            except ValueError as error:
                raise HTTPException(422, "The layout reader returned invalid data.") from error
            if "error" in result:
                raise HTTPException(422, result["error"])
            return JSONResponse(result["layout"], headers={"Cache-Control": "no-store"})
    finally:
        IMPORT_SLOTS.release()
