"""CPU comparison using the same orthographic reference projection for both networks."""
from pathlib import Path
import sys, time, json, hashlib, types
from unittest.mock import patch
from download import models
from PIL import Image,ImageDraw
import numpy as np

root = Path(__file__).resolve().parents[1]
store = root/'.local-models'
out = root/'lab'
def reference():
    img=Image.new('RGBA',(512,512))
    pen=ImageDraw.Draw(img)
    def xy(x,y,z):
        return (256+14*(x-y),270+9*(x+y)-20*z)
    data=json.loads((root/'services/api/test_chip.json').read_text())
    for layer, palette in zip(data['layers'],[('#15372a','#286043','#418858'),('#303744','#535868','#9da7b7')]):
        a,b=layer['width_mm']/2,layer['depth_mm']/2
        z=layer['z_mm']
        corners=[(-a,-b),(a,-b),(a,b),(-a,b)]
        base=[xy(x,y,z) for x,y in corners]
        top=[xy(x,y,z+layer['thickness_mm']) for x,y in corners]
        for i in (1,2):
            pen.polygon([base[i],base[i+1],top[i+1],top[i]],palette[i-1])
        pen.polygon(top,palette[-1])
    img.save(out/'reference.png')
    return img

def tripo(img,weights):
    sys.path.insert(0,str(store/'TripoSR'))
    from skimage.measure import marching_cubes
    def surface(v,level):
        verts,faces,*_=marching_cubes(v.numpy(),level)
        return torch.tensor(verts[:,::-1].copy()),torch.tensor(faces.copy()).long()
    # Pre-segmented reference. Substitute CPU marching cubes for the CUDA extension.
    with patch.dict(sys.modules,{'rembg':types.ModuleType('rembg'),
        'torchmcubes':types.SimpleNamespace(marching_cubes=surface)}):
        from tsr.system import TSR
        from tsr.models.tokenizers import image
        from omegaconf import OmegaConf
        with patch.object(image,'hf_hub_download',return_value=str(weights.parent/'dino.json')):
            cfg=OmegaConf.load(weights.parent/'config.yaml')
            OmegaConf.resolve(cfg)
            net=TSR(cfg).eval()
        net.load_state_dict(torch.load(weights,map_location='cpu',weights_only=True))
        net.renderer.set_chunk_size(4096)
        bg=Image.new('RGB',img.size,(128,128,128))
        bg.paste(img,mask=img.getchannel('A'))
        return net.extract_mesh(net([bg],device='cpu'),has_vertex_color=True,resolution=96)[0]

def mini(img,weights):
    sys.path.insert(0,str(store/'Hunyuan3D-2'))
    from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline as Pipeline
    pipe=Pipeline.from_single_file(str(weights),str(weights.parent/'config.yaml'),
                                   device='cpu',dtype=torch.float32,use_safetensors=True)
    return pipe(image=img,num_inference_steps=5,octree_resolution=96,
                generator=torch.Generator().manual_seed(42),num_chunks=2048)[0]

if __name__=='__main__':
    img=reference()
    if len(sys.argv)==1: sys.exit()
    name=sys.argv[1]
    key=next(k for k in models if k.startswith(name+'/'))
    weights=store/key
    with weights.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=models[key][2]:
            raise ValueError('Incomplete or invalid weights')
    import torch
    torch.set_num_threads(5)
    start=time.monotonic()
    with torch.inference_mode():
        mesh={'tripo':tripo,'mini':mini}[name](img,weights)
    mesh.export(str(out/(name+'.glb')))
    print(name,'seconds',round(time.monotonic()-start,1),'faces',len(mesh.faces),
          'watertight',mesh.is_watertight,'components',mesh.body_count,
          'oriented bounds',sorted(mesh.bounding_box_oriented.primitive.extents))
