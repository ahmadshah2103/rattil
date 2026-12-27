# rec.py <tag>: how often each name is written right; other spellings of the same name count as right
import json,glob,re,sys,collections,difflib
S='/work/allah/out/'
same={'koran':'quran','mohammed':'muhammad','mahomet':'muhammad','mohammad':'muhammad','muhammed':'muhammad','mohamed':'muhammad'}
R=[json.loads(l) for f in glob.glob(S+sys.argv[1]+'-more-?.jsonl') for l in open(f)]; B={}
for f in glob.glob(S+'more-?.jsonl'):
    for l in open(f): r=json.loads(l); B[r['id']]=r['h']['0']
for r in R: r['h']={'before':B[r['id']],**r['h']}
W=['quran','muhammad','prophet','prophets','pharaoh','gabriel','ishmael','alms','worshippers']; n8=lambda t:[same.get(w,w) for w in re.sub(r"[^a-z' ]",' ',t.lower().replace('-',' ')).split()]
for w in W:
    out=[]
    for c in R[0]['h']:
        n=hit=inv=0
        for r in R:
            a=collections.Counter(n8(r['text']))[w]; b=collections.Counter(n8(r['h'][c]))[w]; n+=a; hit+=min(a,b); inv+=max(0,b-a)
        out.append(f'{c}: {hit}/{n} +{inv}')
    print(f'{w:12s}','   '.join(out))
