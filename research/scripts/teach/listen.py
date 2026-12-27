# hear.py <set> <part> <parts>: what the teacher hears, kept in full: its own output (40 ms) and that of its two heads (20 ms)
import sys,os,json,time,re,io,csv,zipfile,numpy as np
S='/work/'; sys.path[:0]=[S+'teach/pk',S+'dec/pk',S+'dec']
import torch,torch.nn as nn; from safetensors.torch import load_file; from transformers import Wav2Vec2BertForCTC,Wav2Vec2BertConfig,SeamlessM4TFeatureExtractor
torch.set_num_threads(int(os.environ.get('TH','4'))); M=S+'teach/model/'; EX=SeamlessM4TFeatureExtractor(feature_size=80,num_mel_bins=80,stride=2)
def feats(x):
    f=EX._extract_fbank_features(x.astype(np.float32)); v=f.var(0,ddof=1,keepdims=True); v=np.maximum(v,np.sort(v.ravel())[(v.size-1)//2]) # torch's median is the lower one
    f=(f-f.mean(0,keepdims=True))/np.sqrt(v+1e-7); n=len(f); T=n+n%2; g=np.ones((T,80),np.float32); g[:n]=f; m=np.zeros(T,np.int64); m[:n]=1; return g.reshape(T//2,160),m[1::2]
class Head(nn.Module):
    def __init__(s,c):
        super().__init__(); s.layers=c['layers']; s.mix=nn.Parameter(torch.zeros(len(s.layers))); s.ln=nn.LayerNorm(c['d_model']); s.proj=nn.Linear(c['d_model'],c['hidden']); s.lstm=nn.LSTM(c['hidden'],c['hidden'],c['lstm_layers'],batch_first=True,bidirectional=True); s.out=nn.Linear(2*c['hidden'],c['n_out'])
    def forward(s,hs):
        w=torch.softmax(s.mix,0); x=sum(w[i]*s.ln(hs[k].float()) for i,k in enumerate(s.layers)); return s.out(s.lstm(nn.functional.gelu(s.proj(x)))[0])
def head(n): h=Head(json.load(open(M+n+'/config.json'))); h.load_state_dict(load_file(M+n+'/model.safetensors')); return h.eval()
def load():
    c=Wav2Vec2BertConfig.from_json_file(M+'config.json'); m=Wav2Vec2BertForCTC.from_pretrained(M,config=c,torch_dtype=torch.bfloat16).eval(); [z.float() for z in m.modules() if isinstance(z,(nn.LayerNorm,nn.GroupNorm,nn.BatchNorm1d))]; return m,head('mid_head'),head('rvc_head')
def hear(m,x):
    f,k=feats(x); n=int(k.sum())
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16): o=m[0](input_features=torch.from_numpy(f)[None],attention_mask=torch.from_numpy(k)[None],output_hidden_states=True)
    with torch.no_grad(): a=[torch.log_softmax(o.logits[0].float(),-1)[:max(1,-(-n//2))]]+[torch.log_softmax(h([z for z in o.hidden_states])[0],-1)[:n] for h in m[1:]]
    return [z.numpy().astype(np.float16) for z in a]
def jobs(name):
    if name=='reta':
        for r in json.load(open(S+'dec/pack.json')):
            if r['src']=='reta' and r['set']=='test': yield 'r'+str(r['id']),np.fromfile(S+f"ml/reta/pcm/{r['id']:04d}.pcm",np.int16).astype(np.float32)/32768
    if name=='ikh':
        import soundfile as sf; from scipy.signal import resample_poly; from math import gcd
        def dec(b):
            x,r=sf.read(io.BytesIO(b),dtype='float32',always_2d=True); x=x.mean(1)
            if r!=16000: g=gcd(r,16000); x=resample_poly(x,16000//g,r//g).astype(np.float32)
            return x
        z=zipfile.ZipFile(S+'more/ikhlas/z.zip'); names={n for n in z.namelist() if not n.startswith('__')}
        for r in list(csv.reader(io.StringIO(z.read('data/metadata.csv').decode('utf8'))))[1:]:
            g=re.search(r'ID(\d+)V(\d)(\w)',r[0])
            if g and 'data/'+r[0] in names: yield '-'.join(g.groups()),dec(z.read('data/'+r[0]))
if __name__=='__main__':
    name,part,parts=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); lim=int(os.environ.get('LIM','99999')); t0=time.time(); m=load(); print('loaded',round(time.time()-t0,1),'s',flush=True); out={}; sec=0; t0=time.time()
    for i,(id,x) in enumerate(jobs(name)):
        if i%parts!=part: continue
        if len(out)//3>=lim: break
        for k,a in zip('abc',hear(m,x)): out[id+'/'+k]=a
        sec+=len(x)/16000
        if len(out)//3%40==0: print(len(out)//3,round(sec),'s of sound in',round(time.time()-t0),'s',flush=True)
    np.savez(S+f'teach/out/{name}-{part}.npz',**out); print('done',len(out)//3,round(sec),'s of sound in',round(time.time()-t0),'s')
