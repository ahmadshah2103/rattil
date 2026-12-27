# score.py <prefix> [set]: what the second opinion adds by heart, live; every limit is set on half of the people and used on the other half
import json,glob,sys,numpy as np,collections
S='/work/'; R=[json.loads(l) for f in sorted(glob.glob(S+f'trial/{sys.argv[1]}-reta-?.jsonl')) for l in open(f) if l.strip()]
who={c[0]:c[6] for c in json.load(open(S+'ml/reta/index.json'))}; per=[who[int(r['id'].split()[1])] for r in R]; people=sorted(set(per)); K=['skipped','other','added','letter','vowel']
def alarms(r,lim,soon,near):
    al=[]
    if r['kind']=='right': al=[(s['w'],s['now'],1) for s in r['slips']]
    elif r['hit']: al=[(r['p'],r['b0'],1)]
    for p in r['pairs']:
        l=lim if p['sure'] else soon
        if p['by']>l and not any(abs(w-p['w'])<=1 for w,_,_ in al): al.append((p['w'],p['t'],0))
    return al
def table(rs,lim,soon,near=0):
    f=n=0;h=collections.Counter();t=collections.Counter();d=[]
    for r in rs:
        a=alarms(r,lim,soon,near)
        if r['kind']=='right': f+=len(a);n+=r['n']
        else:
            t[r['kind']]+=1; k=[x for x in a if abs(x[0]-r['p'])<=(1 if x[2] or r['kind']=='added' else 0)]; h[r['kind']]+=bool(k)
            if k and not k[0][2] and r['b0'] is not None: d.append(k[0][1]-r['b0'])
    return f,n,h,t,d
show=lambda name,f,n,h,t,d=[]: print(f"{name:34s} false {f:5.1f}/{n} | "+' | '.join(f"{k} {h[k]:.0f}/{t[k]} {100*h[k]/max(1,t[k]):.0f}%" for k in K)+(f' | delay {np.median(d):.1f} s' if len(d) else ''))
if __name__=='__main__':
    print(len(R),'lines',len(people),'people'); show('today',*table(R,1e9,1e9)[:4])
    for e in(0,1,2): 
        for l in(2,3,4,5,6,7,8): show(f'limit {l}, soon +{e}',*table(R,l,l+e))
    for rate in(10,11,12,14,16,20):
        F=collections.Counter();H=collections.Counter();T=collections.Counter();lims=[]
        for seed in range(6):
            z=dict(zip(np.random.default_rng(seed).permutation(people),[i%2 for i in range(len(people))]))
            for i in(0,1):
                a=[r for r,p in zip(R,per) if z[p]!=i]; b=[r for r,p in zip(R,per) if z[p]==i]; ok=[(l,e) for l in np.arange(1.5,12,.5) for e in(0,1,2) if (lambda q:q[0]<=rate*q[1]/1000)(table(a,l,l+e))]
                if not ok: ok=[(99,0)]
                l,e=max(ok,key=lambda x:sum(table(a,x[0],x[0]+x[1])[2].values())); lims.append((float(l),e)); q=table(b,l,l+e); F['f']+=q[0]/6;F['n']+=q[1]/6
                for k in K: H[k]+=q[2][k]/6;T[k]+=q[3][k]/6
        show(f'at most {rate} in 1000, unseen people',F['f'],round(F['n']),H,{k:round(T[k]) for k in K}); print('      ',sorted(lims)[::3])
