// What the listening model has made of the sound inside, as it is known at some moment of a recitation, with the sound that is really being said there.
// ext.ts <list> <part> <parts> <folder> <moments per recording>
import { openSync, readFileSync, readSync, writeFileSync } from 'node:fs'; import { nativeModel } from '/work/native/nat.ts'; import { MelStream } from '/rattil/src/lib/engine/mel.ts';
import { Session } from '/rattil/src/lib/engine/live.ts'; import { breathsOf } from '/rattil/src/lib/engine/track.ts'; import { levels, timeBreath } from '/rattil/src/lib/engine/measure.ts'; import { DEFAULT_WAY, read } from '/rattil/src/lib/tajweed/phonetize.ts'; import { idx, setQuran, wordsOf } from '/rattil/src/lib/quran.ts';
setQuran(JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8')));const real=await nativeModel('/rattil/public/model/tajweed-v2-int7.onnx');
// The list: one segment a line, as get3.py keeps them (file, place in it, the words that were said).
const [,,list,part,parts,dir,per]=process.argv,L=(JSON.parse(readFileSync(list,'utf8')) as any[]).filter((_,i)=>i%+parts===+part),fd:Record<string,number>={};
const sound=(r:any)=>{fd[r.f]??=openSync(r.f,'r');const b=Buffer.alloc(r.n*2);readSync(fd[r.f],b,0,r.n*2,r.o*2);return Float32Array.from(new Int16Array(b.buffer,b.byteOffset,r.n),v=>v/32768);};
const cls=(p:any)=>p.kind==='nasal'||p.s==='م'||p.s==='ن'?1:'َا'.includes(p.s)?2:'ِۦ'.includes(p.s)?3:'ُۥ'.includes(p.s)?4:p.kind==='vowel'||p.kind==='long'?-1:5;
let seed=77+ +part;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;let kept=0,rows=0;const out:Buffer[]=[],lab:number[]=[];
for(const R of L){let x=sound(R);const ws=wordsOf(idx(R.s,R.a)).slice(R.w0,R.w1);if(x.length<16000||x.length>16000*32)continue;
 const pad=new Float32Array(x.length+16000);for(let i=0;i<pad.length;i++)pad[i]=(rnd()*2-1)*.0007;for(let i=0;i<x.length;i++)pad[8000+i]+=x[i];x=pad;
 const S:any=new Session(ws,real as any,DEFAULT_WAY);S.push(x);await S.complete();S.state(true);const vis=S.track?.visits;if(!vis?.length)continue;
 const post=S.posterior(),db=levels(x),T=S.T,Y=new Int8Array(T),nas:[number,number][]=[];let bad=false;
 for(const q of breathsOf(vis)){const r=read(ws,{way:DEFAULT_WAY,breaths:[[q.from,q.to]],open:false}),t=timeBreath(post,db,r.phones,q.a,Math.min(q.b,T));if(!t||t.score<-.5){bad=true;break;}
  r.phones.forEach((p:any,i:number)=>{const u=Math.round((t.on[i]+.4)*50),v=Math.round(((i+1<t.on.length?t.on[i+1]:t.end)+.4)*50),c=cls(p);for(let k=u;k<v&&k<T;k++)Y[k]=c;if(c===1&&v-u>=12)nas.push([u,v]);});}
 if(bad)continue;kept++;
 const mel=new MelStream();mel.push(x);const M=mel.frames&~1,ends:number[]=[];
 for(let i=0;i<+per;i++){if(nas.length&&i%2){const [u,v]=nas[Math.floor(rnd()*nas.length)];ends.push(2*Math.round(u+(v-u)*(.3+.9*rnd()))-40+6);}else ends.push(Math.round(60+rnd()*(M-60)));}
 for(let e of ends){e=Math.max(60,Math.min(M,e))&~1;const w=Math.max(0,e-240)&~1,h:any=await real(mel,w,e),to=h.T-18,fr=Math.max(w?60:0,to-90);
  for(let t=fr;t<to;t++){const y=Y[w/2+t];if(y===undefined||y<0)continue;const v=h.inner.subarray(t*192,(t+1)*192),q=Buffer.alloc(192);for(let j=0;j<192;j++)q.writeInt8(Math.max(-127,Math.min(127,Math.round(v[j]*32))),j);out.push(q);lab.push(y,Math.min(127,to-1-t));rows++;}
  lab.push(-9,0);out.push(Buffer.alloc(192));} // a border between two moments
}
writeFileSync(`${dir}/${part}.x`,Buffer.concat(out));writeFileSync(`${dir}/${part}.y`,Buffer.from(Int8Array.from(lab).buffer));console.log(kept,'of',L.length,'recordings,',rows,'rows');process.exit(0);
