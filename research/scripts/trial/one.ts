// one recording by heart as in the app: node one.ts <wav 16k> <surah> <ayah> [shift ms] ; prints the doubts, and every sound near a doubted word
import { readFileSync } from 'node:fs'; import { Session } from '/rattil/src/lib/engine/live.ts'; import { courseFrom } from '/rattil/src/lib/heart.ts'; import { idx, setQuran } from '/rattil/src/lib/quran.ts'; import { words } from '/rattil/src/lib/tajweed/text.ts'; import { models } from './models.ts';
setQuran(JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8')));
const [,,f,su,ay,sh='0']=process.argv,{real,decide}=await models('decide'),b=readFileSync(f),i16=new Int16Array(b.buffer.slice(b.byteOffset+44,b.byteOffset+b.length-((b.length-44)%2))),x=Float32Array.from(i16.subarray(+sh*16),(v)=>v/32768);
const c=courseFrom({v:idx(+su,+ay),w:0}),ws=c.texts.flatMap((t)=>words(t));ws.forEach((w,i)=>{if(ws[i+1])w.next=ws[i+1].text;});
const s:any=new Session(ws,real as any,undefined,undefined,c.plan,undefined,decide as any);if(process.env.TELL){const m=s.mind,j=m.join.bind(m),n=m.answer.bind(m);
 m.join=(x:any,o:any)=>{console.log('JOIN after',ws[x.w].text,x.phones.map((p:any)=>p.s).join(''),'k',x.k,x.phones[x.k].s,'start',x.start,'odds',o.map((y:any)=>y&&y.by.toFixed(1)+(y.other||'-')).join(' '));return j(x,o);};
 m.answer=(b:any,ps:any,o:any,f:any)=>{for(const q of ps)if(ws[q.v.w].text===process.env.TELL)console.log('ASK',ws[q.v.w].text,b.phones.slice(q.i,q.j).map((p:any,k:number)=>{const y=o[q.i+k-f];return p.s+':'+(y?y.by.toFixed(1)+(y.other||'-'):'x');}).join(' '),'to',b.to,'now',b.now,'sure',q.sure);return n(b,ps,o,f);};}
const sm=s.seam.bind(s);if(process.env.TELL)s.seam=(x:any,y:any,p:any)=>{const r=sm(x,y,p);if(r)console.log('SEAM',ws[r.w].text,'x to',x.to,'y',y.phones.map((q:any)=>q.w+q.s).join(' '),'on',r.spots.map((q:any,i:number)=>r.phones[i].s+((q.a*2-40)/100).toFixed(2)).join(' '));return r;};
let clock=0,sent=0,L:any;
for(;;){const t=Math.max(clock,sent/16000+0.02);if(t>x.length/16000)break;const u=Math.floor(t*16000);s.push(x.subarray(sent,u));sent=u;clock=t;if(!s.due())continue;const a=performance.now();L=await s.listen();clock+=(performance.now()-a)/1000;}
L=await s.close();
for(const o of s.mind.seconds.filter((o:any)=>o.by>3))console.log(ws[o.w].text,'by',o.by.toFixed(1),'other',o.other||'none','sure',o.sure,'stop',o.stop,'at',(o.a*2-40)/100);
console.log(f.split('/').pop(),sh,'slips',(L.slips??[]).map((o:any)=>[ws[o.w].text,o.kind,o.mended,o.odd?.other,((o.t*2-40)/100).toFixed(2)].join(' ')).join(' | ')||'none');
