// Recordings in which the pace changes in the middle: node stretch.ts <pro|reta> <part> <parts> <first factor> <second factor> <count>. What the model hears of them is kept.
import { execFileSync } from 'node:child_process'; import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { nativeModel } from '/rattil/research/scripts/nat.ts'; import { MelStream } from '/rattil/src/lib/engine/mel.ts'; import { judge } from '/rattil/src/lib/engine/judge.ts'; import { V } from '/rattil/src/lib/engine/align.ts';
import { clips, open } from '../retalab.ts'; import { verse } from '../lab.ts';
const [,,set,part,parts,f1,f2,count]=process.argv,S='/work/ml/',real=await nativeModel();
const buf=(p:string)=>{const b=readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
const list=(set==='reta'?clips.filter(c=>c[5]==='correct'&&c[4]-c[3]>=4).map(c=>({id:'reta'+c[0],get:()=>open(c)})):JSON.parse(readFileSync(S+'st2/index.json','utf8')).map((n:string)=>{const m=/__(\d{3})(\d{3})/.exec(n)!;return {id:n,get:()=>{const lp=new Float32Array(buf(S+'st2/'+n+'.lp'));return {ws:verse(+m[1],+m[2]),post:{lp,T:lp.length/V},x:new Int16Array(buf(S+'st2/'+n+'.pcm'))};}};})) as {id:string;get:()=>any}[];
const fits=(o:any)=>o.x.length>16000*3.5&&o.x.length<16000*20&&o.ws.length>=4;
// evenly over the list
const step=Math.max(1,Math.floor(list.length/+count)),mine=list.filter((_,i)=>i%step===0).filter((_,i)=>i%+parts===+part);
const tempo=(x:Int16Array,f:number)=>{if(f===1)return x;const o=execFileSync('ffmpeg',['-v','error','-f','s16le','-ar','16000','-ac','1','-i','-','-af',`atempo=${f}`,'-f','s16le','-'],{input:Buffer.from(x.buffer,x.byteOffset,x.byteLength),maxBuffer:1e8});return new Int16Array(o.buffer.slice(o.byteOffset,o.byteOffset+(o.length&~1)));};
let n=0;for(const it of mine){const o=it.get();if(!fits(o))continue;const k=`pcm/${it.id}_${f1}_${f2}`;if(existsSync(k+'.lp')){n++;continue;}
 const r=judge(o.ws,o.post,o.x),mid=o.x.length/32000;const cand=r.words.filter(w=>w.w>0&&w.t0>0);if(!cand.length)continue;const c=cand.reduce((a,b)=>Math.abs(b.t0-mid)<Math.abs(a.t0-mid)?b:a),at=Math.round(c.t0*16000);
 const a=tempo(o.x.slice(0,at),+f1),b=tempo(o.x.slice(at),+f2),y=new Int16Array(a.length+b.length);y.set(a);y.set(b,a.length);
 const m=new MelStream(),z=Float32Array.from(y,v=>v/32768);m.push(z);m.push(new Float32Array(400));const {lp,T}=await real(m,0,Math.floor(z.length/160)&~1);
 writeFileSync(k+'.pcm',Buffer.from(y.buffer));writeFileSync(k+'.lp',Buffer.from(lp.buffer,lp.byteOffset,T*V*4));writeFileSync(k+'.json',JSON.stringify({id:it.id,set,cut:c.w,f1:+f1,f2:+f2}));n++;}
console.log(set,f1,f2,part,n);
