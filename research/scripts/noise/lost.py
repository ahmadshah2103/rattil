import json,glob,sys
def L(n): return {(r:=json.loads(l))['name']:r for f in glob.glob(f'out/{n}-*.jsonl') for l in open(f)}
a,b=L(sys.argv[1]),L(sys.argv[2]); ok=lambda r:sum(o['st'].count('o') for o in r['over'])
print('right words, all',sum(map(ok,a.values())),'→',sum(ok(b[k]) for k in a if k in b)); n=0
for k in sorted(a):
    if k in b and (ok(b[k])<ok(a[k]) or (a[k]['lit'] and not b[k]['lit'])):
        n+=1; print(k[-30:],'lit',len(a[k]['lit']),'→',len(b[k]['lit']),'|',[(round(o['fit'],2),o['st']) for o in a[k]['over']],'→',[(round(o['fit'],2),o['st']) for o in b[k]['over']])
print(n)
