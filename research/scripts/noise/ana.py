import json,glob,sys,collections
def load(n): return list({(x:=json.loads(l))['key']:x for f in sorted(glob.glob(f'/work/din/out/{n}-*.jsonl')) for l in open(f)}.values())
def kind(r):
    p=r['name'].split('/'); k=p[0]
    return (k+' '+p[2].split('_')[1] if k=='vocal' else 'talk '+p[2].split('_')[1] if k=='talk' else 'music' if k.startswith('music') else k)+' '+p[1]
if __name__=='__main__':
    for n in sys.argv[1:]:
        g=collections.defaultdict(list)
        for r in load(n): g[kind(r)].append(r)
        print(n); print(f"{'':28}{'n':>4} {'min':>5} | {'words lit':>9} {'verses judged':>13} | per minute: lit, judged")
        for k,v in sorted(g.items()):
            m=sum(r['secs']+6.5 for r in v)/60; lit=[r for r in v if r['lit']]; ov=[r for r in v if r['over']]
            print(f"{k:28}{len(v):4} {m:5.1f} | {len(lit):4} {100*len(lit)//len(v):3}% {len(ov):5} {100*len(ov)//len(v):3}% | {sum(len(r['lit']) for r in v)/m:5.2f} {sum(len(r['over']) for r in v)/m:5.2f}")
