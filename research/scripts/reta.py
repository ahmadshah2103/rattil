# match every learner clip to the words of a verse, write the audio as 16 bit samples
import json,re,io,os,sys,collections,numpy as np,pyarrow.parquet as pq,soundfile as sf
S='/work/ml/'
Q=json.load(open('/rattil/public/data/quran.json')); T=Q['text']; start=[];n=0
for s in Q['surahs']: start.append(n); n+=s['ayahs']
def sk(w):
    w=re.sub('[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08F0-\u08F3]','',w); w=w.replace('ی','ي').replace('ى','ي').replace('ة','ه').replace('ک','ك')
    w=re.sub('[ٱأإآاءٰ]','',w).replace('ؤ','و').replace('ئ','ي'); return re.sub('[^\u0621-\u064A]','',w)
name={'Al-Faatihah':1,'Al-Ikhlas':112,'An-Nas':114,'Ayat al-Kursi':2,'Al-Kafiroon':109,'Al-Falaq':113,'Al-Kauthar':108,'Al-Asr':103,'Al-Masad':111,'Al-Humazah':104,'An-Nasr':110,'Al-Qadr':97,'Al-Fil':105,'Al-Maaoon':107,'Quraish':106}
rows=json.load(open(S+'reta/rows.json')); out=[]; miss=collections.Counter(); memo={}
def find(s,aya):
    want=[x for x in (sk(w) for w in aya.split()) if x]
    if not want: return None
    vs=[255] if s==2 else range(1,Q['surahs'][s-1]['ayahs']+1)
    for a in vs:
        t=T[start[s-1]+a-1]; ws=t.split(' ')
        if a==1 and s!=1 and s!=9: ws=ws[4:]
        k=[x for x in (sk(w) for w in ws) if x]
        for i in range(len(k)-len(want)+1):
            if k[i:i+len(want)]==want: return s,a,i,i+len(want)
    return None
for i,r in enumerate(rows):
    s=name.get(r['Surah']); 
    if not s: continue
    key=(s,r['Aya']); 
    if key not in memo: memo[key]=find(s,r['Aya'])
    m=memo[key]
    if not m: miss[key]+=1; continue
    out.append([i,*m,r['final_label'],r['reciter_id'],r['reciter_country'],bool(r['golden']),r['f'],r['j'],r['reciter_gender'],r['reciter_age']])
print(len(out),'matched; not matched',sum(miss.values()),miss.most_common(12)); print(collections.Counter(str(o[5]) for o in out))
os.makedirs(S+'reta/pcm',exist_ok=True); by=collections.defaultdict(dict)
for o in out: by[o[9]][o[10]]=o
ix=[]
for f,q in by.items():
    pf=pq.ParquetFile(S+f'reta/{f}.parquet'); j0=0
    for g in range(pf.num_row_groups):
        col=pf.read_row_group(g,columns=['audio']).column(0).to_pylist()
        for j,a in enumerate(col):
            o=q.get(j0+j)
            if not o: continue
            try: x,sr=sf.read(io.BytesIO(a['bytes']),dtype='float32')
            except Exception as e: continue
            if x.ndim>1: x=x.mean(1)
            if sr!=16000 or len(x)<8000 or len(x)>29*16000: continue
            (np.clip(x,-1,1)*32767).astype(np.int16).tofile(S+f'reta/pcm/{o[0]:04d}.pcm'); ix.append(o[:9]+o[11:]+[round(len(x)/16000,2)])
        j0+=len(col)
ix.sort(); json.dump(ix,open(S+'reta/index.json','w'),ensure_ascii=False); print(len(ix),'clips',round(sum(o[-1] for o in ix)/3600,2),'hours'); print(ix[0])
