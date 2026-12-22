"""Original electronic score, transition design, and narration mix."""
import numpy as np, soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
F=48000
N=54*F
beat=.5625
rng=np.random.default_rng(930)
score=np.zeros((N,2))
voice=np.zeros(N)
def add(at,a,pan=0):
    st=round(at*F)
    n=min(N-st,len(a))
    if n>0:score[st:st+n]+=a[:n,None]*np.sqrt([1-pan,1+pan])
def time(d):return np.arange(round(F*d))/F
def low(x,cut):return sosfilt(butter(2,cut,fs=F,output="sos"),x)
def hi(x,cut):return sosfilt(butter(2,cut,fs=F,btype="highpass",output="sos"),x)
def note(at,n,d,g,k,pan=0):
    t=time(d)
    f=2*np.pi*440*2**((n-69)/12)
    a=f*t
    if k=='pad':
        sig=(np.sin(a)+.65*np.sin(a*1.002)+.23*np.sin(2*a+.8*np.sin(3*t)))*np.minimum(1,t/.73)*np.minimum(1,(d-t)/1.15)*.5
    elif k=='bass':
        sig=(np.sin(a)+.34*np.sin(a*2)+.13*np.sin(a*3))*np.exp(-t*.86)*np.minimum(1,30*t)
    elif k=='chime':
        sig=(np.sin(a+.52*np.sin(2.01*a)*np.exp(-4*t))+.16*np.sin(a*3.015))*np.exp(-2.4*t)*np.minimum(1,230*t)
        add(at+beat*.75,sig*.24*g,-pan)
        add(at+beat*1.5,sig*.13*g,pan)
    else:
        sig=np.sin(a+.15*np.sin(4*t))*np.exp(-9*t)*np.minimum(1,120*t)
    add(at,g*sig*np.minimum(1,50*(d-t)),pan)
from voice import cues
chords=[(38,[57,61,64,66]),(45,[56,61,64,69]),(40,[56,59,64,66]),(42,[57,61,64,68])]
for bar,idx in enumerate([0,0,3,2,0,1,2,3,0,1,3,2,0,1,2,3,0,1,3,2,0,2,1,1]):
    base=4*beat*bar
    root,ns=chords[idx]
    for j,n in enumerate(ns):
        note(base,n,3.37,.051,'pad',-.81+.54*j)
    note(base,root,2.2,.109,'bass')
    if 3<=bar<22:
        for j in [0,3,6] if bar in [3,12,16] else [0,2,3,5,6,7]:
            note(base+j*beat/2,root+12*(j%3==0),.36,.102,'pulse')
        for j in range(8):
            if bar in [3,12,16] and j%2:continue
            note(base+j*beat/2,ns[[0,2,3,2,1,2,1,2][j]]+(12 if j in [3,6] else 0),.91,.032,'chime',(-1)**j*.59)
    if bar in [0,4,8,14,20,22]:
        for j,n in enumerate([76,73,81,80] if bar!=22 else [76,73,81]):
            note(base+[0,.75,1.5,3][j]*beat+.055,n,2.13,.055,'chime',-.5+j*.32)
for n in range(12,89):
    at=n*beat;t=time(.56)
    if 47<n<51 or 63<n<67:continue
    if n%2==0 or 32<=n<48 or 68<=n<88:
        add(at,.33*np.sin(2*np.pi*(49*t+2.77*(1-np.exp(-42*t))))*np.exp(-10*t)*np.minimum(640*t,1))
    if n%4 in [1,3] and 15<n<88:
        for i in range(3):
            a=hi(low(rng.standard_normal(len(t)),6700),1030)
            add(at+i*.012,.083*a*np.exp(-(18 if i==2 else 93)*t),.22*(i-1))
    if n<87:
        add(at+beat/2,.042*hi(rng.standard_normal(len(t)),7500)*np.exp(-39*t),.48*(-1)**n)
for at in [.26,2.25,5.24,7.64,10.72,13.98,18,22.68,24,27,31.5,33.45,36,40.5,42.78,45,49.5,51.68]:
    t=time(1.29)
    add(at,.17*np.sin(2*np.pi*(41*t+4*(1-np.exp(-14*t))))*np.minimum(210*t,1)*np.exp(-4.2*t))
    if at in [2.25,5.24,7.64,13.98,18,27,31.5,36,42.78,49.5]:
        for side in [-1,1]:
            airy=hi(low(rng.standard_normal(len(t)),5400),330)
            add(at-.71,airy*(.019 if at in [2.25,13.98,31.5,42.78] else .039)*np.sin(np.pi*t/1.29)**6,side*.84)
        add(at-.45,.029*np.sin(2*np.pi*(128*t+226*t*t))*np.exp(-27*(t-.33)**2))
def click(at,g):
    t=time(.088)
    a=low(rng.standard_normal(len(t)),4100)
    x=np.sin(2*np.pi*t*rng.uniform(470,920))*.4+a
    add(at,g*x*np.exp(-114*t),rng.uniform(-.42,.42))
    add(at+.032,g*.51*x[::-1]*np.exp(-149*t))
for i in range(43):click(14.07+i*.0625+rng.uniform(-.019,.019),rng.uniform(.063,.12))
for at in [17.3,20.35,21.06,21.7,23.68,29.7,32.98,41.42,45.88,48.35]:click(at,.29)
for at in [17.45,24.1,34.95,41.53,48.49]:
    note(at,76,.64,.066,'chime',-.23)
    note(at+.119,81,.81,.047,'chime',.32)
for i,(a,b,line) in enumerate(cues):
    sig,sr=sf.read(f'line{i:02}.wav')
    x=hi(resample_poly(sig,2,1),70)
    x=np.tanh(x*1.87)
    x*=.151/np.sqrt(np.mean(x**2))
    start=a+.2*max(0,b-a-len(x)/F)
    j=round(start*F)
    voice[j:j+len(x)]=x
    for side in (-1,1):add(start+.065+side*.008,x*.018,side*.95)
env=low(np.abs(voice),2.1)
duck=.47+.34*np.exp(-np.maximum(env,0)*35)
mix=score*duck[:,None]+voice[:,None]
mix*=np.clip((54-np.arange(N)/F)/1.02,0,1)[:,None]
sf.write('master.wav',.97*np.tanh(mix*1.16),F,subtype='PCM_24')
