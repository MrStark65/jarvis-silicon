"""Original electronic score, transition design, and narration mix."""
import numpy as np, soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
F=48000
N=84*F
beat=.75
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
        add(at+.375,sig*.24*g,-pan)
        add(at+.75,sig*.13*g,pan)
    else:
        sig=np.sin(a+.15*np.sin(4*t))*np.exp(-9*t)*np.minimum(1,120*t)
    add(at,g*sig*np.minimum(1,50*(d-t)),pan)
chords=[(38,[57,60,64,65]),(34,[53,57,60,62]),(41,[53,57,60,67]),(36,[55,60,62,64])]
steps=[0,0,1,3,0,1,2,3,0,3,1,1,2,3,0,1,2,3,0,0,1,2,3,3,1,3,0,0]
for bar,idx in enumerate(steps):
    base=3*bar; root,ns=chords[idx]
    for j,n in enumerate(ns):
        note(base,n,4.6,.039 if bar<26 else .061,'pad',(j-1.5)*.5)
    note(base,root,2.94,.136,'bass')
    if 2<=bar<26:
        for j in range(8):
            if j%2==1 and bar not in [6,7,16,17,18,23,24,25]:continue
            note(base+j*.375,ns[[0,2,3,1,2,3,1,2][j]]+(12 if j in [3,6] else 0),1.22,.038,'chime',(-1)**j*.56)
            if j%2==0:note(base+j*.375,root+12,.38,.09,'pulse',.15)
    if bar in [0,2,12,16,24,26]:
        for j,n in enumerate([69,76,74,77]):
            note(base+j*.375,n,2.4,.052,'chime',-.48+j*.3)
for n in range(104):
    t=time(.59);at=n*beat
    if (n%2==0 and n>=8) or 58<=n<=74 or 91<=n<104:
        add(at,.245*np.sin(2*np.pi*(48*t+2.6*(1-np.exp(-39*t))))*np.exp(-10*t)*np.minimum(t*550,1))
    if n%4==2 and 16<=n<103:
        a=hi(low(rng.standard_normal(len(t)),6300),1500)
        add(at,a*np.exp(-16*t)*.048)
    if n>14 and n<101:
        add(at+.375,.031*hi(rng.standard_normal(len(t)),8600)*np.exp(-44*t),.53*(-1)**n)
for n in range(0,84,6):
    t=time(2.5)
    add(n,.22*np.sin(2*np.pi*(36*t+5*(1-np.exp(-11*t))))*np.exp(-2.6*t)*np.minimum(t*220,1))
    if n:
        t=time(1.55)
        for side in (-1,1):
            airy=hi(low(rng.standard_normal(len(t)),5000),370)
            add(n-1.14,(.032 if n%12==0 else .019)*airy*np.sin(np.pi*t/1.55)**4,side*.73)
for i in range(14):
    sig,sr=sf.read(f'voice{i:02}.wav')
    x=hi(resample_poly(sig,2,1),70)
    x=np.tanh(x*1.95)
    x*=.148/np.sqrt(np.mean(x**2))
    start=i*6+(6-len(x)/F)*.42
    j=round(start*F)
    voice[j:j+len(x)]=x
    for side in (-1,1):
        add(start+.06+side*.008,x*.018,side*.95)
env=low(np.abs(voice),2)
duck=.39+.41*np.exp(-np.maximum(env,0)*37)
mix=score*duck[:,None]+voice[:,None]
mix*=np.clip((84-np.arange(N)/F)/1.12,0,1)[:,None]
sf.write('master.wav',.97*np.tanh(mix),F,subtype='PCM_24')
