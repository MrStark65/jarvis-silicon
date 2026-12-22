"""Compile and verify a reviewed digital component specification."""

import asyncio
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class CounterSpec(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    width: int = Field(ge=2, le=32)
    direction: Literal["up", "down"]
    overflow: Literal["wrap", "saturate"]
    reset_value: int = Field(ge=0, le=4_294_967_295)

    def check_reset(self):
        if self.reset_value >= 2**self.width:
            raise ValueError("Reset value must fit in the selected width.")


def render_counter(spec: CounterSpec):
    spec.check_reset()
    limit = 2**spec.width - 1 if spec.direction == "up" else 0
    operator = "+" if spec.direction == "up" else "-"
    next_count = f"count {operator} {spec.width}'d1"
    if spec.overflow == "saturate":
        next_count = f"count == {spec.width}'d{limit} ? count : {next_count}"
    return f"""module counter(
    input wire clk,
    input wire rst,
    input wire enable,
    input wire load,
    input wire [{spec.width - 1}:0] load_value,
    output reg [{spec.width - 1}:0] count
);
    always @(posedge clk) begin
        if (rst) count <= {spec.width}'d{spec.reset_value};
        else if (load) count <= load_value;
        else if (enable) count <= {next_count};
    end
endmodule
"""


def render_reference(spec: CounterSpec):
    width = spec.width
    step = " + " if spec.direction == "up" else " - "
    overflow = "next_value > MAXIMUM" if spec.direction == "up" else "next_value < 0"
    adjustment = f"{overflow} ? count : " if spec.overflow == "saturate" else ""
    return f"""module counter_reference(
    input wire clk,
    input wire rst,
    input wire enable,
    input wire load,
    input wire [{width - 1}:0] load_value,
    output reg [{width - 1}:0] count
);
    localparam signed [{width + 1}:0] MAXIMUM = {width + 2}'sd{2**width - 1};
    wire signed [{width + 1}:0] next_value = $signed({{2'b00, count}}){step}{width + 2}'sd1;
    always @(posedge clk) begin
        casez ({{rst, load, enable}})
            3'b1??: count <= {width}'d{spec.reset_value};
            3'b01?: count <= load_value;
            3'b001: count <= {adjustment}next_value[{width - 1}:0];
            default: count <= count;
        endcase
    end
endmodule
"""


BUILD_SCRIPT = """
read_verilog counter.v reference.v
proc
miter -equiv -flatten counter_reference counter compare_counter
hierarchy -top compare_counter
opt_expr
opt_clean
sat -seq 5 -set-at 1 in_rst 1 -set-def-inputs -prove-skip 1 -prove trigger 0 -verify
design -reset
read_verilog counter.v
synth -top counter
write_json netlist.json
write_verilog -noattr counter_synth.v
"""


async def build_counter(spec: CounterSpec):
    verilog = render_counter(spec)
    executable = Path(sys.executable).with_name(
        "yowasp-yosys.exe" if sys.platform == "win32" else "yowasp-yosys"
    )
    if not executable.exists():
        raise FileNotFoundError("Install the API requirements to enable the Yosys verifier.")
    with TemporaryDirectory(prefix="jarvis-rtl-") as directory:
        project = Path(directory)
        (project / "counter.v").write_text(verilog, encoding="utf-8")
        (project / "reference.v").write_text(render_reference(spec), encoding="utf-8")
        (project / "build.ys").write_text(BUILD_SCRIPT, encoding="utf-8")
        # The tool receives only the typed, locally generated component and no provider credentials.
        process = await asyncio.create_subprocess_exec(
            str(executable), "-Q", "-T", "-s", "build.ys",
            cwd=directory, env={"LC_ALL": "C", "PATH": "/usr/bin:/bin", "HOME": directory},
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
        )
        try:
            stdout, _ = await asyncio.wait_for(process.communicate(), timeout=90)
        finally:
            if process.returncode is None:
                try:
                    process.kill()
                except ProcessLookupError:
                    pass
                await process.wait()
        output = stdout.decode(errors="replace")
        if process.returncode:
            raise RuntimeError(output[-6000:])
        netlist = json.loads((project / "netlist.json").read_text(encoding="utf-8"))
        return {
            "rtl": verilog,
            "synthesized": (project / "counter_synth.v").read_text(encoding="utf-8"),
            "verification": {
                "passed": True, "depth": 5, "tool": netlist["creator"],
                "cells": len(netlist["modules"]["counter"]["cells"]),
            },
            "log": output[-16000:],
        }
