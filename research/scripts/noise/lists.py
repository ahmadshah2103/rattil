# What is played: noise of every kind at two loudnesses, against several open verses. A quiet room, 60 dB below full scale.
import os,random,sys
random.seed(11); P='/work/din/pcm/'; V=[(1,1),(1,2),(112,1),(114,1),(2,255),(103,1),(1,5),(36,1),(78,1),(108,1),(93,1),(67,1)]
import array,math
def level(f):
    a=array.array('f'); b=open(f,'rb').read(); a.frombytes(b[:len(b)//4*4]); n=1600
    e=sorted(10*math.log10(sum(v*v for v in a[i:i+n:4])/(n/4)+1e-12) for i in range(0,max(1,len(a)-n),n)); return e[int(len(e)*.9)] if e else -90
out=[]
for f in sorted(os.listdir(P)):
    if os.path.getsize(P+f)<16000*4*0.4: continue
    l=level(P+f)
    if l<-70: continue
    kind=f.split('_')[0]
    for far,to in (('near',-24),('far',-42)):
        if kind=='vocal' and far=='far': continue
        s,a=random.choice(V); out.append([kind,far,f,s,a,round(to-l,1)])
random.shuffle(out); print(len(out),file=sys.stderr)
for kind,far,f,s,a,g in out: print(f'{kind}/{far}/{f[:-4]}\t{P+f}\t{s}\t{a}\t{g}\t-62')
