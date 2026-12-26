import test from 'node:test';
import assert from 'node:assert/strict';
import {messages} from '../game/interface/messages.js';
import {language,t} from '../game/interface/locale.js';
import {Game} from '../game/shared/simulation.js';
import {targets,HOUSES,parts,world} from '../game/shared/world.js';
import {hint,objective} from '../game/shared/actions.js';
import {noteContent,controls,routeMap,journal,breakerPanel,lockPanel,repairPanel,rhythmPanel,fuelPanel} from '../game/interface/journal.js';

const translated=text=>assert.notEqual(t(text),text,'Missing translation for '+text);
test('Indonesian is the default. Dynamic counters, timers and teammate names keep their values',()=>{
  assert.equal(language,'id');
  assert.ok(messages.size>300);
  for(const [key,val] of messages) {
    assert.ok(key&&val&&key.trim()===key&&val.trim()===val,key);
  }
  assert.equal(t('Revive Driver'),'Tolong Driver');
  assert.equal(t('  Chalk × 21 '),'  Kapur × 21 ');
  assert.equal(t('Restore the offerings  ·  1 / 3'),'Kembalikan sesajen  ·  1 / 3');
  assert.equal(t('Lower tire · 11s'),'Turunkan ban · 11 dtk');
  assert.equal(t('Mbak Ani'),'Mbak Ani');
  assert.equal(t('Aim for 45 FPS'),'Target 45 FPS');
});

test('Every game interaction and objective is translated including completed parts',()=>{
  const g=new Game(31);g.add('a');g.start(true,false,4);
  const s=g.s,p=s.players.a;
  for(const target of targets) {
    translated(hint(s,p,target));
    s.open[target.id]=true;
    translated(hint(s,p,target));
  }
  for(const id of ['coffee','flowers','egg','fuse1','fuse2',...parts]) {
    p.house=null;translated(objective(s,p));
    for(const h of HOUSES) {
      Object.assign(p,world(h,0,1),{house:h.id});translated(objective(s,p));
    }
    s.items[id]=true;
  }
  for(const state of [{rhythm:true,ritual:true,power:true,filled:true},{repaired:true},{surge:true}]) {
    Object.assign(s,state);translated(objective(s,p));
    for(const target of targets)translated(hint(s,p,target));
  }
});

test('The instruction manual, route clues, puzzle panels and long notes have Indonesian copy',()=>{
  const g=new Game(512);g.add('a');g.start(true);
  const s=g.s;
  const documents=[controls(),journal(s,'a'),breakerPanel(),lockPanel(),repairPanel(s),rhythmPanel(),fuelPanel()];
  for(const id of ['notice','bowls','book','schedule','tape','diary'])documents.push(noteContent(id,s)[1]);
  for(let i=0;i<4;i++) {
    s.drive.fork=i;documents.push(routeMap(s,true,'a'),routeMap(s,false,'a'));
  }
  for(const doc of documents) {
    for(const [,text] of doc.matchAll(/>([^<>]+)</g)) {
      if(text.length<14||/^(?:Jangan buka pintu|Para pendatang|Desa Sukamaju)/.test(text))continue;
      translated(text.trim());
    }
  }
});
