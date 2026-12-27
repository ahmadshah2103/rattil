import { writeFileSync } from 'node:fs'; import { verse } from '/work/lab.ts'; import { clips } from '/work/retalab.ts';
const o:any={};for(const c of clips)if(c[5]==='correct'||c[5]==='in_correct')o[String(c[0]).padStart(4,'0')]=verse(c[1],c[2]).slice(c[3],c[4]).map((w:any)=>w.text.trim());writeFileSync('/work/pipe/texts.json',JSON.stringify(o));console.log(Object.keys(o).length);
