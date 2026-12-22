"""Run a single offline reconstruction with the mesh environment."""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image
import mesh
from download import models


def reconstruct(engine, source, target):
    with Image.open(source, formats=["PNG", "JPEG", "WEBP"]) as original:
        if original.width * original.height > 16000000:
            raise ValueError("Oversize image")
        img = original.convert("RGBA")
    box = img.getchannel("A").getbbox()
    if not box:
        raise ValueError("Empty image")
    img = img.crop(box)
    img.thumbnail((448,448))
    side = max(img.size)
    img = img.resize(tuple(max(1, round(n*448/side)) for n in img.size))
    square = Image.new("RGBA",(512,512))
    square.paste(img, ((512-img.width)//2,(512-img.height)//2))
    key = next(k for k in models if k.startswith(engine+"/"))
    weights = mesh.store/key
    with weights.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest()!=models[key][2]:
            raise ValueError("Invalid weights")
    import torch
    mesh.torch = torch
    torch.set_num_threads(5)
    with torch.inference_mode():
        result = {"tripo":mesh.tripo,"mini":mesh.mini}[engine](square, weights)
    if not 0 < len(result.faces) <= 300000 or not np.isfinite(result.vertices).all() or min(result.extents)<1e-7:
        raise ValueError("Invalid mesh")
    result.apply_translation(-result.bounds.mean(axis=0))
    result.vertices /= result.extents
    result.export(str(target))
    print(json.dumps({"faces":len(result.faces),"watertight":bool(result.is_watertight),
                      "shells":int(result.body_count)}))


if __name__ == "__main__":
    reconstruct(*sys.argv[1:])
