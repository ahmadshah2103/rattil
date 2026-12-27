# Mixed recordings: something, then a voice; a voice, then something; a voice with something behind it. name, voice, its gain, other, its gain, where the voice begins, where the other begins, room
import json,random,hashlib,os
random.seed(21); D='/work/din/'; good=set(json.load(open(D+'good.json')))
half=lambda k:int(hashlib.md5(k.encode()).hexdigest(),16)%2
def table(f): return [l.rstrip('\n').split('\t') for l in open(D+f)]
def make(voices,others,n,out):
    rows=[]; soft=[o for o in others if 'vocal' in o[0]]; long=[o for o in others if 'music' in o[0] or 'noise_' in o[0]]
    for i in range(n):
        v=random.choice(voices); k=i%5; gv=float(v[2])
        if k in (0,1): # cleared the throat, coughed: and begins at once or a moment later
            o=random.choice(soft); a=max(.4,os.path.getsize(o[1])/64000); rows.append((f'mix{k}/{i:04d}/{o[0].split("/")[-1][:28]}',v[1],gv,o[1],float(o[2])+random.choice((0,-6,3)),round(.3+min(a,6)+random.choice((0,.2,.6,1.2)),2),.3))
        elif k==2: # and after the voice
            o=random.choice(soft+long); rows.append((f'mix2/{i:04d}/{o[0].split("/")[-1][:28]}',v[1],gv,o[1],float(o[2])-random.choice((0,6)),.3,'end'))
        else: # behind the voice, by so many decibels softer
            o=random.choice(long); snr=random.choice((5,10,15,20)); rows.append((f'mix{k}/{i:04d}/snr{snr}_{o[0].split("/")[-1][:28]}',v[1],gv,o[1],round(float(o[2])-snr,1),1.5,0))
    open(D+out,'w').write('\n'.join('\t'.join(map(str,r)) for r in rows)+'\n'); print(out,len(rows))
L=table('learn.tsv'); fix=lambda r:r[0].replace('/','_')
import re
name=lambda s: re.sub(r'[^\w-]','_',s)
vl=[r for r in L if r[0].startswith('voice/pro') or name(r[0]) in good]; ol=[r for r in L if r[0].startswith('noise-24')]
make(vl,ol,640,'mix-learn.tsv')
T=[l for l in table('testx.tsv')]; vt=[r for r in T if name(r[0]) in good]; ot=[r for r in T if '/near/' in r[0] and not r[0].startswith(('reta','talk'))]; print(len(vl),len(ol),len(vt),len(ot))
make(vt,ot,300,'mix-test.tsv')
