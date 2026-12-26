import { strict as assert } from 'node:assert';
import { launch,watch } from './chromium.mjs';
import { createVillageServer } from '../server.mjs';
import { combination,beats } from '../game/shared/world.js';
import fs from 'node:fs/promises';

// This fixture drives the actual browser UI. Repositioning the player between
// puzzle locations is isolated to test responses. The shipped game exposes no
// debug state. Navigation, chase and door crossing also have simulation tests.
const server=createVillageServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await launch();
const page=await browser.newPage({viewport:{width:1100,height:690}});
const errors=watch(page);
page.setDefaultTimeout(22000);
const click=async action=>page.locator('[data-action="'+action+'"]').click();
const key=code=>page.keyboard.press(code);
const wait=fn=>page.waitForFunction(fn);
const state=fn=>page.evaluate(fn);
const afterLoad=()=>page.locator('#loading').waitFor({state:'hidden',timeout:50000});
const checkPanel=id=>page.waitForFunction(id=>play.panels.current===id,id);
const route=async page=>page.route('**/main.js',async r=>{
  const response=await r.fetch();
  await r.fulfill({response,body:await response.text()+'\nwindow.play=app;'});
});
// Inject an input-only test driver through the test browser. No changes to
// the world state, position, timing, collisions, or control in the game.
async function followRoad(goal) {
  await state(async()=>{
    const {steer}=await import('./pilot-test.mjs');
    const read=play.input.read;
    play.input.read=function(dt) {
      if(!['drive','escape'].includes(play.s.phase)) {
        play.input.read=read;
        return read.call(this,dt);
      }
      const u=steer(play.s.drive,undefined,11);
      return {...read.call(this,dt),...u};
    };
  });
  await page.waitForFunction(goal=>[goal,'walk','lost'].includes(play.s.phase),goal,{timeout:102000});
  assert.equal(await state(()=>play.s.phase),goal);
  await state(()=>{delete play.input.read;});
}
async function position(id,inside=true) {
  await page.evaluate(async ({id,inside})=>{
    const s=play.s,p=play.p;
    const {TARGET,blocked,houseAt,face}=await import('./shared/world.js');
    const {focusTarget}=await import('./shared/actions.js');
    const t=TARGET[id];
    s.hunter.stun=120;s.hunter.peek=null;
    p.illusion=null;p.clarity=120;p.scareAt=0;p.peekAt=0;
    for(const r of [1.57,1.07,1.96,2.28,.69]) for(let i=0;i<48;i++) {
      const a=i*Math.PI/24,x=t.x+Math.cos(a)*r,z=t.z+Math.sin(a)*r;
      const home=houseAt({x,z});
      if(blocked(x,z,s.open)||t.h&&(inside?home!==t.h:home!==null)) continue;
      const yaw=face({x,z},t),pitch=Math.atan2(t.y-1.62,r);
      Object.assign(p,{x,z,yaw,pitch,house:home});
      play.input.yaw=yaw;play.input.pitch=pitch;
      if(focusTarget(s,p)?.id===id) return;
    }
    throw new Error('Unreachable '+id);
  },{id,inside});
  // The input debounce runs on the simulation clock, including when a
  // shader compile or a second browser makes a frame longer than normal.
  await page.waitForFunction(id=>play.focus?.id===id&&(play.game.actionCooldown[play.id]??0)<=play.s.time,id);
}
async function use(id,inside=true) {await position(id,inside);await key('e');}
try {
  await route(page);
  await page.route('**/pilot-test.mjs',async r=>r.fulfill({contentType:'text/javascript',
    body:(await fs.readFile(new URL('pilot.mjs',import.meta.url),'utf8')).replaceAll('../game/shared/','./shared/')}));
  await page.goto(base+'/?quality=2');await afterLoad();
  console.log('Renderer',await state(()=>play.view.backend));
  assert.equal(await page.locator('html').getAttribute('lang'),'id');
  await page.getByText('Pengaturan',{exact:true}).click();
  assert.equal(await page.inputValue('#language'),'id');
  await page.selectOption('#language','en');await click('apply');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.getByText('How to Play',{exact:true}).click();await checkPanel('help');await key('Escape');
  await page.getByText('Settings',{exact:true}).click();
  await page.selectOption('#quality','1');await click('apply');
  await wait(()=>play.view.level===1&&!play.loading);await afterLoad();
  await page.getByText('New Game',{exact:true}).click();await checkPanel('journey');
  await page.selectOption('#journeyMode','2');await click('depart');await wait(()=>play.s?.phase==='drive');
  assert.equal(await state(()=>play.s.challenge),2);
  await key('c');
  await wait(()=>play.input.outside&&play.van.root.visible&&!play.drive.cabin.visible);
  await page.keyboard.down('m');await wait(()=>play.drive.cabin.visible&&!play.van.root.visible);
  await page.keyboard.up('m');await wait(()=>!play.drive.cabin.visible);
  await click('camera');await wait(()=>play.drive.cabin.visible);
  // Exercise a standard-layout device without requiring physical hardware.
  await state(()=>{
    window.pad={index:0,mapping:'standard',axes:[0,0,0,0],connected:true,
      buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    pad.buttons[7].value=.59;
    pad.buttons[3].pressed=true;
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  });
  await wait(()=>play.input.outside&&play.s.drive.speed>.7);
  assert.match(await page.locator('#carKeys').textContent(),/RT/);
  await state(()=>{pad.buttons[7].value=0;pad.buttons[0].pressed=true;pad.buttons[3].pressed=false;pad.buttons[4].pressed=true;});
  await wait(()=>play.s.drive.speed===0&&play.input.mirror&&play.drive.cabin.visible);
  await state(()=>{pad.buttons[3].pressed=true;pad.buttons[4].pressed=false;});
  await wait(()=>!play.input.outside&&!play.input.mirror);
  await state(()=>{delete navigator.getGamepads;delete window.pad;});
  await wait(()=>!play.s.drive.handbrake&&!play.input.pad.used);
  await key('h');await key('r');await key('m');
  assert.deepEqual(await state(()=>[play.s.drive.lights,play.s.drive.radio]),[false,1]);
  await key('Space');
  assert.equal(await state(()=>play.s.phase),'drive');
  await key('h');
  await page.keyboard.down('ArrowUp');await wait(()=>play.s.drive.speed>2.9);await page.keyboard.up('ArrowUp');
  await page.keyboard.down('Space');await wait(()=>play.s.drive.speed===0);await page.keyboard.up('Space');
  await followRoad('village');
  assert.deepEqual(await state(()=>play.s.route),[-1,1,-1]);
  assert.ok(await state(()=>!play.ghosts.P.root.visible&&play.s.elapsed<10));
  assert.match(await page.locator('#sanctuary').textContent(),/Safe from Pocong/);
  console.log('Language switch, difficulty, throttle, brakes and three real forks passed.');
  await page.keyboard.down('w');await wait(()=>play.p.z<21.87);await page.keyboard.up('w');
  assert.ok((await state(()=>play.p.z))<22);
  await key('Tab');await checkPanel('journal');await key('Escape');
  await key('Escape');await checkPanel('pause');
  await click('home');await page.getByText('Continue',{exact:true}).click();
  await wait(()=>play.s.phase==='village');
  assert.equal(await state(()=>play.s.challenge),2);
  await key('Escape');await checkPanel('pause');await click('settings');
  await page.selectOption('#language','id');await click('apply');
  assert.equal(await page.locator('#dialogTitle').textContent(),'Jeda');
  await page.getByRole('button',{name:'Lanjutkan',exact:true}).click();
  await wait(()=>document.getElementById('task')?.textContent.includes('Cari perlengkapan mobil'));
  await key('Escape');await checkPanel('pause');await click('settings');
  await page.selectOption('#language','en');await click('apply');await key('Escape');
  await wait(()=>document.getElementById('task')?.textContent.includes('Find the repair parts'));
  console.log('Movement, pause, language and quality changes and saved progress passed.');
  await use('warung-front',false);assert.equal(await state(()=>play.s.open['warung-front']),true);
  await use('warung-front');assert.equal(await state(()=>play.s.open['warung-front']),false);
  await page.keyboard.down('r');await wait(()=>play.s.seals.warung);await page.keyboard.up('r');
  await use('bowls');await checkPanel('bowls');await key('Escape');
  await use('book');await checkPanel('book');await key('Escape');
  await use('safe');await checkPanel('safe');
  const code=combination({seed:await state(()=>play.s.seed)});
  for(const n of code) await click('pad:'+n);
  await click('pad:Open');await wait(()=>play.s.items.gas);
  await use('schedule');await checkPanel('schedule');await key('Escape');
  await use('rhythm');await checkPanel('rhythm');
  for(const n of beats) await click('beat:'+n);
  await click('submitBeat');
  await use('tools');await wait(()=>play.s.items.wrench);
  console.log('Door breach, re-sealing, debt book and kentongan passed.');
  await use('joglo-inside');
  await use('flowers');await use('egg',false);
  await position('coffee');await page.keyboard.down('e');await wait(()=>play.s.items.coffee);await page.keyboard.up('e');
  await use('offer');await use('jack');await wait(()=>play.s.items.jack);
  await use('fuse1');await use('bengkel-inside');await use('fuse2');
  await use('breaker');await checkPanel('breaker');
  await click('wire:0');await click('wire:3');await click('submitWire');await wait(()=>play.s.power);
  await position('lower');await page.keyboard.down('e');
  await page.waitForFunction(()=>play.s.lower>=15,null,{timeout:40000});await page.keyboard.up('e');
  await use('tire');await wait(()=>play.s.items.tire);
  console.log('Offerings, fuses, and 15-second hoist passed.');
  await use('repair');await checkPanel('repair');
  for(const piece of ['jack','wheel','tighten']) await click('fix:'+piece);
  await wait(()=>play.s.repaired);await use('fill');await checkPanel('fill');
  await wait(()=>play.panels.needle>.705&&play.panels.needle<.84);
  await state(()=>document.querySelector('[data-action=pour]').click());
  await wait(()=>play.s.filled&&play.s.surge);
  await use('ignition');await wait(()=>play.s.phase==='escape');
  await followRoad('won');await checkPanel('won');
  console.log('Escape and ending passed.');
  await click('home');
  assert.equal(await state(()=>play.hasSave()),false);
  await page.goto(base+'/?quality=0&webgl');await afterLoad();
  assert.equal(await state(()=>play.view.backend),'WebGL 2');
  await page.getByText('New Game',{exact:true}).click();await click('startHere');
  await wait(()=>play.s.phase==='village');
  assert.equal(await state(()=>play.s.challenge),2);
  await state(()=>{play.s.elapsed=179.48;});
  await wait(()=>play.s.elapsed>=180&&play.ghosts.P.root.visible);
  assert.equal(await page.locator('#sanctuary').isVisible(),false);
  await state(()=>{play.p.grace=0;Object.assign(play.s.hunter,{x:play.p.x,z:play.p.z-.38});});
  await checkPanel('lost');await click('retry');await wait(()=>play.s.phase==='village');
  assert.equal(await state(()=>play.p.down),false);
  console.log('Low WebGL 2, defeat and retry passed.');
  assert.deepEqual(errors,[]);
} catch(err) {
  await fs.mkdir('.cache',{recursive:true});
  await page.screenshot({path:'.cache/failure.png'}).catch(()=>{});
  console.error(await state(()=>({phase:play.s?.phase,focus:play.focus?.id,panel:play.panels.current,
    status:document.querySelector('#loadText').textContent,task:document.querySelector('#task')?.textContent,
    message:document.querySelector('#toast').textContent,items:play.s?.items,open:play.s?.open})).catch(()=>null));
  throw err;
} finally {
  await browser.close();server.close();
}
