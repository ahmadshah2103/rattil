# is the second half a copy? compare word lengths and the loudness curve of both halves
import json,glob,subprocess
import numpy as np
R=[json.loads(l) for f in sorted(glob.glob('te?.jsonl')) for l in open(f)]; T=[r for r in R if r['twice']]
d=[];rows=[]
for r in T:
    a=np.array(r['teacher']['secs']);b=np.array(r['children']['secs']);d+=list(np.abs(a-b)[:-1])
    s,v=r['v'].split(':');f=f"teach/mt/{int(s):03d}{int(v):03d}.mp3"
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,np.float32)
    k=int(r['cut']*16000)
    env=lambda y:np.log10(np.sqrt(np.convolve(y**2,np.ones(320)/320,'same'))[::160]+1e-4)
    e1,e2=env(x[:k]),env(x[k:]);e1=(e1-e1.mean())/e1.std();e2=(e2-e2.mean())/e2.std()
    c=np.correlate(e1,e2,'full')/min(len(e1),len(e2));rows.append((round(float(c.max()),2),r['v']))
print('word lengths differ by (s):',np.percentile(d,[10,50,90,99]).round(3),'| identical to 10 ms:',round(float(np.mean(np.array(d)<=.01)),2),' to 20 ms:',round(float(np.mean(np.array(d)<=.021)),2))
print('likeness of the loudness curves:',np.percentile([a for a,_ in rows],[10,50,90]))
