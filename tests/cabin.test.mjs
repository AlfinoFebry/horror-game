import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,MeshStandardMaterial,Vector3} from 'three/webgpu';
import {Batch} from '../game/art/mesh.js';
import {driverGrip} from '../game/art/grip.js';
import {sweepAt} from '../game/art/windshield.js';

test('Driver hands share one mesh and sleeves track both steering limits without moving the shoulders',()=>{
  const materials={cloth:new MeshStandardMaterial(),skin:new MeshStandardMaterial()};
  const column=new Group(),hands=new Group();column.add(hands);
  const pose=driverGrip(hands,new Batch(materials),materials,2);
  const sleeves=column.children.filter(n=>n.name==='Driver sleeve');
  assert.equal(sleeves.length,2);assert.equal(hands.children.length,2);
  assert.equal(hands.children[0].geometry,hands.children[1].geometry);
  const read=(mesh,next)=>{
    const positions=mesh.geometry.attributes.position;
    for(const x of positions.array)assert.ok(Number.isFinite(x));
    return new Vector3().fromBufferAttribute(positions,next===0?0:positions.count-1);
  };
  pose(true);
  const initial=sleeves.map(n=>[read(n,0),read(n,1)]);
  for(const a of [-.69,.69,-.35,.35,0]) {
    hands.rotation.z=a;pose(true);
    for(const [index,n] of sleeves.entries()) {
      const [wrist,shoulder]=initial[index];
      const expected=wrist.clone().applyAxisAngle(new Vector3(0,0,1),a);
      assert.ok(read(n,0).distanceTo(expected)<.003);
      assert.ok(read(n,1).distanceTo(shoulder)<.061);
    }
  }
  pose(false);
  assert.ok(sleeves.every(n=>!n.visible));
});

test('Wipers return to rest after one sweep',()=>{
  const half=Math.PI/3.22;
  assert.equal(sweepAt(0),0);
  assert.ok(Math.abs(sweepAt(half)-1.102)<1e-6);
  assert.ok(Math.abs(sweepAt(half*2))<1e-6);
});
