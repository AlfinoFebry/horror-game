import {createServer as http} from 'node:http';
import {createServer as https} from 'node:https';
import {readFileSync, createReadStream, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {randomInt, randomUUID} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {WebSocketServer, WebSocket} from 'ws';
import {Game,neutral} from './game/shared/simulation.js';

const root=fileURLToPath(new URL('.',import.meta.url));
// The distributed host can run alongside just Pamali.html on a fresh Node install.
const packaged=typeof PACKAGED_HOST!=='undefined'&&PACKAGED_HOST;
const files={
  '/': 'game/index.html',
  '/vendor/three.core.js':'node_modules/three/build/three.core.js',
  '/vendor/three.webgpu.js':'node_modules/three/build/three.webgpu.js',
  '/vendor/three.nodes.js':'node_modules/three/build/three.nodes.js',
  '/vendor/three.tsl.js':'node_modules/three/build/three.tsl.js',
  '/vendor/BloomNode.js':'node_modules/three/examples/jsm/tsl/display/BloomNode.js',
  '/vendor/GTAONode.js':'node_modules/three/examples/jsm/tsl/display/GTAONode.js',
  '/vendor/FXAANode.js':'node_modules/three/examples/jsm/tsl/display/FXAANode.js'
};
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const makeCode=()=>Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
function serve(req,res) {
  const fail=(status=404)=>{res.writeHead(status);res.end();};
  if(!['GET','HEAD'].includes(req.method)) return fail(405);
  let name;
  try {name=new URL(req.url,'http://localhost').pathname;} catch {return fail(400);}
  if(name==='/healthz') {
    const body='pamali ok\n';
    res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Content-Length':Buffer.byteLength(body),
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    return res.end(req.method==='HEAD'?undefined:body);
  }
  const rel=packaged
    ? (name==='/'||name==='/Pamali.html'?'Pamali.html':null)
    : Object.hasOwn(files,name)?files[name]:/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:html|css|js|svg)$/.test(name)?'game'+name:null;
  if(!rel) return fail();
  const filename=path.resolve(root,rel);
  let stat;
  try {stat=statSync(filename);} catch {return fail();}
  if(!stat.isFile()) return fail();
  res.writeHead(200,{'Content-Type':mime[path.extname(filename)]+'; charset=utf-8','Content-Length':stat.size,
    'Cache-Control':name.startsWith('/vendor/')?'private, max-age=3600':'no-cache',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(self), camera=()'});
  if(req.method==='HEAD') return res.end();
  createReadStream(filename).on('error',()=>res.destroy()).pipe(res);
}

export function createVillageServer({key,cert,publicOrigin='',stunUrl=''}={}) {
  // TLS may end at a reverse proxy. Explicitly configure the external origin
  // instead of trusting a protocol or host supplied by a forwarding header.
  const external=publicOrigin?new URL(publicOrigin):null;
  if(external&&(external.protocol!=='https:'||external.origin!==publicOrigin))
    throw new Error('PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash.');
  if(stunUrl&&(!/^stun:[a-zA-Z0-9.-]+:[1-9][0-9]{0,4}$/.test(stunUrl)||Number(stunUrl.split(':')[2])>65535))
    throw new Error('PAMALI_STUN must be empty or a STUN URL with a port.');
  const app=key&&cert?https({key,cert},serve):http(serve);
  const wss=new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false});
  const rooms=new Map();
  app.on('upgrade',(req,socket,head)=>{
    const expected=external?.origin||(key&&cert?'https':'http')+'://'+req.headers.host;
    const badOrigin=external
      ? req.headers.host!==external.host||req.headers.origin!==expected
      : req.headers.origin&&req.headers.origin!==expected;
    if(req.url!=='/coop'||badOrigin||wss.clients.size>=256)return socket.destroy();
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
  });
  const send=(ws,data)=>{
    if(ws?.readyState===WebSocket.OPEN&&ws.bufferedAmount<512*1024) ws.send(JSON.stringify(data));
  };
  function snapshot(room) {
    const events=room.game.collect(),state=room.game.s;
    for(const [id,ws] of room.clients) {
      const players={};
      for(const p of Object.values(state.players)) {
        // Omit other players' hallucinations from the wire as well as the UI.
        players[p.id]=p.id===id?p:{...p,illusion:null,disguise:0,illusionLeft:0,focus:0,scareAt:0,scareTime:0};
      }
      send(ws,{type:'snapshot',s:{...state,players},events:events.filter(e=>!e.to||e.to===id)});
    }
  }
  wss.on('connection',ws=>{
    const id=randomUUID().slice(0,8);
    const joinDeadline=setTimeout(()=>ws.terminate(),15000);
    joinDeadline.unref();
    let room=null, last=Date.now(),count=0;
    ws.alive=true;
    ws.on('pong',()=>ws.alive=true);
    ws.on('error',()=>ws.terminate());
    const error=message=>send(ws,{type:'error',message});
    ws.on('message',(bytes,binary)=>{
      if(binary) return;
      let msg;
      try {msg=JSON.parse(bytes.toString());}catch{return;}
      if(!msg||typeof msg.type!=='string') return;
      if(Date.now()-last>=1000) {last=Date.now();count=0;}
      if(++count>120) return;
      if(!room) {
        const name=typeof msg.name==='string'?msg.name.replace(/[^\p{L}0-9 _.-]/gu,'').slice(0,18):'';
        let code=typeof msg.code==='string'?msg.code.toUpperCase():'';
        if(msg.type==='create') {
          if(rooms.size>=48) return error('Server full. Try again later.');
          do {code=makeCode();} while(rooms.has(code));
          rooms.set(code,{code,game:new Game(),clients:new Map(),clock:0,frame:0});
        } else if(msg.type!=='join') return;
        const match=rooms.get(code);
        if(!match) return error('Room not found. Check the five-character code.');
        if(match.game.s.phase!=='lobby') return error('This group has already left for the village.');
        if(match.clients.size>=4) return error('All four seats are taken.');
        room=match;
        clearTimeout(joinDeadline);
        room.clients.set(id,ws);
        room.game.add(id,name);ws.lastInput=Date.now();
        send(ws,{type:'joined',code,id,...(stunUrl?{stunUrl}:{})});
        snapshot(room);
        for(const [peer,client] of room.clients) if(client.voice) send(ws,{type:'voice',id:peer,enabled:true});
        return;
      }
      const game=room.game;
      switch(msg.type) {
        case 'input':ws.lastInput=Date.now();game.setInput(id,msg.u);break;
        case 'act': {
          const before=game.s;
          game.act(id,msg.cmd);
          if(before!==game.s) {room.clock=performance.now();room.frame=0;}
          snapshot(room);
          break;
        }
        case 'signal':
          if(msg.to!==id&&room.clients.has(msg.to)) send(room.clients.get(msg.to),{type:'signal',from:id,data:msg.data});
          break;
        case 'voice':
          ws.voice=!!msg.enabled;
          for(const peer of room.clients.values()) send(peer,{type:'voice',id,enabled:!!msg.enabled});
          break;
      }
    });
    ws.on('close',()=>{
      clearTimeout(joinDeadline);
      if(!room) return;
      room.clients.delete(id);room.game.remove(id);
      if(!room.clients.size) rooms.delete(room.code);
      else snapshot(room);
    });
  });
  const step=1000/30;
  let frame=0;
  const timer=setInterval(()=>{
    frame++;
    const now=performance.now();
    for(const room of rooms.values()) {
      for(const [id,client] of room.clients) {
        if(Date.now()-client.lastInput>900) {
          const p=room.game.s.players[id];
          room.game.setInput(id,{...neutral(),yaw:p.yaw,pitch:p.pitch});
        }
      }
      if(room.game.s.phase==='lobby'||['won','lost'].includes(room.game.s.phase)) continue;
      // setInterval rounds 33.33 ms down. Use a monotonic clock so it can't
      // shorten the village grace period. Cap catch-up after host suspension.
      room.clock=Math.max(room.clock,now-6*step);
      let publish=false;
      while(now-room.clock>=step) {
        room.clock+=step;
        room.game.tick(1/30);
        if(++room.frame%2===0) publish=true;
      }
      if(publish||room.game.events.length) snapshot(room);
    }
    if(frame%450===0) for(const ws of wss.clients) {
      if(!ws.alive) {ws.terminate();continue;}
      ws.alive=false;ws.ping();
    }
  },step);
  timer.unref();
  app.once('close',()=>{clearInterval(timer);wss.close();});
  return app;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const host=process.env.HOST||(process.argv.includes('--lan')?'0.0.0.0':'127.0.0.1');
  let port=Number(process.env.PORT||5173);
  if(packaged&&!statSync(path.join(root,'Pamali.html'),{throwIfNoEntry:false})?.isFile()) {
    throw new Error('Keep Pamali.html next to Host.mjs before starting the server.');
  }
  if(!!process.env.TLS_KEY!==!!process.env.TLS_CERT)throw new Error('Set both TLS_KEY and TLS_CERT to use HTTPS.');
  const tls=!!process.env.TLS_KEY;
  const app=createVillageServer({
    ...(tls?{key:readFileSync(process.env.TLS_KEY),cert:readFileSync(process.env.TLS_CERT)}:{}),
    publicOrigin:process.env.PUBLIC_ORIGIN,stunUrl:process.env.PAMALI_STUN
  });
  // A co-op host can be launched alongside the local development server.
  // Explicit port requests are exact, even when another process owns that port.
  function retry(error) {
    if(process.env.PORT||error.code!=='EADDRINUSE'||port>=5182)throw error;
    app.listen(++port,host);
  }
  app.on('error',retry);
  app.once('listening',()=>{
    app.off('error',retry);
    const proto=tls?'https':'http';
    console.log('PAMALI — Desa Tanpa Nama  '+proto+'://localhost:'+app.address().port);
    if(process.env.PUBLIC_ORIGIN)console.log('Public site  '+process.env.PUBLIC_ORIGIN);
    else if(host==='0.0.0.0') {
      for(const addr of Object.values(networkInterfaces()).flat()) if(addr.family==='IPv4'&&!addr.internal) console.log('LAN  '+proto+'://'+addr.address+':'+app.address().port);
      if(!tls) console.log('Use HTTPS on other devices for microphone access.');
    }
  });
  app.listen(port,host);
}
