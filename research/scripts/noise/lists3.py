import json,random,array,math,os,hashlib,glob
random.seed(8); S='/work/'
half=lambda k:int(hashlib.md5(k.encode()).hexdigest(),16)%2
def lv(a,s=1):
    n=1600; e=sorted(10*math.log10(sum((v*s)**2 for v in a[i:i+n:4])/(n/4)+1e-12) for i in range(0,max(1,len(a)-n),n)); return e[int(len(e)*.9)] if e else -90
def level(f):
    a=array.array('h' if f.endswith('.pcm') else 'f'); w=a.itemsize; b=open(f,'rb').read(); a.frombytes(b[:len(b)//w*w]); return lv(a[:400000],1/32768 if w==2 else 1)
X=[c for c in json.load(open(S+'ml/reta/index.json')) if c[6]!='Unknown' and c[5] in (None,'correct')]; random.shuffle(X)
# to test: people of one half, five recordings of each at the most
n={}; T=[]
for c in X:
    if half('who'+str(c[6])) or c[3]!=0 or n.get(c[6],0)>=5: continue
    n[c[6]]=n.get(c[6],0)+1; T.append(c)
T=T[:220]; print('to test',len(T),'recordings of',len({c[6] for c in T}),'people')
open('voice-t.tsv','w').write('\n'.join('\t'.join(map(str,(f"reta/near/{c[0]:04d}",f"{S}ml/reta/pcm/{c[0]:04d}.pcm",c[1],c[2],round(-24-level(f"{S}ml/reta/pcm/{c[0]:04d}.pcm"),1),-62))) for c in T)+'\n')
n={}; L=[]
for c in X:
    if not half('who'+str(c[6])) or n.get(c[6],0)>=6: continue
    n[c[6]]=n.get(c[6],0)+1; f=f"{S}ml/reta/pcm/{c[0]:04d}.pcm"; L.append((f"voice/reta/{c[0]:04d}",f,round(random.choice((-24,-24,-32,-40))-level(f),1),random.choice((-62,-55,-70))))
L=L[:900]
P=glob.glob(S+'heart/pcm/audio_*'); random.shuffle(P)
for f in P[:130]: L.append((f"voice/pro/{os.path.basename(f)}",f,round(random.choice((-24,-34))-level(f),1),-62))
nt={l.split('\t')[1] for l in open('noise-t.tsv')}
for f in sorted(glob.glob('pcm/*')+glob.glob('more/*')):
    p=S+'din/'+f
    if p in nt or os.path.getsize(p)<16000*4*0.4 or 'talk' in f and f.startswith('pcm'): continue
    l=level(p)
    if l<-70: continue
    for to in ((-24,-42) if 'vocal' not in f else (-24,-34)): L.append((f"noise{to}/{os.path.basename(f)}",p,round(to-l,1),random.choice((-62,-55,-70))))
random.shuffle(L); print(len(L),'to learn from'); print(sum(min(25,os.path.getsize(x[1])/(32000 if x[1].endswith('.pcm') else 64000)) for x in L)/3600,'hours')
open('learn.tsv','w').write('\n'.join('\t'.join(map(str,x)) for x in L)+'\n')
