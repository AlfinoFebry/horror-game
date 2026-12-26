import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtemp,readFile,unlink,rmdir,mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { get } from 'node:https';
import { once } from 'node:events';
import WebSocket from 'ws';
import { createVillageServer } from '../server.mjs';

const bundled='C:/Program Files/Git/usr/bin/openssl.exe';
const openssl=existsSync(bundled)?bundled:'openssl';
const available=spawnSync(openssl,['version']).status===0;

test('a trusted test client can load the TLS page and open a WSS room',{skip:!available,timeout:16000},async()=>{
  // Temporary certificate for a loopback-only test. The trust setting applies
  // to these two requests only. Nothing is installed on the host.
  await mkdir('.cache',{recursive:true});
  const dir=await mkdtemp('.cache/https-'),keyPath=path.join(dir,'key.pem'),certPath=path.join(dir,'cert.pem');
  let app,ws;
  try {
    const res=spawnSync(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
      '-config','-','-keyout',keyPath,'-out',certPath,'-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1,DNS:localhost'],
      {input:'[req]\ndistinguished_name = dn\n[dn]\n'});
    assert.equal(res.status,0,String(res.stderr));
    const key=await readFile(keyPath),cert=await readFile(certPath);
    app=createVillageServer({key,cert});
    app.listen(0,'127.0.0.1');await once(app,'listening');
    const address='127.0.0.1:'+app.address().port;
    const request=get('https://'+address+'/',{ca:cert});
    const [response]=await once(request,'response');
    assert.equal(response.socket.authorized,true);
    assert.equal(response.statusCode,200);
    assert.match(response.headers['permissions-policy'],/microphone=\(self\)/);
    response.resume();
    ws=new WebSocket('wss://'+address+'/coop',{ca:cert,origin:'https://'+address});
    await once(ws,'open');
    ws.send(JSON.stringify({type:'create',name:'Raka'}));
    const [joined]=await once(ws,'message');
    assert.equal(JSON.parse(joined).type,'joined');
  } finally {
    ws?.terminate();app?.close();
    for(const file of [keyPath,certPath])if(existsSync(file))await unlink(file);
    await rmdir(dir);
  }
});
