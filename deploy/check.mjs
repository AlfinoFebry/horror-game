// Run inside the container with no arguments, or pass the public HTTPS URL.
// Four temporary players use the same browser Origin, path and room protocol.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import WebSocket from 'ws';

const local='http://127.0.0.1:'+(process.env.PORT||4173);
const site=new URL(process.argv[2]||local);
const origin=new URL(process.argv[3]||(!process.argv[2]&&process.env.PUBLIC_ORIGIN)||site.origin);
const endpoint=new URL('/coop',site);
endpoint.protocol=site.protocol==='https:'?'wss:':'ws:';
const seats=[];
async function read(path) {
  const response=await fetch(new URL(path,site),{signal:AbortSignal.timeout(18000),redirect:'error'});
  assert.equal(response.status,200,'Unexpected response at '+path);
  return response.text();
}
async function connect(name,code) {
  const socket=new WebSocket(endpoint,{
    headers:{Host:origin.host},origin:origin.origin,handshakeTimeout:12000,perMessageDeflate:false
  });
  const seat={socket,send:data=>socket.send(JSON.stringify(data))};
  seats.push(seat);
  socket.on('error',e=>{seat.error=e;});
  socket.on('message',raw=>{
    const msg=JSON.parse(raw);
    if(msg.type==='error')seat.error=new Error(msg.message);
    if(msg.type==='joined') {seat.id=msg.id;seat.code=msg.code;}
    if(msg.type==='snapshot')seat.state=msg.s;
  });
  await once(socket,'open');
  seat.send({type:code?'join':'create',name,code});
  await until(()=>seat.id&&seat.state,'room admission');
  assert.match(seat.code,/^[A-Z0-9]{5}$/);
  return seat;
}
async function until(test,description) {
  const limit=Date.now()+15000;
  while(!test()) {
    for(const seat of seats) {
      if(seat.error)throw seat.error;
      if(seat.socket.readyState===WebSocket.CLOSED)throw new Error('Lost a client during '+description);
    }
    if(Date.now()>limit)throw new Error('Timed out waiting for '+description);
    await delay(30);
  }
}

try {
  assert.equal((await read('/healthz')).trim(),'pamali ok');
  const html=await read('/');
  assert.ok(html.includes('PAMALI')&&html.includes('<html lang="id">')&&html.includes('Permainan Baru')&&html.length>100000,
    'Expected the Indonesian standalone game');
  console.log('PASS  Game and health endpoint at '+site.origin);
  const host=await connect('Dina');
  for(const name of ['Sari','Raka','Bima'])await connect(name,host.code);
  await until(()=>seats.every(p=>Object.keys(p.state.players).length===4),'four player roster');
  assert.ok(seats.every(p=>p.code===host.code&&p.state.host===host.id));
  console.log('PASS  Four players in a temporary room on '+endpoint.protocol+' /coop');
  host.send({type:'act',cmd:{type:'difficulty',value:2}});
  host.send({type:'act',cmd:{type:'start'}});
  await until(()=>seats.every(p=>p.state.phase==='drive'&&p.state.challenge===2),'drive start');
  host.send({type:'input',u:{f:1,r:0}});
  await until(()=>seats.every(p=>p.state.drive.speed>.25&&p.state.drive.pos>.035),'replicated movement');
  console.log('PASS  All four players saw the van accelerate');
} finally {
  for(const {socket} of seats) {
    socket.close();
    const timeout=setTimeout(()=>socket.terminate(),1000);
    timeout.unref();
    socket.once('close',()=>clearTimeout(timeout));
  }
}
