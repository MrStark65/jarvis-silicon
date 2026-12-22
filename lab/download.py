from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess,sys,hashlib,shutil
models = {
"qwen.gguf":("Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/main/qwen2.5-coder-7b-instruct-q4_k_m.gguf",4683073536,"509287f78cb4d4cf6b3843734733b914b2c158e43e22a7f4bf5e963800894d3c"),
"tripo/model.ckpt":("stabilityai/TripoSR/resolve/main/model.ckpt",1677246742,"429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee"),
"mini/model.fp16.safetensors":("tencent/Hunyuan3D-2mini/resolve/main/hunyuan3d-dit-v2-mini-fast/model.fp16.safetensors",3822584202,"2bc48c8168874bb3f3d9bb6699af40517e498d2da3400c9c54dc0f5779875ab3")}
def fetch(key):
    url,size,sha=models[key]
    target=Path('.local-models')/key
    target.parent.mkdir(exist_ok=True,parents=True)
    start=target.stat().st_size if target.exists() else 0
    chunk=32*1024**2
    def part(i):
        end=min(size,i+chunk)
        p=target.with_suffix(f'.{i}.part')
        if not p.exists() or p.stat().st_size!=end-i:
            subprocess.run(['curl','--http1.1','-fsSL','--retry','5','--retry-all-errors','--max-time','180','--max-filesize',str(end-i),'-r',f'{i}-{end-1}','https://huggingface.co/'+url+f'?download=true&offset={i}','-o',str(p)],check=True)
        if p.stat().st_size!=end-i: raise ValueError(i)
        return p
    with ThreadPoolExecutor(6) as pool, target.open('ab') as out:
        for p in pool.map(part,range(start,size,chunk)):
            with p.open('rb') as f: shutil.copyfileobj(f,out)
            out.flush()
            p.unlink()
    with target.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=sha: raise ValueError('Checksum mismatch '+key)
    print(key,'verified',flush=True)
if __name__=='__main__':
    for key in sys.argv[1:] or models: fetch(key)
