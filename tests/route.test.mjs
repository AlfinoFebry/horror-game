import {navigate} from './pilot.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { Game,neutral } from '../game/shared/simulation.js';
import { Navigator } from '../game/shared/navigation.js';
import { HOUSE,TARGET,world,dist,clamp,face,canWalk,combination,beats,closed,houseAt,ready,exits } from '../game/shared/world.js';
import {focusTarget} from '../game/shared/actions.js';

// A reproducible run at 30 Hz. This player uses navigation to choose which
// way to walk, but every move is made with the same inputs as a human.
// No warps, inventory writes, invulnerability, or suspended hunter AI.
export function playThrough(seed,wrongTurns=0) {
  const g=new Game(seed),nav=new Navigator();
  const id='walker';g.add(id);g.start();
  const s=g.s,p=s.players[id],dt=1/30;
  const log=()=>JSON.stringify({phase:s.phase,t:s.elapsed,x:p.x,z:p.z,in:p.house,gx:s.hunter.x,gz:s.hunter.z,mode:s.hunter.mode,items:s.items});
  const advance=(seconds,controls={})=>{
    g.setInput(id,{...neutral(),yaw:p.yaw,pitch:p.pitch,...controls});
    for(let j=0;j<Math.ceil(seconds/dt);j++) {
      g.tick(dt);
      if(p.down) throw new Error('Caught. '+log());
    }
    g.collect();
  };
  const command=cmd=>g.act(id,cmd);
  // Discover the back-seat passenger and earn the one-use amulet.
  command({type:'lights'});advance(13,{mirror:true});command({type:'lights'});
  assert.ok(s.drive.amulet);
  navigate(g,exits.map((turn,i)=>i<wrongTurns?-turn:turn),11,dt,true);
  assert.deepEqual(s.route,exits.slice(0,3).map((turn,i)=>i<wrongTurns?-turn:turn));
  assert.equal(s.phase,'village');assert.equal(s.traps,wrongTurns);
  function walk(goal) {
    for(let n=0;n<20&&dist(p,goal)>.13;n++) {
      const way=nav.path(p,goal,s.open);
      if(!way.length||dist(way.at(-1),goal)>.63) throw new Error('No path to '+JSON.stringify(goal)+' '+log());
      let next=way.find(v=>dist(v,p)>.125)||goal;
      for(let j=way.length-1;j>=0;j--) if(canWalk(p,way[j],s.open,.268)) {next=way[j];break;}
      const nFrames=Math.ceil(Math.min(2,dist(p,next)/3.17)/dt)+5;
      for(let j=0;j<nFrames&&dist(p,next)>.1;j++) {
        const run=dist(p,next)>.56;
        advance(dt,{yaw:face(p,next),f:1,run});
      }
    }
    if(dist(p,goal)>.32) throw new Error('Stuck on route to '+JSON.stringify(goal)+' '+log());
  }
  const goto=(h,x,z)=>walk(world(HOUSE[h],x,z));
  function look(target) {
    const t=TARGET[target];
    advance(.16,{yaw:face(p,t),pitch:Math.atan2(t.y-1.62,dist(p,t))});
    if(p.illusion===target) command({type:'knock',id:target});
    const focus=focusTarget(s,p);
    assert.equal(focus?.id,t.id,'Expected '+t.id+' but focused '+focus?.id+'. '+log());
  }
  function use(target) {
    look(target);command({type:'use',id:target});advance(.18);
  }
  function submit(target,value) {
    command({type:'submit',id:target,value});advance(.25);
  }
  function entrance(h,back=false) {
    const d=TARGET[h+(back?'-back':'-front')];
    goto(h,0,d.lz+d.side*.933);use(d.id);
    goto(h,0,d.lz-d.side*.925);use(d.id);
    assert.equal(p.house,h,log());assert.ok(closed(s,h),log());
    advance(3.14,{seal:true});
    assert.ok(s.seals[h]);
    goto(h,-.33,HOUSE[h].d/2-1.25);
    use(h+'-chalk');
  }
  function leave(h,back=false) {
    const d=TARGET[h+(back?'-back':'-front')];
    goto(h,0,d.lz-d.side*.932);use(d.id);
    goto(h,0,d.lz+d.side*.948);
    assert.equal(houseAt(p),null);
  }
  entrance('warung');
  goto('warung',-1.143,.687);use('bowls');
  goto('warung',.884,1.45);use('book');
  // Let the village timer run while the player reads in the sealed warung.
  advance(84);
  goto('warung',1,-1.858);use('safe');advance(2.3);submit('safe',combination(s));
  assert.ok(s.items.gas);
  leave('warung',true);
  walk({x:0,z:1.21});
  entrance('ronda',true);
  goto('ronda',1.98,.21);use('schedule');use('rhythm');advance(4.11);submit('rhythm',beats);
  goto('ronda',1.35,-.974);use('tools');assert.ok(s.items.wrench);
  leave('ronda',true);
  entrance('joglo');
  goto('joglo',1.34,2.1);use('diary');
  goto('joglo',-3.59,.11);use('joglo-inside');
  goto('joglo',-3.29,-2.258);use('flowers');
  goto('joglo',3.09,-2.18);look('coffee');advance(3.77,{hold:true});assert.ok(s.items.coffee);
  leave('joglo',true);
  goto('joglo',-.732,-5.267);use('egg');
  goto('joglo',0,-5.45);
  goto('joglo',0,-3.76);use('joglo-back');
  goto('joglo',-.57,-.63);use('offer');
  goto('joglo',-.779,-2.46);use('jack');assert.ok(s.items.jack);
  leave('joglo',true);
  walk({x:0,z:-14.49});
  entrance('bengkel',true);
  goto('bengkel',-1.839,1.62);use('fuse1');
  goto('bengkel',3.38,-.051);use('bengkel-inside');
  goto('bengkel',3.59,-2.14);use('fuse2');
  if(wrongTurns===3) {goto('bengkel',1.54,3.09);use('coolant');}
  goto('bengkel',-1.54,-3.009);use('breaker');advance(2.11);submit('breaker','RLLR');
  goto('bengkel',-.38,-.396);look('lower');advance(15.3,{hold:true});
  goto('bengkel',-2.19,.041);use('tire');
  assert.ok(ready(s));leave('bengkel',true);
  walk({x:-1.35,z:-14.43});
  walk({x:-2.41,z:-1.13});
  for(const id of ['repair','fill','ignition']) {
    const t=TARGET[id];walk({x:t.x+1.13,z:t.z});use(id);
    if(id==='repair') for(const step of ['jack','wheel','tighten']) submit(id,step);
    if(id==='fill') submit(id,.79);
  }
  assert.equal(s.phase,'escape');
  navigate(g,exits,9,dt,true);
  assert.equal(s.phase,'won');
  return {elapsed:s.elapsed,scares:p.scares};
}

test('A solo run can drive, enter and latch each building, recover every part and escape with Pocong active',()=>{
  const run=playThrough(977);
  assert.ok(run.elapsed>180,String(run.elapsed));
  assert.ok(run.scares>0);
});

test('Kliwon can be escaped with coolant, the hard pursuit speed and all automatic door rules active',()=>{
  const run=playThrough(777,3);
  assert.ok(run.elapsed>180,String(run.elapsed));
});
