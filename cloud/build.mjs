import {readFile,mkdir,writeFile} from 'node:fs/promises';
const assets={};
for(const [url,file,type] of [['/','site/index.html','text/html; charset=utf-8'],['/app.js','site/app.js','text/javascript; charset=utf-8'],['/styles.css','site/styles.css','text/css; charset=utf-8'],['/ledger-core.js','ledger-core.js','text/javascript; charset=utf-8'],['/favicon.svg','site/favicon.svg','image/svg+xml']])assets[url]={body:await readFile(file,'utf8'),type};
const core=(await readFile('ledger-core.js','utf8')).replace(/^export /gm,'');
const server=(await readFile('cloud/server.js','utf8')).replace(/^import .*?;\r?\n/m,'');
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js',core+'\nconst SITE_ASSETS='+JSON.stringify(assets)+';\n'+server);
await writeFile('dist/.openai/hosting.json',await readFile('.openai/hosting.json'));
console.log('Built cloud Worker and embedded frontend.');
