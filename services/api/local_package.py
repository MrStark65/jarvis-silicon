"""Isolated CPU worker for package drafting and STEP export."""
import json
from pathlib import Path
import sys


def draft(context, instructions, schema=None):
    import subprocess
    import tempfile
    store = Path(__file__).resolve().parents[2] / ".local-models"
    cli = store / "llama/build/bin/llama-cli"
    with tempfile.TemporaryDirectory() as temp:
        prompt = Path(temp)/"prompt.txt"
        prompt.write_text(f"<|im_start|>system\n{instructions}<|im_end|>\n"
                          f"<|im_start|>user\n{context}<|im_end|>\n<|im_start|>assistant\n")
        result = subprocess.run([cli, "-m", store/"qwen.gguf", "-ngl", "0", "-t", "5",
            "-c", "8192", "-n", "4096", "--temp", "0", "--no-conversation",
            "--no-display-prompt", "--no-warmup", "-j", json.dumps(schema or {"type":"object"}), "-f", prompt],
            encoding="utf-8", errors="replace", capture_output=True, check=True)
    # Some CLI builds prefix the assistant response with terminal status text.
    start = result.stdout.find("{")
    return json.JSONDecoder().raw_decode(result.stdout, max(0, start))[0]


def step(data, path):
    import cadquery as cq
    from routers.package_model import PackageModel
    model = PackageModel.model_validate(data)
    assembly = cq.Assembly(name="Package")
    colors = dict(substrate="darkgreen", silicon="slategray", copper="chocolate",
                  solder="silver", ceramic="ivory", epoxy="black")
    for i, l in enumerate(model.layers):
        t = l.thickness_mm
        if l.kind == "solid":
            part = cq.Workplane("XY").box(l.width_mm, l.depth_mm, t).val()
        else:
            part = cq.Compound.makeCompound([
                cq.Solid.makeSphere(t/2, ((c-(l.columns-1)/2)*l.pitch_mm,
                                         (r-(l.rows-1)/2)*l.pitch_mm, 0), angleDegrees1=-90)
                for r in range(l.rows) for c in range(l.columns)])
        assembly.add(part, name=f"{i+1} {l.name}", color=cq.Color(colors[l.material]),
                     loc=cq.Location(cq.Vector(l.x_mm, l.y_mm, l.z_mm+t/2)))
    assembly.export(str(path))


if __name__ == "__main__":
    payload = json.load(sys.stdin)
    if sys.argv[1] == "draft":
        print(json.dumps(draft(**payload)))
    else:
        step(payload, sys.argv[2])
