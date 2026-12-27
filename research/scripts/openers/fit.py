import json,glob,numpy as np,itertools,sys
SYM=['']+list('ءبتثجحخدذرزسشصضطظعغفقكلمنهويا')+['ۦ','ۥ','\u064E','\u064F','\u0650','\u06EA','ـ','ٲ','ڇ','ں','۾','ۜ','ؙ']
ID={s:i for i,s in enumerate(SYM)}
VW={'\u064E':2,'ا':2,'\u0650':3,'ۦ':3,'ي':3,'\u064F':4,'ۥ':4,'و':4}
OF={1:[ID[c] for c in 'منں۾'],2:[ID['\u064E'],ID['ا']],3:[ID['\u0650'],ID['ۦ'],ID['ي']],4:[ID['\u064F'],ID['ۥ'],ID['و']]}
def kind(k,s):
    if k=='nasal' or s in 'من': return 1
    if k=='cons': return 5
    if k in('vowel','long','lin'): return VW.get(s,-1)
    return -1
D=[x for f in sorted(glob.glob('/work/alm/bord-*.json')) for x in json.load(open(f))]
clean={(x['r'],x['v']):x['on'] for x in D if x['name']=='clean'}
row=lambda t:int(round((t+.4)/.02-.5)); tm=lambda r:(r+.5)*.02-.4
C=[]
for x in D:
    P=x['phones'];on=x['on'];K=[kind(*p) for p in P];i=0
    x['K']=np.array(x['kinds']);x['P']=np.exp(np.array(x['lp']))
    while i<len(P):
        if not 1<=K[i]<=4: i+=1; continue
        a=i;parts=[];hold=False
        while i<len(P) and 1<=K[i]<=4:
            hold|=P[i][0] in('nasal','long','lin')
            if not parts or parts[-1][0]!=K[i]: parts.append((K[i],i))
            i+=1
        if hold and len(parts)>1: C.append((x,parts,row(on[a]),row(on[i]) if i<len(P) else row(on[-1])+12,[row(clean[x['r'],x['v']][p]) for _,p in parts[1:]],[row(on[p]) for _,p in parts[1:]]))
print(len(D),'samples',len(C),'chains',sum(len(c[4]) for c in C),'borders')
def dp(E,least=3):
    m,T=E.shape;past=np.concatenate([np.zeros((m,1)),np.cumsum(E,1)],1);best=np.where(np.arange(T+1)>=least,past[0],-np.inf);via=[]
    for j in range(1,m):
        s=np.full(T+1,-np.inf);s[least:]=best[:T+1-least]-past[j][:T+1-least];ar=np.maximum.accumulate(s);idx=np.where(s==ar,np.arange(T+1),0);idx=np.maximum.accumulate(idx)-least
        best=np.where(np.isfinite(ar),ar+past[j],-np.inf);via.append(idx)
    t=T;cut=[]
    for j in range(m-1,0,-1): t=int(via[j-1][t]);cut.append(t)
    return best[T],cut[::-1],past
def run(temper,W,eps,better,least=3):
    res={}
    for x,parts,a,b,truth,given in C:
        b=min(b,len(x['K']));T=b-a
        if T<len(parts)*least: est=given
        else:
            KK=x['K'][a:b];PP=x['P'][a:b];E=np.stack([temper*KK[:,k]+W*np.log(eps+PP[:,0]+PP[:,OF[k]].sum(1)) for k,_ in parts])
            top,cut,past=dp(E,least);g=[0]+[min(T,max(0,q-a)) for q in given]+[T];cur=sum(past[j][g[j+1]]-past[j][g[j]] for j in range(len(parts)))
            est=[c+a for c in cut] if top-cur>better else given
        for e,t in zip(est,truth): res.setdefault(x['name'],[]).append(abs(e-t)*.02)
    return res
def show(nm,r): print(f'{nm:44s}',' '.join(f"{k} {100*np.mean(np.array(v)>.25):4.1f}%" for k,v in r.items()),f" all {100*np.mean(np.concatenate([np.array(v) for v in r.values()])>.25):.1f}%  >.12 {100*np.mean(np.concatenate([np.array(v) for v in r.values()])>.12):.1f}%")
if __name__=='__main__':
    show('as before',run(1,0,.02,1e9)); show('now',run(1,0,.02,8))
    out=[]
    for te,W,eps,be in itertools.product((0,.05,.1,.2,.4),(1,2),(.01,.1),(0,2,5,10,20)):
        r=run(te,W,eps,be);v=np.concatenate([np.array(z) for z in r.values()]);out.append((np.mean(v>.25)+.5*np.mean(v>.12)+2*np.mean(np.array(r['clean'])>.25),(te,W,eps,be),r))
    out.sort(key=lambda z:z[0])
    for s,p,r in out[:8]: show(str(p),r)
