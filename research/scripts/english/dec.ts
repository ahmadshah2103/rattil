// Reads from the stored encoder output: node dec.ts <part> <parts> <list folder>. One line per recording: before, and with the known words.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { crc32 } from 'node:zlib'; import * as ort from 'onnxruntime-web/wasm';
import { Ear } from '/rattil/src/lib/ear/ear.ts'; import { Reading } from '/rattil/src/lib/ear/reader.ts';
ort.env.wasm.numThreads=1;ort.env.logLevel='error';const [,,part,parts,dir]=process.argv,M='/rattil/public/model/',bytes=(f:string)=>{const b=readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length) as ArrayBuffer;};
const ear=await Ear.open(new Uint8Array(bytes(M+'english.onnx')),bytes(process.env.HEAD_FILE??M+'english.bin')),cfg:Record<string,[string[],number]>=JSON.parse(process.env.CFG!);
const L=readFileSync(`${dir}/list.jsonl`,'utf8').trim().split('\n').map(l=>JSON.parse(l)).filter(l=>!process.env.ONLY||new RegExp(process.env.ONLY,'i').test(l.text)).filter(l=>!process.env.HELD||crc32(String(l.who))%4===0).filter((_,i)=>i%+parts===+part),out:string[]=[];
for(const l of L){const f=`enc/${l.id}.f32`;if(!existsSync(f))continue;const x=new Float32Array(bytes(f)),h:Record<string,string>={};for(const [n,[names,b]] of Object.entries(cfg)){const r=new Reading(ear.reader,[],names,b);for(let i=0;i<x.length;i+=320)r.hear(x.subarray(i,i+320));h[n]=r.free();}out.push(JSON.stringify({id:l.id,text:l.text,h}));}
writeFileSync(`out/${process.env.TAG}-${dir==='.'?'allah':dir}-${part}.jsonl`,out.join('\n')+'\n');
