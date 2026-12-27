// How well a recitation by heart is minded: node sim.ts <pro|reta> <part> <parts> [limit]
// Every recording is heard live, once with its own words and then with words that differ in one place.
import { execFileSync } from 'node:child_process'; import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { nativeModel } from '/rattil/research/scripts/nat.ts'; import { Session } from '/rattil/src/lib/engine/live.ts'; import { spell, words, type Word } from '/rattil/src/lib/tajweed/text.ts'; import { timeOf } from '/rattil/src/lib/engine/align.ts'; import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts';
import { verse } from '../lab.ts'; import { clips } from '../retalab.ts';
const [,,set,part='0',parts='1',limit='999']=process.argv,S='/work/';
const real=await nativeModel();
const PC=S+'heart/pcm/';mkdirSync(PC,{recursive:true});
const wav=(f:string)=>{const k=PC+f.slice(S.length).replace(/[^\w-]/g,'_');if(existsSync(k)){const b=readFileSync(k);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));}const b=execFileSync('ffmpeg',['-v','error','-i',f,'-ac','1','-ar','16000','-f','f32le','-'],{maxBuffer:1e9});writeFileSync(k,b);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
type Task={id:string;ws:Word[];first:number[];x:Float32Array;land?:string};
const p3=(n:number)=>String(n).padStart(3,'0'),tasks:(()=>Task|null)[]=[];
const noise=(y:Float32Array)=>{let q=9;for(let i=0;i<y.length;i++){q=(q*16807)%2147483647;y[i]+=(q/2147483647-.5)*0.001;}return y;};
const join=(vs:Word[][])=>{const text=vs.map(spell),ws:Word[]=[],first:number[]=[];text.forEach((t)=>{const w=words(t),f=ws.length;ws.push(...w);w.forEach(()=>first.push(f));});for(let i=0;i+1<ws.length;i++)ws[i].next=ws[i+1].text;return {ws,first};};
if(set==='pro'){
 const list:[string,number,number,number][]=[];
 for(const r of ['Husary_64kbps','Minshawy_Murattal_128kbps','Alafasy_64kbps','Khaalid_Abdullaah_al-Qahtaanee_192kbps','Husary_Muallim_128kbps'])for(const [s,a,b] of [[93,1,11],[98,1,5],[90,1,20],[89,15,24],[84,1,15],[80,1,23],[97,1,5],[91,1,15],[100,1,11],[82,1,12]])list.push([r,s,a,b]);
 for(const [r,s,a,b] of list)tasks.push(()=>{const xs=[new Float32Array(6400)],vs:Word[][]=[];for(let v=a;v<=b;v++){const f=`${S}audio/${r}/${p3(s)}${p3(v)}.mp3`;if(!existsSync(f))return null;xs.push(wav(f));vs.push(verse(s,v));}xs.push(new Float32Array(16000*2));const y=new Float32Array(xs.reduce((n,z)=>n+z.length,0));let o=0;for(const z of xs){y.set(z,o);o+=z.length;}return {id:`${r} ${s}:${a}-${b}`,...join(vs),x:noise(y)};});
} else for(const c of clips.filter(c=>c[5]===(process.env.LABEL??'correct')))tasks.push(()=>{const n=String(c[0]).padStart(4,'0'),b=readFileSync(`${S}ml/reta/pcm/${n}.pcm`),i16=new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),y=new Float32Array(i16.length+16000);for(let i=0;i<i16.length;i++)y[i]=i16[i]/32768;return {id:`reta ${n} ${c[1]}:${c[2]}`,...join([verse(c[1],c[2]).slice(c[3],c[4])]),x:noise(y)};});
const DIR=S+'heart/heard/';mkdirSync(DIR,{recursive:true});
const loadCache=(id:string)=>{const f=DIR+id.replace(/[^\w-]/g,'_'),m=new Map<string,any>();if(existsSync(f+'.json')){const ix=JSON.parse(readFileSync(f+'.json','utf8')),b=readFileSync(f+'.bin'),lp=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));for(const [k,o,T] of ix)m.set(k,{lp:lp.subarray(o,o+T*(lp.length/ix.reduce((a:number,x:any)=>a+x[2],0))),T});(m as any).was=m.size;}return m;};
const saveCache=(id:string,m:Map<string,any>)=>{if(m.size===(m as any).was)return;const f=DIR+id.replace(/[^\w-]/g,'_');let n=0;const ix:any[]=[];for(const [k,h] of m){ix.push([k,n,h.T]);n+=h.lp.length;}const all=new Float32Array(n);let o=0;for(const h of m.values()){all.set(h.lp,o);o+=h.lp.length;}writeFileSync(f+'.bin',Buffer.from(all.buffer));writeFileSync(f+'.json',JSON.stringify(ix));};
const alertOf=(kind:string,gain:number)=>{const n=16000*0.45|0,y=new Float32Array(n);const env=(t:number,d:number)=>t<0||t>d?0:Math.min(1,t/0.012)*Math.exp(-5*Math.max(0,t-0.012)/(d-0.012));
 if(kind!=='buzz')for(let i=0;i<n;i++){const t=i/16000;const tri=(hz:number)=>{let v=0;for(let h=1;h<=11;h+=2)v+=(h%4===1?1:-1)*Math.sin(2*Math.PI*hz*h*t)/(h*h);return v*8/Math.PI**2;};y[i]+=gain*(tri(523)*env(t-0.02,0.22)+tri(392)*env(t-0.15,0.22));}
 if(kind!=='tone')for(let i=0;i<n;i++){const t=i/16000,on=t<0.08||(t>=0.15&&t<0.23)?1:0;let v=0;for(let h=1;h<=9;h++)v+=Math.sin(2*Math.PI*165*h*t+h)/h**0.8;y[i]+=gain*0.5*on*v;}
 return y;};
async function run(ws:Word[],first:number[],x:Float32Array,cache:Map<string,any>){
 let clock=0,sent=0;const hear=async(m:any,a:number,b:number)=>{clock+=((b-a+80)*0.41+3)/1000;const k=a+'/'+b;let h=cache.get(k);if(!h)cache.set(k,h=await real(m,a,b));return {lp:h.lp.slice(),T:h.T};};
 const q:any=new Session(ws,hear as any,DEFAULT_WAY,undefined,{free:[],first:0,heads:[]}),out:any[]=[],known=new Set<string>();let last:any[]=[];let js=0,n=0,far=-1;const when:number[]=[],shown:number[]=[];
 for(;;){const t=Math.max(clock,sent/16000+0.02);if(t>x.length/16000)break;const upto=Math.floor(t*16000);q.push(x.subarray(sent,upto));sent=upto;clock=t;if(!q.due())continue;const t0=performance.now(),L=await q.listen();js+=performance.now()-t0;n++;if(L.word>far){for(let w=far+1;w<=L.word;w++)when[w]=clock;far=L.word;}for(const w of L.said)shown[w]??=clock;for(const s of L.slips??[]){const k=s.w+s.kind+s.t;if(!known.has(k)){known.add(k);out.push({...s,now:clock});}}last=L.slips??[];}
 for(const o of out)o.end=last.some((s:any)=>s.w===o.w&&s.kind===o.kind&&s.t===o.t&&!s.mended);
 return {slips:out,visits:q.tracker.trace().visits,js:js/n,when,shown};
}
let seed=77;const rnd=(n:number)=>{seed=(seed*48271)%2147483647;return seed%n;};
const pool=[...Array(37)].flatMap((_,k)=>verse(78+k,1).concat(verse(78+k,2))).map(w=>w.text).concat(verse(2,255).map(w=>w.text),verse(2,282).map(w=>w.text));
const bare=(t:string)=>t.replace(/[^\u0621-\u063A\u0641-\u064A\u0671]/g,'');
let k=0,done=0;const lines:string[]=[];
for(const make of tasks){if(k++%+parts!==+part||done>=+limit)continue;const t=make();if(!t)continue;done++;const cache=loadCache(t.id);
 if(process.env.ALERT){const [kind,db]=process.env.ALERT.split(':');const clean=await run(t.ws,t.first,t.x,loadCache(t.id));let e=0,m=0;for(const v of t.x){if(Math.abs(v)>0.01){e+=v*v;m++;}}const lvl=Math.sqrt(e/Math.max(1,m)),z=alertOf(kind,lvl*Math.SQRT2*10**(+db/20)),at=clean.visits.filter((_:any,i:number)=>i%4===2).map((v:any)=>Math.floor(timeOf(v.b)*16000+16000*0.35));for(const o of at)for(let i=0;i<z.length&&o+i<t.x.length;i++)t.x[o+i]+=z[i];cache.clear();(cache as any).was=0;t.id+=' '+process.env.ALERT;(t as any).alerts=at.length;}
 const base=await run(t.ws,t.first,t.x,cache),V=new Map<number,[number,number]>();for(const v of base.visits)V.set(v.w,[timeOf(v.a),timeOf(v.b)]);
 const secs=t.x.length/16000;lines.push(JSON.stringify({id:t.id,kind:'right',n:t.ws.length,secs,js:+base.js.toFixed(2),seen:V.size,shown:[...V].map(([w,[a,b]])=>base.shown[w]===undefined?null:[+(base.shown[w]-a).toFixed(2),+(base.shown[w]-b).toFixed(2)]),slips:base.slips.map((s:any)=>({...s,word:t.ws[s.w]?.text}))}));
 const N=t.ws.length;if(process.env.ALERT){console.log(t.id,'alerts',(t as any).alerts,'said',base.shown.filter((x:any)=>x!==undefined).length,'of',t.ws.length,'slips',base.slips.map((s:any)=>t.ws[s.w]?.text+' '+s.kind).join(', '));continue;}if(N<4){saveCache(t.id,cache);continue;}
 const alter=(kind:string,p:number,text:string[],firsts:number[])=>{const ws=text.flatMap(x=>words(x));for(let i=0;i+1<ws.length;i++)ws[i].next=ws[i+1].text;return ws;};
 const texts=t.ws.map(w=>spell([w]));
 for(const kind of (process.env.KINDS??'skipped,other,added,letter').split(','))for(let z=0;z<(set==='pro'?3:1);z++){
  let p=1+rnd(N-2),tx=[...texts],fi=[...t.first],lost=false;
  const say=pool[rnd(pool.length)];
  let more=0;
  if(kind==='verse'){const starts=[...new Set(t.first)].filter(f=>f>0);if(!starts.length)continue;p=starts[rnd(starts.length)];const v=[[2,8],[2,21],[3,8],[2,153],[2,164],[59,18],[33,41],[2,44]][rnd(8)] as [number,number],e=verse(v[0],v[1]).map(w=>spell([w])).slice(0,30);more=e.length;tx.splice(p,0,...e);}
  else if(kind==='skipped'){tx.splice(p,0,say);fi=fi.map((f,i)=>f>p?f+1:f);fi.splice(p,0,fi[p]>p?fi[p]-1:fi[p]);if(t.first[p]===p){fi=[];let f=0;const bases=[...new Set(t.first)];for(let i=0;i<tx.length;i++){const o=i<p?i:i-1;if(i!==p&&bases.includes(o)&&(i<p||i>p))f=i;fi.push(f);}}}
  else if(kind==='other'){let c=say,g=0;while((Math.abs(bare(c).length-bare(t.ws[p].text).length)>2||bare(c)===bare(t.ws[p].text))&&g++<200)c=pool[rnd(pool.length)];tx[p]=c;}
  else if(kind==='added'){tx.splice(p,1);fi=fi.filter((_,i)=>i!==p).map((f)=>f>p?f-1:f);}
  else {// one letter: ya and ta at the beginning, or the last vowel
   const c=t.ws.map((w,i)=>[i,w.text] as const).filter(([i,w])=>i>0&&i<N-1&&/^(وَ|فَ)?[يت][\u064E\u064F]/.test(w));if(!c.length){lost=true;}else{const [i,w]=c[rnd(c.length)];p=i;tx[i]=texts[i].replace(/^((?:وَ|فَ)?)([يت])/,(_,a,b)=>a+(b==='ي'?'ت':'ي'));}}
  if(lost)continue;
  const ws=alter(kind,p,tx,fi),r=await run(ws,fi,t.x,cache);const [a0,b0]=V.get(p)??[NaN,NaN];const at=kind==='skipped'||kind==='verse'?a0:b0;
  if(kind==='verse'){const mine=r.slips.filter((s:any)=>s.w>=p&&s.w<p+more),rest=r.slips.filter((s:any)=>s.w<p||s.w>=p+more);lines.push(JSON.stringify({id:t.id,kind,p,n:more,hit:mine.length>0,exact:mine.length===more,all:mine.length,delay:mine.length?+(mine[0].now-at).toFixed(2):null,others:rest.map((s:any)=>({...s,word:ws[s.w]?.text}))}));continue;}
  const hit=r.slips.find((s:any)=>Math.abs(s.w-p)<=1&&s.now>=a0-0.6&&s.now<b0+8),others=r.slips.filter((s:any)=>s!==hit&&!(Math.abs(s.w-p)<=1));
  lines.push(JSON.stringify({id:t.id,kind,p,word:ws[p]?.text,said:t.ws[p].text,hit:!!hit,exact:hit?.w===p,as:hit?.kind,delay:hit?+(hit.now-at).toFixed(2):null,others:others.map((s:any)=>({...s,word:ws[s.w]?.text}))}));
 }
 saveCache(t.id,cache);
}
writeFileSync(`${process.env.OUT??'out'}-${set}-${part}.jsonl`,lines.join('\n')+'\n');
