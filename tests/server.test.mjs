import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createVillageServer } from '../server.mjs';
import { Game } from '../game/shared/simulation.js';
import { acoustics } from '../game/sound.js';
import { HOUSE,world } from '../game/shared/world.js';

test('Voice and effects taper with distance, walls close the high frequencies and shelter muffles voice',()=>{
  const g=new Game();g.add('a');g.start(true);
  const s=g.s,h=HOUSE.ronda;
  const a=world(h,0,h.d/2-1),b=world(h,0,h.d/2+1);
  const closed=acoustics(s,a,b,true);s.open['ronda-front']=true;
  const open=acoustics(s,a,b,true);
  assert.ok(closed.gain<open.gain*.5);
  assert.ok(closed.cutoff<open.cutoff/4);
  const close=acoustics(s,{x:0,z:2},{x:0,z:3},true);
  const quiet=acoustics(s,{x:0,z:2},{x:0,z:14},true);
  const far=acoustics(s,{x:0,z:2},{x:0,z:19},true);
  const outdoorSound=acoustics(s,{x:0,z:2},{x:0,z:19});
  assert.ok(close.gain>quiet.gain*4);
  assert.equal(far.gain,0);
  assert.ok(outdoorSound.gain>0);
  assert.ok(acoustics(s,a,{...b,hidden:true},true).gain<open.gain);
});

test('Local server only serves game modules and supports four seats, private signaling and driver failover', {timeout:12000}, async t=>{
  const server=createVillageServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='127.0.0.1:'+server.address().port;
  const clients=[];
  t.after(async()=>{
    for(const c of clients) c.ws.terminate();
    server.closeAllConnections();server.close();
  });
  for(const path of ['/server.mjs','/reff/Pocong.jpeg','/package.json','/node_modules/ws/index.js','/game_design_document_pamali_desa_tanpa_nama.md']) {
    const r=await fetch('http://'+base+path);assert.equal(r.status,404);
  }
  assert.equal((await fetch('http://'+base+'/')).status,200);
  async function seat(code,name) {
    const ws=new WebSocket('ws://'+base+'/coop');
    const messages=[];
    ws.on('message',raw=>messages.push(JSON.parse(raw)));
    await once(ws,'open');
    function send(data) {ws.send(JSON.stringify(data));}
    async function until(match) {
      const start=Date.now();
      while(!messages.some(match)) {
        if(Date.now()-start>3500) throw new Error('Server message timeout: '+messages.at(-1)?.type);
        await new Promise(resolve=>setTimeout(resolve,12));
      }
      return messages.find(match);
    }
    send({type:code?'join':'create',code,name});
    const meta=await until(m=>m.type==='joined'||m.type==='error');
    const c={ws,messages,send,until,...meta};
    clients.push(c);return c;
  }
  const host=await seat(null,'Driver');
  assert.match(host.code,/^[A-Z0-9]{5}$/);
  const others=await Promise.all(['Dina','Bima','Sari'].map(n=>seat(host.code,n)));
  const [guest]=others;
  await host.until(m=>Object.keys(m.s?.players??{}).length===4);
  assert.equal((await seat(host.code,'Fifth')).type,'error');
  host.send({type:'signal',to:guest.id,data:{sample:'private'}});
  assert.equal((await guest.until(m=>m.type==='signal')).from,host.id);
  assert.equal(others[1].messages.some(m=>m.type==='signal'),false);
  guest.send({type:'act',cmd:{type:'start',skip:true}});
  await new Promise(resolve=>setTimeout(resolve,110));
  assert.equal(guest.messages.at(-1).s.phase,'lobby');
  host.send({type:'act',cmd:{type:'start',skip:true}});
  await Promise.all(others.map(c=>c.until(m=>m.s?.phase==='village')));
  guest.send({type:'input',u:{f:1000,yaw:0,pitch:100}});
  const m=await host.until(m=>m.s?.players[guest.id]?.moving);
  assert.ok(m.s.players[guest.id].pitch<=1.49);
  assert.ok(m.s.players[guest.id].z>21);
  assert.equal((await seat(host.code,'Late')).type,'error');
  host.ws.close();
  const next=await guest.until(m=>m.s&&m.s.host!==host.id);
  assert.ok(others.some(c=>c.id===next.s.host));
  assert.equal(Object.keys(next.s.players).length,3);
});
