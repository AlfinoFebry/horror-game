import * as T from 'three/webgpu';
import {V} from './mesh.js';
import {rng,clamp,lerpAngle} from '../shared/world.js';
import {roadAt,elevation,roadPosts} from '../shared/road.js';

// Pull the lens in before a curve takes it across a bank, post or tree.
// The camera stays free to orbit the vehicle when inspecting a bend.
function clearance(pos,yaw,radius) {
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  for(let r=2.85;r<radius;r+=.25) {
    const x=pos.x+r*dx,z=pos.z+r*dz;
    const a=roadAt(-z),distance=Math.abs(x-a.center);
    if(distance>a.outer+.62||distance<a.inside-.5)return r;
    for(const p of roadPosts) {
      if(Math.abs(p.z-z)>1.8)continue;
      if(p.kind==='tree'&&Math.hypot(p.x-x,p.z-z)<p.r+.77)return r;
      if(p.kind==='sign'&&Math.abs(p.x-x)<1.94&&Math.abs(p.z-z)<.66)return r;
    }
  }
  return radius;
}

export function followCamera(root,view) {
  const {camera,m,level}=view;
  let yaw=0,arm=0;
  const aim=V(),eye=V();
  const random=rng(98768);
  const count=[60,104,174,256][level];
  const plane=new T.PlaneGeometry(1,1),drop=new T.Object3D();
  const billboard=new T.Quaternion(),upAxis=V(0,1,0);
  const drops=Array.from({length:count},()=>({
    phase:random(),life:.189+.234*random(),height:.99+random()*2.18,side:.17+random()*.51,
    spread:.24+random()*.44
  }));
  const mist=new T.InstancedMesh(plane,new T.MeshBasicMaterial({map:m.glow,color:0xabc3cf,opacity:.21,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending}),count);
  mist.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mist.frustumCulled=false;mist.visible=false;root.add(mist);
  return (d,frame,input,dt,time,reduced,shake)=>{
    if(!d){arm=0;mist.visible=false;return;}
    const speed=Math.abs(d.speed),ratio=clamp(speed/19);
    const dest=d.yaw;
    yaw=!arm||reduced?dest:lerpAngle(yaw,dest,1-Math.exp(-dt*8.3));
    const angle=yaw+input.yaw;
    const narrow=clamp((1.21-camera.aspect)/.75);
    const radius=7.1+1.53*narrow+(reduced?0:.76*ratio);
    const limit=clearance(frame,angle,radius);
    arm=arm?Math.min(limit,arm+(radius-arm)*(1-Math.exp(-dt*4.5))):limit;
    const sx=Math.sin(angle),sz=Math.cos(angle);
    eye.set(frame.x+sx*arm,0,frame.z+sz*arm);
    const up=Math.max(0,(radius-arm)*.32);
    eye.y=elevation(-eye.z)+3.36+up+.37*narrow-clamp(input.pitch*5,-2.3,1.47);
    if(!reduced)eye.y+=shake*.16*Math.cos(time*25)+d.pitch*.81;
    aim.set(frame.x-sx*2.3,frame.y+1.11,frame.z-sz*2.3);
    camera.position.copy(eye);camera.lookAt(aim);
    if(!reduced)camera.rotateZ(d.roll*.137+shake*.048*Math.sin(time*28));
    camera.fov=56+16*narrow+(reduced?0:ratio*6.2)+up*7.4;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();

    // Jets of spray follow the rotating tyres. Ballistic arcs trail toward
    // the rear while travelling forward, and toward the nose in reverse.
    mist.visible=speed>1.13;
    if(!mist.visible)return;
    mist.material.opacity=.031+.103*ratio;
    mist.position.copy(frame);mist.rotation.y=d.yaw;
    billboard.setFromAxisAngle(upAxis,-d.yaw).multiply(camera.quaternion);
    drop.quaternion.copy(billboard);
    for(let i=0;i<count;i++) {
      const a=drops[i],t=((time/a.life+a.phase)%1)*a.life;
      const foot=(i&1)?-1:1,front=(i&2)?-1:1;
      const age=clamp(t/.238);
      const dx=.89+foot*d.steer*(front<0?.11:0)+age*a.side*(ratio+.25);
      const z=(front<0?-1.31:1.53)+Math.sign(d.speed)*.201+d.speed*t*a.spread;
      const y=.057+t*a.height*(.52+.65*ratio)-4.91*t*t;
      const s=(.116+a.spread*.257)*(.61+age*ratio)*(1-(t/a.life)**3);
      drop.scale.set(s,s*.856,1);
      drop.position.set(dx*foot,y+elevation(-frame.z-z*Math.cos(d.yaw)+dx*foot*Math.sin(d.yaw))-frame.y,z);
      drop.updateMatrix();mist.setMatrixAt(i,drop.matrix);
    }
    mist.instanceMatrix.needsUpdate=true;
  };
}
