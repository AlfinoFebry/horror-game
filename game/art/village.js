import {Box3,Matrix4,Frustum} from 'three/webgpu';
import {group,V} from './mesh.js';
import {doors,windows,doorWidth,windowWidth} from '../shared/world.js';
import {plants,villageForest} from './forest.js';
import {ground,arch,roadsides} from './landmarks.js';
import {houses} from './houses.js';
import {cemetery} from './cemetery.js';

// The front windows are transparent even when latched. Keep a conservative
// box around each portal and keep doors live while the hinge swings shut.
// Never cull on player location alone, or a face can vanish behind glass.
function openings(camera) {
  const projection=new Matrix4(),frustum=new Frustum();
  const ports=[...windows,...doors.filter(t=>t.type!=='interior')].map(t=>{
    const glass=t.type==='window';
    const half=(glass?windowWidth:doorWidth)*.5+.08;
    const x=Math.abs(Math.cos(t.rot))*half+.13,z=Math.abs(Math.sin(t.rot))*half+.13;
    return {t,glass,linger:0,box:new Box3(V(t.x-x,glass?.81:-.12,t.z-z),V(t.x+x,2.6,t.z+z))};
  });
  return (s,p,dt)=>{
    for(const port of ports) {
      port.linger=s?.open?.[port.t.id] ? .67 : Math.max(0,port.linger-dt);
    }
    if(!p?.house)return true;
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection,camera.coordinateSystem);
    return ports.some(port=>port.t.h===p.house&&(port.glass||port.linger>0)&&frustum.intersectsBox(port.box));
  };
}

export function village(view) {
  const {m,level,scene,camera}=view;
  const root=group(scene),exterior=group(root),lamps=[],visible=openings(camera);
  plants(m);
  ground(exterior,m,level);
  arch(exterior,m,lamps);
  roadsides(exterior,m,lamps);
  cemetery(exterior,m,level);
  const updateHomes=houses(root,m,lamps);
  villageForest(exterior,m,level);
  for(const l of lamps) l.nominal=l.power;
  function update(s,p,dt,time) {
    exterior.visible=visible(s,p,dt);
    updateHomes(s,p,dt,time,exterior.visible);
    for(const l of lamps) {
      const flicker=.99+.015*Math.sin(l.x*.6+time*8)+.018*Math.sin(time*32.2+l.z);
      const shop=l.house==='bengkel'&&!s?.power&&Math.sin(time*3.2)>.84&&Math.sin(time*41)>0;
      l.power=l.nominal*flicker*(shop?.08:1);
      if(l.glow) l.glow.material.opacity=shop?.08:.56*flicker;
    }
  }
  return {root,exterior,lamps,update};
}
export function titleCamera(camera,time,mouse={x:0,y:0}) {
  const compact=camera.aspect<1.08;
  camera.fov=compact?74:53;
  camera.position.set(compact?-.79:-2.18,1.44+Math.sin(time*.29)*.026,compact?27.7:27.54);
  camera.rotation.set((compact?-.15:.048)+mouse.y*.009+Math.sin(time*.19)*.003,(compact?-.066:.112)+mouse.x*.014+Math.sin(time*.21)*.005,0,'YXZ');
  camera.updateProjectionMatrix();
}
