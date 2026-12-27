import { go } from './lead.ts'; import { idx } from '/rattil/src/lib/quran.ts'; import { fresh, keyOf } from '/rattil/src/lib/heart.ts';
const H='Husary_64kbps:',part=process.argv[2];const said=(a:number,b:number,n=99)=>{const d=fresh(a);for(let v=a;v<=b;v++)for(let w=0;w<(v===b?n:60);w++)d.said.add(keyOf(v,w));return d;};
const cases:Record<string,()=>Promise<any>>={
 a:()=>go('the end of 1, then 112 (far away)','1:6',[H+'001006',H+'001007','-1',H+'112001',H+'112002',H+'112003']),
 b:()=>go('110, then "sadaqa llahu l-azim"','110:3',[H+'110003','-0.7',H+'003095#2-3',H+'002255#50-50','-3']),
 c:()=>go('112 while the page is at 78','78:1',[H+'112001',H+'112002',H+'112003',H+'112004']),
 d:()=>{const v=idx(2,282),d=said(v,v,60);d.next={v,w:60};return go('on in the middle of 2:282',d,[H+'002282#61-95']);},
 e:()=>{const v=idx(93,5),d=said(idx(93,1),v);d.next={v:v+1,w:0};return go('again with the verse before (93:5), then on',d,[H+'093005',H+'093006',H+'093007']);},
 f:()=>go('an-nas with "al-falaq" at the end of verse 1','114:1',[H+'113001',H+'114002',H+'114003',H+'114004']),
 g:()=>go('109 with verse 3 left out','109:1',[H+'109001',H+'109002',H+'109004',H+'109005',H+'109006']),
 h:()=>go('108, then 110 (one surah passed over)','108:2',[H+'108002',H+'108003','-0.8',H+'110001',H+'110002']),
 i:()=>go('in the middle of 90 on with 107 from its beginning','90:10',[H+'090010',H+'090011','-1',H+'107001',H+'107002',H+'107003']),
 j:()=>go('from 2:255 into 3:2 (they begin the same)','2:255',[H+'003002',H+'003003',H+'003004']),
 k:()=>go('audhu, basmala, then 97, page at 1','1:1',[H+'016098#4-8','-0.6',H+'001001','-0.6',H+'097001',H+'097002',H+'097003']),
 l:()=>go('audhu, basmala, al-Fatiha from its beginning','1:1',[H+'016098#4-8','-0.6',H+'001001','-0.4',H+'001002',H+'001003',H+'001004']),
 m:()=>go('audhu, basmala, al-Mulk','67:1',[H+'016098#4-8','-0.6',H+'001001','-0.4',H+'067001',H+'067002#1-6']),
 n:()=>go('al-Mulk without a basmala','67:1',[H+'067001',H+'067002#1-6']),
 o:()=>go('basmala, then Ya-Sin, page at 78','78:1',[H+'001001','-0.4',H+'036001',H+'036002',H+'036003',H+'036004']),
 p:()=>go('108:3, basmala, then al-Mulk','108:3',[H+'108003','-0.6',H+'001001','-0.4',H+'067001',H+'067002#1-6']),
 q:()=>go('111:5, then 113 (112 begins with the same word)','111:5',[H+'111005','-0.5',H+'113001',H+'113002',H+'113003']),
 r:()=>go('108 without its second verse, then 112','108:1',[H+'108001',H+'108003','-0.5',H+'112001',H+'112002']),
 s:()=>go('112, then 114 (113 begins with the same three words)','112:3',[H+'112003',H+'112004','-0.5',H+'114001',H+'114002',H+'114003']),
 t:()=>go('112 three times','112:1',[H+'112001',H+'112002',H+'112003',H+'112004','-0.5',H+'112001',H+'112002',H+'112003',H+'112004','-0.5',H+'112001',H+'112002',H+'112003',H+'112004']),
 u:()=>go('108, then 2:255 after "audhu"','108:2',[H+'108002',H+'108003','-0.5',H+'016098#4-8','-0.4',H+'002255#1-12']),
};
for(const k of part)await cases[k]();
