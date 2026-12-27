import { index, clip, verse, read, labels } from './lab.ts';
import { judge } from '/rattil/src/lib/engine/judge.ts';
const pro={n:0,words:0,changed:0,missed:0,letters:0,short:0,long:0,holds:0,bounce:0,bn:0,clean:0,extra:0};const list:string[]=[];
for(const x of index.filter(x=>!x[0].startsWith('qdat'))){const m=/__(\d{3})(\d{3})$/.exec(x[0])!;const ws=verse(+m[1],+m[2]);const c=clip(x[0]);const r=judge(ws,c.post,c.x);pro.n++;let bad=0;
 for(const w of r.words){pro.words++;if(w.status==='changed'){pro.changed++;bad++;list.push(x[0]+' changed '+ws[w.w].text);}if(w.status==='missed'||w.status==='unsaid'){pro.missed++;bad++;list.push(x[0]+' '+w.status+' '+ws[w.w].text);}
  for(const l of w.letters){if(l.kind==='bounce'){pro.bounce++;list.push(x[0]+' bounce '+ws[w.w].text);}else{pro.letters++;bad++;list.push(x[0]+' '+ws[w.w].text+' '+l.expected+'→'+(l.heard||'∅'));}}
  for(const h of w.holds){pro.holds++;if(h.verdict!=='ok'){bad++;pro[h.verdict]++;list.push(x[0]+' '+ws[w.w].text+' '+h.rule+' '+h.verdict+' '+h.counts.toFixed(1));}}}
 pro.extra+=r.extra.length;if(r.extra.length)list.push(x[0]+' extra '+r.extra.map(e=>e.sounds).join());if(!bad)pro.clean++;}
console.log('professionals',pro);list.slice(0,40).forEach(l=>console.log('  ',l));
// learners against labels
const ws=verse(5,109).slice(-8);const tab:Record<string,[number,number,number,number]>={};const add=(k:string,isBad:boolean,flag:boolean)=>{tab[k]??=[0,0,0,0];tab[k][(isBad?0:2)+(flag?0:1)]++;};
const tal=new Map<string,number>();let ch=0,mi=0,ex=0;
index.filter(x=>x[0].startsWith('qdat')).forEach((x,n)=>{const c=clip(x[0]);const r=judge(ws,c.post,c.x);const L=labels[n];const H=(w:number,rule:string,i=0)=>r.words[w].holds.filter(h=>h.rule===rule)[i];
 const m=H(3,'munfasil');if(m){if(+L.separate_madd<=2)add('munfasil: held 2',true,m.verdict==='short');else if(+L.separate_madd===3)add('munfasil: held 3',true,m.verdict==='short');else add('munfasil: held 4+',false,m.verdict==='short');}
 const g=H(4,'ghunnah');if(g)add('ghunnah',L.noon_moshaddadah_len==0,g.verdict==='short');
 const k=H(5,'ikhfa');if(k)add('ikhfa',L.noon_mokhfah_len==0,k.verdict==='short'||r.words[5].letters.some(l=>l.kind==='nasal'));
 add('qalqalah',L.qalqalah==0,r.words[7].letters.some(l=>l.kind==='bounce'));
 const wv=H(0,'tabii',1);if(wv){add('waw short',+L.qalo_waw_len<2,wv.verdict==='short');add('waw long',+L.qalo_waw_len===3,wv.verdict==='long');}
 r.words.forEach(w=>{if(w.status==='changed')ch++;if(w.status==='missed')mi++;w.letters.forEach(l=>{if(l.kind!=='bounce'){const key=ws[w.w].text+' '+l.expected+'→'+(l.heard||'∅');tal.set(key,(tal.get(key)??0)+1);}});});ex+=r.extra.length;});
for(const [k,[a,b,c,d]] of Object.entries(tab))console.log(k.padEnd(20),`flagged when wrong ${a}/${a+b}   flagged when right ${c}/${c+d}`);
console.log('changed',ch,'missed',mi,'extra',ex,[...tal].sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+'×'+n).join('  '));
