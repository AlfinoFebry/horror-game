import * as T from 'three/webgpu';
import { V,Batch,group,tint,TAU } from './mesh.js';
import { rng,clamp,doors,HOUSE,world } from '../shared/world.js';

// Broken rajah marks release a short burst of orange ash. Reusing one
// instance buffer keeps a four-house breach to a single transparent draw.
export function ash(view,root) {
  const capacity=[74,168,282,460][view.level];
  const mat=new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
  const sprites=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,capacity);
  sprites.frustumCulled=false;sprites.count=0;root.add(sprites);
  const active=[],r=rng(225),o=new T.Object3D(),col=new T.Color();
  function shower(door,n,inward) {
    const h=HOUSE[door.h];
    for(let i=0;i<n;i++) {
      const theta=r()*TAU,rad=.062+r()*.184;
      const normal=(r()-.5)*.63;
      const at=world(h,Math.cos(theta)*rad,door.lz+(normal>0?1:-1)*.186);
      const pos=V(at.x,1.665+Math.sin(theta)*rad,at.z);
      const vel=V((r()-.5)*1.3,-.5+r()*1.95,(r()-.5)*1.3);
      active.push({pos,vel,start:pos.clone(),a:theta,life:0,duration:.59+r()*1.73,size:.009+r()*.032,inward});
    }
    while(active.length>capacity) active.shift();
  }
  function event(e) {
    if(e.type==='surge') for(const d of doors.filter(d=>d.type==='door')) shower(d,Math.floor(capacity/8),false);
    if(e.type==='seal'||e.type==='breach'&&e.seal) {
      const match=doors.filter(d=>d.type==='door'&&(d.h===e.h||e.id?.startsWith(d.h+'-')));
      for(const d of match) shower(d,Math.floor(capacity*.48),e.type==='seal');
    }
  }
  function tick(dt) {
    if(!active.length) {sprites.count=0;return;}
    for(let i=active.length-1;i>=0;i--) {
      const p=active[i];p.life+=dt;
      if(p.life>=p.duration) {active.splice(i,1);continue;}
      const u=p.life/p.duration,f=p.inward?1-u:u;
      p.pos.copy(p.start).addScaledVector(p.vel,f);
      p.pos.y-=f*f*.891;
      p.pos.x+=Math.sin(p.life*6+p.a)*f*.07;
      o.position.copy(p.pos);
      o.rotation.set(p.a+u*5,p.a*3+u*7,p.a-u*4);
      o.scale.setScalar(p.size*(1-f*.9));o.scale.y*=.58;o.updateMatrix();
      sprites.setMatrixAt(i,o.matrix);
      col.setRGB(4.73*(1-f),.32+1.67*(1-f)**3,p.inward?1.12:.087);
      sprites.setColorAt(i,col);
    }
    sprites.count=active.length;sprites.instanceMatrix.needsUpdate=true;
    if(sprites.instanceColor) sprites.instanceColor.needsUpdate=true;
  }
  return {event,tick};
}

// Four fingers wrapping around a 54 mm grip. The outer side of the curve
// carries the nails. Their position follows the distal joints as they curl.
function grip(b,skin,level) {
  const bell=(x,width)=>Math.exp(-x*x/(width*width));
  for(let j=0;j<4;j++) {
    const z=-.02+j*.022,rad=.0122-.00063*j;
    const arc=new T.CatmullRomCurve3([
      V(.037,-.017,z),V(.016,-.036,z+.001),V(-.012,-.039,z+.001),
      V(-.032,-.022,z-.002),V(-.038,-.006,z-.002),V(-.034,.011-j*.0018,z+.001),
      V(-.03,.016-j*.0018,z+.002)
    ]);
    const surface=(t,a,offset=0)=>{
      const at=arc.getPointAt(t),tangent=arc.getTangentAt(t);
      const outside=V(-tangent.y,tangent.x,0).normalize();
      const along=V().crossVectors(tangent,outside);
      const crease=bell(t-.437,.009)+.78*bell(t-.481,.008)+.8*bell(t-.714,.009);
      const joint=bell(t-.456,.074)+.57*bell(t-.71,.048);
      const profile=(1.18-.314*t+.084*joint-.053*crease)*Math.sqrt(clamp((1-t)*11));
      const reach=rad*profile;
      at.addScaledVector(outside,Math.cos(a)*(reach+offset)).addScaledVector(along,Math.sin(a)*reach*.942);
      return [at.x,at.y,at.z,1-.21*crease-.135*joint-.46*Math.max(0,-Math.cos(a))-.092*j];
    };
    b.grid('skin',level?67:28,level?16:10,(t,v)=>{
      const p=surface(t,v*TAU);
      const c=tint(skin,p[3]*(1+.06*Math.sin(t*49+j)));
      return [p[0],p[1],p[2],c,t*.47,v*.23];
    },true);
    b.grid('skin',14,10,(u,v)=>{
      const end=(v-.5)*2;
      const t=.779+.143*u+.031*end*end*(1-1.44*u);
      const pt=surface(t,end*.584,.00052+.00091*Math.sin(u*Math.PI)*(1-end*end));
      const color=u<.12?0x99735a:u>.93?0xc59a78:0xba8867;
      return [pt[0],pt[1],pt[2],tint(color,.94+.069*Math.cos(v*21)),u*.14,v*.093];
    },true);
  }
}

export function handheld(view) {
  const {camera,m}=view;
  const root=group(camera),b=new Batch(m,34);
  // Local front is -Z. A knurled torch with a flared reflector, a side
  // switch, chipped collar and a hand curled around the battery tube.
  const anodized=0x3a3e39,brass=0xab8545,rubber=0x222323,steel=0x83837a;
  const shell=(z1,z2,a,d,c,kind='metal',n=24)=>b.pipe(kind,[0,0,z1],[0,0,z2],a,d,c,n);
  shell(.117,-.098,.027,.028,anodized);
  for(let j=0;j<20;j++) {
    const a=j*TAU/20,s=Math.sin(a)*.027,c=Math.cos(a)*.027;
    b.pipe('dull',[s,c,.104],[s,c,-.067],.002,.002,rubber,4);
  }
  shell(-.079,-.091,.032,.034,steel);
  shell(-.09,-.137,.034,.052,anodized);
  shell(-.129,-.19,.054,.054,rubber);
  shell(-.153,-.158,.056,.056,brass);
  for(let k=0;k<4;k++) shell(-.119-k*.01,-.123-k*.01,.052+k*.001,.053+k*.001,anodized);
  shell(-.18,-.197,.058,.061,anodized);
  shell(-.197,-.203,.061,.059,steel);
  shell(-.203,-.207,.054,.052,0x967d50);
  b.box('dull',0,.029,-.047,.023,.012,.043,rubber);
  b.box('metal',0,.034,-.047,.018,.011,.024,brass);
  b.ball('ink',0,.0401,-.053,.0026,.0014,.0026,0xe89837,8);
  for(let j=0;j<32;j++) {
    const a=b.random()*TAU;
    b.box('metal',.058*Math.cos(a),.058*Math.sin(a),-.181-b.random()*.019,.002,.004,.002,0xc1b491,0,0,a);
  }
  const skin=0xa37654;
  b.ball('skin',.027,-.013,.041,.049,.055,.076,skin,19,-.17,.24);
  b.pipe('skin',[.044,-.02,.077],[.097,-.084,.155],.043,.049,skin,17);
  b.pipe('cloth',[.08,-.069,.132],[.153,-.141,.253],.067,.081,0x526355,20);
  b.pipe('cloth',[.069,-.058,.121],[.092,-.081,.155],.066,.067,0x3c4b42,20);
  grip(b,skin,view.level);
  b.curve('skin',[[.051,.002,.079],[.035,.023,.053],[.006,.036,.019],[-.004,.039,-.01]],f=>.022-.009*f,skin,11,13);
  b.ball('skin',-.004,.039,-.011,.013,.013,.016,skin,12);
  b.ball('skin',-.003,.051,-.01,.009,.0025,.012,0xb98a6d,11);
  b.finish(root,{shadow:false,name:'Handheld torch'});
  root.visible=false;
  // Keep all pieces inside the player's collision radius without changing
  // apparent framing, even at narrow doorways.
  let swayX=0,swayY=0,lastYaw=0,lastPitch=0;
  const tick=(p,input,dt,time,reduced,scare)=>{
    root.visible=!!(p?.light&&!p.hidden&&!p.down&&scare<.18);
    if(!root.visible) return;
    const motion=reduced?0:1;
    const velocity=p.running?10.8:7.28;
    const walk=p.moving?motion:0;
    swayX+=(clamp((input.yaw-lastYaw)/(dt||.016),-3,3)*.008-swayX)*clamp(dt*6);
    swayY+=(clamp((input.pitch-lastPitch)/(dt||.016),-3,3)*.005-swayY)*clamp(dt*6);
    lastYaw=input.yaw;lastPitch=input.pitch;
    const tangent=Math.tan(camera.fov*Math.PI/360);
    const x=tangent*camera.aspect*.259,y=-tangent*.316;
    const size=.46*Math.min(1,camera.aspect*.79);
    root.scale.setScalar(size);
    root.position.set((x+Math.sin(time*velocity)*.014*walk+swayX*motion)*.46,(y+.004*Math.cos(time*2.46)+.011*walk*Math.sin(time*velocity*2)-swayY*motion)*.46,-.185);
    root.rotation.set(.124-.14*walk,.172+.03*walk*Math.sin(time*velocity),-.35+swayX,'YXZ');
  };
  return tick;
}
