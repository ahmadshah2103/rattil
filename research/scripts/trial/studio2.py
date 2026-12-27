import json,glob; S='/work/trial/'
R=[json.loads(l) for f in sorted(glob.glob(S+'st-*-?.jsonl')) for l in open(f) if l.strip()]; R=[r for r in R if r['kind']=='right']
print(len(R),'professional recordings',sum(r['n'] for r in R),'words; first check',[(r['id'],s['word'],s['kind']) for r in R for s in r['slips']])
for l in(3,4,5,6,7,8): z=[(r['id'],p['w'],p['o'],p['by']) for r in R for p in r['pairs'] if p['by']>(l if p['sure'] else l+1)]; print(l,len(z),z[:14])
