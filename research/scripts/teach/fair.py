# fair.py: the teacher's best chance on recordings judged by people: its maker's way of scoring, and limits for each sound, set on other people, for every model alike
import sys,os; S='/work/'; sys.path[:0]=[S+'teach/work',S+'dec']; os.environ.setdefault('TH','2'); sys.argv=sys.argv[:1]
import compare as T,judge as J; from model import *; import collections,pickle
E=T.allof('reta',{}); base={j[0]:(j[1],j[3],j[4]) for j in J.JOB if not j[2]}; who={('r'+str(r['id'])):r['who'] for r in json.load(open(S+'dec/pack.json')) if r['src']=='reta'}
c=torch.load(S+'dec/m/c-0-2-long.pt'); m=Decide(c['size']); m.load_state_dict(c['m']); DEC={j[0]:(a,b) for j,a,b in J.score(m) if not j[2]}
Z=T.bank('reta'); ids=[i for i in base if (i,'a') in E]
O=collections.defaultdict(dict); TI=collections.defaultdict(dict)
def per(id,k):
    # all places of a recording: the sound, its kind, how much better another one fits
    L,ref,s=base[id]
    if k=='d': a,b=DEC[id]; v=[max(a[i],b[i] if r['nk'] not in('','bounce','long') else -99) for i,r in enumerate(ref)]
    elif k in'ot': v=[(r['by'] if J.us(r) else -60) if k=='o' else max(r.get('ts',-99),r.get('td',-99) if r['nk'] not in('','bounce','long') else -60) for r in ref]
    else: v=[T.doubt(E[id,k][1][i],s[i]) for i in range(len(s))]
    return [(s[i],float(v[i])) for i,r in enumerate(ref) if r['kind'] in('cons','vowel')]
P={k:{i:per(i,k) for i in ids} for k in 'odabct'}
y=np.array([base[i][0]!='correct' for i in ids]); W=np.array([who[i] for i in ids]); G=[np.flatnonzero(W==w) for w in sorted(set(W))]; rng=np.random.default_rng(1)
def auc(s,y): b=np.sort(s[~y]); a=s[y]; return ((np.searchsorted(b,a,'left')+np.searchsorted(b,a,'right'))/2).mean()/len(b)
at=lambda s,q:(lambda t:100*np.mean(s[y]>t[int(q*len(t))]))(np.sort(s[~y])[::-1])
def limits(k):
    # the doubt that right ones of this sound rarely reach, from the other half of the people; five ways to halve them
    out=np.zeros(len(ids))
    for seed in range(5):
        h=dict(zip(sorted(set(W)),np.random.default_rng(seed).permutation(len(set(W)))%2))
        for side in(0,1):
            D=collections.defaultdict(list)
            for i,w,bad in zip(ids,W,y):
                if h[w]!=side and not bad:
                    for s,v in P[k][i]: D[s].append(v)
            A=np.concatenate([np.array(v) for v in D.values()]); M={s:(np.median(v+[np.median(A)]*5),np.quantile(np.array(v+list(np.quantile(A,np.linspace(0,1,21)))),.95)) for s,v in D.items()}; g=(np.median(A),np.quantile(A,.95))
            for n,i in enumerate(ids):
                if h[W[n]]==side: out[n]+=max((v-M.get(s,g)[0])/max(1e-3,M.get(s,g)[1]-M.get(s,g)[0]) for s,v in P[k][i])/5
    return out
def makers(id):
    # its maker's way: what it writes by itself against the text, for each stretch, per frame
    lp=Z[id+'/a'].astype(np.float64); return -E[id,'a'][0]/len(lp)-(-lp.max(1).sum()/len(lp))
V={}
for k,n in zip('odabct',('ours','decision 2.6 MB','teacher','its vowel head','its mistake head','Tilawa')):
    V[n]=np.array([max(v for _,v in P[k][i]) for i in ids]); V[n+', limits per sound']=limits(k)
V['teacher, whole verse per frame']=np.array([makers(i) for i in ids])
rk=lambda a:np.argsort(np.argsort(a)).astype(float); q=', limits per sound'; V['decision + teacher'+q]=rk(V['decision 2.6 MB'+q])+rk(V['teacher'+q]); V['ours + decision'+q]=rk(V['decision 2.6 MB'+q])+rk(V['ours'+q])
D=[np.concatenate([G[j] for j in rng.integers(0,len(G),len(G))]) for _ in range(1000)]
for n,s in V.items():
    b='decision 2.6 MB'+(q if q in n else ''); d=np.array([auc(s[z],y[z])-auc(V[b][z],y[z]) for z in D]); print(f"{n:40s} {auc(s,y):.3f} ({np.quantile(d,.025):+.3f} to {np.quantile(d,.975):+.3f}) | at 5/10/20 %: {at(s,.05):.0f} {at(s,.1):.0f} {at(s,.2):.0f}",flush=True)
