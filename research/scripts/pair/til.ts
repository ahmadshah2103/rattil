import { readFileSync, existsSync } from 'node:fs'; import { weigh, V } from './llr2.ts';
const S='/work/til/post/';
const T45=[...'ءهعحغخقكجشيضلɫرʀنمتدطسزصثذظفبوŋɱaiuāīū§QTBJD'];
const POOL:Record<string,string>={'ɫ':'ل','ʀ':'ر','ŋ':'ن','ɱ':'م','Q':'ق','T':'ط','B':'ب','J':'ج','D':'د'};
export const CLS=['']; const to=[0]; for(const c of T45){ if(c==='§'){to.push(0);continue;} const k=POOL[c]??c; let i=CLS.indexOf(k); if(i<0){CLS.push(k);i=CLS.length-1;} to.push(i); }
if(CLS.length!==V)throw new Error('classes '+CLS.length);
const SH:Record<string,string>={'\u064E':'a','\u064F':'u','\u0650':'i'},LO:Record<string,string>={'\u064E':'ā','\u064F':'ū','\u0650':'ī','ا':'ā','ۥ':'ū','ۦ':'ī'},TWIN:Record<string,string>={a:'ā',i:'ī',u:'ū','ā':'a','ī':'i','ū':'u'};
let key='',P:any=null;
const post=(id:string)=>{ if(id===key)return P; key=id; const f=S+id+'.f32'; if(!existsSync(f))return P=null; const b=readFileSync(f),x=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),T=x.length/45,lp=new Float32Array(T*V);
 for(let t=0;t<T;t++){ const s=new Float64Array(V); for(let v=0;v<45;v++)s[to[v]]+=Math.exp(x[t*45+v]); for(let v=0;v<V;v++)lp[t*V+v]=Math.log(Math.max(s[v],1e-30)); } return P={lp,T}; };
/** For each sound of our text: how much better something else fits, by Tilawa's ears. `ts` something else instead, `td` nothing, `tl` the same vowel long or short. */
export const til=(id:string,x:any):any[]=>{ const none=x.ph.map(()=>({})); const p=post(id); if(!p)return none; const ids:number[]=[],at:number[]=[];
 for(let i=0;i<x.ph.length;i++){ const q=x.ph[i],pr=x.ph[i-1],nx=x.ph[i+1]; let k='';
  if(q.kind==='long'&&pr?.kind==='vowel'){at.push(ids.length-1);continue;}
  if(q.kind==='bounce'||'ؙۜ'.includes(q.s)){at.push(ids.length-1);continue;}
  if(q.kind==='vowel')k=nx?.kind==='long'?LO[q.s]:SH[q.s]; else if(q.kind==='long')k=LO[q.s]; else k=q.s==='ں'?'ن':q.s==='۾'?'م':q.s;
  const c=CLS.indexOf(k); if(c<1)return none; at.push(ids.length); ids.push(c); }
 const a=Math.max(0,Math.floor((x.a-20)/2)-3),b=Math.min(p.T,Math.ceil((x.b-20)/2)+6); if(b-a<ids.length+2)return none;
 const w=weigh(p,ids,a,b,1e-4,30);
 return x.ph.map((q:any,i:number)=>{ const z=w[at[i]]; if(!z)return {}; const me=CLS[ids[at[i]]],tw=TWIN[me]?CLS.indexOf(TWIN[me]):-1; let v=0; for(let k=1;k<V;k++)if(k!==tw&&(!v||z.sub[k]>z.sub[v]))v=k; return {ts:+z.sub[v].toFixed(2),tv:CLS[v],td:+z.del.toFixed(2),tl:tw>0?+z.sub[tw].toFixed(2):-60}; }); };
