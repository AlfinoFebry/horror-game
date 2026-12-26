import * as T from 'three/webgpu';
import {V,group,mesh,Batch} from './mesh.js';
import {parkedVan} from './coachwork.js';
import {dashboard,mirrorHeight,sideMirror} from './cabin.js';
import {windshield} from './windshield.js';
import {followCamera} from './follow.js';
import {highway} from './highway.js';
import {clamp,seatOf,lerpAngle,forward} from '../shared/world.js';
import {grade,elevation,roadAt,forksAt} from '../shared/road.js';
export {parkedVan};

// The centre mirror sees the cabin and both wing mirrors look down the
// sides of the car. Stagger their refresh, and skip off-screen mirrors.
function wingGeometry() {
  const shape=new T.Shape(),w=.101,h=.061,r=.019;
  shape.moveTo(-w+r,h);shape.lineTo(w-r,h);shape.quadraticCurveTo(w,h,w,h-r);
  shape.lineTo(w,-h+r);shape.quadraticCurveTo(w,-h,w-r,-h);
  shape.lineTo(-w+r,-h);shape.quadraticCurveTo(-w,-h,-w,-h+r);
  shape.lineTo(-w,h-r);shape.quadraticCurveTo(-w,h,-w+r,h);
  const geom=new T.ShapeGeometry(shape),uv=geom.attributes.uv,xyz=geom.attributes.position;
  for(let i=0;i<xyz.count;i++)uv.setXY(i,.5-xyz.getX(i)/(2*w),.5+xyz.getY(i)/(2*h));
  return geom;
}
function mirrorCamera(view,cabin,ghosts) {
  const {renderer,scene,m,level}=view;
  const detail=new Batch(m);
  for(const x of [-1.13,.49]) {
    detail.box('cloth',x,-.084,1.17,.38,1.17,.217,0x645243);
    detail.ball('cloth',x,.187,1.19,.193,.216,.139,0x746753,14);
    detail.box('dull',x,.083,1.85,.154,1.04,.171,0x302c28);
  }
  detail.box('cloth',-.29,-.39,1.7,1.78,.615,.236,0x675441);
  detail.box('cloth',-.3,.56,1.45,2.01,.198,2.4,0x473e38);
  detail.box('car',-.3,.394,2.21,1.98,.21,.133,0x2d3736);
  detail.box('dull',-.31,-.158,2.21,1.96,.131,.131,0x242a26);
  for(let i=0;i<6;i++) detail.box('dull',-.33,-.09+i*.071,2.204,1.62,.004,.006,0x494443);
  detail.finish(cabin,{shadow:false,name:'Rear seats'});
  const figure=ghosts.K.root.clone(true);
  cabin.add(figure);figure.visible=false;
  figure.position.set(-.28,-1.55,1.39);figure.rotation.set(0,Math.PI,0);
  figure.children[0].rotation.z=.18;
  const rt=new T.RenderTarget(level>1?640:336,level>1?178:94,{type:T.HalfFloatType});
  const rear=new T.PerspectiveCamera(14,3.61,.055,70);
  const geometry=new T.PlaneGeometry(.301,.082);
  const coords=geometry.getAttribute('uv');
  for(let i=0;i<coords.count;i++) coords.setXY(i,1-coords.getX(i),1-coords.getY(i));
  const mirror=mesh(cabin,geometry,new T.MeshBasicMaterial({map:rt.texture,color:0xc4d4d8,fog:false}),-.3,mirrorHeight,-.596,false);
  const wingShape=wingGeometry();
  const wings=[-1,1].map(side=>{
    const {x,y,z,yaw}=sideMirror(side),width=[128,192,308,420][level];
    const target=new T.RenderTarget(width,Math.round(width*.61),{type:T.HalfFloatType});
    const pane=mesh(cabin,wingShape,new T.MeshBasicMaterial({map:target.texture,color:0xa0bac6,fog:false,side:T.DoubleSide}),
      x+.019*Math.sin(yaw),y,z+.02*Math.cos(yaw),false);
    pane.rotation.y=yaw;
    return {side,pane,target,camera:new T.PerspectiveCamera(40,1.65,.069,65),last:-1};
  });
  const coord=V(),frustum=new T.Frustum(),matrix=new T.Matrix4();
  let last=-1,appeared=false;
  return {dispose() {rt.dispose();for(const wing of wings)wing.target.dispose();},draw(time,guest,looking) {
    const center=time-last>=(looking?.043:level>=2?.088:.161)||guest!==appeared;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(view.camera.projectionMatrix,view.camera.matrixWorldInverse),view.camera.coordinateSystem);
    const pick=looking?null:wings.find(w=>time-w.last>[.28,.18,.112,.066][level]&&
      frustum.intersectsSphere(new T.Sphere(coord.copy(w.pane.position).applyQuaternion(cabin.quaternion).add(cabin.position),.121)));
    if(!center&&!pick)return;
    const prev=renderer.getRenderTarget();
    mirror.visible=false;
    for(const w of wings)w.pane.visible=false;
    try {
      if(center) {
        appeared=guest;last=time;
        rear.position.set(-.287,.051,-.337).applyQuaternion(cabin.quaternion).add(cabin.position);
        rear.quaternion.copy(cabin.quaternion);rear.rotateY(Math.PI);
        figure.visible=guest;
        renderer.setRenderTarget(rt);renderer.render(scene,rear);
        figure.visible=false;
      }
      if(pick) {
        const {camera,side,pane,target}=pick;
        pick.last=time;
        camera.position.copy(pane.position);
        camera.position.z+=.125;
        camera.position.applyQuaternion(cabin.quaternion).add(cabin.position);
        camera.quaternion.copy(cabin.quaternion);
        camera.rotateY(Math.PI+side*.34);camera.rotateX(-.083);
        renderer.setRenderTarget(target);renderer.render(scene,camera);
      }
    } finally {
      renderer.setRenderTarget(prev);
      mirror.visible=true;figure.visible=false;
      for(const w of wings)w.pane.visible=true;
    }
  }};
}
export function driveWorld(view,ghosts,wreck) {
  const {scene,m,level,camera}=view,root=group(scene);
  const road=highway(root,m,level),follow=followCamera(root,view),riders=group(root);
  const cabin=group(root),updateDash=dashboard(cabin,m,level);
  const mirror=mirrorCamera(view,cabin,ghosts),updateGlass=windshield(cabin,level);
  const sideGlass=[-1,1].flatMap(side=>[0,1].map(row=>{
    const pane=mesh(cabin,new T.PlaneGeometry(row?1.23:1.24,.636),
      new T.MeshBasicMaterial({color:0x78909b,transparent:true,side:T.DoubleSide,opacity:.088,depthWrite:false}),
      side<0?-1.244:.54,.097,row?1.14:-.189,false);
    pane.rotation.y=Math.PI/2;
    return {pane,side,row};
  }));
  const frame=V(),offset=V(),eyes=V(),visual={};
  let lastPhase,shake=0;
  const update=(s,time,input,player,reduced,dt,remote)=>{
    const d=s.drive,driver=s.host===player.id,seat=seatOf(s,player.id);
    const walking=s.phase==='walk',looking=input.mirror&&!walking;
    root.visible=true;
    const exterior=input.outside&&!looking&&!walking;
    cabin.visible=!walking&&!exterior;riders.visible=!!exterior;
    if(!exterior)follow(null);
    const lamps=road(d,player,driver,walking);
    if(!exterior)wreck.update(s,!walking,time,root);
    if(walking) {
      const bob=player.moving&&!reduced?(player.running?.049:.021)*Math.sin(time*(player.running?21.64:14.5)):0;
      camera.position.set(player.x,elevation(-player.z)+(player.crouch?1.09:1.604)+bob,player.z);
      camera.rotation.set(input.pitch,input.yaw,bob*.1,'YXZ');
      camera.fov=view.footFov+(player.running&&!reduced?3:0);
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      const flash=time%1.17<.39;
      lamps.push({x:d.x,z:d.z,y:elevation(d.pos)+1.9,power:flash?8.4:2.63,range:5.12,color:flash?0xff9749:0xe8b379});
      return {road:true,drive:false,lamps,mist:1.01,flashlight:player.light};
    }
    // Smooth replicated transforms on the client. Only the host simulation
    // determines collision, transmission, speed and the route taken.
    if(!remote||lastPhase!==s.phase||Math.abs((visual.z??0)-d.z)>5)Object.assign(visual,d);
    else {
      const follow=1-Math.exp(-dt*13.5);
      const heading=forward(d.yaw);
      for(const field of ['x','z','steer','pitch','roll','speed','angular','load']) {
        const goal=d[field]+(heading[field]||0)*d.speed*.047;
        visual[field]+=(goal-visual[field])*follow;
      }
      visual.yaw=lerpAngle(visual.yaw,d.yaw-d.angular*.044,follow);
      for(const k of ['gear','engine','radio','lights','amulet','damage','pos','handbrake','brake','side','rear'])visual[k]=d[k];
    }
    lastPhase=s.phase;
    const allowGuest=!driver||Object.keys(s.players).length===1;
    const crash=s.phase==='crash',speed=Math.abs(visual.speed),yaw=visual.yaw;
    shake=crash&&!reduced?Math.exp(-s.phaseTime*2.45)*clamp(.36+d.impact*.051):0;
    const bump=reduced?0:(.0017+.006*speed/16+(d.gravel?.013:0))*Math.sin(time*17.23+visual.z*1.14);
    const incline=Math.atan(grade(-visual.z));
    const pitch=incline*Math.cos(yaw)+(reduced?0:visual.pitch+.072*shake*Math.sin(time*24));
    const roll=incline*Math.sin(yaw)+(reduced?0:visual.roll+shake*.05*Math.sin(time*33));
    cabin.rotation.set(pitch,yaw,roll,'YXZ');
    frame.set(visual.x,elevation(-visual.z)+bump,visual.z);
    cabin.position.set(.356,1.506,-.52).applyQuaternion(cabin.quaternion).add(frame);
    const rear=seat.z>0,mirrorDistance=Math.hypot(.3+seat.x,.603+seat.z);
    offset.set(seat.x,seat.y+(reduced?0:.0019*Math.sin(time*3.7)+.02*shake*Math.cos(time*43)),
      seat.z+(reduced?0:.092*shake*Math.sin(time*28)+visual.pitch*.48));
    camera.position.copy(offset.applyQuaternion(cabin.quaternion).add(cabin.position));
    const tilt=looking?Math.atan2(mirrorHeight-.015-seat.y,mirrorDistance):-.07+input.pitch;
    const lead=!reduced&&driver?clamp(-visual.angular*.159,-.1,.1):0;
    const turn=looking?Math.atan2(.3+seat.x,.603+seat.z):(rear?seat.side*.026:driver?lead:-.044)+input.yaw;
    camera.quaternion.copy(cabin.quaternion);
    camera.rotateY(turn);camera.rotateX(tilt);
    const narrow=clamp((1.06-camera.aspect)/.62);
    camera.fov=(looking?Math.min(66,(26+15*narrow)/mirrorDistance):(rear?59:72)+narrow*18)+(reduced?0:shake*4+speed*.097);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const local=(x,y,z)=>V(x,y,z).applyQuaternion(cabin.quaternion).add(frame);
    if(exterior) {
      follow(visual,frame,input,dt,time,reduced,shake);
      wreck.update(s,false,time,root,visual);
      riders.position.copy(cabin.position);riders.quaternion.copy(cabin.quaternion);
      const stop=local(0,.51,2.91);
      if(d.brake||d.gear<0||d.lights||crash) lamps.push({x:stop.x,y:stop.y,z:stop.z,
        color:d.gear<0?0xffe8c4:0xff2609,power:d.gear<0?4.56:d.brake||crash?3.41:.55,range:3.8,weight:2});
    }
    const dash=local(.15,1.63,-.356);
    lamps.push({x:dash.x,y:dash.y,z:dash.z,power:.393,range:1.68,color:0xffc595,weight:2.6});
    if(d.lights) {
      const hood=local(0,1.21,-4.34);
      lamps.push({x:hood.x,y:hood.y,z:hood.z,power:3.71,range:8.9,color:0xf7d8ab,weight:1.57});
    }
    const occupants=Object.values(s.players);
    for(const {pane,side,row} of sideGlass) {
      const open=occupants.some(p=>{
        const at=seatOf(s,p.id);
        return at.side===side&&!!at.z===!!row&&p.windowDown;
      });
      pane.position.y+=((open?-.56:.097)-pane.position.y)*clamp(dt*6);
    }
    for(const q of occupants)if(q.handLamp&&q.id!==s.host) {
      const at=forksAt[d.escape?2:d.fork]+4,side=q.handLamp;
      const sign=roadAt(at);
      const pt=at-d.pos>0&&at-d.pos<24?V(sign.center+side*(sign.outer+.38),2.58+elevation(at),-at+1.59):
        local(side*3.1,1.81,-7.76);
      lamps.push({x:pt.x,y:pt.y,z:pt.z,power:10,range:5.6,color:0xffebbc,weight:3});
    }
    if(!exterior){updateDash(visual,time,dt,driver,reduced);updateGlass(time,dt,d);}
    const headlights=d.lights&&(!crash||!reduced&&s.phaseTime<1.37&&Math.sin(time*41)>.27);
    return {drive:true,road:true,exterior,seats:exterior?riders:cabin,lamps,mist:1.035,flashlight:headlights,heading:yaw,pitch,
      axle:eyes.set(0,1.51,-.68).applyQuaternion(cabin.quaternion).add(frame),
      beforeRender:exterior?wreck.capture:()=>mirror.draw(time,allowGuest&&d.guest,looking)};
  };
  root.visible=false;
  return {root,cabin,update,dispose:()=>mirror.dispose()};
}
