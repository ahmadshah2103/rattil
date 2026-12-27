# The coughs, throat clearings, sighs, sniffs, sneezes and laughs as raw samples: 70 of each kind, of different people
import sys,io,random,subprocess,collections,os
import pyarrow.parquet as pq
src,out=sys.argv[1:3]; os.makedirs(out,exist_ok=True); random.seed(3)
t=pq.read_table(src,columns=['spk_id','answer']).to_pylist(); by=collections.defaultdict(list)
for i,r in enumerate(t): by[r['answer']].append(i)
want={}
for k,v in by.items():
    random.shuffle(v); seen=set()
    for i in v:
        if t[i]['spk_id'] in seen or len(seen)>=70: continue
        seen.add(t[i]['spk_id']); want[i]=k
print({k:len(v) for k,v in by.items()},len(want))
n=0
for b in pq.ParquetFile(src).iter_batches(batch_size=64,columns=['audio']):
    for r in b.to_pylist():
        if n in want:
            p=subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],input=r['audio']['bytes'],capture_output=True)
            open(f"{out}/vocal_{want[n].replace(' ','-')}_{t[n]['spk_id']}.f32",'wb').write(p.stdout)
        n+=1
