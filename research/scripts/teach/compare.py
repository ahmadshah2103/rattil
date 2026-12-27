# compare.py: the teacher beside our listening model, our 2.6 MB decision model and Tilawa, at the same places
import sys,os,json,glob,re,collections,numpy as np; S='/work/'; sys.path[:0]=[S+'teach/work',S+'dec']; os.environ.setdefault('TH','2'); sys.argv=sys.argv[:1]
from concurrent.futures import ProcessPoolExecutor
import ctc,pickle; W=S+'teach/out/'
def bank(name):
    o={}
    for f in sorted(glob.glob(W+name+'-?.npz')):
        z=np.load(f); o.update({k:z[k] for k in z.files})
    return o
DROP=(38,35,41,36,42); MAP={40:24,37:1}
def one(a):
    # its heads know no signs for the bounce and the like: folded away as in its own code, those places stay empty
    key,lp,ids=a
    if key[1]=='a': return key,ctc.every(lp,ids)
    lp=lp.astype(np.float64).copy()
    for c in DROP: lp[:,0]=np.logaddexp(lp[:,0],lp[:,c]); lp[:,c]=-60
    for c,to in MAP.items(): lp[:,to]=np.logaddexp(lp[:,to],lp[:,c]); lp[:,c]=-60
    at=[i for i,c in enumerate(ids) if c not in DROP]; own,o=ctc.every(lp,[MAP.get(ids[i],ids[i]) for i in at]); full=np.full((len(ids),44),0.)
    for j,i in enumerate(at):
        full[i]=o[j]
        if ids[i] in MAP: full[i,ids[i]]=o[j][MAP[ids[i]]]
    return key,(own,full)
def allof(name,want):
    # want: id -> the sounds as written
    f=W+name+'-every.pkl'
    if os.path.exists(f) and os.path.getmtime(f)>max(map(os.path.getmtime,glob.glob(W+name+'-?.npz'))): return pickle.load(open(f,'rb'))
    Z=bank(name); T=[((id,k),Z[f'{id}/{k}'],ids) for id,ids in want.items() for k in 'abc' if f'{id}/{k}' in Z]
    with ProcessPoolExecutor(int(os.environ.get('P','4'))) as ex: o=dict(ex.map(one,T,chunksize=8))
    pickle.dump(o,open(f,'wb')); return o
CLASS={**{i:'v' for i in(32,33,34)},**{i:'l' for i in(29,30,31)}}
def doubt(row,s,same=False,none=True):
    r=row.copy(); own=r[s]; r[s]=-1e30; r[0]=-1e30
    if same: r[[i for i in range(1,43) if CLASS.get(i,'c')!=CLASS.get(s,'c')]]=-1e30
    if not none: r[43]=-1e30
    return float(np.clip(r.max()-own,-99,99))
if __name__=='__main__':
    import judge as J; from model import *
    base={}; alt=collections.defaultdict(list)
    for id,L,m,ref,s,_ in J.JOB:
        if not m: base[id]=(L,ref,s)
        else: alt[id].append(ref)
    want={id:s for id,(L,ref,s) in base.items()}; E=allof('reta',want); have={id for id in want if (id,'a') in E}; print(len(have),'of',len(want),'recordings')
    J.JOB[:]=[j for j in J.JOB if j[0] in have]
    us=J.us
    def lists(sc):
        neg=collections.defaultdict(list);pos=collections.defaultdict(list);rec={}
        for id in have:
            L,ref,s=base[id]; z=[]
            for i,r in enumerate(ref):
                if r['kind'] not in('cons','vowel'): continue
                v=sc(id,i,s[i]); z.append(v)
                if L=='correct': neg[r['kind']].append(v)
            rec[id]=(L,max(z))
            for k,r in alt[id]: pos[r['kind']].append(sc(id,k,J.SY[r['s']]))
        return neg,pos,rec
    res={}
    def add(n,x): res[n]=x; J.table(n,*x)
    for n,f in(('ours','o'),('Tilawa','t')): add(n,J.old(f))
    c=torch.load(S+'dec/m/c-0-2-long.pt'); m=Decide(c['size']); m.load_state_dict(c['m']); add('decision 2.6 MB',J.lists(J.score(m)))
    for k,n in zip('abc',('teacher','its vowel head','its mistake head')): add(n,lists(lambda id,i,s: doubt(E[id,k][1][i],s)))
    add('teacher, same kind',lists(lambda id,i,s: doubt(E[id,'a'][1][i],s,same=True)))
    add('teacher, no gaps',lists(lambda id,i,s: doubt(E[id,'a'][1][i],s,none=False)))
    add('teacher+mistake head',lists(lambda id,i,s: doubt(E[id,'a'][1][i],s)+doubt(E[id,'c'][1][i],s)))
    pickle.dump(res,open(W+'reta-res.pkl','wb'))
    # is it better on recordings judged by people? people drawn again and again
    who={('r'+str(r['id'])):r['who'] for r in json.load(open(S+'dec/pack.json')) if r['src']=='reta'}; ids=sorted(set.intersection(*[set(x[2]) for x in res.values()])); y=np.array([res['ours'][2][i][0]!='correct' for i in ids]); print(len(ids),'recordings in all,',int(y.sum()),'marked wrong')
    P=collections.defaultdict(list)
    for n,i in enumerate(ids): P[who[i]].append(n)
    P=[np.array(v) for v in P.values()]; rk=lambda a:np.argsort(np.argsort(a)).astype(float); V={n:np.array([x[2][i][1] for i in ids]) for n,x in res.items()}
    V['ours + decision']=rk(V['ours'])+rk(V['decision 2.6 MB']); V['decision + teacher']=rk(V['teacher'])+rk(V['decision 2.6 MB']); V['ours + teacher']=rk(V['ours'])+rk(V['teacher']); V['decision + Tilawa']=rk(V['Tilawa'])+rk(V['decision 2.6 MB'])
    def auc(s,y): r=np.empty(len(s)); o=np.argsort(s,kind='stable'); r[o]=np.arange(1,len(s)+1); u,inv=np.unique(s,return_inverse=True); r=(np.bincount(inv,r)/np.bincount(inv))[inv]; p=y.sum(); return (r[y].sum()-p*(p+1)/2)/(p*(len(y)-p))
    at=lambda s,q:(lambda t:100*np.mean(s[y]>t[int(q*len(t))]))(np.sort(s[~y])[::-1])
    rng=np.random.default_rng(1); D=[np.concatenate([P[j] for j in rng.integers(0,len(P),len(P))]) for _ in range(1000)]; B={n:np.array([auc(s[d],y[d]) for d in D]) for n,s in V.items()}
    for n,s in V.items(): d=B[n]-B['decision 2.6 MB']; print(f"{n:24s} by people {auc(s,y):.3f} (against the decision model {np.quantile(d,.025):+.3f} to {np.quantile(d,.975):+.3f}), found at 5/10/20 %: {at(s,.05):.0f} {at(s,.1):.0f} {at(s,.2):.0f}")
