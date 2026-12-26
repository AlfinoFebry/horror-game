import { build } from 'esbuild';
import { mkdir,readFile,writeFile,copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
await mkdir('dist',{recursive:true});
const portrait=await build({entryPoints:['game/art/portrait-worker.js'],bundle:true,format:'esm',
  target:'es2022',write:false,minify:true,charset:'utf8'});
await build({
  entryPoints:['game/main.js'],bundle:true,format:'esm',target:'es2022',outfile:'dist/game.js',
  define:{PORTRAIT_SOURCE:JSON.stringify(portrait.outputFiles[0].text)},
  minify:true,legalComments:'eof',logLevel:'info',charset:'utf8'
});
const html=(await readFile('game/index.html','utf8')).replace(/<script type="importmap">[\s\S]*?<\/script>/,'');
await writeFile('dist/index.html',html.replace('./main.js','./game.js'));
for(const file of ['style.css','mark.svg']) await copyFile('game/'+file,'dist/'+file);
await copyFile('node_modules/three/LICENSE','dist/THREE-LICENSE.txt');
// No file:// module fetches. The standalone solo edition can be opened by
// double-clicking it even with a cold cache and the network disconnected.
const icon='data:image/svg+xml;base64,'+(await readFile('game/mark.svg')).toString('base64');
const css=await readFile('game/style.css','utf8');
const js=(await readFile('dist/game.js','utf8')).replaceAll(/<\/script/gi,'<\\/script');
const license=await readFile('node_modules/three/LICENSE','utf8');
const standalone=html.replaceAll('./mark.svg',icon)
  .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="./main.js"></script>',()=>'<script type="module">\n/* '+license+' */\n'+js+'\n</script>');
await writeFile('dist/Pamali.html',standalone);

// Bundle the same simulation and WebSocket transport for offline co-op hosts.
// Keep the browser bundle separate so it also works directly via file://.
const websocketLicense=await readFile('node_modules/ws/LICENSE','utf8');
await build({
  entryPoints:['server.mjs'],bundle:true,platform:'node',format:'esm',target:'node22',
  outfile:'dist/Host.mjs',minify:true,legalComments:'eof',charset:'utf8',
  define:{PACKAGED_HOST:'true','process.env.WS_NO_BUFFER_UTIL':'"1"','process.env.WS_NO_UTF_8_VALIDATE':'"1"'},
  banner:{js:'/* Includes ws under its MIT license.\n'+websocketLicense+' */\n'+
    'import {createRequire} from "node:module";const require=createRequire(import.meta.url);'}
});
