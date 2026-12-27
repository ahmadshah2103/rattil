import json,sys,collections
O=collections.defaultdict(lambda:collections.defaultdict(collections.Counter))
for l in sys.stdin:
    if not l.startswith('{'): print(l[:300]); continue
    d=json.loads(l)
    for s,q in d['R'].items(): O[d['still']][s].update(q)
for st,R in O.items():
    tot=collections.Counter()
    for s,q in R.items(): tot.update(q)
    score=sum(tot[k] for k in('addedHarm','cutHarm','repHurt','stuHurt','gapHurt'))+2*tot['bad']+2*(tot['added']-tot['addedFound'])+2*(tot['rep']-tot['repOk'])+2*(tot['stu']-tot['stuOk'])+2*(tot['gap']-tot['gapFound'])+3*(tot['n']-tot['clean'])
    print(f"{st}   SCORE {score}")
    for s,q in (list(R.items()) if len(sys.argv)>1 else [])+[('all',tot)]:
        f=lambda a,b:f"{100*q[a]/max(1,q[b]):.0f}%"
        print(f"   {s:8s}{q['n']:4d} rec, not ok {q['bad']}/{q['words']}, clean {q['clean']} | text has 1 more: found {f('addedFound','added')}, hurt {q['addedHarm']} | text has 1 less: hurt {q['cutHarm']} | went back: right {f('repOk','rep')}, hurt {q['repHurt']} | broke off: right {f('stuOk','stu')}, hurt {q['stuHurt']} | left out: found {f('gapFound','gap')}, hurt {q['gapHurt']}")
