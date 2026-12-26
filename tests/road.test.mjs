import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game,neutral} from '../game/shared/simulation.js';
import {driveData,driveStep,roadCenter,roadSlope,hike,disembark,nearestTrail,walkable,GATE,STRIP} from '../game/shared/road.js';
import {exits,face,SAFE_TIME,protectedTime,hunterActive,effectiveMode,partCount,world,HOUSE,dist} from '../game/shared/world.js';
import {acoustics} from '../game/sound.js';
import {navigate} from './pilot.mjs';

function party(count=1) {
  const game=new Game(9651);
  for(let i=0;i<count;i++)game.add('p'+i);
  return game;
}
function advance(g,seconds,input) {
  if(input)g.setInput(g.s.host,input);
  for(let i=0;i<Math.round(seconds*60);i++)g.tick(1/60);
}

test('The van idles without input, changes gears, brakes, reverses and stops on the handbrake',()=>{
  const g=party(2);g.start();
  const d=g.s.drive;
  g.setInput('p1',{f:1,r:1});g.act('p0',{type:'choose',side:-1});g.act('p0',{type:'skip'});
  advance(g,15);
  assert.equal(d.speed,0);assert.equal(d.pos,0);assert.equal(d.steer,0);
  advance(g,2.5,{f:1});
  assert.equal(d.gear,2);assert.ok(d.speed>6&&d.engine>1300);
  const pos=d.pos;
  advance(g,.57,{f:-1});
  assert.ok(d.speed>0&&d.speed<5&&d.pos>pos&&d.brake);
  advance(g,.55,{f:-1});assert.equal(d.speed,0);
  advance(g,.88,{f:-1});assert.ok(d.speed<0&&d.gear===-1);
  const back=d.pos;advance(g,.61,{f:-1,r:-.56});assert.ok(d.pos<back&&d.yaw<0);
  advance(g,1,{handbrake:true});assert.equal(d.speed,0);assert.equal(d.handbrake,true);
  assert.equal(g.s.phase,'drive');
});

test('Steering and wet grip allow all eight paths using pedals and digital steering inputs',()=>{
  for(let mask=0;mask<8;mask++) {
    const g=party();g.start();
    const route=exits.slice(0,3).map((side,i)=>mask&(1<<i)?-side:side);
    const s=navigate(g,route,mask%2?13:9,1/30,true);
    assert.equal(s.phase,'village');
    assert.equal(s.walked,false);
    assert.deepEqual(s.route,route);
    assert.equal(s.traps,route.filter((side,i)=>side!==exits[i]).length);
    assert.equal(s.elapsed,0);assert.equal(s.drive.damage,'strip');
    assert.equal(s.players.p0.chalk,mask===0?2:1);
  }
});

test('An early collision cannot be bypassed. All four must reach the gate on foot',()=>{
  const g=party(4);g.start();
  const s=g.s;
  advance(g,7,{f:1,r:-1});
  assert.equal(s.phase,'walk');assert.equal(s.wreck.damage,'barrier');
  assert.ok(s.drive.pos<7);assert.equal(s.elapsed,0);
  assert.equal(walkable(s.drive.x,s.drive.z,s.drive),false);
  g.act('p0',{type:'skip'});g.act('p0',{type:'start',skip:true});g.act('p0',{type:'choose',side:1});
  g.act('p0',{type:'light'});assert.equal(s.players.p0.light,false);
  assert.equal(s.phase,'walk');
  const lead=s.players.p0,last=s.players.p3;
  assert.ok(acoustics(s,lead,last,true).gain>.45);
  const hikeTogether=includeLast=>{
    for(let tick=0;tick<3900&&s.phase==='walk';tick++) {
      for(const p of Object.values(s.players)) {
        if(!includeLast&&p===last)continue;
        g.setInput(p.id,{f:1,run:true,yaw:face(p,nearestTrail(p,6))});
      }
      g.tick(1/30);
      if(!includeLast&&lead.atGate)break;
    }
  };
  hikeTogether(false);
  assert.equal(s.phase,'walk');assert.ok(lead.atGate);assert.ok(!last.atGate);
  assert.equal(acoustics(s,lead,last,true).gain,0);assert.equal(s.elapsed,0);
  assert.equal(protectedTime(s),180);
  hikeTogether(true);assert.equal(s.phase,'village');assert.equal(s.elapsed,0);
  assert.ok(s.walked);assert.equal(lead.light,true);
  assert.ok(g.collect().some(e=>e.type==='arrival'&&e.walked));
});

test('Every seat has a distinct clear exit after a crash against a rail, rock, island, tree or sign',()=>{
  const types=new Set();
  for(let pos=-8;pos<STRIP;pos+=2)for(const r of [-1,1])for(const side of [-1,1]) {
    const d=driveData();
    Object.assign(d,{x:roadCenter(pos,side),z:-pos,pos,yaw:-Math.atan(roadSlope(pos,side)),speed:pos%11+10});
    let hit;
    for(let n=0;n<150&&!hit;n++)hit=driveStep(d,{r,f:1},1/30);
    if(hit!=='collision')continue;
    types.add(d.damage);
    const spots=[];
    for(let i=0;i<4;i++) {
      const p=disembark(d,i);p.stamina=1;
      assert.ok(walkable(p.x,p.z,d));
      assert.ok(spots.every(q=>dist(p,q)>.75));spots.push({...p});
      for(let j=0;j<180&&!p.atGate&&-p.z<d.pos+16;j++) {
        hike(p,{f:1,r:0,run:true,yaw:face(p,nearestTrail(p,6))},d,1/30);
      }
      assert.ok(p.atGate||-p.z>=d.pos+16,JSON.stringify({pos,r,side,i,p}));
      assert.ok(-p.z<=GATE);
    }
  }
  assert.deepEqual(types,new Set(['barrier','rock','island','tree','sign']));
});

test('Only a lobby host can choose the difficulty. It survives a retry and overrides the route',()=>{
  for(const [mode,threat] of [[1,0],[2,0],[3,2],[4,3]]) {
    const g=party(2);
    g.act('p1',{type:'difficulty',value:4});assert.equal(g.s.challenge,0);
    g.act('p0',{type:'difficulty',value:mode});
    g.act('p0',{type:'start'});
    g.act('p0',{type:'difficulty',value:0});
    const s=navigate(g,exits.map(turn=>-turn));
    assert.equal(s.phase,'village');assert.equal(s.wrong,3);
    assert.equal(s.traps,threat);assert.equal(effectiveMode(s),mode);
    assert.equal(s.players.p0.chalk,mode===1?3:1);
    assert.equal(partCount(s),mode===4?5:4);
    g.lose('Test');g.act('p0',{type:'retry'});
    assert.equal(g.s.phase,'village');assert.equal(g.s.challenge,mode);assert.equal(g.s.traps,threat);
    assert.equal(protectedTime(g.s),180);
  }
});

test('No Pocong sound, window, ambush, pursuit or damage for exactly 180 village seconds at 30 and 60 Hz',()=>{
  for(const rate of [30,60])for(const mode of [0,1,2,3,4]) {
    const g=party(rate===30?4:1);g.start(true,false,mode);
    const s=g.s,p=s.players.p0;
    g.setInput('p0',neutral());
    g.alert(p);assert.equal(s.hunter.alert,0);g.catch(p);
    assert.equal(p.down,false);
    for(let j=1;j<SAFE_TIME*rate;j++)g.tick(1/rate);
    assert.equal(s.phase,'village');assert.equal(hunterActive(s),false);
    assert.ok(protectedTime(s)>0&&protectedTime(s)<.04);
    const events=g.collect();
    assert.ok(!events.some(e=>['window','awakening','manifest','chase','caught','hop','windup'].includes(e.type)));
    assert.equal(g.ambush(),false);assert.equal(s.hunter.target,null);
    g.tick(1/rate);
    assert.equal(s.elapsed,180);assert.ok(hunterActive(s));assert.equal(protectedTime(s),0);
    assert.ok(Object.values(s.players).every(p=>dist(p,s.hunter)>8));
    advance(g,.5);
    assert.equal(g.collect().filter(e=>e.type==='awakening').length,1);
  }
});

test('Only Kuntilanak can manifest indoors during the opening protection, even on Nightmare',()=>{
  const g=party();g.start(true,false,4);
  const p=g.s.players.p0;
  Object.assign(p,world(HOUSE.warung,0,1.53),{house:'warung',peekAt:.1,scareAt:.2});
  assert.equal(g.peek(p),false);
  advance(g,14);
  const events=g.collect();
  assert.ok(events.some(e=>e.type==='kuntilanak'));
  assert.ok(!events.some(e=>e.type==='window'||e.type==='manifest'));
  assert.equal(g.s.hunter.peek,null);
});

test('A wrong turn in the final drive or an actual impact leads to a loss',()=>{
  for(const collision of [false,true]) {
    const g=party();g.start(true);g.s.drive=driveData(true);g.phase('escape');
    if(collision)advance(g,10,{f:1,r:-1});
    else navigate(g,[1,1,1,-1]);
    assert.equal(g.s.phase,'lost');
    assert.match(g.s.reason,collision?/obstacle/:/cliff/);
  }
});
