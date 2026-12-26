import {targets,dist,forward,clearSight,closed,ready,acquired,partCount,warded,HOUSE,houseAt} from './world.js';

export const reach=2.46;
export function available(s,t) {
  switch(t.id) {
    case 'safe': return !s.items.gas;
    case 'tools': case 'rhythm': return !s.items.wrench && (t.id==='tools'||!s.rhythm);
    case 'jack': case 'offer': return !s.items.jack && (t.id==='jack'||!s.ritual);
    case 'breaker': return !s.power;
    case 'lower': return s.lower<15;
    case 'repair': return !s.repaired;
    case 'fill': return !s.filled;
    case 'fuse3': return !s.traps&&!s.power&&!s.items.fuse3;
    case 'coolant': return s.traps===3&&!s.items.coolant;
  }
  if(t.type==='pickup'||t.type==='item'||t.type==='brew'||t.type==='chalk') return !s.items[t.id];
  return true;
}
export function nearby(s,p) {
  const list=[];
  for(const t of targets) {
    if(!available(s,t)||dist(p,t)>reach) continue;
    if(!clearSight(p,t,s.open,t.id)) continue;
    list.push(t);
  }
  for(const q of Object.values(s.players)) if(q.down && q!==p && dist(p,q)<2.1&&clearSight(p,q,s.open)) {
    list.push({x:q.x,z:q.z,y:.57,type:'revive',id:'revive-'+q.id,label:'Revive '+q.name});
  }
  return list;
}
export function focusTarget(s,p,view=p) {
  if(!p||p.down||p.hidden) return null;
  const f=forward(view.yaw), cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
  let best=null,score=-1;
  const list=nearby(s,p);
  for(const t of list) {
    const dx=t.x-p.x,dz=t.z-p.z,dy=t.y-(p.crouch?1.07:1.62),d=Math.hypot(dx,dz);
    const look=(dx*f.x+dz*f.z)/(d||.001);
    const dot=(cp*(dx*f.x+dz*f.z)+sp*dy)/(Math.hypot(dx,dy,dz)||.001);
    const door=t.type==='door'||t.type==='interior';
    const open=door&&s.open[t.id];
    const priority=(t.type==='revive'?.5:open?.14:0)+(dot*.69+look*.31)-d*.083;
    if((dot>.74&&look>.57)||(d<1.1&&look>.62&&dot>.42)|| (open&&d<1.34)) {
      if(priority>score) {score=priority;best=t;}
    }
  }
  return best;
}
export const fake = (p,t) => !!t && p.illusion===t.id;
export function hint(s,p,t) {
  if(!t) return '';
  if(fake(p,t)) return p.disguise===1?'Open bathroom':'Search wardrobe';
  if(t.type==='window') return (s.open[t.id]?'Latch':'Unlatch')+' window';
  if(t.type==='door'||t.type==='interior') {
    if(s.open[t.id]) return 'Close '+t.label.toLowerCase();
    return 'Open '+t.label.toLowerCase();
  }
  if(t.id==='lower') return s.power?'Lower tire · '+Math.ceil(15-s.lower)+'s':'Check hoist';
  if(t.id==='tools'&&s.rhythm) return 'Take lug wrench';
  if(t.id==='jack'&&s.ritual) return 'Take car jack';
  if(t.id==='ignition'&&!s.filled) return 'Inspect the van';
  return t.label;
}
export const canSeal=(s,p,t)=> p.house && t?.h===p.house && (t.type==='door'||t.type==='window') &&
  !s.surge && !warded(s,p.house)&&closed(s,p.house)&&!fake(p,t);

export function objective(s,p) {
  if(p?.down) return 'Wait for someone to revive you';
  if(p?.hidden) return 'Stay quiet. Press E to leave.';
  if(s.surge) return 'Get in the van and start the engine';
  if(s.repaired) return 'Pour gasoline at the rear of the van';
  if(ready(s)) return 'Return to the van and fit the spare';
  if(!p?.house) return 'Find the repair parts  ·  '+acquired(s)+' / '+partCount(s);
  switch(p.house) {
    case 'warung':
      if(!s.items.gas) return 'Match four bowls to the debt book';
      break;
    case 'ronda':
      if(!s.items.wrench) return s.rhythm?'Collect the wrench from the chest':'Play the evacuation signal';
      break;
    case 'joglo':
      if(!s.items.jack) return s.ritual?'Collect the jack from the back room':'Restore the offerings  ·  '+['flowers','coffee','egg'].filter(k=>s.items[k]).length+' / 3';
      break;
    case 'bengkel':
      if(!s.items.tire) return s.power?(s.lower<15?'Hold the hoist switch for 15 seconds':'Take the lowered spare tire'):'Find ceramic fuses  ·  '+Math.min(2,['fuse1','fuse2','fuse3'].filter(k=>s.items[k]).length)+' / 2';
      if(s.traps===3&&!s.items.coolant) return 'Find radiator coolant';
      break;
  }
  return HOUSE[houseAt(p)]?.item+' collected  ·  '+acquired(s)+' / '+partCount(s);
}
