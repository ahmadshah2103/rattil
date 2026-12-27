# Real recitations before and after: the words that light up, when the first one does, and what the verdict says
import json,glob,sys
def L(n): return {(r:=json.loads(l))['name']:r for f in glob.glob(f'out/{n}-*.jsonl') for l in open(f)}
good={x[-4:] for x in json.load(open('good.json')) if x.startswith('reta')}
a=L(sys.argv[1]); 
for m in sys.argv[2:]:
    b=L(m); K=[k for k in b if k in a and k[-4:] in good]; w=lambda r:len({x for t,x in r['lit']}); f=lambda r:r['lit'][0][0] if r['lit'] else None
    ok=lambda r:sum(o['st'].count('o') for o in r['over']); d=sorted(f(b[k])-f(a[k]) for k in K if f(a[k]) and f(b[k]))
    print(m,len(K),'words lit',sum(w(a[k]) for k in K),'→',sum(w(b[k]) for k in K),'| right',sum(ok(a[k]) for k in K),'→',sum(ok(b[k]) for k in K),'| never begun',[k[-4:] for k in K if not b[k]['lit']],'| first word later by: middle %.2f, 90%% %.2f, most %.2f'%(d[len(d)//2],d[int(len(d)*.9)],d[-1]))
    for k in K:
        if ok(b[k])<ok(a[k]): print('   less right',k,[(o['fit'],o['st']) for o in a[k]['over']],'→',[(o['fit'],o['st']) for o in b[k]['over']])
