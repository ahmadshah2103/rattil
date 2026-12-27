# Ours alone against both ears, by heart, live. Every limit is set on half of the people and used on the other half; repeated for several splits.
import json,glob,numpy as np,collections
S='/work/'; R=[json.loads(l) for f in sorted(glob.glob(S+'pipe/l2-reta-?.jsonl')) for l in open(f) if l.strip()]
who={c[0]:c[6] for c in json.load(open(S+'ml/reta/index.json'))}; per=[who[int(r['id'].split()[1])] for r in R]; people=sorted(set(per))
K=['skipped','other','added','letter','vowel']
def snd(p):
    best={'o':-120,'t':-120,'s':-120}; x=[]
    for c,k,o,osub,ts,tv,td,s in p['e']:
        last=c==p['last'] and k=='v'
        x.append((o if not(last and osub=='') else -60, max(ts,-60 if last else td)))
    for i,(o,t) in enumerate(x):
        T=max(y[1] for y in x[max(0,i-1):i+2]); best['o']=max(best['o'],o); best['t']=max(best['t'],t)
        if min(o,T)>0: best['s']=max(best['s'],o+T)
    return best
for r in R:
    for p in r['pairs']: p['b']=snd(p)
def okay(asked,G): # does the second ear agree with an alarm of ours, within half a second
    return any(len(a)<4 or a[3]>G for a in asked or [] if a[0]<=.5)
def run(r,veto,key,lim):
    al=[]
    if r['kind']=='right': al=[(s['w'],1) for s in r['slips'] if veto is None or okay(s['asked'],veto)]
    elif r['hit'] and (veto is None or okay(r['asked'],veto)): al=[(r['p'],1)]
    if key: al+=[(p['w'],0) for p in r['pairs'] if p['b'][key]>lim and not any(abs(w-p['w'])<=1 for w,_ in al)]
    return al
def table(rs,veto,key,lim):
    f=n=0;h=collections.Counter();t=collections.Counter()
    for r in rs:
        a=run(r,veto,key,lim)
        if r['kind']=='right': f+=len(a);n+=r['n']
        else: t[r['kind']]+=1; h[r['kind']]+=any(abs(w-r['p'])<=(1 if q or r['kind']=='added' else 0) for w,q in a)
    return f,n,h,t
def line(name,res):
    f=np.mean([sum(x[0] for x in s) for s in res]); n=sum(x[1] for x in res[0]); h={k:np.mean([sum(x[2][k] for x in s) for s in res]) for k in K}; t={k:sum(x[3][k] for x in res[0]) for k in K}
    print(f"{name:44s} false {f:5.1f}/{n} | "+' | '.join(f"{k} {h[k]:.0f}/{t[k]} {100*h[k]/t[k]:.0f}%" for k in K))
line('ours alone, as in the app',[[table(R,None,None,0)]])
for G in(8,12,15): line(f'ours, second ear must agree ({G})',[[table(R,G,None,0)]])
splits=[]
for seed in range(6):
    z=dict(zip(np.random.default_rng(seed).permutation(people),[i%2 for i in range(len(people))])); splits.append([[r for r,p in zip(R,per) if z[p]==i] for i in(0,1)])
grid=np.arange(2,50,1.)
def cv(name,veto,key,rate):
    res=[];lims=[]
    for F in splits:
        s=[]
        for i in(0,1):
            tr=F[1-i]; base=[(l,table(tr,veto,key,l)[0]) for l in grid]; n=table(tr,veto,None,0)[1]; ok=[l for l,f in base if f<=rate*n/1000] or [99]
            lims.append(min(ok)); s.append(table(F[i],veto,key,min(ok)))
        res.append(s)
    line(name,res); print('        limits',sorted(lims))
for rate in(10,15,20):
    print(f'\nletters watched too, limits set for at most {rate} false in 1000 words')
    cv('ours alone',None,'o',rate); cv('Tilawa for the letters',12,'t',rate); cv('both',12,'s',rate)
