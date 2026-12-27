// By heart: which hidden words does a noise uncover, and what does it call wrong? noisy.ts <part> <parts> ; EASE=…
import { readFileSync } from 'node:fs'; import { nativeModel } from '../native/nat.ts'; import { Session } from '/rattil/src/lib/engine/live.ts'; import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts'; import { verse } from '../lab.ts'; import { spell, words } from '/rattil/src/lib/tajweed/text.ts';
const real=await nativeModel('/rattil/public/model/tajweed-v2-int7.onnx'),[,,part,parts]=process.argv,T:Record<string,Record<string,[number,number,number]>>={};
const L=readFileSync('../din/noise-t.tsv','utf8').trim().split('\n').map(l=>l.split('\t')).filter((l,i)=>!l[0].startsWith('talk')||i%2).filter((_,i)=>i%+parts===+part);
for(const [name,f,s,a] of L){const b=readFileSync(f),x=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~3))),ws=words([0,1].map(k=>spell(verse(+s,Math.max(1,+a-k)))).reverse().join(' '));
 const cache=new Map<string,any>();
 for(const ease of ['off','1','2.5','4']){const q:any=new Session(ws,(async(m:any,u:number,v:number)=>{const k=u+'/'+v;let h=cache.get(k);if(!h)cache.set(k,h=await real(m,u,v));return {lp:h.lp.slice(),T:h.T,inner:ease==='off'?undefined:h.inner};}) as any,DEFAULT_WAY,undefined,{free:[],first:0,heads:[]});if(ease!=='off')q.ease=+ease;
  const said=new Set<number>(),bad=new Set<string>();for(let i=0;i<x.length;i+=2880){q.push(x.subarray(i,i+2880));if(!q.due())continue;const l=await q.listen();for(const w of l.said)said.add(w);for(const y of l.slips??[])if(!y.mended)bad.add(y.w+y.kind);}
  const g=(T[name.split('/')[0]]??={});const r=(g[ease]??=[0,0,0]);r[0]++;if(said.size)r[1]++;if(bad.size)r[2]++;}}
console.log(JSON.stringify(T));
