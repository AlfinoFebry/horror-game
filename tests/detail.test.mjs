import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial, Vector3 } from 'three/webgpu';
import { Batch } from '../game/art/mesh.js';
import { chooseTier, SceneDetail } from '../game/art/detail.js';
import { FrameBudget, FrameQueue } from '../game/art/resolution.js';

test('WebGPU limits render-ahead while a slow device drains and the WebGL path never waits',async()=>{
  const gl=new FrameQueue();
  for(let i=0;i<10;i++)gl.submitted();
  assert.ok(gl.ready);assert.equal(gl.pending,0);
  const replies=[];
  const frames=new FrameQueue({onSubmittedWorkDone:()=>new Promise((resolve,reject)=>replies.push({resolve,reject}))});
  for(let i=0;i<3;i++)frames.submitted();
  assert.ok(!frames.ready);
  frames.completed(104);
  assert.equal(frames.limit,2);
  replies[0].resolve();await Promise.resolve();assert.ok(!frames.ready);
  replies[1].resolve();await Promise.resolve();assert.ok(frames.ready);
  replies[2].resolve();await Promise.resolve();
  frames.completed(65);
  for(let i=0;i<23;i++)frames.completed(24);
  assert.equal(frames.limit,2);
  frames.completed(20);assert.equal(frames.limit,3);
  frames.submitted();replies[3].reject(new Error('Disposed'));await Promise.resolve();
  assert.ok(frames.ready);assert.equal(frames.queue,null);
});

test('detail tiers use separate near/far thresholds and handle teleports',()=>{
  const limits=[5,10,30];
  assert.equal(chooseTier(-1,5.1,limits),1);
  assert.equal(chooseTier(0,5.1,limits),0);
  assert.equal(chooseTier(1,4.8,limits),1);
  assert.equal(chooseTier(1,4.4,limits),0);
  assert.equal(chooseTier(0,42,limits),3);
  assert.equal(chooseTier(3,1,limits),0);
});

test('mesh detail switches index ranges without reallocating or losing rig detail',()=>{
  const rig=new Group(),detail=new SceneDetail(2);
  rig.detail={rig,distances:[4,9]};
  const b=new Batch({detail,surface:new MeshStandardMaterial()});
  b.box('surface',0,1,0,1,1,1,0xffffff);
  b.grid('surface',111,68,(u,v)=>[u,v,Math.sin(v*6)],false,(u,v)=>u>.2||v>.3);
  b.grid('surface',29,21,(u,v)=>[u,v,0],true);
  b.pipe('surface',[0,1,2],[1,1,2],1,0,0x789012,9);
  b.pipe('surface',[1,1,2],[0,1,2],1,1,0x789012,12);
  b.ball('surface',0,1,0,1,1,1,0xffffff,13);
  b.ring('surface',0,2,0,.4,.02,0xc0a321);
  b.curve('surface',[[1,0,0],[0,1,0],[0,0,1]],.03,0x123456,7,21,true);
  b.finish(rig);
  const geometry=rig.children[0].geometry;
  const index=geometry.index,vertices=geometry.attributes.position;
  for(const n of index.array)assert.ok(n>=0&&n<vertices.count);
  const camera={position:new Vector3(0,1.62,0),fov:72};
  const pose=z=>{
    rig.position.z=z;
    detail.update(camera);
    assert.equal(geometry.index,index);
    assert.equal(geometry.attributes.position,vertices);
    assert.ok(geometry.drawRange.count%3===0);
    return geometry.drawRange.count;
  };
  const hi=pose(1),mid=pose(6),far=pose(20);
  assert.ok(mid<hi*.5&&far<mid*.5);
  rig.fullDetail=true;
  assert.equal(pose(20),hi);
  rig.fullDetail=false;
  assert.equal(pose(20),far);
  assert.equal(pose(1),hi);
  assert.equal(geometry.drawRange.start,0);
});

test('spatial culling measures from cell edges and respects field of view',()=>{
  const detail=new SceneDetail(2),camera={fov:72,position:new Vector3(12,0,0)};
  let tier;
  detail.track({x:0,z:0,hx:6,hz:6},[5,11,16],value=>{tier=value;});
  detail.update(camera);assert.equal(tier,1);
  camera.fov=33;
  detail.update(camera);assert.equal(tier,0);
  camera.position.x=62;
  detail.update(camera);assert.equal(tier,3);
});

test('dynamic resolution ignores pauses, is bounded, and recovers only with headroom',()=>{
  const budget=new FrameBudget();
  const run=(n,dt)=>{for(let i=0;i<n;i++)budget.sample(dt);};
  run(300,1/14);assert.equal(budget.scale,1);
  budget.reset(60);
  run(80,1/60);budget.sample(4);
  run(120,1/60);assert.equal(budget.scale,1);
  run(260,1/23);assert.equal(budget.scale,.6);
  run(240,1/78);assert.equal(budget.scale,.6);
  run(460,1/78);assert.ok(budget.scale>.6&&budget.scale<1);
  budget.reset(60);
  run(2,.35);assert.equal(budget.scale,1);
  run(1,.35);assert.equal(budget.scale,.8);
  run(1050,1/60);assert.equal(budget.scale,.85);
  budget.reset(0);assert.equal(budget.scale,1);
});
