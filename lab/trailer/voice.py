from pathlib import Path
import soundfile as sf
from kokoro_onnx import Kokoro
from scipy.signal import resample_poly
import numpy as np
import os
folder=Path(__file__).resolve().parent
os.chdir(folder)
model=folder.parents[1]/'.local-models/trailer-voice'
k=None if all(Path(f"voice{i:02}.wav").exists() for i in range(14)) else Kokoro(str(model/'kokoro-v1.0.onnx'),str(model/'voices-v1.0.bin'))
lines=[
"How do you design a chip that can recognize an object, on battery power?",
"Introducing Jarvis Silicon. An AI workspace for exploring chip designs.",
"Start with a brief. A camera chip for a drone, with a tight power budget.",
"Jarvis proposes an architecture. Follow each frame from the camera, through memory, to the neural processor.",
"How do existing chips handle data? Open Research to explore real components and their sources.",
"Select a block. Ask how to save power, and see what that change might cost.",
"Now open the package in 3D Studio. Each layer has its own position, dimensions, and material.",
"Underneath, three hundred and twenty four solder balls connect the package to the board.",
"Above the substrate, tiny bumps carry signals to the silicon die.",
"A thin thermal layer moves heat from the die into the copper lid.",
"You can also test individual logic. This eight bit counter passed a five step verification check.",
"Already have a layout? Import the masks, load the process stack, and inspect a cross section.",
"Save your editable design. Export a 3D mesh, or take the package into CAD.",
"Jarvis Silicon. Explore the design before you build it."
]
def stamp(t):
 return f'00:{int(t//60):02}:{int(t%60):02},{int(t*1000)%1000:03}'

for i,line in enumerate(lines):
 if Path(f"voice{i:02}.wav").exists():continue
 spoken=line.replace("AI ","A.I. ").replace("3D","three D").replace("CAD","cad")
 x,sr=k.create(spoken,voice='am_michael',lang='en-us',speed=1.02)
 nz=np.where(np.abs(x)>.007)[0]
 x=x[max(0,nz[0]-1900):nz[-1]+2500]
 if len(x)>sr*5.55:
    x,sr=k.create(spoken,voice='am_michael',lang='en-us',speed=min(1.37,1.02*len(x)/sr/5.45))
    nz=np.where(np.abs(x)>.007)[0];x=x[max(0,nz[0]-1900):nz[-1]+2500]
 if len(x)>sr*5.66:
    x=resample_poly(x,100,int(np.ceil(len(x)/sr/5.66*100)))
 x=x/max(.001,np.sqrt((x**2).mean()))*.125
 sf.write(f'voice{i:02}.wav',x,sr)
 dur=len(x)/sr
 print(i,round(dur,2),flush=True)

from textwrap import fill
cuts=[(6,2.52),(3,2.48),(4,1.88),(4,2.04),(6,2.3),(8,3.22),(7,2.82),(8,3.4),(5,2.59),(6,2.95),(6,2.73),(7,2.99),(4,2.18),(2,2.41)]
subs=[]
for i,(line,(idx,sec)) in enumerate(zip(lines,cuts)):
 dur=sf.info(f'voice{i:02}.wav').duration
 a=(6-dur)*.42
 words=line.split()
 for j,(u,v,phrase) in enumerate([(a,sec,words[:idx]),(sec,a+dur,words[idx:])]):
    msg=' '.join(phrase).replace('eight bit','eight-bit').replace('five step','five-step').replace('three hundred and twenty four','324').replace('object, on','object on')
    subs.append(f'{i*2+j+1}\n{stamp(i*6+u)} --> {stamp(i*6+v)}\n'+fill(msg,46)+'\n')
Path('Jarvis-Silicon.srt').write_text('\n'.join(subs))
