import {clamp,exits,forward,world} from './world.js';

// Both the terrain generator and authoritative simulation use these stations.
// The road runs along -Z. X is the actual world coordinate of the rearward
// centre of the cabin, not a lane offset. All distances are in metres.
export const ROAD_X=90, GATE=410, STRIP=GATE-8, BEGIN=-14;
export const forksAt=[43,169,293], splitLength=88, exitStart=264;
export const elevation=s=>.9*Math.sin(s*.044)+1.26*Math.sin(s*.019)-.22*Math.sin(s*.086);
export const grade=s=>.0396*Math.cos(s*.044)+.02394*Math.cos(s*.019)-.01892*Math.cos(s*.086);
export const HALF_CAR=.975, FRONT=2.34, REAR=2.38;
const mix=(a,b,k)=>a+(b-a)*k;
const smooth=t=>t*t*(3-2*t);
export function roadAt(s) {
  const k=clamp((s-13)/32);
  const center=ROAD_X+smooth(k)*(3.48*Math.sin(s*.038-.69)+1.41*Math.sin(s*.061+.98)+1.23);
  let index=-1,bend=0;
  for(let n=0;n<forksAt.length;n++) {
    const t=(s-forksAt[n])/splitLength;
    if(t<=0||t>=1)continue;
    index=n;bend=Math.sin(Math.PI*t)**2;break;
  }
  const gap=bend*6.72,half=mix(3.53,2.98,bend);
  // A strip of gravel on both shoulders buys the driver a little space
  // before the steel barriers, cliff faces or the island at a fork.
  return {center,gap,half,index,outer:gap+half,inside:Math.max(0,gap-half),bend};
}
export const roadCenter=(s,side=0)=>{
  const a=roadAt(s);return a.center+a.gap*side;
};
export const roadSlope=(s,side=0)=>(roadCenter(s+.1,side)-roadCenter(s-.1,side))*5;
export const routeEnd=d=>d.escape?forksAt[2]+65:GATE;
export const forkIndex=d=>d.escape?3:Math.min(d.choices.length,2);
export const forkDistance=d=>(forksAt[d.escape?2:forkIndex(d)]+21)-d.pos;
export const section=(s)=>s<forksAt[1]-20?0:s<forksAt[2]-20?1:2;
export const roadPosts=[];
for(let i=0;i<forksAt.length;i++) {
  const at=forksAt[i];
  for(const side of [-1,1]) {
    const s=at+4,a=roadAt(s);
    roadPosts.push({x:a.center+side*(a.outer+.45),z:-s,side,r:.105,kind:'sign',index:i});
  }
  for(const offset of [23,65])roadPosts.push({x:roadCenter(at+offset),z:-at-offset,r:.23,kind:'island'});
  for(const offset of [31,42,54])roadPosts.push({x:roadCenter(at+offset),z:-at-offset,r:.64,kind:'tree'});
}
for(const [pos,side,kind,r] of [[28,-1,'rock',.64],[139,1,'tree',.71],[154,-1,'rock',.82],[278,1,'rock',.76],[393,-1,'tree',.7]]) {
  const a=roadAt(pos);
  roadPosts.push({x:a.center+side*(a.outer+r-.27),z:-pos,r,kind,side});
}
export function driveData(escape=false) {
  const pos=escape?exitStart:0;
  return {
    x:roadCenter(pos),z:-pos,pos,yaw:-Math.atan(roadSlope(pos)),speed:0,steer:0,
    engine:850,gear:1,gearTime:0,reverseHold:0,slip:0,angular:0,load:0,
    pitch:0,roll:0,gravel:false,brake:false,handbrake:false,lamps:false,
    choices:[],fork:escape?3:0,escape,impact:0,damage:null,lights:true,radio:0,
    mirrorTime:0,guest:false,amulet:false,guestTime:0,finalLie:false
  };
}
function obstacle(x,z,r) {
  const a=roadAt(-z),dx=Math.abs(x-a.center);
  if(-z<BEGIN+1)return 'barrier';
  if(dx+r>a.outer+.72)return 'barrier';
  if(a.inside>.55&&dx-r<a.inside-.55)return 'island';
  for(const p of roadPosts) {
    if(Math.abs(p.z-z)<p.r+r&&Math.hypot(x-p.x,z-p.z)<p.r+r)return p.kind;
  }
  return null;
}
// Four swept body sections cover both axles, the bumpers and both flanks.
// Test the corners explicitly at guardrails so turning a bumper into a rail
// counts even if the axle has not yet left the tarmac.
export function contact(d) {
  const c=Math.cos(d.yaw),s=Math.sin(d.yaw);
  for(const az of [-FRONT,-.77,.77,REAR]) {
    for(const ax of [-HALF_CAR,0,HALF_CAR]) {
      const hit=obstacle(d.x+ax*c+az*s,d.z-ax*s+az*c,.035);
      if(hit)return hit;
    }
  }
  for(const p of roadPosts) {
    if(Math.abs(p.z-d.z)>3.5)continue;
    const x=p.x-d.x,z=p.z-d.z,dx=x*c-z*s,dz=x*s+z*c;
    if(Math.hypot(dx-clamp(dx,-HALF_CAR,HALF_CAR),dz-clamp(dz,-FRONT,REAR))<p.r)return p.kind;
  }
  return null;
}
const damp=(a,b,rate,dt)=>mix(a,b,1-Math.exp(-rate*dt));
const approach=(a,b,rate,dt)=>a+clamp(b-a,-rate*dt,rate*dt);
const ratios=[0,3.85,2.24,1.45,1.05,.81];

// Automatic transmission and a bicycle model with speed-sensitive steering,
// lateral tyre saturation, wet shoulder grip and sprung body movement.
// No force centres the car on a road or makes a turn on the driver's behalf.
function wheels(d,u,dt,easy) {
  const old=d.speed,v=Math.abs(old),brake=u.f<-.05;
  const road=roadAt(d.pos),delta=Math.abs(d.x-road.center);
  d.gravel=delta>road.outer-.68||road.inside>.01&&delta<road.inside+.69;
  d.handbrake=!!u.handbrake;
  d.brake=d.handbrake||brake&&old>.1||u.f>0&&old<-.1;
  if(brake&&old<=.06&&!d.handbrake)d.reverseHold+=dt;else d.reverseHold=0;
  const reverse=d.reverseHold>.48||old<-.08;
  const previous=d.gear;
  d.gearTime=Math.max(0,d.gearTime-dt);
  if(reverse)d.gear=-1;
  else {
    if(d.gear<1)d.gear=1;
    if(!d.gearTime) {
      if(d.gear<5&&v>[0,5.9,10.5,15.8,21.1][d.gear])d.gear++;
      else if(d.gear>1&&v<[0,0,4.6,8.9,14.1,19][d.gear])d.gear--;
    }
  }
  if(d.gear!==previous)d.gearTime=.24;
  const throttle=reverse?Math.max(0,-u.f):Math.max(0,u.f);
  const force=(reverse?2.55:[0,3.84,3.34,2.62,1.9,1.34][d.gear])*(d.gravel?.69:1)*(d.gearTime>.08?.29:1);
  const top=easy?14.8:23.6;
  const incline=grade(d.pos)*Math.cos(d.yaw);
  // Let the gearbox hold the vehicle at rest. Above walking speed gravity
  // changes coasting, stopping distance and the load on the engine.
  const hill=9.81*incline*clamp(v/1.8);
  const driving=throttle*(reverse?-1:1)*force*clamp(((reverse?4.71:top)-v)*.75);
  const drag=.28+.00145*v*v+(throttle?.05:.56)+(d.gravel?1.78:0);
  const braking=d.handbrake?9.24:d.brake?Math.abs(u.f)*(d.gravel?4.86:7.64):0;
  d.speed=approach(old+((d.brake?0:driving)-hill)*dt,0,drag+braking,dt);
  if(Math.abs(d.speed)<.018&&(!throttle||d.brake))d.speed=0;
  const accel=(d.speed-old)/dt;
  d.load=damp(d.load,throttle&&!d.brake?clamp((.87+hill*(reverse?-.18:.18))*throttle):0,7,dt);
  const ratio=d.gear===-1?3.45:ratios[d.gear];
  d.engine=damp(d.engine,Math.max(825+d.load*364,410+v*ratio*151+d.load*286),8,dt);
  const maxTurn=.542/(1+v*v*.019);
  const turning=Math.abs(u.r)>.012;
  d.steer=approach(d.steer,u.r*maxTurn,maxTurn*(turning?(v>5?(easy?1.93:2.42):2.91):4.71),dt);
  d.steer=clamp(d.steer,-maxTurn,maxTurn);
  const beta=Math.atan(.515*Math.tan(d.steer));
  const desired=d.speed*Math.cos(beta)*Math.tan(d.steer)/2.84;
  const grip=(d.gravel?4.32:7.57)*(d.handbrake?.69:d.brake?.84:1);
  const limit=grip/Math.max(v,1);
  d.angular=damp(d.angular,clamp(desired,-limit,limit),d.handbrake?4.6:12.5,dt);
  d.slip=damp(d.slip,beta*clamp(1-Math.abs(desired)*v/21,.38,1),d.gravel?5.3:13.1,dt);
  const travel=d.yaw-d.angular*dt*.5-d.slip;
  d.yaw-=d.angular*dt;
  d.x-=Math.sin(travel)*d.speed*dt;
  d.z-=Math.cos(travel)*d.speed*dt;
  d.pos=-d.z;
  d.pitch=damp(d.pitch,clamp(accel*.0043,-.043,.031),6.1,dt);
  d.roll=damp(d.roll,clamp(d.angular*d.speed*.0083,-.07,.07),6,dt);
}
export function driveStep(d,u,dt,easy=false) {
  const n=Math.ceil(dt*120);
  for(let i=0;i<n;i++) {
    const px=d.x,pz=d.z,pyaw=d.yaw;
    wheels(d,u,dt/n,easy);
    const hit=contact(d);
    if(hit) {
      const lx=d.x-px,lz=d.z-pz;
      d.x=px;d.z=pz;d.pos=-pz;d.yaw=pyaw;
      d.impact=Math.abs(d.speed);d.damage=hit;d.speed=0;
      d.side=Math.sign((roadCenter(d.pos)-px)*(hit==='island'?1:-1))||Math.sign(lx)||1;
      d.rear=lz*Math.cos(pyaw)+lx*Math.sin(pyaw)>0;
      return 'collision';
    }
    const idx=d.escape?2:d.choices.length;
    if(idx<=2&&(!d.escape||!d.choices.length)&&d.pos>=forksAt[idx]+32) {
      const side=Math.sign(d.x-roadCenter(d.pos))||1;
      d.choices.push(side);
    }
    d.fork=d.escape?3:section(d.pos);
    if(d.escape&&d.pos>=routeEnd(d))return d.choices[0]===exits[3]?'won':'wrong';
    if(!d.escape&&d.pos>=STRIP-1.39) {
      d.impact=Math.abs(d.speed);d.damage='strip';return 'strip';
    }
  }
  return '';
}
export function walkable(x,z,d,extra=.25) {
  if(-z>GATE+1.4||-z<BEGIN+1||obstacle(x,z,extra))return false;
  const c=Math.cos(d.yaw),s=Math.sin(d.yaw),dx=x-d.x,dz=z-d.z;
  return Math.abs(dx*c-dz*s)>HALF_CAR+extra+.12||Math.abs(dx*s+dz*c)>2.45+extra;
}
export function disembark(d,index) {
  const spots=[];
  for(const side of [1,-1])for(const offset of [-.68,.69,-1.66,1.68])spots.push(world({...d,rot:d.yaw},side*1.64,offset));
  for(const offset of [3.04,-3.04,4.36,-4.36])for(const side of [0,1,-1])spots.push(world({...d,rot:d.yaw},side*.96,offset));
  for(let i=0;i<16;i++) {
    const z=d.z-4-Math.floor(i/3)*.8;
    const a=roadAt(-z);
    spots.push({x:a.center+(i%3-1)*1.05+Math.sign(d.x-a.center||1)*a.gap,z});
  }
  // Opening a door toward a crash barrier can strand someone in the
  // wedge behind the front bumper. Require a clear path past the wreck
  // on this same carriageway, and leave room for the other three players.
  const safe=[];
  for(const p of spots) {
    if(!walkable(p.x,p.z,d,.34)||safe.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<.77))continue;
    const ahead=nearestTrail(p,6);
    let clear=true;
    for(let step=1;step<=20;step++) {
      const x=mix(p.x,ahead.x,step/20),z=mix(p.z,ahead.z,step/20);
      if(-z>=GATE-.82)break;
      if(!walkable(x,z,d,.32)) {clear=false;break;}
    }
    if(!clear)continue;
    safe.push({...p,yaw:Math.atan2(p.x-ahead.x,6),pitch:-.066});
    if(safe.length>index)break;
  }
  return safe[index]||safe[0]||{x:roadCenter(d.pos+5,1),z:d.z-5,yaw:0,pitch:-.066};
}
export function hike(p,u,d,dt) {
  const len=Math.hypot(u.f,u.r);
  p.moving=!!len&&!p.atGate;
  p.running=p.moving&&u.run&&!u.crouch&&!p.tired&&p.stamina>0;
  p.crouch=!!u.crouch;
  if(!p.moving)return;
  const travel=(p.running?6.1:p.crouch?1.58:3.43)*dt/Math.max(len,1);
  const f=forward(u.yaw);
  const dx=(f.x*u.f-f.z*u.r)*travel,dz=(f.z*u.f+f.x*u.r)*travel;
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08));
  for(let i=0;i<steps;i++) {
    if(walkable(p.x+dx/steps,p.z,d))p.x+=dx/steps;
    if(walkable(p.x,p.z+dz/steps,d))p.z+=dz/steps;
  }
  if(-p.z>=GATE-.82) {p.atGate=true;p.running=p.moving=false;}
}
export const remaining=p=>Math.max(0,Math.ceil(GATE+p.z));
export function nearestTrail(p,look=8) {
  const road=roadAt(-p.z),ahead=roadAt(-p.z+look);
  const side=Math.sign(p.x-road.center)||1;
  return {x:ahead.center+side*ahead.gap,z:p.z-look};
}
