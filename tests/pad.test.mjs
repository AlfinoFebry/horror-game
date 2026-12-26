import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DrivePad} from '../game/drivepad.js';
import {driveData,driveStep} from '../game/shared/road.js';

const fakePad=(index=0)=>({
  mapping:'standard',index,connected:true,axes:[0,0,0,0],
  buttons:Array.from({length:17},()=>({pressed:false,value:0}))
});
function press(pad,i,value) {pad.buttons[i].pressed=value>.5;pad.buttons[i].value=value;}

test('Driving controls ignore stick drift, unsupported mappings and unplugged devices',()=>{
  const pad=new DrivePad(),idle=fakePad(),active=fakePad(2);
  idle.axes[0]=-.1;idle.axes[2]=.13;press(idle,6,.03);
  active.axes[0]=1;press(active,7,1);press(active,4,1);
  active.mapping='';pad.sample([idle,null,active]);assert.equal(pad.used,false);
  active.mapping='standard';pad.sample([idle,null,active]);
  assert.equal(pad.index,2);assert.equal(pad.r,1);assert.equal(pad.f,1);
  assert.equal(pad.mirror,true);assert.equal(pad.tap(4),true);
  pad.sample([idle,null,active]);assert.equal(pad.tap(4),false);
  press(active,4,0);active.axes[0]=0;press(active,7,0);
  pad.sample([idle,null,active]);
  assert.equal(pad.used,true);assert.equal(pad.mirror,false);
  press(active,4,1);pad.sample([active]);assert.equal(pad.tap(4),true);
  active.connected=false;pad.sample([active]);
  assert.equal(pad.used,false);assert.equal(pad.mirror,false);
  assert.equal(pad.f,0);assert.equal(pad.r,0);
});

test('Standard triggers and stick steer the real van, brake first, reverse and hold',()=>{
  const pad=new DrivePad(),gamepad=fakePad(),d=driveData();
  const run=seconds=>{
    for(let i=0;i<seconds*60;i++){
      pad.sample([gamepad]);
      assert.equal(driveStep(d,pad,1/60),'');
    }
  };
  gamepad.axes[0]=.4;gamepad.axes[2]=-1;press(gamepad,7,.54);
  run(1);
  assert.ok(pad.r>.17&&pad.r<.26);assert.equal(pad.lookX,-1);
  assert.ok(d.speed>1.3&&d.speed<2.1&&d.x>90);
  gamepad.axes[0]=0;press(gamepad,6,1);
  run(.34);assert.equal(d.speed,0);
  press(gamepad,7,0);run(1);assert.equal(d.gear,-1);assert.ok(d.speed<-.6);
  press(gamepad,0,1);run(1);assert.equal(d.speed,0);
  pad.sample([]);assert.equal(pad.handbrake,false);
});
