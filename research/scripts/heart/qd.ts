import { readFileSync } from 'node:fs'; import { index, labels, verse } from '../lab.ts';
const N=verse(5,109).length-8,all=new Map<string,any[]>();for(const i of [0,1,2])for(const x of JSON.parse(readFileSync(`notes-qdat-${i}.json`,'utf8')))all.set(x.id,[...(all.get(x.id)??[]),x]);
const tab:any={},add=(k:string,bad:boolean,flag:boolean)=>{tab[k]??=[0,0,0,0];tab[k][(bad?0:2)+(flag?0:1)]++;};let none=0,un=0;
index.filter(x=>x[0].startsWith('qdat')).forEach((x,n)=>{const L=labels[n],l=all.get(x[0]);if(!l){none++;return;}const has=(w:number)=>l.some(e=>e.words.includes(N+w)),short=(w:number,r:string)=>l.some(e=>e.holds.some((h:any)=>h[0]===N+w&&h[1]===r&&h[3]<h[2]));const let_=(w:number,k:string)=>l.some(e=>e.letters.some((h:any)=>h[0]===N+w&&h[1]===k));
 if(has(3)){if(+L.separate_madd<=2)add('long hold, 2 for 4',true,short(3,'munfasil'));else if(+L.separate_madd>3)add('long hold, 4',false,short(3,'munfasil'));}else un++;
 if(has(4))add('ghunnah',L.noon_moshaddadah_len==0,short(4,'ghunnah'));else un++;
 if(has(5))add('ikhfa',L.noon_mokhfah_len==0,short(5,'ikhfa')||let_(5,'nasal'));else un++;
 if(has(7))add('qalqalah',L.qalqalah==0,let_(7,'bounce'));else un++;});
for(const [k,[a,b,c,d]] of Object.entries(tab) as any)console.log(k.padEnd(20),`noticed ${a}/${a+b}   doubted though right ${c}/${c+d}`);console.log('recordings without a note',none,'words not judged',un);
