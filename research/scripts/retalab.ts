import { readFileSync } from 'node:fs';
import { verse } from './lab.ts';
import { V } from '/rattil/src/lib/engine/align.ts';
const S='/work/ml/';
export type Clip=[id:number,s:number,a:number,w0:number,w1:number,label:string|null,who:string,land:string,golden:boolean,sex:string,age:string,secs:number];
export const clips: Clip[]=JSON.parse(readFileSync(S+'reta/index.json','utf8'));
const buf=(p:string)=>{const b=readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
const dir=process.env.RB??'r-int8';
export const open=(c:Clip)=>{const n=String(c[0]).padStart(4,'0');const lp=new Float32Array(buf(S+dir+'/'+n+'.lp'));return {post:{lp,T:lp.length/V},x:new Int16Array(buf(S+'reta/pcm/'+n+'.pcm')),ws:verse(c[1],c[2]).slice(c[3],c[4])};};
