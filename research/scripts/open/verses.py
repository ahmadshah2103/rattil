# Whole verses and passages out of segments that were cut at each breath: a verse counts when its segments cover all words, one after the other, nothing said twice.
import json,collections
S='/work/open/test/'; Q=json.load(open('/rattil/public/data/quran.json')); st=[];n=0
for s in Q['surahs']: st.append(n); n+=s['ayahs']
def nw(s,a):
    t=Q['text'][st[s-1]+a-1].split(' '); return len(t)
V=[]; why=collections.Counter()
for m in('9.0','13.0','30.0'):
    R=[json.loads(l) for l in open(S+m+'.jsonl')]; R.sort(key=lambda r:(int(r['sura_or_aya_index']),r['timestamp_seconds'][0])); by=collections.defaultdict(list)
    for r in R:
        if r['has_quran'] and r['start_span']:
            a,b=r['start_span'],r['end_span']; by[int(r['sura_or_aya_index'])].append((a['aya_idx'],a['uthmani'],b['aya_idx'],b['uthmani'],r['timestamp_seconds'],r['o'],r['n'],r['has_bismillah'] or r['has_istiaatha'] or r['has_sadaka'],r['match_ratio']))
    for s,L in by.items():
        i=0
        while i<len(L):
            a,w,*_=L[i]
            if w!=0 or L[i][7]: i+=1; why['not a beginning']+=1; continue
            j=i; end=0; ok=True
            while True:
                x=L[j]
                if x[0]!=a or x[2]!=a or x[1]!=end or x[7] or x[8]<.9: ok=False; break
                end=x[3]
                if j+1>=len(L) or L[j+1][0]!=a: break
                j+=1
            if ok: V.append((m,s,a,end,[(x[4],x[5],x[6]) for x in L[i:j+1]])); why['whole']+=1
            else: why['said twice, joined or not fitting']+=1
            i=max(j,i)+1
            while i<len(L) and L[i][0]==a: i+=1
print(why); full=[v for v in V]; print(collections.Counter(v[0] for v in V))
import itertools
bad=[(v[1],v[2],v[3],nw(v[1],v[2])) for v in V if v[3]!=nw(v[1],v[2])]; print('words differ from ours',len(bad),bad[:12])
json.dump([v for v in V],open(S+'verses.json','w'))
print('words',sum(v[3] for v in V),'minutes',round(sum(sum(x[2] for x in v[4]) for v in V)/16000/60))
