# Recordings whose text has one of these words: python3 -I get.py <regex> <word to search…>  → a/<set>-<row>.wav, list.jsonl
import json,re,subprocess,sys,os
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,'/work/allah')
SETS=[('openslr/librispeech_asr','all','train.clean.100'),('openslr/librispeech_asr','all','train.clean.360'),('openslr/librispeech_asr','all','train.other.500'),('fixie-ai/common_voice_17_0','en','train'),('fixie-ai/common_voice_17_0','en','validated'),('MLCommons/peoples_speech','clean','train')]
rx=re.compile(sys.argv[1],re.I)
def curl(*a): return subprocess.run(['curl','-sS','-m','40',*a],capture_output=True)
def ask(a):
    (d,c,s),q,o=a
    for _ in range(3):
        try: j=json.loads(curl('-G','https://datasets-server.huggingface.co/search','--data-urlencode','dataset='+d,'--data-urlencode','config='+c,'--data-urlencode','split='+s,'--data-urlencode','query='+q,'--data-urlencode','length=100','--data-urlencode',f'offset={o}').stdout)
        except Exception: continue
        if 'rows' in j: return a,j
    return a,j if 'j' in dir() else {}
def save(z):
    url,f=z
    if not os.path.exists(f):
        r=curl('-L','-o',f+'.src',url)
        subprocess.run(['ffmpeg','-v','error','-y','-i',f+'.src','-ac','1','-ar','16000',f]); os.path.exists(f+'.src') and os.remove(f+'.src')
    return os.path.exists(f)
had=[l for l in map(json.loads,open('list.jsonl')) if os.path.exists('a/'+l['id']+'.wav')] if os.path.exists('list.jsonl') else []
have={l['id'] for l in had}; MOST=int(os.environ.get('MOST','60'))
with ThreadPoolExecutor(8) as p, open('list.jsonl','w') as out:
    out.writelines(json.dumps(l,ensure_ascii=False)+'\n' for l in had)
    jobs=[];
    for (s,q,o),j in p.map(ask,[(s,q,0) for q in sys.argv[2:] for s in SETS]):
        n=0
        for x in j.get('rows',[]):
            r=x['row']; t=next((r[k] for k in('text','sentence') if r.get(k)),''); i=f"{s[0].split('/')[1][:5]}-{s[2].replace('.','')}-{x['row_idx']}"
            if not rx.search(t) or i in have or n>=MOST: continue
            au=r.get('audio'); u=(au[0] if isinstance(au,list) else au)['src']; have.add(i); n+=1; jobs.append((u,'a/'+i+'.wav')); out.write(json.dumps({'id':i,'text':t,'who':str(r.get('speaker_id') or r.get('client_id') or '')[:16],'accent':r.get('accent') or r.get('accents') or ''},ensure_ascii=False)+'\n')
        k=sum(p.map(save,jobs)); jobs=[]; out.flush()
        print(k,'saved',s[1],s[2],q,j.get('num_rows_total',str(j)[:90]),'new',n,flush=True)
