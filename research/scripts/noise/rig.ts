// Plays recordings to the listening of the recite page, as the app does it, and notes what it makes of them.
// node rig.ts <list> <part> <parts> <out>   Each line of the list: name, file, surah, verse, gain in dB, room noise in dB below full scale
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { nativeModel } from '/work/native/nat.ts';
import { Rounds } from '/rattil/src/lib/engine/rounds.ts'; import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts'; import { words } from '/rattil/src/lib/tajweed/text.ts';
import { refuge } from '/rattil/src/lib/heart.ts'; import { idx, setQuran, wordsOf } from '/rattil/src/lib/quran.ts'; import { orderFrom } from '/rattil/src/lib/spot.ts';
setQuran(JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8')));
const [,,list,part,parts,out]=process.argv,real=await nativeModel('/rattil/public/model/tajweed-v2-int7.onnx');
const FREE=[words(refuge()),wordsOf(0)];
const load=(f:string)=>{const b=readFileSync(f);return f.endsWith('.pcm')?Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~1))),v=>v/32768):new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~3)));};
// What is known at each pass, to try other rules on it later.
const V=43;
const probe=(R:any,t:number)=>{const s=R.s,tr=s.track,at=R.where(),lp=s.lp,all=s.heard(0);if(!at||!tr.visits.length)return [t,R.begun?1:0,0];
 const a0=tr.visits[at.from].a,since=all.filter((h:any)=>h.a>=a0),ok=since.filter((h:any)=>h.ok);
 // how surely the sounds that fit were heard, and how much of the loud time since then has any sound in it
 let conf=0;for(const h of ok){let m=-9;for(let r=h.a;r<h.b;r++)m=Math.max(m,lp[r*V+h.id]);conf+=m;}
 let loud=0,rows=0;for(let r=a0;r<s.T;r++){rows++;}
 return [t,R.begun?1:0,1,at.k-R.k,at.fits?1:0,at.sounds,since.length,+(R.s.lead(R.own.a,R.own.b)).toFixed(1),+(conf/Math.max(1,ok.length)).toFixed(2),rows,+tr.visits.length,+s.quiet.toFixed(2),s.voice.clear?1:0,all.length,all.filter((h:any)=>h.ok).length,+(R.s.lead(0,R.s.ws.length)).toFixed(1)];};
let k=0;const lines=readFileSync(list,'utf8').trim().split('\n').map(x=>x.split('\t')),done=new Set(existsSync(out)?readFileSync(out,'utf8').trim().split('\n').map(x=>JSON.parse(x).key):[]);
for(const [name,file,s,a,gain,room,lead='1.5',tail='5'] of lines){
 const key=[name,s,a,gain].join('|');if(k++%+parts!==+part||done.has(key))continue;
 const y=load(file).subarray(0,16000*25),L=Math.round(+lead*16000),x=new Float32Array(L+y.length+Math.round(+tail*16000)),g=10**(+gain/20),r=10**(+room/20)*1.7;let q=9;
 for(let i=0;i<x.length;i++){q=(q*16807)%2147483647;x[i]=(q/2147483647*2-1)*r;}
 for(let i=0;i<y.length;i++)x[L+i]=Math.max(-1,Math.min(1,x[L+i]+y[i]*g));
 const o=orderFrom([idx(+s,+a),0],()=>undefined),vs=o.verses.map(({text,before:b,opens,was}:any)=>{const own=words(text),bas=b?words(b):[];return {ws:[...bas,...own],before:bas.length,opens,was};});
 const R:any=new Rounds(vs,o.k,real as any,DEFAULT_WAY,undefined,FREE);const lit:any[]=[],over:any[]=[];let last='',busy=0,passes=0;const trail:any[]=[];
 for(let i=0;i<x.length;i+=960){R.push(x.subarray(i,i+960));if(!R.due())continue;passes++;const z=await R.listen(),t=+((i+960)/16000).toFixed(2);
  for(const v of z.over)over.push({t,k:v.k-o.k,part:v.part,fit:+v.result.fit.toFixed(2),st:v.result.words.map((w:any)=>w.status[0]).join('')});
  if(R.begun||z.lost>=0||R.s.track.at)trail.push(probe(R,t));const at=z.live.word<0?'':`${z.k-o.k}/${z.live.word}`;if(at&&at!==last)lit.push([t,at]);if(at)busy++;last=at;}
 for(const v of await R.finish())over.push({t:+(x.length/16000).toFixed(2),k:v.k-o.k,part:v.part,fit:+v.result.fit.toFixed(2),st:v.result.words.map((w:any)=>w.status[0]).join('')});
 appendFileSync(out,JSON.stringify({key,name,s:+s,a:+a,gain:+gain,secs:+(y.length/16000).toFixed(1),passes,lit,over,trail})+'\n');
}
