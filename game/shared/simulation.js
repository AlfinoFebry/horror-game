import { HOUSES,HOUSE,windows,doors,walls,closed,warded,world,dist,forward,clamp,face,lerpAngle,clearSight,
  canWalk,walkInput,move,houseAt,names,beats,ready,combination,exits,TARGET,locked,crosses,blocked } from './world.js';
import {driveStep,driveData,disembark,hike} from './road.js';
import {SAFE_TIME,hunterActive,validChallenge} from './world.js';
import { Navigator } from './navigation.js';
import { nearby,canSeal,available } from './actions.js';

export const neutral=()=>({f:0,r:0,yaw:0,pitch:0,crouch:false,run:false,hold:false,seal:false,mirror:false,handbrake:false});
const number=(v,limit=1)=>Number.isFinite(v)?clamp(v,-limit,limit):0;
function input(u) {
  return {f:number(u.f),r:number(u.r),yaw:number(u.yaw,10000),pitch:number(u.pitch,1.49),
    run:!!u.run,crouch:!!u.crouch,hold:!!u.hold,seal:!!u.seal,mirror:!!u.mirror,handbrake:!!u.handbrake};
}
const isDriver=(s,id)=>s.host===id;
const lateral=[0,1,2,3];
const patrol=[{x:2,z:-17},{x:-2,z:-1},{x:-1,z:12},{x:15,z:15},{x:16,z:-17},{x:-16,z:-16},{x:-15,z:16},{x:1,z:2}];
const inventory={fuse1:'Ceramic fuse',fuse2:'Ceramic fuse',fuse3:'Ceramic fuse',gas:'Gasoline',wrench:'Lug wrench',jack:'Car jack',tire:'Spare tire',coolant:'Radiator coolant',flowers:'Seven flowers',egg:'Raw egg',coffee:'Bitter coffee'};
const createHunter=()=>({x:.36,z:-14.76,yaw:0,mode:'patrol',target:null,wait:0,alert:0,step:0,next:1,stun:0,peek:null,peekTime:0,walk:0,roam:0});
function player(id,name,index) {
  return {id,name,index,x:.12+index*.65,z:22.45+index*.24,yaw:0,pitch:0,light:true,moving:false,running:false,crouch:false,
    stamina:1,tired:false,house:null,fear:0,hidden:null,down:false,protection:0,
    windowDown:false,handLamp:0,chalk:1,illusion:null,illusionLeft:0,disguise:0,clarity:0,focus:0,scareTime:0,scares:0,entered:0,
    step:0,shout:0,knock:0,grace:0,hold:null,holdProgress:0,holdLength:0,peekAt:0,scareAt:0};
}
export function freshState(seed) {
  return {v:2,phase:'lobby',seed:seed>>>0,rand:(seed>>>0)||1,time:0,elapsed:0,phaseTime:0,host:null,players:{},
    drive:driveData(),challenge:0,wrong:0,walked:false,traps:0,open:{},seals:Object.fromEntries(HOUSES.map(h=>[h.id,true])),
    breaches:{},items:{},read:{},hunter:createHunter(),rhythm:false,ritual:false,power:false,lower:0,
    repaired:false,filled:false,surge:false,repairStep:0,reason:'',revives:0,storm:22,autoDoor:63,
    ambushAt:SAFE_TIME+24+(seed%17)};
}
function inReach(s,p,t) {
  return !p.down&&!p.hidden && dist(p,t)<2.65 && clearSight(p,t,s.open,t.id);
}

export class Game {
  constructor(seed=Math.floor(Math.random()*2147483647)) {
    this.s=freshState(seed);
    this.nav=new Navigator();
    this.inputs={};
    this.events=[];
    this.route=[];
    this.pathTime=0;
    this.goal=null;
    this.actionCooldown={};
  }
  random() {
    const s=this.s;
    s.rand=(Math.imul(1664525,s.rand)+1013904223)>>>0;
    return s.rand/4294967296;
  }
  emit(type,at,data={},to=null) {
    const event={type,...data,to};
    if(at) {event.x=at.x;event.z=at.z;}
    this.events.push(event);
  }
  tell(p,text) {this.emit('message',null,{text},p.id);}
  collect() {return this.events.splice(0);}
  add(id,name='') {
    const s=this.s;
    if(s.players[id]||Object.keys(s.players).length>=4) return null;
    const index=lateral.find(i=>!Object.values(s.players).some(p=>p.index===i));
    const next=player(id,name.trim().slice(0,18)||names[index],index);
    s.players[id]=next;
    if(!s.host) s.host=id;
    this.inputs[id]=neutral();
    return next;
  }
  remove(id) {
    const s=this.s;
    delete s.players[id];delete this.inputs[id];delete this.actionCooldown[id];
    if(s.host===id) {
      s.host=Object.keys(s.players)[0]||null;
      if(s.host) s.players[s.host].handLamp=0;
    }
    if(s.phase==='village'&&s.host&&Object.values(s.players).every(p=>p.down)) this.lose('Nobody made it back to the van.');
  }
  setInput(id,u) {
    if(this.s.players[id]&&u&&typeof u==='object') this.inputs[id]=input(u);
  }
  phase(name) {this.s.phase=name;this.s.phaseTime=0;this.emit('phase',null,{phase:name});}
  start(skip=false,retry=false,challenge=this.s.challenge) {
    const old=this.s;
    this.s=freshState(retry?old.seed:Math.floor(this.random()*2147483647));
    this.s.host=old.host;this.s.challenge=validChallenge(challenge);
    for(const q of Object.values(old.players)) this.add(q.id,q.name);
    this.route=[];this.pathTime=0;this.goal=null;this.events=[];
    this.actionCooldown={};
    if(retry) {
      this.s.wrong=old.wrong??old.traps;this.s.drive.amulet=old.drive.amulet;
      this.s.wreck=old.wreck;this.s.drive.choices=old.route||[];
    }
    if(skip) this.arrive(); else {this.phase('drive');this.emit('engine');}
  }
  arrive() {
    const s=this.s;
    if(s.phase==='village')return;
    s.challenge=validChallenge(s.challenge);
    s.traps=s.challenge?[0,0,0,2,3][s.challenge]:Math.min(3,s.wrong);
    s.route=s.drive.choices.slice();
    s.elapsed=0;
    this.phase('village');
    for(const p of Object.values(s.players)) {
      const q=player(p.id,p.name,p.index);
      Object.assign(p,q,{atGate:false,light:true,grace:0});
      this.inputs[p.id]=neutral();
      p.chalk=1+(s.challenge===1?2:0)+(s.route.length===3&&s.wrong===0?1:0);
      p.protection=s.drive.amulet&&p.id===s.host?1:0;
    }
    this.emit('arrival',null,{amulet:s.drive.amulet,walked:s.walked});
  }
  lose(reason) {this.s.reason=reason;this.phase('lost');}
  onFoot() {
    const s=this.s;
    s.walked=true;
    this.phase('walk');
    for(const p of Object.values(s.players)) {
      Object.assign(p,disembark(s.drive,p.index),{light:true,atGate:false,handLamp:0,windowDown:false});
      this.inputs[p.id]={...neutral(),yaw:p.yaw,pitch:p.pitch};
    }
    this.emit('disembark');
  }
  tickWalk(dt) {
    const s=this.s;
    for(const p of Object.values(s.players)) {
      const u=this.inputs[p.id]||neutral();
      p.yaw=u.yaw;p.pitch=u.pitch;
      hike(p,u,s.drive,dt);
      p.stamina=clamp(p.stamina+(p.running?-.089:.19)*dt);
      if(!p.stamina)p.tired=true;
      if(p.stamina>.32)p.tired=false;
      if(p.moving) {
        p.step-=dt;
        if(p.step<=0){p.step=p.running?.28:p.crouch?.62:.4;this.emit('step',p,{run:p.running,soft:p.crouch,by:p.id});}
      }
    }
    if(Object.values(s.players).every(p=>p.atGate))this.arrive();
  }
  tickDrive(dt) {
    const s=this.s,d=s.drive,u=this.inputs[s.host]||neutral();
    if(s.phase==='crash') {
      d.speed=Math.max(0,d.speed-14*dt);
      d.engine=Math.max(0,d.engine-2180*dt);
      d.pitch*=Math.exp(-dt*3);
      if(s.phaseTime>3.2) {
        if(d.escape)this.lose('The van hit an obstacle on the way out.');
        else if(d.damage==='strip')this.arrive();
        else this.onFoot();
      }
      return;
    }
    if(s.phase==='drive'&&!d.amulet) {
      const looking=Object.values(this.inputs).some(i=>i.mirror);
      d.mirrorTime=(!d.lights&&looking)?d.mirrorTime+dt:0;
      if(d.mirrorTime>=10&& !d.guest) {d.guest=true; this.emit('guest');}
      if(d.guest) {
        d.guestTime+=dt;
        if(!looking||d.guestTime>2.4) {
          d.amulet=true;d.guest=false;
          this.emit('message',null,{text:'Jimat Pelindung  ·  The driver can survive one attack.'});
        }
      }
    }
    const n=d.choices.length,prevGear=d.gear;
    const result=driveStep(d,u,dt,s.challenge===1);
    if(d.gear!==prevGear)this.emit('gear');
    if(!d.escape&&d.choices.length!==n) {
      if(d.choices[n]!==exits[n])s.wrong++;
      this.emit('fork',null,{index:n,side:d.choices[n]});
    }
    if(result==='won')return this.phase('won');
    if(result==='wrong')return this.lose('The headlights disappeared over the cliff. The mirror showed the real road.');
    if(result) {
      if(!d.escape&&result==='collision') {
        s.wreck={damage:d.damage,side:d.side,rear:d.rear,impact:d.impact};
      }
      d.pitch=-.067;d.guest=false;
      this.phase('crash');this.emit('crash',null,{damage:d.damage,impact:d.impact});
    }
  }
  act(id,cmd) {
    const s=this.s,p=s.players[id];
    if(!p||!cmd||typeof cmd.type!=='string') return;
    const type=cmd.type;
    if(isDriver(s,id)) {
      if(type==='difficulty'&&s.phase==='lobby') {s.challenge=validChallenge(cmd.value);return;}
      if(type==='start'&&(s.phase==='lobby'||locked(s)))return this.start(!!cmd.skip,false,s.challenge);
      if(type==='retry'&&s.phase==='lost')return this.start(true,true);
    }
    if(s.phase==='drive'||s.phase==='escape') {
      const d=s.drive;
      if(type==='lights'&&isDriver(s,id)) {d.lights=!d.lights;this.emit('switch');}
      if(type==='windowDown') {p.windowDown=!p.windowDown;this.emit('windGlass',p,{by:id});}
      if(type==='handLamp'&&!isDriver(s,id)) {
        p.handLamp=cmd.side===-1||cmd.side===1?cmd.side:p.handLamp?0:-1;
        this.emit('switch',p);
      }
      if(type==='radio') {d.radio=(d.radio+1)%3;this.emit('radio',null,{station:d.radio});}
      return;
    }
    if(s.phase==='walk'&&type==='light'){p.light=!p.light;this.emit('switch',p);return;}
    if(s.phase!=='village'||p.down) return;
    if(p.hidden) {
      if(type==='use'||type==='leave') {p.hidden=null;this.emit('creak',p);}
      return;
    }
    if(type==='light') {
      p.light=!p.light;this.emit('switch',p);return;
    }
    if(type==='shout'&&p.shout<=0) {
      p.shout=6;this.emit('shout',p,{name:p.name,by:id});
      for(const q of Object.values(s.players)) if(dist(p,q)<8.6&&q.illusion) this.dispel(q);
      this.alert(p,8);
      return;
    }
    const t=nearby(s,p).find(t=>t.id===cmd.id);
    if(!t||!inReach(s,p,t)) return;
    if(type==='drum'&&t.id==='rhythm'&&['fast','slow'].includes(cmd.kind)) {
      this.emit('drum',t,{kind:cmd.kind,by:id});
      this.alert(t,14);
      return;
    }
    if(type==='knock'&&p.knock<=0) {
      p.knock=.8;
      const fake=p.illusion===t.id;
      this.emit(fake?'wet':'knock',t);
      if(fake) this.dispel(p);
      else this.tell(p,t.type==='door'?'A dry knock. This door leads outside.':'A hollow knock. The sound stays inside.');
      return;
    }
    if(type==='submit') return this.submit(p,t,cmd);
    if(type!=='use'||(this.actionCooldown[id]??-1)>s.time) return;
    this.actionCooldown[id]=s.time+.18;
    if(t.type==='door'||t.type==='window'||t.type==='interior') {
      if(p.illusion===t.id) {
        this.scare(p,true);
        p.illusion=null;p.fear=.94;
      }
      return this.toggle(p,t);
    }
    if(t.type==='hide') {
      if(s.hunter.mode==='chase'&&dist(s.hunter,p)<3.1) return this.tell(p,'He saw you. Break his line of sight first.');
      p.hidden=t.id;this.emit('creak',p);return;
    }
    if(t.type==='chalk') {p.chalk+=2;s.items[t.id]=true;this.emit('pickup',p,{label:'Chalk × 2'});return;}
    if(t.type==='read') {
      s.read[t.id]=true;this.emit('panel',null,{id:t.id},p.id);
      this.emit(t.id==='tape'?'tape':'paper',p);return;
    }
    if(t.type==='pickup') return this.grant(p,t.id);
    switch(t.id) {
      case 'safe': case 'rhythm':
        this.emit('panel',null,{id:t.id},p.id);return;
      case 'tools':
        if(s.rhythm) return this.grant(p,'wrench');
        return this.tell(p,'Locked. Signal an evacuation on the kentongan.');
      case 'offer':
        if(!s.items.egg||!s.items.coffee||!s.items.flowers) return this.tell(p,'The altar needs flowers, bitter coffee and a raw egg.');
        s.ritual=true;this.emit('gong',t);this.tell(p,'A lock clicks in the back room.');return;
      case 'jack':
        if(s.ritual) return this.grant(p,'jack');
        return this.tell(p,'The offering table is still empty.');
      case 'breaker':
        if(['fuse1','fuse2','fuse3'].filter(k=>s.items[k]).length<2) return this.tell(p,'The breaker needs two ceramic fuses.');
        this.emit('panel',null,{id:t.id},p.id);return;
      case 'lower':
        if(!s.power) this.tell(p,'Restore power at the breaker on the rear wall.');
        return;
      case 'tire':
        if(s.lower>=15) return this.grant(p,'tire');
        return this.tell(p,'The tire is still on the hoist.');
      case 'repair':
        if(ready(s)) {this.emit('panel',null,{id:'repair'},id);return;}
        break;
      case 'fill':
        if(s.repaired) {this.emit('panel',null,{id:'fill'},id);return;}
        break;
      case 'ignition':
        if(s.filled) {
          s.drive={...driveData(true),finalLie:this.random()<.72};
          for(const id in this.inputs)this.inputs[id]=neutral();
          this.phase('escape');this.emit('engine');return;
        }
        break;
    }
    if(['check','repair','fill','ignition'].includes(t.id)) this.emit('panel',null,{id:'check'},id);
  }
  grant(p,id) {
    this.s.items[id]=true;
    this.emit('pickup',p,{label:inventory[id]});
  }
  submit(p,t,cmd) {
    const s=this.s,v=cmd.value;
    if(!available(s,t)) return;
    switch(t.id) {
      case 'safe':
        if(v===combination(s)) this.grant(p,'gas');
        else {this.emit('wrong',t);this.tell(p,'The lock sticks. Check the seating order.');return;}
        break;
      case 'rhythm':
        if(Array.isArray(v)&&v.length===6&&v.every((b,i)=>b===beats[i])) {
          s.rhythm=true;this.emit('gong',t);this.tell(p,'The tool chest is unlocked.');
        } else {this.emit('wrong',t);this.tell(p,'Wrong signal. Read the watch schedule.');this.alert(t,12);return;}
        this.alert(t,18);break;
      case 'breaker':
        if(v!=='RLLR') {this.emit('wrong',t);this.tell(p,'Trace the arrows scratched into the lid.');return;}
        s.power=true;this.alert(t,15);this.emit('power',t);break;
      case 'repair':
        if(!ready(s)||s.repaired) return;
        if(v!==['jack','wheel','tighten'][s.repairStep]) {this.emit('wrong',t);this.tell(p,'Raise the axle, fit the spare, then tighten the nuts.');return;}
        s.repairStep++;this.emit('metal',t);
        if(s.repairStep<3) return;
        s.repaired=true;this.tell(p,'Wheel secure. Pour fuel at the back of the van.');break;
      case 'fill':
        if(!s.repaired||s.filled||!Number.isFinite(v)) return;
        if(v<.68||v>.88) {this.emit('wrong',t);this.tell(p,'Keep the fuel level inside the marked band.');return;}
        s.filled=s.surge=true;
        for(const h of HOUSES) s.seals[h.id]=false;
        if(hunterActive(s))Object.assign(s.hunter,{x:.15,z:8,stun:0,peek:null,wait:0,mode:'chase',target:p.id});
        this.pathTime=0;this.emit('surge',t);break;
      default:return;
    }
    this.emit('close',null,{id:t.id});
  }
  alert(at,duration=22) {
    if(!hunterActive(this.s))return;
    const g=this.s.hunter;
    g.alert=duration;g.goal={x:at.x,z:at.z};
    if(at.h&&at.type==='door') {
      const h=HOUSE[at.h];
      g.goal=world(h,0,at.side*(h.d/2-1.4));
    }
    this.pathTime=0;
  }
  toggle(p,t) {
    const s=this.s,opening=!s.open[t.id];
    if(!opening&&t.type!=='window') {
      const frame=walls.find(b=>b.opening===t.id);
      if(Object.values(s.players).some(q=>!q.down&&crosses(q,q,frame,.27))) {
        if(p) this.tell(p,'Step clear of the doorway first.');
        return false;
      }
    }
    s.open[t.id]=opening;
    this.pathTime=0;
    this.emit(opening?'creak':'slam',t,{id:t.id});
    if(t.type==='interior') return true;
    if(opening) {
      const was=s.seals[t.h];s.seals[t.h]=false;
      s.breaches[t.h]=s.time;
      this.emit('breach',t,{id:t.id,seal:was});this.alert(t);
      if(s.hunter.peek&&TARGET[s.hunter.peek].h===t.h) s.hunter.peek=null;
    } else if(closed(s,t.h)) {
      const g=s.hunter,h=HOUSE[t.h];
      // No hunter may remain inside, even during a closing race at a threshold.
      if(hunterActive(s)&&(houseAt(g)===t.h||dist(g,t)<.6)) {
        const a=world(h,0,h.d/2+1);
        g.x=a.x;g.z=a.z;g.stun=3;g.mode='search';g.target=null;
        this.emit('expel',t);
      }
      for(const q of Object.values(s.players)) if(houseAt(q)===t.h) {
        this.tell(q,'Latched. Hold R at a door to redraw the seal.');
        q.peekAt=s.time+6+this.random()*13;
      }
    }
    return true;
  }
  dispel(p) {
    p.illusion=null;p.clarity=8;p.focus=0;p.fear=Math.max(0,p.fear-.28);
    this.emit('dispel',p,{},p.id);
  }
  scare(p,fooled=false) {
    const s=this.s;
    if(!p.house||p.hidden||p.down) return;
    p.scareTime=1.42;p.scareAt=s.time+23+this.random()*33-s.traps*3;p.scares++;
    p.fear=clamp(p.fear+.26);
    this.emit('kuntilanak',p,{variant:fooled?0:Math.floor(this.random()*3)},p.id);
  }
  peek(p) {
    const s=this.s,g=s.hunter;
    if(!hunterActive(s)||!p.house||!closed(s,p.house)||g.peek||s.surge||g.mode==='chase'||p.scareTime>0) return false;
    const h=HOUSE[p.house],f=forward(p.yaw);
    const score=w=>((w.x-p.x)*f.x+(w.z-p.z)*f.z)/(dist(w,p)||.01)+this.random()*.2;
    const list=windows.filter(w=>w.h===p.house&&clearSight(p,w,s.open,w.id));
    if(!list.length) return false;
    const w=list.length===1||score(list[0])>score(list[1])?list[0]:list[1];
    const a=world(h,w.lx,w.lz+.37);
    Object.assign(g,{x:a.x,z:a.z,peek:w.id,mode:'peek',peekTime:5+this.random()*3.8,yaw:w.rot+Math.PI,target:null});
    this.emit('window',w,{id:w.id});this.pathTime=0;
    return true;
  }
  psyche(p,dt) {
    const s=this.s,g=s.hunter;
    const isolated=!Object.values(s.players).some(q=>q!==p&&!q.down&&dist(q,p)<4);
    const near=hunterActive(s)&&dist(g,p)<7 && clearSight(p,g,s.open,null,true);
    const shelter=p.house&&warded(s,p.house);
    p.fear=clamp(p.fear+dt*(p.hidden?-.035:(near?.095:0)+(p.light?-.004:.016)+(isolated?.009:-.012)+(shelter?-.012:.008)));
    if(!p.house||p.hidden) {p.illusion=null;return;}
    const home=p.house;
    if(p.illusion) {
      const door=TARGET[p.illusion], f=forward(p.yaw);
      p.illusionLeft-=dt;
      const lit=p.light&&dist(p,door)<4.1&&((door.x-p.x)*f.x+(door.z-p.z)*f.z)>.962*dist(p,door)&&Math.abs(p.pitch)<.66;
      p.focus=lit?p.focus+dt:0;
      const friend=Object.values(s.players).some(q=>{
        const a=forward(q.yaw);
        return q!==p&&q.light&&!q.down&&q.house===home&&dist(p,q)<6&&
          ((p.x-q.x)*a.x+(p.z-q.z)*a.z)>.96*dist(p,q)&&clearSight(q,p,s.open);
      });
      if(friend||p.focus>1.65||p.illusionLeft<=0||s.open[p.illusion]) this.dispel(p);
    } else if(p.clarity<=0&&s.time-p.entered>5.5&&p.scareTime<=0&&this.random()<dt*(s.challenge===1?.51:1)*(.047+.18*p.fear+.03*s.traps+(home==='joglo'?.065:0))) {
      const options=doors.filter(d=>d.h===home&&d.type==='door'&&!s.open[d.id]);
      if(options.length) {
        const d=options[Math.floor(this.random()*options.length)];
        p.illusion=d.id;p.illusionLeft=15;p.disguise=this.random()<.55?1:0;
        this.emit('whisper',d,{},p.id);
      }
    }
    if(hunterActive(s)&&p.peekAt&&s.time>=p.peekAt&&closed(s,home)) {
      p.peekAt=s.time+(this.peek(p)?34+this.random()*26:3);
    }
    if(p.scareAt&&s.time>=p.scareAt&&(!g.peek||TARGET[g.peek].h!==home)) this.scare(p);
  }
  held(p,dt,u) {
    const s=this.s;
    let t=null,length=0;
    if((u.hold||u.seal)&&!p.hidden) {
      const options=nearby(s,p);
      const prev=options.find(t=>t.id===p.hold);
      const f=forward(p.yaw);
      const good=t=> ((t.x-p.x)*f.x+(t.z-p.z)*f.z)>.40*dist(p,t);
      t=prev&&good(prev)?prev:options.filter(t=>good(t)&&(u.seal?canSeal(s,p,t):['brew','hoist','revive'].includes(t.type))).sort((a,b)=>dist(a,p)-dist(b,p))[0];
      if(t) {
        if(u.seal&&canSeal(s,p,t)&&p.chalk) length=3;
        else if(u.hold&&t.type==='brew') length=3.5;
        else if(u.hold&&t.type==='revive') length=3;
        else if(u.hold&&t.type==='hoist'&&s.power) length=15;
      }
    }
    if(!t||!length) {p.hold=null;p.holdLength=0;p.holdProgress=0;return;}
    if(p.hold!==t.id) {
      p.hold=t.id;p.holdProgress=0;p.holdLength=length;
      this.emit(t.type==='hoist'?'hoist':t.type==='brew'?'boil':'chalk',t);
      if(t.type==='hoist') this.alert(t,22);
    }
    if(t.type==='hoist') {
      if(!this.lowered) {this.lowered=true;s.lower=Math.min(15,s.lower+dt);}
      p.holdProgress=s.lower;
    } else p.holdProgress+=dt;
    if(p.holdProgress<length) return;
    if(t.type==='revive') {
      const q=s.players[t.id.slice(7)];
      if(q?.down) {q.down=false;q.grace=6;q.fear=.55;s.revives++;this.emit('revive',q);}
    } else if(t.type==='brew') this.grant(p,'coffee');
    else if(t.type==='hoist') this.emit('metal',t);
    else {s.seals[p.house]=true;p.chalk--;this.emit('seal',t,{h:p.house});this.dispel(p);}
    p.hold=null;p.holdLength=p.holdProgress=0;
  }
  tickPlayer(p,dt) {
    const s=this.s,u=this.inputs[p.id]||neutral();
    if(p.down) return;
    for(const key of ['grace','clarity','knock','shout','scareTime']) if(p[key]>0) p[key]=Math.max(0,p[key]-dt);
    const before=p.house;
    p.yaw=u.yaw;p.pitch=u.pitch;
    walkInput(p,u,s.open,dt);
    p.stamina=clamp(p.stamina+dt*(p.running?(s.challenge===1?-.094:-.156):.118));
    if(!p.stamina) p.tired=true;
    if(p.stamina>.32) p.tired=false;
    p.house=houseAt(p);
    if(p.house!==before) {
      p.illusion=null;p.focus=0;
      if(p.house) {
        p.entered=s.time;p.scareAt=s.time+8+this.random()*17-s.traps*1.18;
        p.peekAt=s.time+6+this.random()*14;
        this.emit('enter',null,{h:p.house},p.id);
      }
    }
    if(p.moving) {
      p.step-=dt;
      if(p.step<=0) {p.step=p.crouch?.61:p.running?.29:.43;this.emit('step',p,{indoors:!!p.house,run:p.running,soft:p.crouch,by:p.id});}
    }
    this.held(p,dt,u);
    this.psyche(p,dt);
  }
  catch(p) {
    const s=this.s,g=s.hunter;
    if(!hunterActive(s)||p.house&&closed(s,p.house)||p.hidden||p.grace>0||p.down) return;
    if(p.protection) {
      p.protection=0;p.grace=7;g.stun=5;this.emit('amulet',p);return;
    }
    p.down=true;p.hold=null;p.illusion=null;p.moving=false;
    g.stun=3.5;g.target=null;g.mode='search';
    this.emit('caught',p,{by:p.id,indoors:!!p.house},p.id);
    if(Object.values(s.players).every(q=>q.down)) this.lose('Pocong caught you before you could escape.');
    else this.emit('message',null,{text:p.name+' needs help. Hold E nearby to revive.'});
  }
  ambush() {
    const s=this.s,g=s.hunter;
    if(!hunterActive(s)||s.surge||g.peek||g.mode==='chase'||g.stun>0) return false;
    const eligible=Object.values(s.players).filter(p=>!p.house&&!p.hidden&&!p.down&&!p.grace&&dist(g,p)>9);
    if(!eligible.length) return false;
    const target=eligible[Math.floor(this.random()*eligible.length)];
    const side=this.random()<.5?-1:1;
    for(const turn of [.28,-.23,.41,-.46,0]) {
      const dir=forward(target.yaw+turn*side),distance=4.1+this.random()*1.19;
      const at={x:target.x+dir.x*distance,z:target.z+dir.z*distance};
      if(houseAt(at)||blocked(at.x,at.z,s.open,.47)||!canWalk(target,at,s.open,.12)) continue;
      if(Object.values(s.players).some(p=>dist(p,at)<3.1)) continue;
      Object.assign(g,at,{mode:'chase',yaw:face(at,target)+Math.PI,target:target.id,stun:1.04,alert:0});
      this.pathTime=0;
      this.emit('manifest',at,{by:target.id});
      return true;
    }
    return false;
  }
  tickHunter(dt) {
    const s=this.s,g=s.hunter;
    g.walk=0;
    if(!hunterActive(s))return;
    if(g.peek) {
      g.peekTime-=dt;
      if(g.peekTime>0&&closed(s,TARGET[g.peek].h)) return;
      g.peek=null;g.stun=1.1;g.mode='search';this.pathTime=0;
    }
    if(g.stun>0) {g.stun-=dt;return;}
    if(g.alert>0) g.alert-=dt;
    const candidates=Object.values(s.players).filter(p=>!p.down&&!p.hidden&&p.grace<=0&&(!p.house||!closed(s,p.house)));
    let target=null,best=Infinity;
    for(const p of candidates) {
      const distance=dist(g,p), visible=clearSight(g,p,s.open);
      const audible=(p.running?13:p.crouch?2:p.moving?6:2.3)*(s.challenge===1?.7:1);
      if(!s.surge&&distance>audible&&!(visible&&distance<(p.crouch?7:15)+s.traps*1.5-(s.challenge===1?4:0))&&!(g.target===p.id&&distance<20)&&!(p.house&&g.alert>0&&s.breaches[p.house]>s.time-24)) continue;
      const score=distance-(g.target===p.id?3:0);
      if(score<best) {best=score;target=p;}
    }
    if(target) {
      if(g.mode!=='chase') this.emit('chase',g);
      g.mode='chase';g.target=target.id;
      g.memory={x:target.x,z:target.z};g.linger=4;
      // A final hop gives a player on the threshold one last chance to slam
      // the door. Recheck the latch and line of attack before making contact.
      if(dist(g,target)<1.16&&canWalk(g,target,s.open,.06)) {
        if(g.lungeAt!==target.id) {
          g.lungeAt=target.id;g.lungeTime=s.challenge===1?.73:.48-s.traps*.043;
          this.emit('windup',g);
        }
        g.lungeTime-=dt;
        if(g.lungeTime<=0&&dist(g,target)<.94) {
          g.lungeAt=null;this.catch(target);return;
        }
      } else g.lungeAt=null;
    } else {
      g.lungeAt=null;
      g.target=null;
      if(g.linger>0) g.linger-=dt;
      g.mode=g.alert>0||g.linger>0?'search':'patrol';
    }
    let goal=target||(g.alert>0?g.goal:g.linger>0?g.memory:patrol[g.next]);
    if(g.mode==='search'&&goal) {
      // Wait near the *outside* of a latched entrance, never walk through it.
      const h=HOUSE[houseAt(goal)];
      if(h&&closed(s,h.id)) goal=world(h,0,h.d/2+.8);
      else if(h&&dist(g,goal)<.9&&g.alert>0&&g.roam<s.time) {
        const a=(this.random()-.5)*h.w*.68,b=(this.random()-.5)*h.d*.66;
        g.goal=world(h,a,b);g.roam=s.time+3;
      }
    }
    if(!goal) return;
    if(g.mode==='patrol'&&dist(g,goal)<1.15) {g.next=(g.next+1)%patrol.length;this.pathTime=0;return;}
    if(dist(g,goal)<.42) return;
    if(this.pathTime<=0||!this.goal||dist(this.goal,goal)>1.35) {
      this.route=this.nav.path(g,goal,s.open);
      this.goal={x:goal.x,z:goal.z};this.pathTime=.44;
      if(!this.route.length&&g.mode==='patrol') g.next=(g.next+1)%patrol.length;
    }
    this.pathTime-=dt;
    while(this.route.length&&dist(g,this.route[0])<.23) this.route.shift();
    const next=this.route[0];
    if(!next) return;
    const d=dist(g,next),speed=target?(s.challenge===1?2.59:s.surge?4.2:3.3+.31*s.traps):g.mode==='search'?2.32:1.53;
    g.walk=speed;
    g.step+=dt*(target?2.07:1.37);
    const hop=clamp(Math.sin((g.step%1)*Math.PI),0,1);
    const a=Math.min(1,dt*speed*(.25+1.18*hop)/d);
    const old={x:g.x,z:g.z};
    g.yaw=lerpAngle(g.yaw,face(g,next)+Math.PI,Math.min(1,dt*11));
    move(g,(next.x-g.x)*a,(next.z-g.z)*a,s.open,.226);
    const inside=houseAt(g);
    if(inside&&closed(s,inside)) {Object.assign(g,old);this.pathTime=0;}
    if(Math.floor(g.step)!==Math.floor(g.step-dt*(target?2.07:1.37))) this.emit('hop',g,{fast:!!target});
  }
  tick(dt) {
    const s=this.s;
    if(locked(s)||s.phase==='lobby'||!s.host) return;
    s.time+=dt;s.phaseTime+=dt;
    if(s.phase==='walk')return this.tickWalk(dt);
    if(s.phase!=='village') return this.tickDrive(dt);
    const quiet=!hunterActive(s);
    s.elapsed+=dt;
    // Avoid a one-frame discrepancy between 30 Hz co-op and 60 Hz solo.
    if(Math.abs(s.elapsed-SAFE_TIME)<1e-7)s.elapsed=SAFE_TIME;
    if(quiet&&hunterActive(s)) {
      const players=Object.values(s.players);
      const spawn=[{x:.36,z:-14.76},{x:-1.1,z:12},{x:15,z:15},{x:-15,z:16},{x:-15,z:-16}].find(a=>players.every(p=>dist(p,a)>8));
      Object.assign(s.hunter,createHunter(),spawn||{}, {stun:1.15});
      for(const p of players)if(p.house)p.peekAt=s.time+6+this.random()*12;
      if(s.ambushAt<=s.elapsed)s.ambushAt=s.elapsed+26;
      this.emit('awakening',s.hunter);
    }
    this.lowered=false;
    for(const p of Object.values(s.players)) this.tickPlayer(p,dt);
    if(s.traps===3&&!s.surge&&s.elapsed>s.autoDoor) {
      s.autoDoor+=38+this.random()*43;
      const t=doors.find(d=>d.type==='door'&&!s.seals[d.h]&&closed(s,d.h));
      if(t) this.toggle(null,t);
    }
    if(s.elapsed>s.storm) {s.storm+=29+this.random()*43;this.emit('thunder',{x:this.random()*24-12,z:-15});}
    if(!hunterActive(s))return;
    if(s.elapsed>s.ambushAt) s.ambushAt=s.elapsed+(this.ambush()?44+this.random()*37:6+this.random()*8);
    this.tickHunter(dt);
  }
}
