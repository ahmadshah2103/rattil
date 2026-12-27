import json,glob
R=[json.loads(l) for f in sorted(glob.glob('/work/open/out/even-*.txt')) for l in open(f) if l.strip()]; q=lambda v,p:sorted(v)[min(len(v)-1,int(p*len(v)))]
print(len(R),'recitations,',sum(r['n'] for r in R),'verses'); 
for name,ok in(('2 counts',lambda a:a['t']<=2.5),('2 counts, natural',lambda a:a['rule']=='natural' ),('4 or 6',lambda a:a['t']>2.5)):
    v=[x for r in R for a in r['all'] if ok(a) for x in a['far']]
    if v: print(name,len(v),'half',q(v,.5),'95 %',q(v,.95),'99 %',q(v,.99),'most',max(v),'over 1.2:',sum(x>1.2 for x in v),'over 1.7:',sum(x>1.7 for x in v))
d=[abs(r['drift']) for r in R if r['drift'] is not None]; print('drift, first to last: 90 %',q(d,.9),'95 %',q(d,.95),'most',max(d),'noted',sum(bool(r['drifts']) for r in R))
j=[abs(b-a) for r in R if r['slower'] for a,b in zip(r['slower'],r['slower'][1:])]; print('verse to verse: half',q(j,.5),'95 %',q(j,.95),'99 %',q(j,.99),'most',max(j),'noted',sum(r['jumps'] or 0 for r in R),'of',len(j)); print('recitations with a note on holds',sum(bool(r['noted']) for r in R),[ (r['key'],r['noted']) for r in R if r['noted']][:14])
print({a['rule'] for r in R for a in r['all']})
