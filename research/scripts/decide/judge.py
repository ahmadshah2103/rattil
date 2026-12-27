# judge.py <models...>: planted mistakes and recordings judged by people, none of these people was heard in training
import glob,collections,os; S='/work/'
import sys; sys.path.insert(0,S+'dec'); from model import *; torch.set_num_threads(int(os.environ.get('TH','4')))
ld=lambda p:[json.loads(l) for f in sorted(glob.glob(S+p)) for l in open(f) if l.strip()]
SY={s:i for i,s in enumerate(json.load(open(D+'sym.json')))}; R={('r'+str(r['id'])):r for r in json.load(open(D+'pack.json')) if r['src']=='reta' and r['set']=='test'}
H=[np.memmap(D+f'f/{p}.h',np.int8,'r').reshape(-1,192) for p in range(4)]; Q=[np.memmap(D+f'f/{p}.l',np.uint8,'r').reshape(-1,43) for p in range(4)]
# the places of the earlier comparison: every sound as written, and the same with one letter changed in the text
A=ld('ml/t7/reta-*.jsonl'); by_id=collections.defaultdict(list)
for r in A: by_id[r['id']].append(r)
us=lambda r: bool(r['o']) or r['nk'] not in('','bounce','long')
def items():
    W=[]
    for id,rs in by_id.items():
        if id not in R: continue
        q=R[id]; base=[];off={};cur=0; bl=[]  # breaths follow each other; k starts again at 0
        for r in rs:
            if not r['m']:
                if r['k']==0: cur=len(base)
                base.append(r)
            else: bl.append((cur+r['k'],r))
        W.append((id,q,base,bl))
    return W
I=items(); print(len(I),'recordings'); JOB=[]
for id,q,base,bl in I:
    s=[SY[r['s']] for r in base]; lp=Q[q['p']][q['o']:q['o']+q['T']]; h=H[q['p']][q['o']:q['o']+q['T']]; at=align(lp,s)
    if at is None: continue
    JOB.append((id,q['L'],0,base,s,gather(h,at)))
    if q['L']=='correct':
        for k,r in bl:
            t=list(s); t[k]=SY[r['s']]; a=align(lp,t)
            if a is not None: JOB.append((id,q['L'],1,(k,r),t,gather(h,a)))
def score(m,prior=False):
    # doubt = the best other option against what is written
    out=[]; m.eval(); o=np.argsort([len(j[4]) for j in JOB])
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
        for i in range(0,len(o),48):
            J=[JOB[k] for k in o[i:i+48]]; x,g,n=batch([j[5] for j in J]); w=torch.log_softmax(m(x,g,n).float(),-1).numpy()
            for j,z in zip(J,w):
                s=np.array(j[4]); z=z[:len(s)].copy(); own=z[np.arange(len(s)),s]; no=z[:,NONE].copy(); z[np.arange(len(s)),s]=-99; z[:,NONE]=-99; out.append((j,z.max(1)-own,no-own))
    return out
auc=lambda a,b: float(np.mean([(b<x).mean()+.5*(b==x).mean() for x in a]))
def table(name,neg,pos,rec):
    # neg/pos: kind -> scores; rec: recording -> (label, score)
    o={}
    for k in('cons','vowel'): c=np.sort(neg[k])[::-1]; o[k]=[100*float(np.mean(np.array(pos[k])>c[int(q*len(c))])) for q in(.001,.0025,.005,.01)]
    c=np.array([v for l,v in rec.values() if l=='correct']); w=np.array([v for l,v in rec.values() if l!='correct']); t=np.sort(c)[::-1]; o['auc']=auc(w,c); o['at5']=100*float(np.mean(w>t[int(.05*len(t))])); o['at10']=100*float(np.mean(w>t[int(.1*len(t))]))
    print(f"{name:26s} letters {' '.join(f'{v:3.0f}' for v in o['cons'])} | vowels {' '.join(f'{v:3.0f}' for v in o['vowel'])} | by people {o['auc']:.3f}, at 5/10 %: {o['at5']:.0f} {o['at10']:.0f}",flush=True); return o
def lists(out,add=0):
    neg=collections.defaultdict(list);pos=collections.defaultdict(list);rec={}
    for j,a,b in out:
        id,L,m,ref,s,_=j
        if not m:
            z=[]
            for i,r in enumerate(ref):
                if r['kind'] not in('cons','vowel'): continue
                v=max(a[i],b[i]+add if r['nk'] not in('','bounce','long') else -99); z.append(v)
                if L=='correct': neg[r['kind']].append(v)
            rec[id]=(L,max(z))
        else: k,r=ref; pos[r['kind']].append(max(a[k],b[k]+add if r['nk'] not in('','bounce','long') else -99))
    return neg,pos,rec
def old(f):
    neg=collections.defaultdict(list);pos=collections.defaultdict(list);rec={}; ids={j[0] for j in JOB}
    for r in A:
        if r['id'] not in ids or r['kind'] not in('cons','vowel') or (f=='t' and 'ts' not in r): continue
        v=(r['by'] if us(r) else -60) if f=='o' else max(r['ts'],r['td'] if r['nk'] not in('','bounce','long') else -60)
        if r['m']: 
            if r['L']=='correct': pos[r['kind']].append(v)
        else:
            if r['L']=='correct': neg[r['kind']].append(v)
            rec[r['id']]=(r['L'],max(rec.get(r['id'],('',-99))[1],v))
    return neg,pos,rec
if __name__=='__main__':
    ref={}
    for n,f in(('ours','o'),('Tilawa','t')): x=old(f); ref[n]=x; print(len(x[0]['cons']),len(x[1]['cons']),len(x[1]['vowel']),len(x[2])); table(n,*x)
    rk=lambda d,k:(lambda a:np.argsort(np.argsort(a)))(np.array([d[i][1] for i in k])); res={}
    for p in sys.argv[1:] or sorted(glob.glob(D+'m/*.pt')):
        c=torch.load(p); m=Decide(c['size']); m.load_state_dict(c['m']); n=os.path.basename(p)[:-3]; x=lists(score(m)); res[n]={**table(n,*x),'par':c['par'],'tok':c['tok'],'hours':c['hours'],'val':c['val']}
        k=[i for i in x[2] if i in ref['ours'][2]]; y=np.array([x[2][i][0]!='correct' for i in k])
        for q in('ours',): s=rk(x[2],k)+rk(ref[q][2],k); a=auc(s[y],s[~y]); t=np.sort(s[~y])[::-1]; res[n]['with '+q]=a; print(f"{'':20s} with {q}: by people {a:.3f}, at 5 %: {100*np.mean(s[y]>t[int(.05*len(t))]):.0f}",flush=True)
        json.dump({i:float(x[2][i][1]) for i in x[2]},open(D+f'm/{n}.rec.json','w'))
    json.dump(res,open(D+'res-'+(os.environ.get('NAME','all'))+'.json','w'))
