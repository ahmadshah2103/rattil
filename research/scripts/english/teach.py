# The head of the English listener, taught again with what the large part heard: teach.py <fold> <folds> <epochs> <weight of staying> <parts: units|all>
import sys,json,struct,re,glob,time; sys.path.insert(0,'/work/dec/pk')
import numpy as np,torch,torch.nn.functional as F,zlib
torch.set_num_threads(4 if len(sys.argv)<7 else int(sys.argv[6])); S='/work/allah/'; fold,folds,epochs,stay,what=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]),sys.argv[5]
b=open('/rattil/public/model/english.bin','rb').read(); n=struct.unpack('<I',b[:4])[0]; H=json.loads(b[4:4+n]); o=4+n; sc={}
for t in H['tables']: sc[t['name']]=np.frombuffer(b,'<f4',t['rows'],o); o+=t['rows']*4
W={}
for t in H['tables']: k=t['rows']*t['cols']; W[t['name']]=torch.tensor(np.frombuffer(b,'i1',k,o).reshape(t['rows'],t['cols'])*sc[t['name']][:,None],dtype=torch.float32); o+=k
W['turnBy']=torch.tensor(H['turnBy']); W['unitsBy']=torch.tensor(H['unitsBy']); W0={k:v.clone() for k,v in W.items()}
P=H['pieces']; at={p:i for i,p in enumerate(P) if p}; long=max(map(len,P))
def units(t):
    x='▁'+re.sub(r'\s+','▁',t.upper().strip()); B=[0]+[-1e9]*len(x); fr=[0]*(len(x)+1); by=[0]*(len(x)+1)
    for i in range(len(x)):
        for j in range(i+1,min(len(x),i+long)+1):
            u=at.get(x[i:j])
            if u is not None and B[i]+H['scores'][u]>B[j]: B[j]=B[i]+H['scores'][u]; fr[j]=i; by[j]=u
    if B[-1]<-1e8: return None
    out=[]; j=len(x)
    while j: out.insert(0,by[j]); j=fr[j]
    return out
def after(a,b):
    e1,e2=W['words'][a],W['words'][b]; x=torch.einsum('gcj,...gj->...gc',W['pair'].view(80,4,8)[:,:,0::2],e1.view(*e1.shape[:-1],80,4))+torch.einsum('gcj,...gj->...gc',W['pair'].view(80,4,8)[:,:,1::2],e2.view(*e2.shape[:-1],80,4))
    return F.relu(x.reshape(*x.shape[:-2],320))@W['turn'].T+W['turnBy']
def loss(h,T,y,U):
    # h: B×T×320, y: B×U; at most one unit in a frame, as the app reads
    B=h.shape[0]; pad=torch.zeros(B,2,dtype=torch.long); z=torch.cat([pad,y],1); d=after(z[:,:-1],z[:,1:]) # B×(U+1)×320
    a=torch.full((B,y.shape[1]+1),-1e9); a[:,0]=0; out=torch.zeros(B); nxt=torch.cat([y,torch.zeros(B,1,dtype=torch.long)],1)
    for t0 in range(0,h.shape[1],32):
        lp=F.log_softmax(torch.tanh(h[:,t0:t0+32,None]+d[:,None])@W['units'].T+W['unitsBy'],-1); bl=lp[...,0]; em=lp.gather(-1,nxt[:,None,:,None].expand(-1,lp.shape[1],-1,1))[...,0]
        for t in range(lp.shape[1]):
            up=torch.cat([torch.full((B,1),-1e9),(a+em[:,t])[:,:-1]],1); a2=torch.logaddexp(a+bl[:,t],up); on=(t0+t<T)[:,None]; a=torch.where(on,a2,a)
    return -a.gather(1,U[:,None])[:,0]
R=[]
for d in('','ctl/','more/'):
    for l in map(json.loads,open(S+d+'list.jsonl')):
        try: h=np.fromfile(S+f"enc/{l['id']}.f32",'<f4').reshape(-1,320)
        except FileNotFoundError: continue
        y=units(re.sub(r"[^a-z' ]",' ',l['text'].lower().replace('-',' ')))
        if y and len(h)<700 and len(y)<len(h)-2: R.append((l['id'],l['who'],d,torch.tensor(h),y,' allah' in ' '+l['text'].lower()))
seen=set(); R=[r for r in R if not(r[0] in seen or seen.add(r[0]))]
mine=lambda w: zlib.crc32(w.encode())%folds==fold
tr=[r for r in R if not mine(r[1])]; te=[r for r in R if mine(r[1])]; print(len(tr),'to learn from,',len(te),'to test; with Allah',sum(r[5] for r in tr),sum(r[5] for r in te),flush=True)
def batch(rs):
    T=torch.tensor([len(r[3]) for r in rs]); U=torch.tensor([len(r[4]) for r in rs]); h=torch.zeros(len(rs),int(T.max()),320); y=torch.zeros(len(rs),int(U.max()),dtype=torch.long)
    for i,r in enumerate(rs): h[i,:T[i]]=r[3]; y[i,:U[i]]=torch.tensor(r[4])
    return h,T,y,U
def test():
    with torch.no_grad(): 
        s=sorted(te,key=lambda r:len(r[3])); L=[(l.item(),len(r[4]),r[5]) for i in range(0,len(s),6) for l,r in zip(loss(*batch(s[i:i+6])),s[i:i+6])]
    return ' '.join(f"{n} {sum(l for l,_,_ in x)/max(1,sum(u for _,u,_ in x)):.3f}" for n,x in(('allah',[z for z in L if z[2]]),('others',[z for z in L if not z[2]])))
print('before',test(),flush=True); names=['units','unitsBy'] if what=='units' else list(W); par=[W[k].requires_grad_() for k in names]; opt=torch.optim.Adam(par,lr=3e-4)
rng=np.random.default_rng(0); many=[r for r in tr for _ in range(4 if r[5] else 1)]
for e in range(epochs):
    t=time.time(); s=sorted(many,key=lambda r:len(r[3])+rng.random()*40); bs=[s[i:i+6] for i in range(0,len(s),6)]; rng.shuffle(bs)
    for g in opt.param_groups: g['lr']=3e-4*(1-e/epochs)
    for x in bs:
        opt.zero_grad(); h,T,y,U=batch(x); l=(loss(h,T,y,U)/U).mean()+stay*sum(((W[k]-W0[k])**2).sum()/(W0[k]**2).sum() for k in names); l.backward(); torch.nn.utils.clip_grad_norm_(par,5); opt.step()
    print('epoch',e+1,f'{time.time()-t:.0f} s',test(),flush=True)
# written as the app reads it
q={k:v.detach().numpy() for k,v in W.items()}; H['turnBy']=[round(float(x),6) for x in q['turnBy']]; H['unitsBy']=[round(float(x),6) for x in q['unitsBy']]; t=json.dumps(H,separators=(',',':'),ensure_ascii=False).encode(); t+=b' '*(-len(t)%4)
with open(S+f'head-{what}-{stay:g}-{fold}of{folds}.bin','wb') as f:
    f.write(struct.pack('<I',len(t))+t); sc={x['name']:np.maximum(np.abs(q[x['name']]).max(1),1e-9)/127 for x in H['tables']}
    for x in H['tables']: f.write(sc[x['name']].astype('<f4').tobytes())
    for x in H['tables']: f.write(np.round(q[x['name']]/sc[x['name']][:,None]).astype(np.int8).tobytes())
