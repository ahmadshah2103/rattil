// which holds of professional reciters count as off, by rule and reciter
import { readFileSync } from 'node:fs'; import { verse } from '../lab.ts'; import { judge } from '/rattil/src/lib/engine/judge.ts'; import { V } from '/rattil/src/lib/engine/align.ts';
const [,,part,parts]=process.argv.map(Number);const S='/work/ml/st2/';const buf=(p:string)=>{const b=readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
(JSON.parse(readFileSync(S+'index.json','utf8')) as string[]).forEach((k,i)=>{if(i%parts!==part)return;const m=/^(.*)__(\d{3})(\d{3})$/.exec(k)!;const ws=verse(+m[2],+m[3]);const lp=new Float32Array(buf(S+k+'.lp'));const r=judge(ws,{lp,T:lp.length/V},new Int16Array(buf(S+k+'.pcm')) as any);
 for(const w of r.words)for(const h of w.holds)console.log([m[1],h.rule,h.verdict,h.target,h.counts.toFixed(2),(h.t1-h.t0).toFixed(2),r.pace.toFixed(3),+m[2]+':'+ +m[3],ws[w.w].text].join('\t'));
 for(const w of r.words)for(const l of w.letters)if(l.kind!=='bounce')console.log([m[1],'LETTER',l.kind,l.expected+'>'+(l.heard||'-'),l.sure.toFixed(2),0,0,+m[2]+':'+ +m[3],ws[w.w].text].join('\t'));});
