# The weights into src/lib/engine/ahead.ts: a step of its own for every kind, 8 bits a number
import numpy as np,base64,re
w=np.load('/work/ahead2/w2.npy'); step=np.abs(w[:,:384]).max(1)/127; q=np.rint(w[:,:384]/step[:,None]).astype('i1'); p='/rattil/src/lib/engine/ahead.ts'; s=open(p,encoding='utf8').read()
g=lambda v:np.format_float_positional(float(f'{v:.6g}'),trim='-').replace('-0.','-0.')
s,n=re.subn(r"const ADD = \[.*?\], STEP = \[.*?\];",lambda m:"const ADD = ["+', '.join(g(float(f'{x:.5g}')) for x in w[:,384])+"], STEP = ["+', '.join(g(x) for x in step)+"];",s); assert n==1
s,n=re.subn(r"(function DATA\(\) \{\n  return )`[^`]*`",lambda m:m.group(1)+'`'+base64.b64encode(q.reshape(12,192).tobytes()).decode()+'`',s); assert n==1; open(p,'w',encoding='utf8').write(s)
# held against the numbers it was made from
import sys; sys.argv=['x']; sys.path.insert(0,'/work/ahead2')
