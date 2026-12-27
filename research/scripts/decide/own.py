# own.py <out> <file.tar> …: recordings that people saved from the app (research/data.md) become the same small features as feat.py makes.
# Every verse, or the part of it that was said in one go, is a recording of its own. `set`: "train" when nothing in it was doubted or the
# reciter says it was right, "mistake" when they say that something in it was wrong, and "none" when nobody has said anything about a doubt.
# A person who reviewed the recording counts like the reciter. When people do not agree on a word, it counts as wrong, so it never teaches what is right.
# Look at the voices: one voice belongs either to training or to the test.
import sys,json,io,tarfile,wave,numpy as np; S='/work/'; sys.path.insert(0,S+'dec')
import hear as H
def recordings(path):
    with tarfile.open(path) as t:
        z={m.name:m for m in t if m.isfile()}
        for n in sorted(z):
            if not n.endswith('.json') or n[:-5]+'.wav' not in z: continue # labels that were saved without their sound
            d=json.load(t.extractfile(z[n])); w=wave.open(io.BytesIO(t.extractfile(z[n[:-5]+'.wav']).read()))
            assert (w.getframerate(),w.getnchannels(),w.getsampwidth())==(16000,1,2); yield d,np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
def pieces(d):
    # words of one verse that follow each other; a word that was said again begins a new piece
    out=[]
    for w in d['words']:
        l=out[-1][-1] if out else None
        if w['word']==0 or w['share']<.6: out.append([]) if out and out[-1] else None; continue
        if l and (l['surah'],l['ayah'],l['word']+1)==(w['surah'],w['ayah'],w['word']) and w['from']-l['to']<1.5: out[-1].append(w)
        elif out and not out[-1]: out[-1].append(w)
        else: out.append([w])
    return [p for p in out if p]
def rows(path):
    for d,x in recordings(path):
        ans={(a['surah'],a['ayah'],a['word']):a['is'] for a in d['answers']}; dou={}
        for r in d.get('reviews',[]):
            for m in r['app_marks']+r['marks']:
                i=(m['surah'],m['ayah'],m['word']); is_={'right':'wrong','wrong':'right','unsure':None}[m['app_was']] if 'app_was' in m else 'missed'
                if is_ and ans.get(i) not in('wrong','missed'): ans[i]=is_
        for q in d['doubted']: dou.setdefault((q['surah'],q['ayah'],q['word']),[]).append(q)
        for p in pieces(d):
            a,b=max(0,p[0]['from']-.25),p[-1]['to']+.25; k=[(w['surah'],w['ayah'],w['word']) for w in p]
            if not 1<=b-a<=24: continue
            bad=[i for i in k if ans.get(i) in('wrong','missed')]; open_=[i for i in k if i in dou and i not in ans]
            meta={'q':[k[0][0],k[0][1],k[0][2]-1,k[-1][2]],'who':d['voice'],'id':d['id'],'set':'mistake' if bad or d.get('judged_rightly') is False else 'none' if open_ and d.get('judged_rightly') is None else 'train'}
            if bad: meta['wrong']=[{'word':i[2],'said':[{'letter':q['letter'],'heard':q['heard']} for q in dou.get(i,[]) if 'letter' in q]} for i in bad]
            yield meta,x[int(a*16000):int(b*16000)]
if __name__=='__main__':
    P=np.load(S+'dec/pca.npz'); mu,v,sd=P['mu'],P['v'],P['sd']; s=H.session(); n={}; sec=0
    with open(sys.argv[1]+'.h','wb') as h,open(sys.argv[1]+'.l','wb') as l,open(sys.argv[1]+'.jsonl','w') as j:
        for f in sys.argv[2:]:
            for m,x in rows(f):
                lp,e=H.hear(s,x); h.write(np.clip(np.rint((e-mu)@v/sd*32),-127,127).astype(np.int8).tobytes()); l.write(np.clip(np.rint(-lp*12),0,255).astype(np.uint8).tobytes())
                j.write(json.dumps({'src':'own','T':len(e),**m},ensure_ascii=False)+'\n'); n[m['set']]=n.get(m['set'],0)+1; sec+=len(x)/16000
    print(n,round(sec),'seconds')
