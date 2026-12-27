import sys,json,numpy as np,concurrent.futures as cf,os
S='/work/'; sys.path[:0]=[S,S+'ml']
def one(a):
    from cache import mel
    import onnxruntime as ort
    global _s
    try: _s
    except NameError:
        o=ort.SessionOptions(); o.intra_op_num_threads=1; o.inter_op_num_threads=1; _s=ort.InferenceSession(S+'ml/int8-h.onnx',o,providers=['CPUExecutionProvider'])
    f=S+'voice/hid/'+a['id']+'.npy'
    if os.path.exists(f): return 0
    x=np.fromfile(S+'ml/'+a['file'],np.int16).astype(np.float32)/32767
    r=_s.run(None,{'mel':mel(x)[None],'riwaya':np.zeros(1,np.int64)}); np.save(f,r[1][0].astype(np.float16)); return 1
if __name__=='__main__':
    os.makedirs(S+'voice/hid',exist_ok=True); L=[json.loads(l) for l in open(S+'voice/spots.jsonl')]
    with cf.ProcessPoolExecutor(4) as ex: print(sum(ex.map(one,L,chunksize=4)),'of',len(L))
