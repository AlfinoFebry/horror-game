// Metres. Local +Z is the front of every house. All collision, acoustics and
// interaction tests run against this same layout on the browser and the server.
export const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
export const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
export function rng(seed) {
  let n = seed | 0;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let x = Math.imul(n ^ n >>> 15, 1 | n);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}
export const forward = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const face = (a,b) => Math.atan2(a.x-b.x, a.z-b.z);
export const lerpAngle = (a,b,t) => a + Math.atan2(Math.sin(b-a), Math.cos(b-a)) * t;
export function world(h, x, z) {
  const c = Math.cos(h.rot), s = Math.sin(h.rot);
  return {x:h.x + x*c + z*s, z:h.z + z*c - x*s};
}
export function local(h, p) {
  const x = p.x - h.x, z = p.z - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot);
  return {x:x*c - z*s, z:z*c + x*s};
}

export const CAR = { x:-1.8, z:22.7, rot:0.13 };
// Right-hand drive. Camera, voice panning and passenger lamps share these
// positions. Reassign the driver's seat when ownership transfers.
const seats=[
  {x:0,y:0,z:0,side:1}, {x:-.713,y:0,z:0,side:-1},
  {x:-.519,y:.073,z:.807,side:-1}, {x:-.136,y:.073,z:.807,side:1}
];
export function seatOf(s,id) {
  if(!s||id===s.host) return seats[0];
  const others=Object.values(s.players).filter(p=>p.id!==s.host).sort((a,b)=>a.index-b.index);
  return seats[others.findIndex(p=>p.id===id)+1];
}
export const TREE = { x:0.1, z:-3.8 };
export const LIMITS = { x:18.7, north:-20.2, south:28.4 };
export const HOUSES = [
  { id:'warung', name:'Warung Bu Sri', item:'Gasoline', x:7.65,z:7.35,w:8.8,d:7.6,rot:-0.46, type:'warung', number:'09' },
  { id:'ronda', name:'Pos Ronda', item:'Lug wrench', x:-7.6,z:6.5,w:7.6,d:6.9,rot:0.43, type:'ronda', number:'04' },
  { id:'joglo', name:'Rumah Pak RT', item:'Car jack', x:-8.5,z:-7.8,w:10.5,d:9.3,rot:0.32, type:'joglo', number:'01' },
  { id:'bengkel', name:'Bengkel Jaya', item:'Spare tire', x:8.7,z:-8.6,w:9.8,d:8.5,rot:-0.33, type:'bengkel', number:'12' }
];
export const HOUSE = Object.fromEntries(HOUSES.map(h=>[h.id,h]));
export const walls = [], obstacles = [], doors = [], windows = [], props = [], targets = [];
export const doorWidth = 1.58, windowWidth = 1.72, radius = 0.265;
function rect(h, x,z,w,d, extra={}) {
  const {x:cx,z:cz} = world(h,x,z);
  const cos = Math.cos(h.rot), sin = Math.sin(h.rot);
  const b = {x:cx,z:cz, cos,sin,rot:h.rot,hx:w/2,hz:d/2,lx:x,lz:z,w,d,h:h.id,
    bx:(w*Math.abs(cos)+d*Math.abs(sin))/2,bz:(d*Math.abs(cos)+w*Math.abs(sin))/2, ...extra};
  obstacles.push(b);
  return b;
}
const exterior = {x:0,z:0,rot:0,id:null};
function thing(h,type,x,z,w,d,y=0.9,solid=true) {
  const node = {type,lx:x,lz:z,w,d,y,h:h.id,rot:h.rot,...world(h,x,z)};
  props.push(node);
  if (solid) rect(h,x,z,w,d,{prop:type,high:y>1.36});
  return node;
}
function target(h,id,type,x,z,y=1.05,label='',extra={}) {
  const t = {id,type,lx:x,lz:z,h:h.id,...world(h,x,z),y,label,...extra};
  targets.push(t);
  return t;
}
function wall(h,x,z,w,d,kind='wall',opening) {
  const b=rect(h,x,z,w,d,{kind,high:true,opening});
  walls.push(b);
}
for (const h of HOUSES) {
  const X=h.w/2,Z=h.d/2;
  // A rear door shares the central aisle with the front entrance.
  for (const side of [1,-1]) {
    const z=side*Z;
    const id=h.id+(side===1?'-front':'-back');
    const door=target(h,id,'door',0,z,1.15,side===1?'Front door':'Back door',{side,rot:h.rot+(side===1?0:Math.PI)});
    doors.push(door);
    wall(h,0,z,doorWidth,.18,'door',id);
    for (const sign of [-1,1]) {
      const W = X-doorWidth/2, m = doorWidth/2+W/2;
      if (side===-1) {
        wall(h,sign*m,z,W,.18);
        continue;
      }
      // Glass panes with hinged shutters and a real sill.
      const winId=h.id+(sign===1?'-east':'-west');
      windows.push(target(h,winId,'window',sign*m,z,1.42,'Window',{side:sign,rot:h.rot}));
      const shoulder=(W-windowWidth)/2;
      wall(h,sign*(doorWidth/2+shoulder/2),z,shoulder,.18);
      wall(h,sign*m,z,windowWidth,.18,'window',winId);
      wall(h,sign*(X-shoulder/2),z,shoulder,.18);
    }
  }
  for(const side of [-1,1]) {
    wall(h,side*X,0,.18,h.d);
    for (const x of [X-.26,.98]) rect(h,side*x,Z+1.3,.14,.14,{prop:'column',high:true});
    rect(h,side*(X/2+.372),Z+1.31,X-1.21,.092,{prop:'railing'});
  }
  // A real partition, with a passable opening to the side room.
  if(h.id==='joglo'||h.id==='bengkel') {
    const dir=h.id==='joglo'?-1:1;
    wall(h,dir*(X-0.42),-1.02,.84,.13,'partition');
    wall(h,dir*(X-2.94),-1.02,1.28,.13,'partition');
    wall(h,dir*(X-3.52),-(Z+1.02)/2,.13,Z-1.02,'partition');
    const id=h.id+'-inside', x=dir*(X-1.57);
    doors.push(target(h,id,'interior',x,-1.02,1.18,h.id==='joglo'?'Bathroom':'Storeroom',{side:1,rot:h.rot}));
    wall(h,x,-1.02,1.46,.14,'door',id);
  }
  thing(h,'wardrobe',-X+.64,h.id==='joglo'?1.75:-Z+1.02,1.03,1.08,2.12);
  target(h,h.id+'-wardrobe','hide',-X+1.2,h.id==='joglo'?1.75:-Z+1.02,1.18,'Hide in wardrobe');
  thing(h,'stool',-1.44,Z-.73,.54,.5,.55);
  target(h,h.id+'-chalk','chalk',-1.44,Z-.73,.68,'Take chalk');
}
{
  const h=HOUSE.warung;
  thing(h,'counter',2.65,.04,1.18,4.56,1.02);
  thing(h,'shelf',3.92,-.86,.65,3.96,2.15);
  thing(h,'table',-2.45,.7,1.42,2.72,.83);
  thing(h,'bench',-3.53,.63,.46,2.56,.48);
  thing(h,'cabinet',1.98,-3.22,1.72,.86,1.82);
  target(h,'bowls','read',-2.38,.65,.99,'Inspect the four bowls');
  target(h,'book','read',2.4,1.51,1.08,'Read Buku Utang');
  target(h,'safe','lock',1.95,-2.72,1.18,'Open gasoline locker');
  target(h,'notice','read',-.99,-3.64,1.48,'Read evacuation order');
}
{
  const h=HOUSE.ronda;
  thing(h,'table',-2.18,.74,1.68,2.64,.8);
  thing(h,'bench',2.91,1.55,1.03,2.52,.43);
  thing(h,'chest',1.95,-2.65,1.92,.94,.9);
  thing(h,'drum',2.51,-.62,.72,.68,1.65);
  target(h,'schedule','read',3.63,-.88,1.65,'Read watch schedule');
  target(h,'rhythm','drum',2.51,-.62,1.42,'Strike the kentongan');
  target(h,'tools','item',1.95,-2.25,1,'Check tool chest');
  target(h,'tape','read',-1.86,1.12,.98,'Play the cassette');
}
{
  const h=HOUSE.joglo;
  thing(h,'altar',-1.55,.64,2.55,1.15,.95);
  thing(h,'stove',4.46,-2.48,1.14,2.77,.94);
  thing(h,'bath',-4.29,-3.32,1.43,2.03,.9);
  thing(h,'table',2.98,1.37,2.12,1.32,.82);
  thing(h,'chest',-1.09,-4,.92,.84,.76);
  thing(h,'coop',-1.85,-6.34,2.3,1.46,1.44);
  target(h,'offer','altar',-1.55,.8,1.1,'Restore offerings');
  target(h,'diary','read',2.97,1.5,.89,'Read Pak RT’s journal');
  target(h,'coffee','brew',4.23,-2.18,1.13,'Brew bitter coffee');
  target(h,'flowers','pickup',-4.24,-3.23,1.04,'Take seven flowers');
  target(h,'egg','pickup',-1.76,-5.68,.78,'Take a raw egg',{outside:true});
  target(h,'jack','item',-1.12,-3.6,.91,'Check sacred chest');
}
{
  const h=HOUSE.bengkel;
  thing(h,'bench',-3.61,1.77,1.51,2.43,.89);
  thing(h,'table',3.46,-3.5,2.22,1.01,.94);
  thing(h,'hoist',-2.11,-1.7,2.38,1.55,.1);
  thing(h,'bike',2.85,1.66,1.14,2.21,1.3);
  thing(h,'rack',-4.45,-.68,.59,2.48,1.88);
  target(h,'fuse1','pickup',-3.29,1.55,.98,'Take ceramic fuse');
  target(h,'fuse2','pickup',3.29,-3.48,1.03,'Take ceramic fuse');
  target(h,'fuse3','pickup',-4.16,-.47,1.36,'Take spare fuse');
  target(h,'breaker','power',-1.83,-4.06,1.39,'Wire the breaker');
  target(h,'lower','hoist',-1.03,-.98,1.3,'Lower the tire');
  target(h,'tire','item',-2.27,-1.31,.86,'Take spare tire');
  target(h,'coolant','pickup',2.14,3.76,.66,'Take radiator coolant');
  thing(h,'crate',2.14,3.76,.96,.6,.51);
}
rect(CAR,0,0,2.03,4.7,{prop:'car',high:true});
target(CAR,'repair','car',1.05,-1.31,.57,'Repair the van');
target(CAR,'fill','fuel',1.05,1.71,1.02,'Refuel the van');
target(CAR,'ignition','start',1.08,-.38,1.34,'Start the engine');
target(CAR,'check','check',0,-2.4,1.04,'Inspect the van');
for(const sign of [-1,1]) {
  rect(exterior,sign*3.6,16,1.69,1.55,{prop:'gate',high:true});
  rect(exterior,sign*6.22,16,4.4,.82,{prop:'garden-wall'});
  rect(exterior,sign*4.96,22.24,.18,12.2,{prop:'fence'});
  rect(exterior,sign*3.45,1,.22,.22,{prop:'pole',high:true});
  rect(exterior,sign*3.65,13.54,.24,.24,{prop:'pole',high:true});
}
rect(exterior,TREE.x,TREE.z,2.55,2.39,{prop:'banyan',high:true});
// The distant jungle is outside the play area. Give the trees and graves
// inside the boundary a trunk or base so the player can't walk through them.
for(const [x,z,r] of [[-6.8,20,.62],[6.7,20.9,.4],[-5.1,14,.51],[5.7,14.3,.25],[-4.6,25.1,.62],
  [10.35,14.8,.7],[-2.7,-12.4,.44],[2.9,-14.8,.24],[-4.3,15.4,.18],[6.4,17.6,.18],[-14,12,.17],
  [12.4,5,.18],[5.73,-.4,.17],[-3.82,-.77,.17],[1.8,-14,.17],[-1.74,-16,.17],[-10.4,-14.2,.18]]) {
  rect(exterior,x,z,r*1.9,r*1.9,{prop:'tree',high:true});
}
for(let i=0;i<14;i++) rect(exterior,(i%7-3)*1.76-3.4,-16.3-Math.floor(i/7)*2.42,1.03,1.89,{prop:'grave'});
export const TARGET = Object.fromEntries(targets.map(t=>[t.id,t]));
export function houseAt(p) {
  for(const h of HOUSES) {
    const v=local(h,p);
    if(Math.abs(v.x)<h.w/2 && Math.abs(v.z)<h.d/2) return h.id;
  }
  return null;
}
export const closed = (s,id) => !doors.some(d=>d.h===id && d.type==='door' && s.open[d.id])
    && !windows.some(w=>w.h===id && s.open[w.id]);
export const warded = (s,id) => closed(s,id)&&s.seals[id]&&!s.surge;

export function blocked(x,z,open,r=radius) {
  if(Math.abs(x)>LIMITS.x-r||z<LIMITS.north+r||z>LIMITS.south-r) return true;
  for(const b of obstacles) {
    const dx=x-b.x,dz=z-b.z;
    if(Math.abs(dx)>b.bx+r||Math.abs(dz)>b.bz+r||(b.kind==='door'&&open[b.opening])) continue;
    const a=Math.max(0,Math.abs(dx*b.cos-dz*b.sin)-b.hx);
    const c=Math.max(0,Math.abs(dx*b.sin+dz*b.cos)-b.hz);
    if(a*a+c*c<r*r) return true;
  }
  return false;
}

// Segments are clipped against rotated rectangles, including very thin doors.
export function crosses(a,b,box,pad=0) {
  const x=a.x-box.x,z=a.z-box.z, vx=b.x-a.x,vz=b.z-a.z;
  if(Math.min(x,x+vx)>box.bx+pad || Math.max(x,x+vx)<-box.bx-pad ||
     Math.min(z,z+vz)>box.bz+pad || Math.max(z,z+vz)<-box.bz-pad) return false;
  let near=0, far=1;
  for(let i=0;i<2;i++) {
    const s=i?box.sin:box.cos,c=i?box.cos:-box.sin;
    const start=x*s+z*c,dir=vx*s+vz*c, w=(i?box.hz:box.hx)+pad;
    if(Math.abs(dir)<1e-8) {
      if(Math.abs(start)>w) return false;
    } else {
      const t1=(-w-start)/dir,t2=(w-start)/dir;
      near=Math.max(near,Math.min(t1,t2)); far=Math.min(far,Math.max(t1,t2));
      if(near>far) return false;
    }
  }
  return true;
}
export function clearSight(a,b,open,ignore=null,glass=false) {
  for(const box of walls) {
    if(box.opening && (box.opening===ignore || open[box.opening] || (glass&&box.kind==='window'))) continue;
    if(crosses(a,b,box)) return false;
  }
  return true;
}
export function canWalk(a,b,open,r=radius) {
  for(const box of obstacles) {
    if(box.kind==='door' && open[box.opening]) continue;
    if(crosses(a,b,box,r)) return false;
  }
  return true;
}
export function move(body,dx,dz,open,r=radius) {
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16));
  for(let i=0;i<steps;i++) {
    let x=dx/steps,z=dz/steps;
    // Resolve along local wall normals, so angled thresholds don't snag.
    for(let j=0;j<2;j++) {
      for(const b of obstacles) {
        const vx=body.x+x-b.x,vz=body.z+z-b.z;
        if(Math.abs(vx)>b.bx+r||Math.abs(vz)>b.bz+r||(b.kind==='door'&&open[b.opening])) continue;
        const lx=vx*b.cos-vz*b.sin,lz=vx*b.sin+vz*b.cos;
        const ax=lx-clamp(lx,-b.hx,b.hx),az=lz-clamp(lz,-b.hz,b.hz);
        const d=Math.hypot(ax,az);
        if(d>=r) continue;
        if(d<1e-7) { x=z=0; continue; }
        const adjust=(r-d)/d;
        x+=(ax*b.cos+az*b.sin)*adjust; z+=(az*b.cos-ax*b.sin)*adjust;
      }
    }
    body.x=clamp(body.x+x,-LIMITS.x+r,LIMITS.x-r);
    body.z=clamp(body.z+z,LIMITS.north+r,LIMITS.south-r);
  }
}
export function walkInput(p,input,open,dt) {
  const len=Math.hypot(input.f,input.r);
  p.moving=!!len && !p.hidden && !p.down;
  p.running=p.moving&&input.run&&!input.crouch&&!p.tired&&p.stamina>0;
  p.crouch=!!input.crouch;
  if(!p.moving) return;
  const speed=(p.running?5.65:p.crouch?1.42:3.15)*dt/Math.max(1,len);
  const sin=Math.sin(input.yaw),cos=Math.cos(input.yaw);
  move(p,(input.r*cos-input.f*sin)*speed,(-input.f*cos-input.r*sin)*speed,open);
}
export const names=['Raka','Dina','Bima','Sari'];
export const SAFE_TIME=180;
export const protectedTime=s=>Math.max(0,SAFE_TIME-s.elapsed);
export const hunterActive=s=>s.elapsed>=SAFE_TIME;
export const difficulties=['Follow the route','Easy','Normal','Hard','Nightmare'];
export const validChallenge=n=>Number.isInteger(n)&&n>=0&&n<difficulties.length?n:0;
export const difficulty = s => s.challenge===1?'Sore':s.traps===0?'Senja':s.traps<3?'Malam Jumat':'Kliwon';
export const effectiveMode = s =>s.challenge||(s.traps===0?2:s.traps<3?3:4);
export const parts=['gas','wrench','jack','tire','coolant'];
export const partNames=['Gasoline','Lug wrench','Car jack','Spare tire','Coolant'];
export const partCount = s => (s.traps===3?5:4);
export const acquired = s => parts.filter(id=>s.items[id]).length;
export const ready = s => acquired(s)>=partCount(s);
export const locked = s => ['lost','won'].includes(s.phase);
export const beats = ['fast','fast','pause','slow','slow','fast'];
export const forks = [
  ['Jangan ke Kiri','Jalur Utama'],
  ['Desa 2 km','Jurang / Buntu'],
  ['Awas Setan','Pom Bensin 500 m'],
  ['Tebing','Jalan Pulang']
];
export const exits=[-1,1,-1,1];
export const guests = [['Pak RT',4],['Mas Joko',2],['Mbak Ani',7],['Kang Udin',1]];
export function bowlOrder(seed) {
  const list=[...guests],random=rng(seed);
  for(let i=3;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [list[j],list[i]]=[list[i],list[j]];
  }
  return list;
}
export const combination = s => bowlOrder(s.seed).map(a=>a[1]).join('');
