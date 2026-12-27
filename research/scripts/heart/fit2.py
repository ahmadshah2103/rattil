import json,glob,numpy as np,collections
S={'reta':[r for f in glob.glob('feat-reta-*.jsonl') for r in map(json.loads,open(f))],'pro':[r for f in glob.glob('feat-pro-*.jsonl') for r in map(json.loads,open(f))]}
allr=[r for v in S.values() for r in v if not r.get('gone')]
def fit(names,F):
    P=[r for r in allr if r['kind'] in('right','other')]; A=np.array([[1]+[f(r) for f in F] for r in P],float); y=np.array([r['kind']=='other' for r in P],float); mu=A.mean(0);sd=A.std(0)+1e-9;mu[0]=0;sd[0]=1;Z=(A-mu)/sd;w=np.zeros(Z.shape[1]);wt=np.where(y==1,1,4)*np.array([3 if r in () else 1 for r in P])
    for _ in range(80):
        p=1/(1+np.exp(-np.clip(Z@w,-30,30))); w-=np.linalg.solve((Z*(p*(1-p)*wt)[:,None]).T@Z+.3*np.eye(len(w)),Z.T@((p-y)*wt)+.3*w)
    raw=w/sd; raw[0]-=(w[1:]*mu[1:]/sd[1:]).sum(); print(names,[round(float(x),3) for x in raw]); return raw
def report(name,score,adapt=0):
    med={}
    for s,rows in S.items():
        by=collections.defaultdict(list)
        for r in rows:
            if r['kind']=='right' and not r.get('gone'): by[r['id']].append((r['w'],score(r)))
        med[s]=by
    def val(s,r):
        o=[x for w,x in med[s][r['id']] if w!=r['w']] if adapt else []
        return score(r)-(adapt*max(0,np.median(o)-adapt0) if len(o)>=2 else 0)
    adapt0=np.median([score(r) for r in S['pro'] if r['kind']=='right' and not r.get('gone')])
    v={(s,k):np.array([val(s,r) for r in rows if r['kind']==k and not r.get('gone')]) for s,rows in S.items() for k in('right','other','letter')}
    out=[]
    for fa in (.02,.015,.01,.005):
        th=np.quantile(v['reta','right'],1-fa); out.append(f"{fa*100:.1f}%→ {100*(v['reta','other']>th).mean():.1f}/{100*(v['pro','other']>th).mean():.1f} letter {100*(v['reta','letter']>th).mean():.0f}/{100*(v['pro','letter']>th).mean():.0f} pro-fa {100*(v['pro','right']>th).mean():.2f} (th {th:.2f})")
    print(f'{name:34s}',' | '.join(out))
n=lambda r:max(1,r['of'])
f_mean=lambda r:r['mean']; f_l8=lambda r:r['l8']/n(r); f_l4=lambda r:r['l4']/n(r); f_got=lambda r:min(1,r['got']/n(r)); f_share=lambda r:r['bad']/max(1,r['bad']+r['ok']); f_w=lambda r:min(30,99 if r['worst'] is None else r['worst'])
w2=fit(['mean','l8/n'],[f_mean,f_l8]); s2=lambda r:w2[0]+w2[1]*f_mean(r)+w2[2]*f_l8(r)
w3=fit(['mean','l8/n','worst'],[f_mean,f_l8,f_w]); s3=lambda r:w3[0]+w3[1]*f_mean(r)+w3[2]*f_l8(r)+w3[3]*f_w(r)
w4=fit(['mean','l8/n','l4/n','worst','got'],[f_mean,f_l8,f_l4,f_w,f_got]); s4=lambda r:w4[0]+w4[1]*f_mean(r)+w4[2]*f_l8(r)+w4[3]*f_l4(r)+w4[4]*f_w(r)+w4[5]*f_got(r)
report('mean',f_mean);report('l8/n',f_l8);report('mean+l8/n',s2)
for c in (.5,1,1.5): report(f'mean+l8/n, own level {c}',s2,c)
report('+worst',s3)
for c in (.5,1): report(f'+worst, own level {c}',s3,c)
report('five',s4)
for c in (.5,1): report(f'five, own level {c}',s4,c)
