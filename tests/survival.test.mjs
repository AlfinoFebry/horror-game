import {navigate} from './pilot.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game,neutral } from '../game/shared/simulation.js';
import { SAFE_TIME,HOUSE,HOUSES,doors,windows,targets,world,TARGET,blocked,dist,closed,warded,houseAt,face,combination,beats,ready,exits,clearSight,canWalk } from '../game/shared/world.js';
import { nearby,focusTarget } from '../game/shared/actions.js';
import { Navigator } from '../game/shared/navigation.js';

function create(n=1) {
  const g=new Game(100);
  for(let i=0;i<n;i++) g.add('p'+i);
  g.start(true);
  return [g,g.s,...Object.values(g.s.players)];
}
// Fixtures for encounters that can only occur after the grace period.
function afterGrace(n=1) {
  const setup=create(n);
  setup[1].elapsed=SAFE_TIME+1;
  setup[1].storm=SAFE_TIME+24;
  return setup;
}
function stand(g,p,v,t) {
  const yaw=face(v,t);
  Object.assign(p,v,{yaw,house:houseAt(v),pitch:Math.atan2(t.y-1.62,dist(v,t))});
  g.setInput(p.id,{...neutral(),yaw,pitch:p.pitch});
}
function tick(g,time) {
  for(let i=0;i<Math.ceil(time*30);i++) g.tick(1/30);
}
function use(g,p,t) {
  g.act(p.id,{type:'use',id:t.id});g.s.time+=.2;
}
test('Every entrance admits a walkable route and can be sealed from either side',()=>{
  for(const d of doors.filter(t=>t.type==='door')) {
    const [g,s,p]=afterGrace();
    const h=HOUSE[d.h],out=world(h,0,d.lz+d.side*.91),inside=world(h,0,d.lz-d.side*.95);
    stand(g,p,out,d);
    assert.equal(canWalk(out,inside,s.open),false);
    assert.equal(warded(s,h.id),true);
    use(g,p,d);
    assert.equal(s.open[d.id],true,d.id);
    assert.equal(canWalk(out,inside,s.open),true,d.id);
    assert.equal(warded(s,h.id),false);
    stand(g,p,inside,d);Object.assign(s.hunter,inside);
    use(g,p,d);
    assert.equal(closed(s,h.id),true);
    assert.equal(houseAt(s.hunter),null);
    g.setInput(p.id,{...neutral(),yaw:p.yaw,seal:true});
    tick(g,3.2);
    assert.equal(warded(s,h.id),true);
    assert.equal(p.chalk,0);
  }
});
test('No closed-window kill, and only a Kuntilanak event can jump the player inside',()=>{
  const [g,s,p]=afterGrace();
  const win=windows[0],h=HOUSE[win.h];
  stand(g,p,world(h,win.lx,win.lz-.59),win);
  p.grace=0;
  assert.equal(g.peek(p),true);
  assert.equal(houseAt(s.hunter),null);
  assert.equal(s.hunter.mode,'peek');
  assert.equal(clearSight(s.hunter,p,s.open),false);
  g.catch(p);assert.equal(p.down,false);
  tick(g,3);assert.equal(p.down,false);
  g.scare(p);assert.ok(g.collect().some(e=>e.type==='kuntilanak'&&e.to===p.id));
  p.house=null;g.scare(p);assert.equal(g.collect().length,0);
});
test('Window latches count toward the seal and the hunter never phases through glass',()=>{
  const [g,s,p]=create();
  const win=windows[0],h=HOUSE[win.h];
  stand(g,p,world(h,win.lx,win.lz-1.23),win);
  use(g,p,win);
  assert.ok(!closed(s,h.id));
  assert.equal(canWalk(p,world(h,win.lx,win.lz+1),s.open),false);
  use(g,p,win);assert.ok(closed(s,h.id));
});
test('Each target can be focused from a collision-free point connected to the road',()=>{
  const [g,s,p]=create(), nav=new Navigator();
  s.open=Object.fromEntries(doors.map(d=>[d.id,true]));
  const failures=[];
  for(const t of targets) {
    s.traps=t.id==='coolant'?3:0;
    let found=false;
    for(let j=0;j<36&&!found;j++) {
      const a=j*Math.PI/18;
      for(const r of [1.35,1.8,2.22,.93]) {
        const v={x:t.x+Math.cos(a)*r,z:t.z+Math.sin(a)*r};
        if(blocked(v.x,v.z,s.open)||t.h&&!t.outside&&t.type!=='door'&&houseAt(v)!==t.h) continue;
        stand(g,p,v,t);
        if(focusTarget(s,p)?.id!==t.id) continue;
        const path=nav.path({x:0,z:17.5},p,s.open);
        if(path.length&&dist(path.at(-1),p)<.7) {found=true;break;}
      }
    }
    if(!found) failures.push(t.id);
  }
  assert.deepEqual(failures,[]);
});
test('Hallucinations are private and teammates can intervene',()=>{
  const [g,s,p,q]=create(2);
  const d=doors[0],h=HOUSE[d.h];
  stand(g,p,world(h,0,d.lz-1.2),d);
  stand(g,q,world(h,.76,d.lz-1.5),d);
  p.illusion=d.id;
  assert.equal(q.illusion,null);
  g.act(q.id,{type:'shout'});
  assert.equal(p.illusion,null);
  assert.ok(closed(s,h.id));
  p.illusion=d.id;
  g.act(p.id,{type:'knock',id:d.id});
  assert.equal(p.illusion,null);
  p.illusion=d.id;use(g,p,d);
  assert.equal(closed(s,h.id),false);
  assert.ok(g.events.find(e=>e.type==='kuntilanak'&&e.to===p.id));
});
test('All three forks set difficulty and the hidden mirror event earns an amulet',()=>{
  for(let bad=0;bad<=3;bad++) {
    const [g]=create();g.start();
    const s=g.s;
    g.act('p0',{type:'lights'});
    g.setInput('p0',{...neutral(),mirror:true,f:0});tick(g,13);
    assert.ok(s.drive.amulet);
    navigate(g,exits.map((side,j)=>j<bad?-side:side));
    assert.equal(s.drive.damage,'strip');
    assert.equal(s.phase,'village');assert.equal(s.traps,bad);
    assert.equal(s.players.p0.protection,1);
  }
});
test('Co-op credits team pickups once, respects reach, and finishes every repair stage',()=>{
  const [g,s,p,q]=create(2);
  const submit=(id,value)=>g.act(p.id,{type:'submit',id,value});
  const near=id=>{
    const t=TARGET[id],h=HOUSE[t.h];
    const spot=h?world(h,t.lx-(id==='coffee'?1:0),t.lz+(id==='egg'?.52:1.15)):{x:t.x+1,z:t.z};
    stand(g,p,spot,t);
    assert.equal(nearby(s,p).includes(t),true,id);
    return t;
  };
  submit('safe',combination(s));assert.equal(s.items.gas,undefined);
  near('safe');submit('safe','0000');assert.equal(s.items.gas,undefined);
  submit('safe',combination(s));assert.ok(s.items.gas);
  near('rhythm');submit('rhythm',beats);assert.ok(s.rhythm);use(g,p,near('tools'));
  for(const id of ['flowers','egg','fuse1','fuse2']) use(g,p,near(id));
  near('coffee');g.setInput(p.id,{...neutral(),yaw:p.yaw,hold:true});tick(g,3.6);
  assert.ok(s.items.coffee);
  use(g,p,near('offer'));use(g,p,near('jack'));assert.ok(s.items.jack);
  near('breaker');submit('breaker','RLLR');assert.ok(s.power);
  near('lower');g.setInput(p.id,{...neutral(),yaw:p.yaw,hold:true});
  tick(g,15.3);
  assert.equal(s.lower,15);use(g,p,near('tire'));assert.ok(ready(s));
  near('repair');for(const step of ['jack','wheel','tighten']) submit('repair',step);
  assert.ok(s.repaired);
  near('fill');submit('fill',.6);assert.equal(s.filled,false);
  submit('fill',.8);assert.ok(s.surge);assert.ok(HOUSES.every(h=>!warded(s,h.id)));
  use(g,p,near('ignition'));assert.equal(s.phase,'escape');
  navigate(g);assert.equal(s.phase,'won');
});

test('The outdoor ambush director respects house boundaries and leaves time to react',()=>{
  const [g,s,p]=afterGrace();p.grace=0;
  const h=HOUSE.warung;
  stand(g,p,world(h,0,1.53),doors[0]);
  assert.equal(g.ambush(),false);
  stand(g,p,{x:0,z:20},{x:0,y:1.6,z:14});
  assert.ok(g.ambush());
  assert.ok(dist(p,s.hunter)>4);
  assert.equal(s.hunter.mode,'chase');
  assert.equal(houseAt(s.hunter),null);
  assert.ok(s.hunter.stun>.9);
  assert.equal(g.ambush(),false);
  tick(g,1);assert.equal(s.phase,'village');
  tick(g,2.56);assert.equal(s.phase,'lost');
});
test('The timer schedules both a window appearance and a private indoor scare without entering the house',()=>{
  const [g,s,p]=afterGrace();
  stand(g,p,world(HOUSE.warung,0,1.45),windows[0]);
  p.scareAt=s.time+5;p.peekAt=s.time+1;
  tick(g,14.4);
  const e=g.collect();
  assert.ok(e.some(v=>v.type==='window'));
  assert.ok(e.some(v=>v.type==='kuntilanak'&&v.to===p.id));
  assert.equal(p.down,false);assert.equal(houseAt(s.hunter),null);
});
test('Closing a latch during a lunge cancels the hit and a downed friend can be revived',()=>{
  const [g,s,p,q]=afterGrace(2),h=HOUSE.ronda,d=TARGET['ronda-front'];
  stand(g,p,world(h,0,d.lz-.49),d);
  g.toggle(p,d);p.grace=0;
  Object.assign(s.hunter,world(h,0,d.lz+.54));
  tick(g,.1);assert.equal(s.hunter.lungeAt,p.id);
  g.toggle(p,d);tick(g,1);
  assert.ok(closed(s,h.id));assert.equal(p.down,false);
  stand(g,p,{x:0,z:4.33},d);
  stand(g,q,{x:1.14,z:4.34},{...p,y:1.5});
  p.grace=0;g.catch(p);assert.ok(p.down);
  g.setInput(q.id,{...neutral(),yaw:q.yaw,hold:true});
  tick(g,3.19);
  assert.equal(p.down,false);assert.ok(p.grace>0);
  assert.equal(s.revives,1);
});
