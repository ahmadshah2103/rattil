# Ours alone against both ears, by heart, live. Every limit is set on half of the people and used on the other half; repeated for several splits.
import sys; W=sys.argv[1]
import json,glob,numpy as np,collections
S='/work/'; R=[json.loads(l) for f in sorted(glob.glob(S+'pipe/'+W)) for l in open(f) if l.strip()]
who={c[0]:c[6] for c in json.load(open(S+'ml/reta/index.json'))}; per=[]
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

print(len(R),collections.Counter(r['kind'] for r in R))
line('ours alone, as in the app',[[table(R,None,None,0)]]); line('second ear must agree (12)',[[table(R,12,None,0)]])
for o,b in((16,23),(16,19),(15,17)): line(f'ours alone + letters over {o}',[[table(R,None,'o',o)]]); line(f'both + letters over {b}',[[table(R,12,'s',b)]])
for r in R:
    if r['kind']=='right':
        for w,q in run(r,12,'s',19):
            p=next((p for p in r['pairs'] if p['w']==w),{}); print(r['id'],w,'of',r['n'],'slip' if q else 'letters',p.get('om'),p.get('ox'),p.get('tm'),p.get('tx'),p.get('b'))
