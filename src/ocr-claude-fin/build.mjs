import {readFile,writeFile} from 'node:fs/promises';
const here=name=>new URL(name,import.meta.url);
let page=await readFile(here('template.html'),'utf8');
for(const [tag,file] of [['CONTROLLER','controller.js'],['HISTORY','history.js'],['UI','ui.js']]){
  const code=await readFile(here(file),'utf8');
  page=page.replace('/* FIN_'+tag+' */',()=>code);
}
await writeFile(here('index.html'),page);
