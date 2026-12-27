# The same recordings through the app with the old weights and with the new ones
import json,glob,collections
def L(ns): return {(r:=json.loads(l))['name']:r for n in ns for f in glob.glob(f'out/{n}-*.jsonl') for l in open(f)}
good={x[-4:] for x in json.load(open('good.json')) if x.startswith('reta')}
a,b=L(['g4h','g4t','g4n','g4v']),L(['m5a','m5b','m5c']); ks=sorted(set(a)&set(b)); print(len(a),len(b),len(ks))
ok=lambda r:sum(o['st'].count('o') for o in r['over']); G=collections.defaultdict(list)
for k in ks: G[k.split('/')[0].replace('musicA','music').replace('musicB','music').replace('musicC','music')].append(k)
print(f"{'':10}{'n':>4} | any word lit  | a verse judged | words right")
for g,l in sorted(G.items()): print(f"{g:10}{len(l):4} | {sum(bool(a[k]['lit']) for k in l):4} → {sum(bool(b[k]['lit']) for k in l):4}   | {sum(bool(a[k]['over']) for k in l):4} → {sum(bool(b[k]['over']) for k in l):4}    | {sum(ok(a[k]) for k in l):4} → {sum(ok(b[k]) for k in l):4}")
l=[k for k in G['reta'] if k[-4:] in good]; print('reta judged right by people',len(l),'verses',sum(bool(a[k]['over']) for k in l),sum(bool(b[k]['over']) for k in l),'words',sum(ok(a[k]) for k in l),sum(ok(b[k]) for k in l))
for k in ks:
    if (bool(a[k]['over'])!=bool(b[k]['over'])) or abs(ok(a[k])-ok(b[k]))>1: print(k[-44:],'judged',len(a[k]['over']),len(b[k]['over']),'words',ok(a[k]),ok(b[k]))
