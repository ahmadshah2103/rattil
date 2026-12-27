import sys; S='/work/'; sys.path.insert(0,S+'dec'); sys.argv,N=[sys.argv[0]],sys.argv[1:]
from judge import *; import onnxruntime as ort
so=ort.SessionOptions(); so.intra_op_num_threads=1
for f in N:
    s=ort.InferenceSession(S+f'trial/{f}.onnx',so); res=[]; import time; t0=time.time(); k=0
    for j in JOB: x,g=np.rint(j[5][0]*32).clip(-127,127).astype(np.int8),j[5][1].astype(np.float32); w=s.run(None,{'x':x,'g':g})[0]; k+=len(x); q=np.array(j[4]); r=np.arange(len(q)); z=w.copy(); own=z[r,q].copy(); no=z[:,NONE].copy(); z[r,q]=-99; z[:,NONE]=-99; res.append((j,z.max(1)-own,no-own))
    print(f,'ms for each sound',round(1000*(time.time()-t0)/k,3)); table('  ',*lists(res))
