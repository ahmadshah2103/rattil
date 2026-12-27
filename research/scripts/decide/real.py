# real.py <models...>: real mistakes of 384 people in surah al-Ikhlas, marked sound by sound
import sys,os,glob; S='/work/'; sys.path.insert(0,S+'dec'); from model import *; torch.set_num_threads(int(os.environ.get('TH','2')))
PH={int(k.split()[1]):v['i'] for k,v in json.load(open(D+'ikh.json')).items()}; R=[json.loads(l) for l in open(D+'f/4.jsonl')]; o=0
H=np.memmap(D+'f/4.h',np.int8,'r').reshape(-1,192); Q=np.memmap(D+'f/4.l',np.uint8,'r').reshape(-1,43); JOB=[]
for r in R:
    ids=PH[r['v']]; h,q=H[o:o+r['T']],Q[o:o+r['T']]; o+=r['T']; at=align(q,ids); s=r['said'].replace(' ','')
    if at is None: continue
    m=[c for c in s if c in 'ۮݚ']; b={1:[17],2:[12],3:[8,20],4:[26]}[r['v']]; L=[]
    if len(m)==len(b): L+=[('bounce missing',k,int(c=='ݚ')) for k,c in zip(b,m)]
    if r['v']==4: i=s.rfind('ف'); L.append(('vowel left out',17,int(s[i+1]!='ﹸ')))
    if r['v']==3: i=s.find('ل',2); L.append(('other vowel',6,int(s[i+1]=='ﹶ')))
    JOB.append((r['who'],ids,np.array(q),gather(h,at),L))
def ev(sc):
    out={}
    for n in('bounce missing','vowel left out','other vowel'):
        a=np.array([v for (w,m,y),v in sc if m==n and y]); b=np.array([v for (w,m,y),v in sc if m==n and not y]); t=np.sort(b)[::-1]; out[n]=(len(a),len(b),float(np.mean([(b<x).mean()+.5*(b==x).mean() for x in a])),*[100*float((a>t[int(q*len(b))]).mean()) for q in(.05,.1)])
    return out
def show(n,o): print(f'{n:12s}',' | '.join(f'{k} {v[0]}/{v[1]}: {v[2]:.3f}, at 5/10 % {v[3]:.0f} {v[4]:.0f}' for k,v in o.items()),flush=True)
def model(m):
    m.eval(); sc=[]
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
        for i in range(0,len(JOB),64):
            J=JOB[i:i+64]; x,g,n=batch([j[3] for j in J]); w=torch.log_softmax(m(x,g,n).float(),-1).numpy()
            for j,z in zip(J,w):
                for name,k,y in j[4]: s=j[1][k]; own=z[k,s]; sc.append(((j[0],name,y),(z[k,NONE] if name!='other vowel' else np.max(np.delete(z[k,[32,33,34]],s-32)))-own))
    return sc
def ours():
    # as in the app: how well the whole recording fits with and without this sound
    sc=[]
    for w,ids,q,_,L in JOB:
        lp=torch.from_numpy(-q.astype(np.float32)/12); lp=torch.log_softmax(torch.log(torch.exp(lp)+1e-4),-1)[:,None]; c=lambda t: F.ctc_loss(lp,torch.tensor([t]),torch.tensor([len(q)]),torch.tensor([len(t)]),reduction='sum').item()
        base=c(ids)
        for name,k,y in L: alt=[ids[:k]+ids[k+1:]] if name!='other vowel' else [ids[:k]+[v]+ids[k+1:] for v in(32,33,34) if v!=ids[k]]; sc.append(((w,name,y),base-min(map(c,alt))))
    return sc
if __name__=='__main__':
    show('ours',ev(ours()))
    for p in sys.argv[1:]: c=torch.load(p); m=Decide(c['size']); m.load_state_dict(c['m']); show(os.path.basename(p)[:-3],ev(model(m)))
