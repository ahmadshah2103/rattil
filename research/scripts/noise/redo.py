# Puts the open recordings in the place of those from EveryAyah, in the list to learn from and in the mixtures
import glob,os,re,json,random,array,math
random.seed(8); S='/work/'
def level(f):
    a=array.array('f'); b=open(f,'rb').read(); a.frombytes(b[:len(b)//4*4]); a=a[:400000]; n=1600; e=sorted(10*math.log10(sum(v*v for v in a[i:i+n:4])/(n/4)+1e-12) for i in range(0,max(1,len(a)-n),n)); return e[int(len(e)*.9)]
P=sorted(glob.glob(S+'open/learn/pro_*')); random.shuffle(P); new=[(f"voice/pro/{os.path.basename(f)}",f,str(round(random.choice((-24,-34))-level(f),1)),'-62') for f in P[:130]]
name=lambda s: re.sub(r'[^\w-]','_',s)
L=[l.rstrip('\n').split('\t') for l in open('learn.tsv')]; it=iter(new); by={}; out=[]
for r in L:
    if '/audio_' in r[1]: n=next(it); by[r[1]]=n; out.append(list(n))
    else: out.append(r)
open('learn2.tsv','w').write('\n'.join('\t'.join(r) for r in out)+'\n')
M=[l.rstrip('\n').split('\t') for l in open('mix-learn.tsv')]; gone=0
for r in M:
    if '/audio_' in r[1]:
        n=by[r[1]]; r[1]=n[1]; r[2]=n[2]
        for e in('.lp','.lab','.i8'):
            f='mixl/'+name(r[0])+e
            if os.path.exists(f): os.remove(f); gone+=1
open('mix-learn2.tsv','w').write('\n'.join('\t'.join(map(str,r)) for r in M)+'\n'); print(len(out),sum('/open/' in r[1] for r in out),len(M),sum('/open/' in r[1] for r in M),gone, len(glob.glob('in/voice_pro*')))
