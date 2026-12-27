// lines "surah ayah from to" -> the sounds of these words when one stops after the last: numbers, kinds, words
import { readFileSync, writeFileSync } from 'node:fs'; import { words, splitBasmala, type Word } from '/rattil/src/lib/tajweed/text.ts'; import { read } from '/rattil/src/lib/tajweed/phonetize.ts'; import { SYMBOL_ID } from '/rattil/src/lib/engine/align.ts';
const Q = JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8')); let n=0; const start=Q.surahs.map((s:any)=>{const a=n;n+=s.ayahs;return a;}); const K=['cons','vowel','long','nasal','bounce','sakt'];
const verse=(s:number,a:number): Word[] => words(splitBasmala(s,a,Q.text[start[s-1]+a-1]).text); const out:any={};
for (const l of new Set(readFileSync(process.argv[2],'utf8').split('\n'))) { const [s,a,f,t]=l.split(' ').map(Number); if(!s)continue; const all=verse(s,a), ws=all.slice(f,t<0?undefined:t); if(!ws.length)continue; const r=read(ws); out[l]={n:all.length,i:r.phones.map(p=>SYMBOL_ID.get(p.s)),c:r.phones.map(p=>K.indexOf(p.kind)),w:r.phones.map(p=>p.w),m:r.phones.map(p=>p.n)}; }
writeFileSync(process.argv[3],JSON.stringify(out)); console.log(Object.keys(out).length);
