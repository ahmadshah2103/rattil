# Prototype listening engine helpers: Whisper log-mel + ONNX CTC posteriors.
import numpy as np, onnxruntime as ort, json, subprocess, os
B="/work/"
CFG=json.load(open(B+"models/hisn/config.json")); SYM=["_"]+CFG["phonemes"]; ID={s:i for i,s in enumerate(SYM)}
def mel_filters(sr=16000,n_fft=400,n_mels=80):
    f_min,f_sp=0.0,200/3; mlog,minlog,step=1000.0,1000/f_sp,np.log(6.4)/27
    h2m=lambda f: np.where(f>=mlog,minlog+np.log(np.maximum(f,1e-9)/mlog)/step,f/f_sp)
    m2h=lambda m: np.where(m>=minlog,mlog*np.exp(step*(m-minlog)),m*f_sp)
    fft=np.linspace(0,sr/2,n_fft//2+1); mels=m2h(np.linspace(h2m(np.array(0.)),h2m(np.array(sr/2)),n_mels+2))
    d=np.diff(mels); r=mels[:,None]-fft[None]
    w=np.maximum(0,np.minimum(-r[:-2]/d[:-1,None],r[2:]/d[1:,None])); return (w*(2/(mels[2:]-mels[:-2]))[:,None]).astype(np.float32)
MF=mel_filters(); WIN=(0.5-0.5*np.cos(2*np.pi*np.arange(400)/400)).astype(np.float32)
def logmel(x):
    x=np.pad(x,(200,200),mode="reflect"); n=1+(len(x)-400)//160
    fr=np.lib.stride_tricks.sliding_window_view(x,400)[::160][:n]*WIN
    p=np.abs(np.fft.rfft(fr,axis=1))**2; p=p[:-1]
    m=np.log10(np.maximum(p@MF.T,1e-10)); m=np.maximum(m,m.max()-8); return ((m+4)/4).T.astype(np.float32)
_s={}
def sess(name="hisn/model-int8.onnx",th=1):
    if name not in _s:
        o=ort.SessionOptions(); o.intra_op_num_threads=th; o.inter_op_num_threads=1
        _s[name]=ort.InferenceSession(B+"models/"+name,o,providers=["CPUExecutionProvider"])
    return _s[name]
LEAD=6400
def post(x,name="hisn/model-int8.onnx",riwaya=0):
    a=np.concatenate([np.zeros(LEAD,np.float32),x.astype(np.float32),np.zeros(LEAD,np.float32)])
    m=logmel(a); m=m[:,:min(3000,m.shape[1]//2*2)]
    return sess(name).run(None,{"mel":m[None],"riwaya":np.array([riwaya],np.int64)})[0][0]  # T x 43, frame t centred at (t+.5)*.02-0.4 s
def load(p):
    if p.endswith(".wav"):
        import soundfile as sf; x,sr=sf.read(p,dtype="float32"); assert sr==16000; return x
    r=subprocess.run(["ffmpeg","-loglevel","error","-i",p,"-ar","16000","-ac","1","-f","f32le","pipe:1"],capture_output=True); return np.frombuffer(r.stdout,np.float32)
def greedy(lp):
    out=[];prev=0
    for t,i in enumerate(lp.argmax(-1)):
        if i!=prev and i: out.append((SYM[i],t,float(np.exp(lp[t,i]))))
        prev=i
    return out
