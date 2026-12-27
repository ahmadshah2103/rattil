# Which recordings are for learning and which for testing: by the recording, or the person
import hashlib,json,re,random
half=lambda k:int(hashlib.md5(k.encode()).hexdigest(),16)%2
def key(f): b=f.split('/')[-1]; m=re.search(r'_([mf]\d{4})\.f32$',b); return m.group(1) if m else b
L=[l for l in open('noise.tsv').read().strip().split('\n')]
test=[l for l in L if half(key(l.split('\t')[1]))==0]; print(len(L),len(test))
open('noise-t.tsv','w').write('\n'.join(test)+'\n')
idx={f"{c[0]:04d}":c[6] for c in json.load(open('../ml/reta/index.json'))}
V=[l for l in open('voice.tsv').read().strip().split('\n')]; vt=[l for l in V if half('who'+str(idx[l.split('\t')[0].split('/')[-1]]))==0]; print(len(V),len(vt),len({idx[l.split('\t')[0].split('/')[-1]] for l in vt}),'people')
open('voice-t.tsv','w').write('\n'.join(vt)+'\n')
