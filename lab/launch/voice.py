from pathlib import Path
import soundfile as sf
from kokoro_onnx import Kokoro
import numpy as np
import os
from scipy.signal import resample_poly
from textwrap import fill
os.chdir(Path(__file__).resolve().parent)
model=Path('../../.local-models/trailer-voice')
cues=[
(2.18,6.90,'What if you could start designing a chip with just one sentence?'),
(7.8,10.05,'Meet Jarvis Silicon.'),
(10.32,14.05,'Imagine a drone that can recognize objects on its own.'),
(14.40,17.82,'Describe the task. Set a power budget.'),
(18.14,20.1,'Jarvis proposes an architecture.'),
(20.22,22.44,'Follow the data from camera to processor.'),
(22.64,26.75,'Select a block. Explore ways to save power, and see the trade-offs.'),
(27.26,31.08,'Compare your approach with existing chips in Research.'),
(31.76,35.85,'Then open 3D Studio, and pull the package apart.'),
(36.08,40.22,'Inspect the silicon die. Adjust the layers around it.'),
(40.54,44.88,'Test a counter in Verilog, or explore an imported layout.'),
(45.18,49.18,'Save the design. Export a 3D model, or a CAD file.'),
(49.85,53.54,'Jarvis Silicon. Start with a sentence.')]
def stamp(t):return f'00:00:{int(t):02},{int(t*1000)%1000:03}'
def main():
 k=Kokoro(str(model/'kokoro-v1.0.onnx'),str(model/'voices-v1.0.bin'))
 subs=[]
 for i,(a,b,line) in enumerate(cues):
    name=f'line{i:02}.wav'
    if not Path(name).exists():
        speed=1.055 if i not in (0,1,12) else .966
        text=line.replace("3D","three D").replace("CAD","cad")
        for j in range(2):
            x,sr=k.create(text,voice='am_michael',lang='en-us',speed=speed)
            nz=np.where(np.abs(x)>.007)[0]
            x=x[max(0,nz[0]-1400):nz[-1]+1600]
            if len(x)/sr<=b-a:break
            speed=min(1.31,speed*len(x)/sr/(b-a)*1.02)
        if len(x)>sr*(b-a):x=resample_poly(x,200,int(np.ceil(len(x)/sr/(b-a)*200)))
        sf.write(name,x/max(.001,np.sqrt((x**2).mean()))*.115,sr)
    dur=sf.info(name).duration
    print(i,round(dur,2),flush=True)
    subs.append(f'{i+1}\n{stamp(a)} --> {stamp(b)}\n'+fill(line,36,break_on_hyphens=False)+'\n')
 Path('Launch.srt').write_text('\n'.join(subs))
if __name__=='__main__':main()
