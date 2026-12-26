import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdtemp,copyFile,readFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {launch,watch} from './chromium.mjs';

// Only the two distribution files go into this directory. Test the actual CLI
// and browser UI without npm dependencies or script injection in the game.
const dir=await mkdtemp(path.join(tmpdir(),'pamali-host-'));
const files=['Host.mjs','Pamali.html'];
let child,browser;
try {
  for(const file of files)await copyFile(new URL('../dist/'+file,import.meta.url),path.join(dir,file));
  const env={...process.env,PORT:'0',HOST:'127.0.0.1'};
  for(const k of ['NODE_PATH','TLS_KEY','TLS_CERT'])delete env[k];
  child=spawn(process.execPath,['Host.mjs'],{cwd:dir,env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  const lines=createInterface({input:child.stdout});
  const line=await Promise.race([
    once(lines,'line',{signal:AbortSignal.timeout(10000)}).then(([s])=>s),
    once(child,'exit').then(([status])=>{throw new Error('Host exited with status '+status);})
  ]);
  const port=line.match(/http:\/\/localhost:(\d+)/)?.[1];
  assert.ok(port);
  const origin='http://127.0.0.1:'+port,html=await fetch(origin);
  assert.equal(html.status,200);
  assert.equal(Buffer.compare(Buffer.from(await html.arrayBuffer()),await readFile(path.join(dir,'Pamali.html'))),0);
  for(const file of ['Host.mjs','main.js','game.js','package.json']) {
    assert.equal((await fetch(origin+'/'+file)).status,404);
  }
  const issues=[];
  browser=await launch();
  const seat=async(name,code)=>{
    const p=await browser.newPage({viewport:{width:1000,height:650}});
    issues.push(watch(p));
    await p.goto(origin+'/?quality=0'+(code?'&lang=en':''));
    // Select Co-op during startup. The room form opens after the first frame.
    await p.getByText(code?'Co-op':'Main Bersama',{exact:true}).click();
    await p.locator('#name').fill(name,{timeout:50000});
    if(code)await p.locator('#code').fill(code);
    await p.locator(code?'[data-action=join]':'[data-action=host]').click();
    await p.waitForSelector('#roster');
    return p;
  };
  const a=await seat('Raka');
  const code=(await a.locator('.room-code').textContent()).trim();
  assert.match(code,/^[A-Z0-9]{5}$/);
  const b=await seat('Sari',code);
  await a.getByRole('button',{name:'Bisukan Sari',exact:true}).waitFor();
  await a.selectOption('#roomMode','4');
  await b.getByText('Nightmare',{exact:true}).waitFor();
  await a.locator('[data-action=startVillage]').click();
  for(const page of [a,b])await page.locator('#objective').waitFor();
  assert.match(await a.locator('#task').textContent(),/Cari perlengkapan mobil.*0 \/ 5/);
  assert.match(await b.locator('#task').textContent(),/Find the repair parts.*0 \/ 5/);
  await a.close();
  await b.keyboard.press('Escape');
  await b.locator('#roster').getByText('Driver',{exact:true}).waitFor();
  assert.deepEqual(issues.flat(),[]);
  console.log('Two portable files hosted a co-op room, both browsers reached the village and the remaining player became driver.');
} finally {
  await browser?.close();
  if(child&&child.exitCode===null&&child.signalCode===null) {
    const exit=once(child,'exit');child.kill();await exit;
  }
  for(const file of files)await unlink(path.join(dir,file)).catch(e=>{if(e.code!=='ENOENT')throw e;});
  await rmdir(dir);
}
