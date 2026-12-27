// All strengths in one pass, and what the large part heard: node multi.ts <dir> <part> <parts> <strengths> <names…>
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import * as ort from 'onnxruntime-web/wasm';
import { Ear } from '/rattil/src/lib/ear/ear.ts'; import { Reading } from '/rattil/src/lib/ear/reader.ts';
ort.env.wasm.numThreads=1;ort.env.logLevel='error';const [,,dir,part,parts,bs,...names]=process.argv,M='/rattil/public/model/',bytes=(f:string)=>{const b=readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length) as ArrayBuffer;};
const ear=await Ear.open(new Uint8Array(bytes(M+'english.onnx')),bytes(M+'english.bin')),L=readFileSync(dir+'/list.jsonl','utf8').trim().split('\n').map(l=>JSON.parse(l)),out:string[]=[];
for(const [i,l] of L.entries()){if(i%+parts!==+part||!existsSync(`${dir}/a/${l.id}.wav`))continue;const f=`enc/${l.id}.f32`,rs=bs.split(',').map(b=>new Reading(ear.reader,[],names,+b));let all:Float32Array;
 if(existsSync(f))all=new Float32Array(bytes(f));else{const x=Float32Array.from(new Int16Array(bytes(`${dir}/a/${l.id}.wav`),44),v=>v/32768),hs:Float32Array[]=[];ear.reset();ear.push(x);ear.push(new Float32Array(9600));while(await ear.step({hear:(h:Float32Array)=>{hs.push(h.slice());}} as any));all=new Float32Array(hs.length*320);hs.forEach((h,k)=>all.set(h,k*320));writeFileSync(f,new Uint8Array(all.buffer));}
 for(let t=0;t<all.length;t+=320)for(const r of rs)r.hear(all.subarray(t,t+320));out.push(JSON.stringify({id:l.id,who:l.who,text:l.text.toLowerCase(),h:Object.fromEntries(bs.split(',').map((b,k)=>[b,rs[k].free()]))}));}
writeFileSync(`out/${dir.replace(/\W/g,'')||'allah'}-${part}.jsonl`,out.join('\n')+'\n');
