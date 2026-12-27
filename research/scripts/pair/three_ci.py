import runpy,sys,io,contextlib,numpy as np
S='/work/'; sys.argv=['three.py','trial/l3-reta-?.jsonl']
with contextlib.redirect_stdout(io.StringIO()): g=runpy.run_path(S+'pipe/three.py')
table,per,people,grid,K=g['table'],g['per'],g['people'],g['grid'],g['K']; allx=g['allx']
# the limits of the 12-in-1000 line on all people, then people drawn again
def limit(v,k,rate): return next((l for l in grid if (lambda q:q[0]<=rate*q[1]/1000)(table(allx,v,k,l))),99)
sets={'Tilawa':(12,'s'),'decision':(None,'d'),'all three':(12,'ds'),'three, first alarms':(12,'d')}; lim={n:limit(*s,12) for n,s in sets.items()}; print(lim)
by={p:[i for i in allx if per[i]==p] for p in people}; one={n:{p:table(by[p],*sets[n],lim[n]) for p in people} for n in sets}; rng=np.random.default_rng(0)
tot=lambda n,P,ks: sum(one[n][p][2][k] for p in P for k in ks)/max(1,sum(one[n][p][3][k] for p in P for k in ks))
for a,b in(('all three','decision'),('three, first alarms','decision'),('Tilawa','decision'),('all three','Tilawa')):
    for name,ks in(('all',K),('vowel',['vowel']),('added',['added']),('letter',['letter'])):
        d=[tot(a,P,ks)-tot(b,P,ks) for P in (rng.choice(people,len(people)) for _ in range(1000))]; print(f'{a} against {b}, {name}: {100*(tot(a,people,ks)-tot(b,people,ks)):+.1f} points, 95 % {100*np.percentile(d,2.5):+.1f} to {100*np.percentile(d,97.5):+.1f}')
    print('   false',[sum(one[n][p][0] for p in people) for n in(a,b)])
