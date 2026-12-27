# The listening model, Tilawa and the decision model: every combination on the same live recordings with the same planted mistakes.
# Every limit is set on half of the people and used on the other half (six splits). What Tilawa and the decision model said is joined line by line.
import json,glob,numpy as np,collections,sys
S='/work/'; rd=lambda p:[json.loads(l) for f in sorted(glob.glob(S+p)) for l in open(f) if l.strip()]
A=rd('pipe/l2-reta-?.jsonl'); B=rd(sys.argv[1] if len(sys.argv)>1 else 'trial/l1-reta-?.jsonl'); kb={(r['id'],r['kind']):r for r in B}; J=[(a,kb[(a['id'],a['kind'])]) for a in A if (a['id'],a['kind']) in kb]
print(len(A),len(B),'joined',len(J),'same place',sum(a.get('p')==b.get('p') and a.get('word')==b.get('word') for a,b in J),'same alarms',sum(len(a.get('slips',[]))==len(b.get('slips',[])) and a.get('hit')==b.get('hit') for a,b in J))
who={c[0]:c[6] for c in json.load(open(S+'ml/reta/index.json'))}; per=[who[int(a['id'].split()[1])] for a,_ in J]; people=sorted(set(per)); K=['skipped','other','added','letter','vowel']
def til(p): # Tilawa's doubt for each sound: (letter, doubt)
    out=[]
    for c,k,o,osub,ts,tv,td,s in p['e']:
        last=c==p['last'] and k=='v'; out.append((c,o if not(last and osub=='') else -60,max(ts,-60 if last else td)))
    return out
def agree(asked,G): return any(len(a)<4 or a[3]>G for a in asked or [] if a[0]<=.5)
W=[]
for a,b in J:
    T={}
    for p in a['pairs']: T.setdefault(p['w'],[]).append(til(p))
    w={}
    for w0,L in T.items():
        t=max((x[2] for l in L for x in l),default=-120); s=-120
        for l in L:
            for i,x in enumerate(l):
                m=max(y[2] for y in l[max(0,i-1):i+2])
                if min(x[1],m)>0: s=max(s,x[1]+m)
        w[w0]={'t':t,'s':s,'d':-120,'ds':-120}
    for p in b['pairs']:
        e=w.setdefault(p['w'],{'t':-120,'s':-120,'d':-120,'ds':-120}); by=p['by']-(0 if p['sure'] else 1); e['d']=max(e['d'],by)
        near=max((x[2] for l in T.get(p['w'],[]) for x in l if abs(x[0]-p['c'])<=1),default=-120)
        if by>0 and near>0: e['ds']=max(e['ds'],by+near)
    W.append(w)
def table(ix,veto,key,lim):
    f=n=0;h=collections.Counter();t=collections.Counter()
    for i in ix:
        a,b=J[i]
        if a['kind']=='right': al=[(s['w'],1) for s in a['slips'] if veto is None or agree(s['asked'],veto)]
        else: al=[(a['p'],1)] if a['hit'] and (veto is None or agree(a['asked'],veto)) else []
        if key: al+=[(w,0) for w,e in W[i].items() if e[key]>lim and not any(abs(v-w)<=1 for v,_ in al)]
        if a['kind']=='right': f+=len(al);n+=a['n']
        else: t[a['kind']]+=1; h[a['kind']]+=any(abs(w-a['p'])<=(1 if q or a['kind']=='added' else 0) for w,q in al)
    return f,n,h,t
allx=range(len(J)); grid=list(np.arange(1,60,1.))
def line(name,f,n,h,t): print(f"{name:52s} false {f:5.1f}/{n:.0f} | "+' | '.join(f"{k} {h[k]:.0f}/{t[k]:.0f}" for k in K)+f" | all {sum(h[k] for k in K):.0f}/{sum(t[k] for k in K):.0f}")
line('1 listening model alone (as in the app)',*table(allx,None,None,0)); line('  with Tilawa agreeing',*table(allx,12,None,0)); line('3 with decision model, at the limit in the app',*table(allx,None,'d',7))
sp=[]
for seed in range(6): z=dict(zip(np.random.default_rng(seed).permutation(people),[i%2 for i in range(len(people))])); sp.append([[i for i in allx if z[per[i]]==k] for k in(0,1)])
memo={}
def cv(name,veto,key,rate):
    F=N=0;H=collections.Counter();T=collections.Counter();li=[]
    for q,s in enumerate(sp):
        for k in(0,1):
            tr=s[1-k]; ok=99
            for l in grid:
                m=memo.setdefault((q,k,veto,key,l),None)
                if m is None: m=memo[(q,k,veto,key,l)]=table(tr,veto,key,l)[:2]
                if m[0]<=rate*m[1]/1000: ok=l;break
            li.append(float(ok)); f,n,h,t=table(s[k],veto,key,ok); F+=f/6;N+=n/6
            for c in K: H[c]+=h[c]/6;T[c]+=t[c]/6
    line(name,F,N,H,T); print('      limits',sorted(li)[0],sorted(li)[-1])
for rate in(10,12,15):
    print(f'\nLimits for at most {rate} false alarms in 1000 words'); cv('2 listening model + Tilawa',12,'s',rate); cv('  Tilawa alone judges the letters',12,'t',rate); cv('3 listening model + decision model',None,'d',rate); cv('4 all three: both must doubt the letter',12,'ds',rate); cv('  all three: Tilawa only checks the first alarms',12,'d',rate)
