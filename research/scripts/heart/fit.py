import json,glob,numpy as np
R=[json.loads(l) for f in glob.glob('feat-*.jsonl') for l in open(f) if l.strip()]
S={'reta':[r for f in glob.glob('feat-reta-*.jsonl') for r in map(json.loads,open(f))],'pro':[r for f in glob.glob('feat-pro-*.jsonl') for r in map(json.loads,open(f))]}
for s,rows in S.items():
    print(s,{k:sum(r['kind']==k for r in rows) for k in ('right','other','letter')},'gone',{k:sum(r['kind']==k and bool(r.get('gone')) for r in rows) for k in ('right','other','letter')})
def table(name,f,grid):
    print('==',name)
    for th in grid:
        o=[]
        for s,rows in S.items():
            for k in ('right','other','letter'):
                q=[r for r in rows if r['kind']==k and not r.get('gone')]
                if not q: continue
                c=sum(f(r)>th for r in q); o.append(f"{s} {k} {c}/{len(q)} {100*c/len(q):.2f}%")
        print(f'  >{th}:',' | '.join(o))
share=lambda r:r['bad']/max(1,r['bad']+r['ok'])
table('mean',lambda r:r['mean'],[2,3,3.5,4,4.5,5,5.5,6])
table('bad share (bad>=2)',lambda r:share(r) if r['bad']>=2 else 0,[.2,.3,.4,.5,.6])
table('sum of doubts',lambda r:r['mean']*r['n'],[10,15,20,25,30,35])
table('mean + 6*share',lambda r:r['mean']+6*share(r),[3,4,5,6,7,8])
table('big>=',lambda r:r['big'],[0,1,2,3])
W=lambda r:99 if r['worst'] is None else r['worst']
table('worst',W,[10,12,15,18,20,25,30])
table('l4',lambda r:r['l4'],[5,8,10,12,15,18,20,25])
table('l8',lambda r:r['l8'],[8,10,12,15,20,25,30,40])
table('l4 per sound',lambda r:r['l4']/max(1,r['of']),[.8,1,1.5,2,2.5,3,3.5,4])
table('l4 per sound + mean/3',lambda r:r['l4']/max(1,r['of'])+r['mean']/3,[1,1.5,2,2.5,3,3.5,4])
# a straight line through all of them
def X(r): 
    n=max(1,r['of']); return [1,r['mean'],share(r),r['bad'],r['ok']/n,r['l4']/n,r['l8']/n,min(30,W(r))/10,r['n']/10,r['big']/n,r['got']/n]
P=[r for r in R if r['kind'] in('right','other') and not r.get('gone')]; A=np.array([X(r) for r in P],float); y=np.array([r['kind']=='other' for r in P],float)
mu,sd=A.mean(0),A.std(0)+1e-9; mu[0]=0; sd[0]=1; Z=(A-mu)/sd; w=np.zeros(Z.shape[1]); wt=np.where(y==1,1,4)
for _ in range(60):
    p=1/(1+np.exp(-np.clip(Z@w,-30,30))); g=Z.T@((p-y)*wt)+.5*w; H=(Z*(p*(1-p)*wt)[:,None]).T@Z+.5*np.eye(len(w)); w-=np.linalg.solve(H,g)
print('weights',[f'{n}:{a:.2f}' for n,a in zip(['1','mean','share','bad','ok/n','l4/n','l8/n','worst','n','big/n','got/n'],w)])
table('all together',lambda r:float((np.array(X(r))-mu)/sd@w),[-3,-2,-1,0,1,2,3])
bad=[r for r in R if r['kind']=='right' and not r.get('gone') and float((np.array(X(r))-mu)/sd@w)>0]
for r in bad[:25]: print(r['id'],r['w'],r['word'],{k:r[k] for k in('mean','worst','ok','bad','l4','of','got')})
