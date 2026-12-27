# posteriors of every cached recording with another model: cache.py <model.onnx> <outdir> [heads.npz dir]
import sys,os,json,numpy as np,concurrent.futures as cf
S='/work/'; sys.path.insert(0,S)
from eng import logmel
import onnxruntime as ort
_s={}
def sess(p):
    if p not in _s:
        o=ort.SessionOptions(); o.intra_op_num_threads=1; o.log_severity_level=3; _s[p]=ort.InferenceSession(p,o,providers=['CPUExecutionProvider'])
    return _s[p]
def mel(x):
    a=np.concatenate([np.zeros(6400,np.float32),x,np.zeros(6400,np.float32)]); m=logmel(a); return m[:,:m.shape[1]//2*2].astype(np.float32)
def one(a):
    k,model,out,hid=a; f=f'{S}ml/{out}/{k}.lp'
    if os.path.exists(f): return 0
    x=np.fromfile(f'{S}bin/{k}.pcm',np.int16).astype(np.float32)/32767
    x=np.concatenate([np.zeros(int(os.environ.get('SHIFT','0')),np.float32),x])
    r=sess(model).run(None,{'mel':mel(x)[None],'riwaya':np.zeros(1,np.int64)})
    os.makedirs(os.path.dirname(f),exist_ok=True); r[0][0].astype(np.float32).tofile(f)
    if hid: r[1][0].astype(np.float16).tofile(f[:-3]+'.h')
    return 1
if __name__=='__main__':
    model,out=sys.argv[1:3]; hid=len(sys.argv)>3; os.makedirs(S+'ml/'+out,exist_ok=True); ks=[k for k,_,_ in json.load(open(S+'bin/index.json'))]
    with cf.ProcessPoolExecutor(4) as ex: print(sum(ex.map(one,[(k,model,out,hid) for k in ks],chunksize=4)),'of',len(ks))
