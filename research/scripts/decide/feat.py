# feat.py <part> <parts>: hears all recordings of its share and stores them small: 192 numbers and 43 scores for every 20 ms, one byte each
import sys,time,json,os,numpy as np; S='/work/'; sys.path.insert(0,S+'dec')
import hear as H,net,pyarrow.parquet as pq
from scipy.signal import lfilter,butter
part,parts=int(sys.argv[1]),int(sys.argv[2]); D=S+'dec/f/'; P=np.load(S+'dec/pca.npz'); mu,v,sd=P['mu'],P['v'],P['sd']; s=H.session(); rng=np.random.default_rng(part)
def store(o,tag,meta,x):
    lp,h=H.hear(s,x); q=np.clip(np.rint((h-mu)@v/sd*32),-127,127).astype(np.int8); l=np.clip(np.rint(-lp*12),0,255).astype(np.uint8); o[0].write(q.tobytes()); o[1].write(l.tobytes()); o[2].write(json.dumps({'src':tag,'T':len(q),**meta},ensure_ascii=False)+'\n')
def phone(x):
    # what a phone and a room do to a studio recording
    if rng.random()<.6:
        n=int(16000*rng.uniform(.05,.3)); ir=rng.standard_normal(n).astype(np.float32)*np.exp(-np.arange(n)/n*rng.uniform(4,9)).astype(np.float32); ir/=np.sqrt((ir**2).sum()); y=np.fft.irfft(np.fft.rfft(x,len(x)+n)*np.fft.rfft(ir,len(x)+n))[:len(x)]; x=x+rng.uniform(.1,.6)*y.astype(np.float32)
    if rng.random()<.5: b,a=butter(2,[rng.uniform(80,300)/8000,rng.uniform(3300,7500)/8000],'band'); x=lfilter(b,a,x).astype(np.float32)
    w=rng.standard_normal(len(x)).astype(np.float32); w=w if rng.random()<.4 else lfilter([1],[1,-rng.uniform(.7,.97)],w).astype(np.float32); x=x+w*(np.sqrt((x**2).mean()/(w**2).mean())*10**(-rng.uniform(8,32)/20))
    if rng.random()<.2: m=np.abs(x).max()*rng.uniform(.3,.8); x=np.clip(x,-m,m)
    return x*(rng.uniform(.05,.9)/max(1e-6,np.abs(x).max()))
jobs=[('user',f'greentechapps/user_recited_verses_full/resolve/main/data/train-{i:05d}-of-00008.parquet',g) for i in range(8) for g in range(5)]
N={'0.0':7,'0.1':10,'0.2':12,'0.3':9,'1.0':7,'11.0':6,'12.0':8,'19.0':8,'2.0':12,'2.1':8,'22.0':7,'24.0':7,'25.0':5,'26.0':8,'26.1':8,'27.0':7,'28.0':8,'29.0':7,'3.0':6,'4.0':7,'5.0':7,'6.0':10,'7.0':7,'8.0':8}
jobs+=[('pro'+m,f'obadx/muaalem-annotated-v3/resolve/main/moshaf_{m}/train-{(k*5+j*3+1)%n:05d}-of-{n:05d}.parquet',2+j*3+g) for k,(m,n) in enumerate(N.items()) for j in range(2) for g in range(3)]
jobs+=[('hold'+m,f'obadx/muaalem-annotated-v3/resolve/main/moshaf_{m}/train-{n-2:05d}-of-{n:05d}.parquet',3) for m,n in(('9.0',7),('13.0',8),('30.0',7))]
jobs=jobs[::-1][part::parts]
o=[open(D+f'{part}.h','ab'),open(D+f'{part}.l','ab'),open(D+f'{part}.jsonl','a')]; t0=time.time(); sec=0
if os.environ.get('RETA'):
    for r in json.load(open(S+'ml/reta/index.json'))[part::parts]:
        x=np.fromfile(S+f'ml/reta/pcm/{r[0]:04d}.pcm',np.int16).astype(np.float32)/32768; store(o,'reta',{'id':r[0],'q':[r[1],r[2],r[3],r[4]],'L':r[5],'who':r[6]},x); sec+=len(x)/16000
    print(part,'reta',round(sec/3600,2),'h',round(time.time()-t0),'s',flush=True)
F={}
for n,(tag,u,g) in enumerate(jobs):
    if time.time()-t0>float(os.environ.get('MAX','1e9')): break
    try:
        if u not in F: F={u:pq.ParquetFile(net.R(u),pre_buffer=True)}
        f=F[u]
        if g>=f.num_row_groups: g=g%f.num_row_groups
        t=f.read_row_group(g); A=t['audio']
        for i in range(t.num_rows):
            if tag=='user':
                d=t['duration'][i].as_py(); q=[t['sura'][i].as_py(),t['ayah'][i].as_py(),0,-1]
                if d>24 or (t['completeness'][i].as_py() or 0)<.9: continue
            else:
                d=t['duration_seconds'][i].as_py(); a,b=t['start_span'][i].as_py(),t['end_span'][i].as_py()
                if d>24 or not t['has_quran'][i].as_py() or t['has_istiaatha'][i].as_py() or t['has_bismillah'][i].as_py() or t['has_sadaka'][i].as_py() or not a or not b or a['aya_idx']!=b['aya_idx']: continue
                q=[a['sura_idx'],a['aya_idx'],a['uthmani'],b['uthmani']]
            x=H.decode(A[i]['bytes'].as_py()); ph=0
            if tag.startswith('pro') and rng.random()<.6: x=phone(x); ph=1
            store(o,tag,{'q':q,'ph':ph},x); sec+=d
        for w in o: w.flush()
    except Exception as e: print(part,tag,g,'failed',repr(e)[:160],flush=True)
    print(part,tag,g,'so far',round(sec/3600,2),'h',round(time.time()-t0),'s',flush=True)
