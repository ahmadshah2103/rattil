import json
R=json.load(open('short.json')); L=json.load(open('../qdat/labels.json')); T=lambda s,u:2*s/(.86*(u/.2)**.2)
for rule,key,lo in (('ghunnah','noon_moshaddadah_len',1.28),('ikhfa','noon_mokhfah_len',1.15)):
    X=[(h['secs'],r['pace'],L[r['n']][key]>0) for r in R for h in r['holds'] if h['rule']==rule]; g=[x for x in X if x[2]]; b=[x for x in X if not x[2]]
    print(rule,'held',len(g),'not held',len(b)); q=lambda v,p:sorted(v)[int(p*(len(v)-1))]
    print('   seconds, held: ',[round(q([x[0] for x in g],p),2) for p in(.05,.1,.25,.5,.75)],' not held:',[round(q([x[0] for x in b],p),2) for p in(.25,.5,.75,.9,.95)])
    print('   of own two counts, held: ',[round(q([x[0]/2/x[1] for x in g],p),2) for p in(.05,.1,.25,.5,.75)],' not held:',[round(q([x[0]/2/x[1] for x in b],p),2) for p in(.25,.5,.75,.9,.95)])
    for name,f in [(f'now: under {lo} counts',lambda s,u:T(s,u)<lo)]+[(f'and shorter than {k} of own two counts',lambda s,u,k=k:T(s,u)<lo and s<k*2*u) for k in(1.4,1.2,1.1,1,.9)]:
        print(f'   {name:42} right ones called short {sum(f(s,u) for s,u,_ in g)}/{len(g)} | short ones found {sum(f(s,u) for s,u,_ in b)}/{len(b)}')
