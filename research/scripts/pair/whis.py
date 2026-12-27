# What m-shalll/whisper-small-quran writes: whis.py <cut|whole|wrong|right> <part> <parts> <limit>
import sys,json,time,re,os
S='/work/'; sys.path.insert(0,S+'train/pk')
import numpy as np,torch; from transformers import WhisperForConditionalGeneration,WhisperProcessor
torch.set_num_threads(2); set_,part,parts,lim=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])
M=S+'more/wsmall'; pr=WhisperProcessor.from_pretrained(M,local_files_only=True); m=WhisperForConditionalGeneration.from_pretrained(M,local_files_only=True,dtype=torch.float32).eval()
C=json.load(open(S+'pipe/cut/index.json')); T=json.load(open(S+'pipe/texts.json')); clips=json.load(open(S+'ml/reta/index.json')); lab={str(c[0]).zfill(4):c[5] for c in clips}
if set_ in('cut','whole'): L=[(n,ws,w) for n,ws,w in C]
else:
    L=[(n,T[n],None) for n in sorted(T) if lab[n]==('correct' if set_=='right' else 'in_correct')]; L=[L[i] for i in np.random.default_rng(1).permutation(len(L))]
L=L[:lim][part::parts]; f=open(S+f'pipe/w-{set_}-{part}.jsonl','w'); t0=time.time(); k=0
for i in range(0,len(L),4):
    b=L[i:i+4]; xs=[np.fromfile(S+('pipe/cut/' if set_=='cut' else 'ml/reta/pcm/')+n+'.pcm',dtype=np.int16).astype(np.float32)/32768 for n,_,_ in b]
    q=pr(xs,sampling_rate=16000,return_tensors='pt'); 
    with torch.inference_mode(): g=m.generate(q.input_features,language='arabic',task='transcribe',max_new_tokens=160,num_beams=1,do_sample=False)
    for (n,ws,w),t in zip(b,pr.batch_decode(g,skip_special_tokens=True)): f.write(json.dumps([n,ws,w,t.strip()],ensure_ascii=False)+'\n'); f.flush()
    k+=len(b)
    if i<8: print(set_,k,'clips',round((time.time()-t0)/k,2),'s each',flush=True)
print(set_,part,'done',k,round(time.time()-t0),'s')
