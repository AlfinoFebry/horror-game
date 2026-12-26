import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import WebSocket from 'ws';
import {createVillageServer} from '../server.mjs';

const host='horror.alfino.dev',publicOrigin='https://'+host;
const stunUrl='stun:stun.example.org:3478';

test('The production proxy accepts only the configured host and HTTPS browser origin',{timeout:13000},async t=>{
  const app=createVillageServer({publicOrigin,stunUrl});
  const clients=[];
  t.after(()=>{
    for(const ws of clients)ws.terminate();
    app.closeAllConnections();app.close();
  });
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  const base='127.0.0.1:'+app.address().port;
  const path='http://'+base+'/healthz';
  const response=await fetch(path);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(await response.text(),'pamali ok\n');
  assert.equal(await (await fetch(path,{method:'HEAD'})).text(),'');
  assert.equal((await fetch(path,{method:'POST'})).status,405);
  function connect(name,origin) {
    const ws=new WebSocket('ws://'+base+'/coop',{
      origin,headers:{Host:name,'X-Forwarded-Proto':'https'},handshakeTimeout:3000
    });
    clients.push(ws);
    return ws;
  }
  for(const [name,origin] of [[host,'http://'+host],[host,undefined],['unrelated.example',publicOrigin],[host,'https://other.example']]) {
    await assert.rejects(once(connect(name,origin),'open'));
  }
  const ws=connect(host,publicOrigin);
  await once(ws,'open');
  ws.send(JSON.stringify({type:'create',name:'Dina'}));
  const meta=JSON.parse((await once(ws,'message'))[0]);
  assert.equal(meta.type,'joined');assert.equal(meta.stunUrl,stunUrl);
});

test('Deployment settings require a canonical public address and a STUN endpoint',()=>{
  for(const value of ['http://'+host,publicOrigin+'/',publicOrigin+'/coop','*']) {
    assert.throws(()=>createVillageServer({publicOrigin:value}));
  }
  for(const value of ['https://example.org','stun:example.org:70000','turn:example.org:1000']) {
    assert.throws(()=>createVillageServer({stunUrl:value}));
  }
  assert.doesNotThrow(()=>{const app=createVillageServer({publicOrigin:'',stunUrl:''});app.close();});
});
