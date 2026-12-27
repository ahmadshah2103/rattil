// every sound with the old verdict and the new weight; some sounds of the text changed, some added (= left out by the reciter)
// node sites2.ts <lab|unl|pro|st2|qdat> <part> <parts> <out> [changes per clip] [every nth clip]
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { weigh } from '/rattil/src/lib/engine/weigh.ts'; import { judge, probe } from './lib/engine/judge.ts'; import { V } from './lib/engine/align.ts';
import { index, clip, verse } from '../lab.ts'; import { clips, open } from '../retalab.ts';
const S='/work/ml/';const [,,set,part,parts,out,muts='4',nth='1']=process.argv;
const TW:Record<string,string[]>={'س':['ص','ث'],'ص':['س'],'ت':['ط','د'],'ط':['ت'],'د':['ض','ت'],'ض':['د','ظ'],'ه':['ح'],'ح':['ه','خ'],'ك':['ق'],'ق':['ك','غ'],'ث':['س'],'ذ':['ز','د'],'ز':['ذ','س'],'ع':['ء'],'غ':['خ','ق'],'خ':['ح','غ'],'ظ':['ذ','ض'],'ف':['ب'],'ب':['ف','م'],'ل':['ر','ن'],'ر':['ل','غ'],'م':['ن','ب'],'ن':['م','ل'],'ش':['س'],'ج':['ش','د'],'و':['ف'],'ي':['ج'],'ء':['ع','ه']};
const VS=['\u064E','\u064F','\u0650'],CS='عحهءرلنقكدتسبم';const vow=(s:string)=>VS.includes(s);
let seed=17+ +part;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;const pick=<T,>(a:ArrayLike<T>)=>a[Math.floor(rnd()*a.length)];
const buf=(p:string)=>{const b=readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
type Job={id:string,label:string,who:string,post:any,x:Int16Array,ws:any};
let jobs:(()=>Job)[]=set==='lab'||set==='unl'?clips.filter(c=>set==='lab'?c[5]==='correct'||c[5]==='in_correct':!c[5]).map(c=>()=>{const o=open(c);return {id:'r'+c[0],label:c[5]??'none',who:c[6],post:o.post,x:o.x,ws:o.ws};})
 :set==='st2'?(JSON.parse(readFileSync(S+'st2/index.json','utf8')) as string[]).map(k=>()=>{const m=/__(\d{3})(\d{3})$/.exec(k)!;const lp=new Float32Array(buf(S+'st2/'+k+'.lp'));return {id:k,label:'st2',who:k.split('__')[0],post:{lp,T:lp.length/V},x:new Int16Array(buf(S+'st2/'+k+'.pcm')),ws:verse(+m[1],+m[2])};})
 :index.filter(x=>x[0].startsWith('qdat')===(set==='qdat')).map((k,n)=>()=>{const c=clip(k[0]);const m=/__(\d{3})(\d{3})$/.exec(k[0]);return {id:k[0],label:set==='qdat'?'q'+n:'pro',who:set==='qdat'?'q'+n:k[0].split('__')[0],post:c.post,x:c.x,ws:set==='qdat'?verse(5,109).slice(-8):verse(+m![1],+m![2])};});
jobs=jobs.filter((_,i)=>i%+nth===0);
writeFileSync(out,'');const T0=Date.now();let n=0;
type Mut={t:'sub'|'ins',w:number,k:number,s:string,was:string};
const run=(j:Job,mut:Mut|null)=>{const rows:any[]=[];let bp=0;
 probe.mut=mut?(r)=>{const z=r.words.find(q=>q.w===mut.w);if(!z)return r;const at=z.p0+mut.k;if(r.phones[at]?.s!==mut.was)return r;
   if(mut.t==='sub')return {...r,phones:r.phones.map((p,i)=>i===at?{...p,s:mut.s}:p)};
   const sh=(v:number)=>v>at?v+1:v;return {...r,phones:[...r.phones.slice(0,at+1),{...r.phones[at],s:mut.s,kind:vow(mut.s)?'vowel':'cons'} as any,...r.phones.slice(at+1)],words:r.words.map(q=>({...q,p0:sh(q.p0),p1:sh(q.p1)})),holds:r.holds.map(h=>({...h,p0:sh(h.p0),p1:sh(h.p1)}))};}:null;
 probe.fn=(x)=>{const w=weigh(j.post,x.ph,x.spots,x.a,x.b);
  x.ph.forEach((p:any,i:number)=>{const z=x.r.words.find((q:any)=>q.w===p.w)??{p0:0};const k=i-z.p0;if(mut&&!(p.w===mut.w&&k===mut.k+(mut.t==='ins'?1:0)&&p.s===mut.s))return;
   rows.push({id:j.id,L:j.label,who:j.who,bp,i,n:x.ph.length,w:p.w,k,c:p.c,s:p.s,kind:p.kind,prev:x.ph[i-1]?.s??'',next:x.ph[i+1]?.s??'',nk:x.ph[i+1]?.kind??'',p:+x.ev[i].p.toFixed(4),o:w[i].other,by:+w[i].by.toFixed(2),m:mut?.t??'',was:mut?.was??''});});bp++;};
 const r=judge(j.ws,j.post,j.x);for(const q of rows){const wr=r.words[q.w];q.st=wr?.status;q.old=wr?.letters.some((l:any)=>l.c===q.c&&l.expected===q.s)?1:0;}
 return rows;};
let i=+part;for(;i<jobs.length;i+=+parts){if((Date.now()-T0)>52000){console.log('stopped at',i,'of',jobs.length);break;}
 const j=jobs[i]();const base=run(j,null);n++;let text=base.map(q=>JSON.stringify(q)).join('\n')+'\n';
 const ok=base.filter(q=>(q.kind==='cons'||q.kind==='vowel')&&q.by<-4);// clearly said as written, so that a changed text is truly wrong there
 for(let m=0;m<+muts&&ok.length;m++){const q=pick(ok);let mut:Mut;
  if(rnd()<0.3){const x=base.find(z=>z.bp===q.bp&&z.i===q.i+1);if(!x||x.kind!=='cons')continue;const s=q.kind==='vowel'?pick(CS):pick(VS);if(s===q.s||s===x.s)continue;mut={t:'ins',w:q.w,k:q.k,s,was:q.s};}
  else{const s=q.kind==='vowel'?pick(VS.filter(v=>v!==q.s)):pick(TW[q.s]??[]);if(!s||s===q.prev||s===q.next)continue;mut={t:'sub',w:q.w,k:q.k,s,was:q.s};}
  for(const z of run(j,mut))text+=JSON.stringify(z)+'\n';}
 appendFileSync(out,text);}
console.log(set,part,'clips',n,((Date.now()-T0)/1000).toFixed(0)+' s');
