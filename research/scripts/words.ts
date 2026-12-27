// every word with the weights of its sounds; in a second run one word of the text is replaced by another one of about the same length
// node words.ts <lab|unl|pro|st2|qdat> <part> <parts> <out> [every nth clip]
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { weigh } from '/rattil/src/lib/engine/weigh.ts'; import { judge, probe } from './lib/engine/judge.ts'; import { V } from './lib/engine/align.ts';
import { index, clip, verse } from '../lab.ts'; import { clips, open } from '../retalab.ts';
const S='/work/ml/';const [,,set,part,parts,out,nth='1']=process.argv;
let seed=5+ +part;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
const buf=(p:string)=>{const b=readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
let jobs:(()=>any)[]=set==='lab'||set==='unl'?clips.filter(c=>set==='lab'?c[5]==='correct'||c[5]==='in_correct':!c[5]).map(c=>()=>{const o=open(c);return {id:'r'+c[0],label:c[5]??'none',who:c[6],post:o.post,x:o.x,ws:o.ws};})
 :set==='st2'?(JSON.parse(readFileSync(S+'st2/index.json','utf8')) as string[]).map(k=>()=>{const m=/__(\d{3})(\d{3})$/.exec(k)!;const lp=new Float32Array(buf(S+'st2/'+k+'.lp'));return {id:k,label:'st2',who:k,post:{lp,T:lp.length/V},x:new Int16Array(buf(S+'st2/'+k+'.pcm')),ws:verse(+m[1],+m[2])};})
 :index.filter(x=>x[0].startsWith('qdat')===(set==='qdat')).map((k,n)=>()=>{const c=clip(k[0]);const m=/__(\d{3})(\d{3})$/.exec(k[0]);return {id:k[0],label:set==='qdat'?'q'+n:'pro',who:k[0],post:c.post,x:c.x,ws:set==='qdat'?verse(5,109).slice(-8):verse(+m![1],+m![2])};});
jobs=jobs.filter((_,i)=>i%+nth===0);
const pool:any[]=[];for(const [s,n] of [[36,83],[55,78],[67,30],[56,96],[18,60]])for(let a=1;a<=n;a++)pool.push(...verse(s,a).slice(1,-1));
writeFileSync(out,'');const T0=Date.now();let n=0;
const run=(j:any,ws:any,only=-1)=>{const by=new Map<number,number[]>();
 probe.fn=(x)=>{const w=weigh(j.post,x.ph,x.spots,x.a,x.b);const N=x.ph.length;for(const z of x.r.words){const l:number[]=[];for(let i=z.p0;i<z.p1;i++){const p=x.ph[i],nk=x.ph[i+1]?.kind;if(p.kind==='bounce'||p.kind==='sakt')continue;if(w[i].other===''&&(i===N-1||nk==='bounce'||nk==='long'))l.push(-99);else l.push(+w[i].by.toFixed(1));}by.set(z.w,l);}};
 const r=judge(ws,j.post,j.x);return r.words.filter(w=>only<0||w.w===only).map(w=>({id:j.id,L:j.label,who:j.who,w:w.w,nw:ws.length,st:w.status,old:w.letters.length,by:by.get(w.w)??[],m:only<0?0:1,fit:+r.fit.toFixed(2)}));};
for(let i=+part;i<jobs.length;i+=+parts){if(Date.now()-T0>52000){console.log('stopped at',i,'of',jobs.length);break;}const j=jobs[i]();n++;let text=run(j,j.ws).map(q=>JSON.stringify(q)).join('\n')+'\n';
 if(j.ws.length>1)for(let m=0;m<2;m++){const w=Math.floor(rnd()*j.ws.length),old=j.ws[w],L=old.clusters.length;const c=pool.filter(p=>Math.abs(p.clusters.length-L)<=1&&p.clusters.filter((z:any,k:number)=>old.clusters.some((y:any)=>y.base===z.base)).length<=L*0.34);if(!c.length)continue;const nw=structuredClone(j.ws);nw[w]=structuredClone(c[Math.floor(rnd()*c.length)]);text+=run(j,nw,w).map(q=>JSON.stringify(q)).join('\n')+'\n';}
 appendFileSync(out,text);}
console.log(set,part,'clips',n,((Date.now()-T0)/1000).toFixed(0)+' s');
