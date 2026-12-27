# posteriors for the learner clips: cache2.py <model> <outdir> [all|labelled] [hid]
import sys,os,json,numpy as np,concurrent.futures as cf
S='/work/'; sys.path.insert(0,S); sys.path.insert(0,S+'ml')
from cache import sess,mel
def one(a):
    k,model,out,hid=a; f=f'{S}ml/{out}/{k:04d}.lp'
    if os.path.exists(f): return 0
    x=np.fromfile(f'{S}ml/reta/pcm/{k:04d}.pcm',np.int16).astype(np.float32)/32767
    x=np.concatenate([np.zeros(int(os.environ.get('SHIFT','0')),np.float32),x])
    r=sess(model).run(None,{'mel':mel(x)[None],'riwaya':np.zeros(1,np.int64)}); r[0][0].astype(np.float32).tofile(f)
    if hid: r[1][0].astype(np.float16).tofile(f[:-3]+'.h')
    return 1
if __name__=='__main__':
    model,out,which=sys.argv[1:4]; hid=len(sys.argv)>4; os.makedirs(S+'ml/'+out,exist_ok=True); ks=[o[0] for o in json.load(open(S+'ml/reta/index.json')) if which=='all' or o[5]]
    with cf.ProcessPoolExecutor(4) as ex: print(sum(ex.map(one,[(k,model,out,hid) for k in ks],chunksize=4)),'of',len(ks))
