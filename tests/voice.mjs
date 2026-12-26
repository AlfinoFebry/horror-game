import assert from 'node:assert/strict';
import {launch,watch} from './chromium.mjs';
import {createVillageServer} from '../server.mjs';
const server=createVillageServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await launch();
try {
  const context=await browser.newContext({permissions:['microphone'],viewport:{width:800,height:540}});
  const errors=[];
  async function client(name,code) {
    const page=await context.newPage();errors.push(watch(page));
    await page.route('**/main.js',async route=>{
      const a=await route.fetch();
      await route.fulfill({response:a,body:await a.text()+'\nwindow.play=app;'});
    });
    await page.goto(origin+'/?quality=0&lang=en');
    await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
    await page.getByText('Co-op',{exact:true}).click();
    await page.locator('#name').fill(name);
    if(code) await page.locator('#code').fill(code);
    await page.locator(code?'[data-action=join]':'[data-action=host]').click();
    await page.waitForSelector('#roster');
    assert.equal(await page.evaluate(()=>window.play.room.track?.enabled??false),false);
    return page;
  }
  const a=await client('Raka'),code=await a.evaluate(()=>play.room.code);
  const b=await client('Dina',code);
  console.log('Room joined',code);
  for(const page of [a,b]) {
    await page.waitForFunction(()=>[...play.room.peers.values()][0]?.pc.connectionState==='connected');
    await page.waitForSelector('#microphone');
  }
  await b.selectOption('#microphone','push');
  await b.waitForFunction(()=>play.room.mode==='push');
  assert.equal(await b.evaluate(()=>play.room.track.enabled),false);
  await b.keyboard.down('v');
  await a.waitForFunction(()=>[...play.sound.streams.values()][0]?.speaking,null,{timeout:12000});
  console.log('Remote Web Audio analyser detected the synthetic microphone signal.');
  await b.keyboard.up('v');
  assert.equal(await b.evaluate(()=>play.room.track.enabled),false);
  await b.selectOption('#microphone','open');
  await b.waitForFunction(()=>play.room.track.enabled);
  const mute=a.getByRole('button',{name:'Mute Dina',exact:true});
  await mute.click();
  await a.waitForFunction(()=>[...play.sound.streams.values()][0]?.muted);
  await a.getByRole('button',{name:'Unmute Dina',exact:true}).click();
  await a.waitForFunction(()=>[...play.sound.streams.values()][0]?.speaking);
  const group=[a,b];
  if(process.argv.includes('--four')) {
    // Join after the first speaker is already live. Twelve directed audio
    // paths must function, including those negotiated after replaceTrack.
    for(const name of ['Bima','Sari'])group.push(await client(name,code));
    for(const peer of group) {
      await peer.waitForFunction(()=>play.room.peers.size===3&&
        [...play.room.peers.values()].every(p=>p.pc.connectionState==='connected'));
      if(peer!==b)await peer.selectOption('#microphone','open');
    }
    await Promise.all(group.map(async peer=>{
      try {
        // Chromium's generated microphone emits intermittent beeps. Its
        // streams are independent and need not overlap on the same frame.
        await peer.waitForFunction(()=>{
          const heard=window.heard||(window.heard=new Set());
          for(const [id,v] of play.sound.streams)if(v.speaking)heard.add(id);
          return heard.size===3&&play.sound.streams.size===3;
        },null,{timeout:24000});
      } catch(e) {
        console.error(await peer.evaluate(async()=>{
          const paths=[];
          for(const [id,{pc}] of play.room.peers) {
            const v=play.sound.streams.get(id);
            const recv=[...(await pc.getStats()).values()].find(s=>s.type==='inbound-rtp'&&s.kind==='audio');
            paths.push([play.s.players[id].name,pc.connectionState,recv?.totalAudioEnergy,recv?.packetsReceived,
              v?.muted,v?.node.volume.gain.value,window.heard?.has(id)]);
          }
          return {receiver:play.p.name,paths};
        }));
        throw e;
      }
    }));
    console.log('All four clients received synthetic voice from the other three.');
  }
  await a.selectOption('#roomMode','3');
  for(const page of group)await page.waitForFunction(()=>play.s.challenge===3);
  assert.equal(await b.locator('#roomMode').count(),0);
  await a.locator('[data-action=again]').click();
  for(const page of group) await page.waitForFunction(()=>play.s.phase==='drive');
  await b.keyboard.press('g');await b.keyboard.press('d');
  await a.waitForFunction(()=>Object.values(play.s.players).some(p=>p.handLamp===1&&p.windowDown));
  await a.waitForFunction(()=>[...play.sound.streams.values()][0]?.node.pan.positionX.value<-.5);
  await b.keyboard.press('Tab');await b.waitForSelector('.route-map');await b.keyboard.press('Tab');
  assert.equal(await a.evaluate(()=>play.s.drive.choices.length),0);
  console.log('Passenger light, route map, seat panning and local voice isolation verified.');
  await a.keyboard.down('a');await a.keyboard.down('w');
  await a.waitForFunction(()=>play.s.phase==='crash');
  await a.keyboard.up('w');await a.keyboard.up('a');
  for(const page of group)await page.waitForFunction(()=>play.s.phase==='walk');
  console.log('Driver collision put all passengers beside the wreck.');
  for(const page of group.slice(2))await page.close();
  await a.waitForFunction(()=>play.room.peers.size===1&&play.sound.streams.size===1);
  const originZ=await b.evaluate(()=>{play.input.yaw=0;return play.p.z;});
  // Use normal movement over the socket. Check gain after the panner on
  // both devices, with an active WebRTC stream throughout the walk.
  async function hear(page,range) {
    await page.waitForFunction(range=>{
      const [id,v]=[...play.sound.streams][0]||[],other=play.s.players[id];
      if(!other||v.muted||play.room.peers.get(id)?.pc.connectionState!=='connected')return false;
      const distance=Math.hypot(play.p.x-other.x,play.p.z-other.z);
      const gain=v.node.volume.gain.value;
      if(range==='near')return distance<5&&gain>.45;
      if(range==='far')return distance>=16&&gain<.001&&!v.speaking;
      return distance<11&&gain>.1;
    },range,{timeout:10000});
  }
  await hear(a,'near');
  await b.keyboard.down('Shift');await b.keyboard.down('w');
  await b.waitForFunction(z=>play.p.z<z-19,originZ,{timeout:9000});
  await b.keyboard.up('w');
  await hear(a,'far');
  if(group.length>2)await hear(b,'far');
  await b.keyboard.down('s');
  await b.waitForFunction(z=>play.p.z>z-4,originZ,{timeout:9000});
  await b.keyboard.up('s');await b.keyboard.up('Shift');
  await hear(a,'return');
  if(group.length>2)await hear(b,'return');
  await a.waitForFunction(()=>[...play.sound.streams.values()][0]?.speaking,null,{timeout:8000});
  console.log('Proximity voice fades to silence past 16 metres and returns as players walk back together.');
  await b.keyboard.press('b');
  await b.waitForFunction(()=>play.room.mode==='off');
  await a.waitForFunction(()=>[...play.room.modes.values()][0]===false);
  assert.equal(await b.evaluate(()=>play.room.track),null);
  console.log('Player movement, push-to-talk, open mic and mute verified.');
  await a.close();
  await b.waitForFunction(()=>play.id===play.s.host&&play.room.peers.size===0);
  await b.close();
  assert.deepEqual(errors.flat(),[]);
} finally {
  await browser.close();
  server.close();
}
