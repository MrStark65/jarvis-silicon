"""Run from services/api using the Jarvis API environment."""
from pathlib import Path
import sys, asyncio, time
sys.path.insert(0,str(Path.cwd()))
from routers.package_model import ModelRequest, draft_package, PackageModel, local_worker
out=Path('../../lab')
ref=PackageModel.model_validate_json(Path('test_chip.json').read_text())
prompt=('Create exactly two centered square solid layers. Substrate material substrate 10 x 10 x 0.8 mm, '
        'bottom z=0. Silicon die material silicon 5 x 5 x 0.3 mm, bottom z=0.8. All x and y centers zero.')
start=time.monotonic()
model=asyncio.run(draft_package(ModelRequest(prompt=prompt,provider="qwen")))
print('Qwen seconds',round(time.monotonic()-start,2),flush=True)
(out/'qwen.json').write_text(model.model_dump_json(indent=2,exclude_none=True))
def geometry(package):
    return [l.model_dump(exclude={'name'}) for l in sorted(package.layers,key=lambda x:x.z_mm)]
print("Matches reference",geometry(model)==geometry(ref),flush=True)
(out/'qwen.step').write_bytes(local_worker("step",model.model_dump()))
