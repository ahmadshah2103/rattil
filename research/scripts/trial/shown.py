# shown.py <folder/prefix> …: what the app really shows, for each run of the trial
import json,glob,sys,collections
for pre in sys.argv[1:]:
    for st in('reta','studio','pro'):
        R=[json.loads(l) for f in sorted(glob.glob(f'{pre}-{st}-?.jsonl')) for l in open(f) if l.strip()]
        if not R: continue
        ok=[r for r in R if r['kind']=='right']; h=collections.Counter(); t=collections.Counter()
        for r in R:
            if r['kind']!='right': t[r['kind']]+=1; h[r['kind']]+=bool(r['hit'])
        print(pre,st,len(ok),'right ones,',sum(r['n'] for r in ok),'words, false alarms',sum(len(r['slips']) for r in ok),'|',' | '.join(f'{k} {h[k]}/{t[k]}' for k in t),'|',[ (r['id'],[(s['w'],s['kind']) for s in r['slips']]) for r in ok if r['slips']][:6] if st!='reta' else '')
