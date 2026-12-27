# Cuts single words out of the recordings: cut.py <regex of words> <out folder> <list…>. Where a word is comes from the best path of the true text.
import sys,json,re,os,wave; sys.argv=[sys.argv[0]]+sys.argv[1:]; A=sys.argv[1:]
src=open('/work/allah/teach.py').read().split("def loss(")[0].replace("fold,folds,epochs,stay,what=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]),sys.argv[5]","").replace("4 if len(sys.argv)<7 else int(sys.argv[6])","1"); exec(src)
rx=re.compile('^('+A[0]+')$'); out=S+A[1]; os.makedirs(out,exist_ok=True); L=[]
for d in A[2:]:
    for l in map(json.loads,open(S+d+'/list.jsonl')):
        f=S+f"enc/{l['id']}.f32"
        if not os.path.exists(f): continue
        ws=re.sub(r"[^a-z' ]",' ',l['text'].lower().replace('-',' ')).split()
        if not any(rx.match(w) for w in ws): continue
        h=torch.tensor(np.fromfile(f,'<f4').reshape(-1,320)); y=[];of=[]
        for i,w in enumerate(ws):
            u=units(w)
            if u: y+=u; of+=[i]*len(u)
        T=len(h);U=len(y)
        if T>800 or U>=T or len(L)>=int(os.environ.get("MOST","999")): continue
        with torch.no_grad():
            z=torch.tensor([0,0]+y); dd=after(z[:-1],z[1:]); lp=torch.cat([F.log_softmax(torch.tanh(h[t:t+64,None]+dd[None])@W['units'].T+W['unitsBy'],-1)[:,torch.arange(U+1)][:,:,[0]] if 0 else torch.stack([(q:=F.log_softmax(torch.tanh(h[t:t+64,None]+dd[None])@W['units'].T+W['unitsBy'],-1))[...,0],q.gather(-1,torch.tensor(y+[0])[None,:,None].expand(q.shape[0],-1,1))[...,0]],-1) for t in range(0,T,64)]).numpy()
        a=np.full(U+1,-1e9);a[0]=0;bk=np.zeros((T,U+1),bool)
        for t in range(T):
            up=np.r_[-1e9,(a+lp[t,:,1])[:-1]]; st=a+lp[t,:,0]; bk[t]=up>st; a=np.maximum(up,st)
        em=[0]*U;u=U
        for t in range(T-1,-1,-1):
            if bk[t,u]: u-=1; em[u]=t
        w=wave.open(S+d+f"/a/{l['id']}.wav"); x=np.frombuffer(w.readframes(1<<30),'<i2')
        for i,wd in enumerate(ws):
            if not rx.match(wd): continue
            k=[j for j,o in enumerate(of) if o==i]
            if not k: continue
            s0=em[k[0]]*.04-.3-.42; s1=em[k[-1]]*.04-.3+.12
            if k[0]>0: s0=max(s0,em[k[0]-1]*.04-.3-.02)
            p=x[max(0,int(s0*16000)):int(s1*16000)].astype(float)
            if len(p)<3200: continue
            m=min(480,len(p)//4); p[:m]*=np.linspace(0,1,m); p[-m:]*=np.linspace(1,0,m)
            n=f"{l['id']}-{i}"; o=wave.open(f"{out}/{n}.wav",'wb'); o.setnchannels(1);o.setsampwidth(2);o.setframerate(16000);o.writeframes(p.astype('<i2').tobytes());o.close(); L.append({'id':n,'who':l['who'],'word':wd,'secs':round(len(p)/16000,2)})
json.dump(L,open(out+'.json','w')); import collections; print(len(L),collections.Counter(l['word'] for l in L).most_common(12),'median length',sorted(l['secs'] for l in L)[len(L)//2])
