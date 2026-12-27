import { readFileSync, existsSync } from 'node:fs'; import { weigh, V } from '../ml/llr2.ts';
const S='/work/til/post/';
const T45=[...'ءهعحغخقكجشيضلɫرʀنمتدطسزصثذظفبوŋɱaiuāīū§QTBJD'];
const POOL:Record<string,string>={'ɫ':'ل','ʀ':'ر','ŋ':'ن','ɱ':'م','Q':'ق','T':'ط','B':'ب','J':'ج','D':'د'};
export const CLS=['']; const to=[0]; for(const c of T45){ if(c==='§'){to.push(0);continue;} const k=POOL[c]??c; let i=CLS.indexOf(k); if(i<0){CLS.push(k);i=CLS.length-1;} to.push(i); }
if(CLS.length!==V)throw new Error('classes '+CLS.length);
const SH:Record<string,string>={'\u064E':'a','\u064F':'u','\u0650':'i'},LO:Record<string,string>={'\u064E':'ā','\u064F':'ū','\u0650':'ī','ا':'ā','ۥ':'ū','ۦ':'ī'},TWIN:Record<string,string>={a:'ā',i:'ī',u:'ū','ā':'a','ī':'i','ū':'u'};
let key='',P:any=null;
const post=(id:string)=>{ if(id===key)return P; key=id; const f=S+id+'.f32'; if(!existsSync(f))return P=null; const b=readFileSync(f),x=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),T=x.length/45,lp=new Float32Array(T*V);
 for(let t=0;t<T;t++){ const s=new Float64Array(V); for(let v=0;v<45;v++)s[to[v]]+=Math.exp(x[t*45+v]); for(let v=0;v<V;v++)lp[t*V+v]=Math.log(Math.max(s[v],1e-30)); } return P={lp,T}; };
/** Seconds of sound that Tilawa has heard at a moment: it takes them in steps of 0.32 s, and looks 0.05 s ahead. */
export const avail=(now:number)=>Math.max(0,Math.floor((now-0.05)/0.32)*0.32);
/** Like `til`, but live: only what had been said by `now`. */
export const second=(id:string,ph:any[],from:number,to:number,now:number):any[]=>{ const none=ph.map(()=>({})); const p=post(id); if(!p)return none; const ids:number[]=[],at:number[]=[];
 for(let i=0;i<ph.length;i++){ const q=ph[i],pr=ph[i-1],nx=ph[i+1]; let k='';
  if(q.kind==='long'&&pr?.kind==='vowel'){at.push(ids.length-1);continue;}
  if(q.kind==='bounce'||'ؙۜ'.includes(q.s)){at.push(ids.length-1);continue;}
  if(q.kind==='vowel')k=nx?.kind==='long'?LO[q.s]:SH[q.s]; else if(q.kind==='long')k=LO[q.s]; else k=q.s==='ں'?'ن':q.s==='۾'?'م':q.s;
  const c=CLS.indexOf(k); if(c<1)return none; at.push(ids.length); ids.push(c); }
 const a=Math.max(0,Math.floor((from-20)/2)-3),b=Math.min(p.T,Math.floor(avail(now)/0.04),Math.ceil((to-20)/2)+6); if(b-a<ids.length+2)return none;
 const w=weigh(p,ids,a,b,1e-4,30);
 return ph.map((q:any,i:number)=>{ const z=w[at[i]]; if(!z)return {}; const me=CLS[ids[at[i]]],tw=TWIN[me]?CLS.indexOf(TWIN[me]):-1; let v=0; for(let k=1;k<V;k++)if(k!==tw&&(!v||z.sub[k]>z.sub[v]))v=k; return {ts:+z.sub[v].toFixed(2),tv:CLS[v],td:+z.del.toFixed(2),tl:tw>0?+z.sub[tw].toFixed(2):-60}; }); };

/** Tilawa's sign for each sound, as `second` takes them. */
export const signs=(ph:any[]):number[]=>{const ids:number[]=[];for(let i=0;i<ph.length;i++){const q=ph[i],pr=ph[i-1],nx=ph[i+1];let k='';if(q.kind==='long'&&pr?.kind==='vowel')continue;if(q.kind==='bounce'||'ؙۜ'.includes(q.s))continue;
 if(q.kind==='vowel')k=nx?.kind==='long'?LO[q.s]:SH[q.s];else if(q.kind==='long')k=LO[q.s];else k=q.s==='ں'?'ن':q.s==='۾'?'م':q.s;const c=CLS.indexOf(k);if(c>0)ids.push(c);}return ids;};
/** How much better the best free reading of what was said from row `from` on explains it than this text does, as far as it had come by `now`. In nats; about 0 when just this was said. */
export const gap=(id:string,ph:any[],from:number,now:number):{gap:number;at:number;of:number}|null=>{const p=post(id);if(!p)return null;const ids=signs(ph),a=Math.max(0,Math.floor((from-20)/2)-2),b=Math.min(p.T,Math.floor(avail(now)/0.04));if(b-a<3||!ids.length)return null;
 const N=ids.length,S2=2*N+1;let A=new Float64Array(S2).fill(-1e9),free=0;const E=(t:number,v:number)=>Math.max(-9,p.lp[t*V+v]);
 for(let t=a;t<b;t++){let m=-99;for(let v=0;v<V;v++)m=Math.max(m,p.lp[t*V+v]);free+=Math.max(-9,m);const n=new Float64Array(S2).fill(-1e9),bl=E(t,0);
  for(let s=0;s<S2;s++){let x=A[s];if(t===a)x=s<2?0:-1e9;else{if(s)x=Math.max(x,A[s-1]);if(s%2&&s>1&&ids[s>>1]!==ids[(s>>1)-1])x=Math.max(x,A[s-2]);}n[s]=x+(s%2?E(t,ids[s>>1]):bl);}A=n;}
 let best=-1e9,at=0;for(let s=0;s<S2;s++)if(A[s]>best){best=A[s];at=(s+1)>>1;}return {gap:free-best,at,of:N};};
