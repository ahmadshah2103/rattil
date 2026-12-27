# Sound to what our model hears inside: mel as in the app, last inner layer (512 numbers every 20 ms) and the sounds' scores.
import numpy as np, onnxruntime as ort, io, soundfile as sf
from math import gcd
from scipy.signal import resample_poly
S='/work/'; HID='/layer_norm/LayerNormalization_output_0'
def filt():
    fsp=200/3; mlog=1000/fsp; st=np.log(6.4)/27; mel=lambda f: mlog+np.log(f/1000)/st if f>=1000 else f/fsp; hz=lambda m: 1000*np.exp(st*(m-mlog)) if m>=mlog else m*fsp
    top=mel(8000); pt=[hz(top*i/81) for i in range(82)]; f=np.arange(201)*40.0; F=np.zeros((80,201))
    for m in range(80): F[m]=np.maximum(0,np.minimum((f-pt[m])/(pt[m+1]-pt[m]),(pt[m+2]-f)/(pt[m+2]-pt[m+1])))*2/(pt[m+2]-pt[m])
    return F.astype(np.float32)
F=filt(); W=(0.5-0.5*np.cos(2*np.pi*np.arange(400)/400)).astype(np.float32); PAD=40
def mel(x):
    x=np.concatenate([np.zeros(200,np.float32),x]); n=(len(x)-400)//160+1
    fr=np.lib.stride_tricks.sliding_window_view(x,400)[::160][:n]*W; P=np.abs(np.fft.rfft(fr,axis=1)).astype(np.float32)**2; return np.log10(np.maximum(P@F.T,1e-10))
def inp(x):
    m=mel(x); top=max(-10,m.max()); fl=max(-10,top-8); m=(np.maximum(m,fl)+4)/4; n=PAD*2+len(m); n-=n%2; o=np.full((80,n),(fl+4)/4,np.float32); k=min(len(m),n-PAD); o[:,PAD:PAD+k]=m[:k].T; return o[None]
def session(path=S+'dec/int7-h.onnx',threads=1):
    o=ort.SessionOptions(); o.intra_op_num_threads=threads; o.inter_op_num_threads=1; return ort.InferenceSession(path,o,providers=['CPUExecutionProvider'])
def hear(s,x):
    lp,h=s.run(['logprobs',HID],{'mel':inp(x),'riwaya':np.zeros(1,np.int64)}); return lp[0],h[0]
def decode(b):
    x,r=sf.read(io.BytesIO(b),dtype='float32',always_2d=True); x=x.mean(1)
    if r!=16000: g=gcd(r,16000); x=resample_poly(x,16000//g,r//g).astype(np.float32)
    return x
