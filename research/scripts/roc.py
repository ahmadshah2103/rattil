import json,glob,numpy as np,collections,sys
def load(p): return [json.loads(l) for f in sorted(glob.glob(p)) for l in open(f) if l.strip()]
SH={'ها','ءا','ءه','هء','لن','نم','من','غر','رغ','طق','يِ','وُ','يۦ','وۥ'}
def score(r): return max(r['sub'],r['del'])
def main():
    sets={'studio, professionals':load('s-pro-*.jsonl'),'phone, marked correct':[r for r in load('s-reta-*.jsonl') if r['L']=='correct'],'phone, marked wrong':[r for r in load('s-reta-*.jsonl') if r['L']=='in_correct'],'students (one verse)':load('s-qdat-*.jsonl')}
    for name,R in sets.items():
        base=[r for r in R if not r.get('m') and r['kind'] in('cons','vowel') and r['st']=='ok']; mut=[r for r in R if r.get('m') and r['osub']<0 and r['odel']<0]
        # osub<0: the original sound was clearly said, so the changed text is truly wrong there
        print(f"\n{name}: {len(base)} sounds, {len(mut)} made wrong"); 
        for kind in('cons','vowel'):
            b=[r for r in base if r['kind']==kind]; m=[r for r in mut if r['kind']==kind]
            fo=np.mean([r['old'] for r in b]); hit=np.mean([(r['old'] or r['st']!='ok') for r in m]); sb=np.sort([score(r) for r in b])[::-1]; sm=np.array([score(r) if r['st']=='ok' else 99 for r in m])
            s=f"  {kind:5s} now: flags {100*fo:.2f}% of right ones, catches {100*hit:.1f}% | new:"
            for f in (fo,0.001,0.0025,0.005,0.01): 
                th=sb[min(len(sb)-1,int(f*len(sb)))]; s+=f"  at {100*f:.2f}% (>{th:.1f}) {100*np.mean(sm>th):.1f}%"
            print(s)
    
if __name__=="__main__": main()
