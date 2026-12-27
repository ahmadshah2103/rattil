# What mrmuminov/quran-fastconformer-ctc-ar writes, greedily: fc.py <cut|whole|right|wrong> <limit>
import sys,json,time,numpy as np,onnxruntime as ort
S='/work/'; M=S+'more/fc/'; set_,lim=sys.argv[1],int(sys.argv[2])
o=ort.SessionOptions(); o.intra_op_num_threads=1; m=ort.InferenceSession(M+'model_int8.onnx',o,providers=['CPUExecutionProvider']); fb=np.fromfile(M+'fb.bin',np.float32).reshape(80,257)
v=json.load(open(M+'vocab.json')); v=v if isinstance(v,list) else v.get('chars') or v.get('vocab') or v; v=v if isinstance(v,list) else [k for k,_ in sorted(v.items(),key=lambda x:x[1])]
if set_=='info': print([(i.name,i.type,i.shape) for i in m.get_inputs()],[(i.name,i.shape) for i in m.get_outputs()],len(v)); sys.exit()
def mel(x):
    x=np.concatenate([x[:1],x[1:]-.97*x[:-1]]); w=np.zeros(512); w[56:456]=np.hanning(400); n=len(x)//160+1; p=np.pad(x,256); F=np.stack([p[i*160:i*160+512]*w for i in range(n)]); P=np.abs(np.fft.rfft(F))**2
    L=np.log(P@fb.T+2**-24).T; return ((L-L.mean(1,keepdims=True))/(L.std(1,ddof=1,keepdims=True)+1e-5)).astype(np.float32)
C=json.load(open(S+'pipe/cut/index.json')); T=json.load(open(S+'pipe/texts.json')); lab={str(c[0]).zfill(4):c[5] for c in json.load(open(S+'ml/reta/index.json'))}
if set_ in('cut','whole'): L=[(n,ws,w) for n,ws,w in C]
else: L=[(n,T[n],None) for n in sorted(T) if lab[n]==('correct' if set_=='right' else 'in_correct')]; L=[L[i] for i in np.random.default_rng(1).permutation(len(L))]

part,parts=int(sys.argv[3]),int(sys.argv[4])
for n,ws,w in L[part::parts]:
    x=np.fromfile(S+'ml/reta/pcm/'+n+'.pcm',dtype=np.int16).astype(np.float64)/32768; X=mel(x)[None]; r=m.run(None,{m.get_inputs()[0].name:X,m.get_inputs()[1].name:np.array([X.shape[2]],np.int64)})[0][0]
    np.concatenate([r[:,62:],r[:,:62]],1).astype(np.float32).tofile(S+f'pipe/fcpost/{n}.f32') # the empty sign first
