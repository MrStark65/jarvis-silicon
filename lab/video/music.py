"""Original 96 BPM stereo score. Run with .venv-mesh/bin/python."""
import sys,wave
import numpy as np
F=48000
beat=60/96
mix=np.zeros((30*F,2))
rng=np.random.default_rng(52)
def add(at,a,pan=0):
    start=round(at*F)
    n=min(len(a),len(mix)-start)
    if n>0:mix[start:start+n]+=a[:n,None]*np.sqrt([1-pan,1+pan])
def times(duration):
    return np.arange(round(duration*F))/F
def tone(at,n,d,gain,kind,pan=0):
    t=times(d)
    phase=2*np.pi*t*440*2**((n-69)/12)
    if kind=='pad':
        a=(np.sin(phase)+np.sin(phase*1.003)+.34*np.sin(phase*2.002))*.5
        a*=np.minimum(1,t/.45)*np.clip((d-t)/1,0,1)
    elif kind=='bass':
        a=(np.sin(phase)+.19*np.sin(phase*2)+.12*np.sin(phase*3))*np.exp(-t*1.5)*np.minimum(1,t*45)
    else:
        a=(np.sin(phase+1.1*np.exp(-12*t)*np.sin(phase*2))+.18*np.sin(phase*3.005))*np.exp(-4*t)*np.minimum(1,t*160)
        add(at+beat*.75,a*.22*gain,-pan)
        add(at+beat*1.5,a*.11*gain,pan)
    add(at,gain*a*np.minimum(1,(d-t)*30),pan)
chords=[(38,[57,60,64,65]),(34,[53,57,60,62]),(41,[57,60,64,67]),(36,[55,60,62,64]),(38,[57,60,64,65]),(34,[53,57,60,62]),(41,[57,60,64,67]),(36,[55,60,62,64]),(34,[53,57,60,62]),(36,[55,60,62,64]),(38,[57,60,64,65]),(41,[53,57,60,67])]
for bar,(root,notes) in enumerate(chords):
    at=bar*beat*4
    for i,n in enumerate(notes):tone(at,n,3.4,.046,'pad',-.65+.43*i)
    for j in ([0,1.5,3] if 1<bar<10 else [0,2]):
        tone(at+j*beat,root,1,.19,'bass')
    for j,k in enumerate([0,2,3,1,2,3,0,2]):
        if j in (1,4,7) and bar%2:continue
        if bar==11 and j>2:continue
        tone(at+j*beat/2,notes[k]+(12 if j in (2,6) else 0),1.1,.079,'pluck',(-1)**j*.48)
for j in range(46):
    start=beat*j
    t=times(.38)
    if j%2==0 or 16<=j<40:
        add(start,.28*np.sin(2*np.pi*(48*t+2.8*(1-np.exp(-t*46))))*np.exp(-12*t)*np.minimum(t*460,1))
    if j%2 and j>6:
        noise=rng.standard_normal(len(t))
        add(start,.043*(noise-np.roll(noise,4))*np.exp(-26*t))
    if j>5:
        noise=rng.standard_normal(len(t))
        add(start+.5*beat,.027*np.diff(noise,prepend=0)*np.exp(-45*t),.33*(-1)**j)
for start in range(5,30,5):
    t=times(.8)
    a=rng.standard_normal(len(t))
    add(start-.64,np.convolve(a,np.ones(12)/12,'same')*.14*np.sin(np.pi*t/.8)**3,-.15)
    tone(start,81 if start%10 else 76,1.7,.07,'pluck')
mix*=np.clip((30-np.arange(len(mix))/F)/1.9,0,1)[:,None]
mix=np.tanh(mix*1.6)
with wave.open(sys.argv[1],'wb') as stream:
    stream.setparams((2,2,F,0,'NONE','NONE'))
    stream.writeframes((mix*30000).astype('<i2').tobytes())
