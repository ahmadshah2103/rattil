// One line per word: how it looks when it was right, and when another word stands in its place. node feat.ts <reta|pro> <part> <parts>
import { readFileSync, writeFileSync } from 'node:fs'; import { clips, open } from '../retalab.ts'; import { verse } from '../lab.ts'; import { words, spell, type Word } from '/rattil/src/lib/tajweed/text.ts'; import { read } from '/rattil/src/lib/tajweed/phonetize.ts'; import { V } from '/rattil/src/lib/engine/align.ts'; import { Tracker, breathsOf } from '/rattil/src/lib/engine/track.ts'; import { weigh } from '/rattil/src/lib/engine/weigh.ts'; import { timeBreath, levels } from '/rattil/src/lib/engine/measure.ts';
const [,,set,part,parts]=process.argv,S='/work/ml/';
const buf=(p:string)=>{const b=readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
const list:{id:string,get:()=>{ws:Word[],post:any,x:Int16Array}}[]=set==='reta'?clips.filter(c=>c[5]==='correct').map(c=>({id:String(c[0]),get:()=>open(c)})):JSON.parse(readFileSync(S+'st2/index.json','utf8')).map((k:any)=>{const n=typeof k==='string'?k:k[0];const m=/__(\d{3})(\d{3})/.exec(n)!;return {id:n,get:()=>{const lp=new Float32Array(buf(S+'st2/'+n+'.lp'));return {ws:verse(+m[1],+m[2]),post:{lp,T:lp.length/V},x:new Int16Array(buf(S+'st2/'+n+'.pcm'))};}};});
let seed=77;const rnd=(n:number)=>{seed=(seed*48271)%2147483647;return seed%n;};
const pool=[...Array(37)].flatMap((_,k)=>verse(78+k,1).concat(verse(78+k,2))).map(w=>w.text).concat(verse(2,255).map(w=>w.text),verse(2,282).map(w=>w.text));
const bare=(t:string)=>t.replace(/[^\u0621-\u063A\u0641-\u064A\u0671]/g,'');
const out:string[]=[];
function look(id:string,kind:string,ws:Word[],post:any,db:Float32Array,only:number|null,said=''){
 const tr:any=new Tracker(ws);tr.feed(post);const T=tr.trace(),v=T.visits,H=tr.heard(post,T.path,0);
 const L=(a:number,b:number,cap:number)=>{let s=0;for(let t=a;t<b;t++){const q=T.path[t];if(!q||q===tr.after)continue;const nd=tr.nodes[tr.stateNode[q]],k=q-nd.s0,sym=k%2?0:nd.ids[k>>1];let m=-1e9;for(let u=0;u<V;u++)m=Math.max(m,post.lp[t*V+u]);s+=Math.min(cap,m-post.lp[t*V+sym]);}return s;};
 const D=new Map<number,any>();for(const b of breathsOf(v)){const R=read(ws,{breaths:[[b.from,b.to]]}),t=timeBreath(post,db,R.phones,b.a,b.b);if(!t)continue;const d=weigh(post,R.phones,t.spots,b.a,b.b);R.phones.forEach((p,i)=>{const q=D.get(p.w)??{n:0,sum:0,worst:0,list:[]};if(p.kind!=='sakt'&&p.kind!=='bounce'){q.n++;const nx=R.phones[i+1];if(d[i].other||!(!nx||nx.kind==='bounce'||nx.kind==='long'||p.kind==='long')){q.sum+=Math.min(13,Math.max(0,d[i].by));q.list.push(+d[i].by.toFixed(1));if(d[i].other&&p.kind!=='long'&&p.kind!=='nasal')q.worst=Math.max(q.worst,d[i].by);}}D.set(p.w,q);});}
 ws.forEach((w,i)=>{if(only!==null&&i!==only)return;const vi=v.filter(x=>x.w===i),last=vi.at(-1);const d=D.get(i);if(!last){out.push(JSON.stringify({id,kind,w:i,word:w.text,said,gone:true}));return;}
  // the clear sounds between the end of the word before and the start of the word after
  const k=v.indexOf(last),a=k?v[k-1].b:last.a,b=k+1<v.length?v[k+1].a:last.b;const h=H.filter(x=>x.a>=Math.min(a,last.a)&&x.a<Math.max(b,last.b));
  out.push(JSON.stringify({id,kind,w:i,word:w.text,said,n:d?.n??0,mean:d?d.sum/Math.max(1,d.n):0,worst:d?.worst??0,big:d?d.list.filter((x:number)=>x>5).length:0,ok:h.filter(x=>x.ok).length,bad:h.filter(x=>!x.ok).length,l4:+L(Math.min(a,last.a),Math.max(b,last.b),4).toFixed(2),l8:+L(Math.min(a,last.a),Math.max(b,last.b),8).toFixed(2),got:last.got,of:last.of,secs:(last.b-last.a)*0.02,list:d?.list}));});
}
let k=0;for(const it of list){if(k++%+parts!==+part)continue;const o=it.get(),db=levels(o.x);if(o.ws.length<2)continue;look(it.id,'right',o.ws,o.post,db,null);
 const tx=o.ws.map(w=>spell([w]));
 for(let z=0;z<(set==='reta'?2:5);z++){const p=rnd(tx.length);let c='',g=0;do c=pool[rnd(pool.length)];while((Math.abs(bare(c).length-bare(tx[p]).length)>2||bare(c)===bare(tx[p]))&&g++<300);const t2=[...tx];t2[p]=c;const ws=t2.flatMap(t=>words(t));if(ws.length!==tx.length)continue;for(let i=0;i+1<ws.length;i++)ws[i].next=ws[i+1].text;look(it.id,'other',ws,o.post,db,p,tx[p]);}
 // one letter of the word is another one
 for(let z=0;z<(set==='reta'?2:5);z++){const p=rnd(tx.length),w=tx[p],spots=[...w].map((c,i)=>[c,i] as const).filter(([c])=>'يتنفقدذزرسصعغحخكمبجشلهو'.includes(c));if(!spots.length)continue;const [c0,i]=spots[rnd(spots.length)],alt='تيبنفقدذزرسصعغحخكمبجشله'.replace(c0,'');const t2=[...tx],ch=[...w];ch[i]=alt[rnd(alt.length)];t2[p]=ch.join('');const ws=t2.flatMap(t=>words(t));if(ws.length!==tx.length)continue;for(let q=0;q+1<ws.length;q++)ws[q].next=ws[q+1].text;try{look(it.id,'letter',ws,o.post,db,p,tx[p]);}catch{}}
}
writeFileSync(`feat-${set}-${part}.jsonl`,out.join('\n')+'\n');
