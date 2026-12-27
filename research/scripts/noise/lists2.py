# Real recitations: ordinary people on their phones (right ones), at the loudness of a voice near the microphone, and some half as loud and with music or talk behind
import json,random,array,math,os
random.seed(4); S='/work/'
def level(f):
    a=array.array('h'); b=open(f,'rb').read(); a.frombytes(b[:len(b)//2*2]); n=1600
    e=sorted(10*math.log10(sum((v/32768)**2 for v in a[i:i+n:4])/(n/4)+1e-12) for i in range(0,max(1,len(a)-n),n)); return e[int(len(e)*.9)]
out=[]
for c in json.load(open(S+'ml/reta/index.json')):
    if c[5]!='correct' or c[3]!=0: continue
    f=f"{S}ml/reta/pcm/{c[0]:04d}.pcm"; out.append((f"reta/near/{c[0]:04d}",f,c[1],c[2],round(-24-level(f),1)))
random.shuffle(out); print(len(out))
open('voice.tsv','w').write('\n'.join('\t'.join(map(str,x))+'\t-62' for x in out[:240])+'\n')
