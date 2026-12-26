import {t,localize} from './locale.js';
import {nearestTrail,remaining,forksAt} from '../shared/road.js';
import {icon} from './identity.js';
import {keys,action,escapeText} from './journal.js';
import {HOUSE,clamp,dist,closed,warded,protectedTime} from '../shared/world.js';
import {focusTarget,nearby,hint,objective,canSeal,fake} from '../shared/actions.js';
import {V} from '../art/mesh.js';
const raw=value=>'<span data-raw>'+escapeText(value)+'</span>';
const get=id=>document.getElementById(id);
// Compare source strings. Serialized DOM normalizes attributes and SVG tags
// and would otherwise replace a button between pointerdown and pointerup.
const rendered=new WeakMap();
function put(id,html) {
  const el=get(id);
  if(el&&rendered.get(el)!==html) {el.innerHTML=html;localize(el);rendered.set(el,html);}
}
function show(id,val) {const el=get(id);if(el&&el.hidden===!!val) el.hidden=!val;}
const mirrorHints=[
  'A yellow palm leaf marks the safe road.',
  'A whisper rises on 98.4 FM. Avoid the left road.',
  'Black sap drips from the fuel sign. Take the left road.',
  'The reflection is clear. The true road bends right.'
];
const lines=[
  ['Dina','No signal. We’ve been on this road for ten minutes.'],
  ['Sari','Grandma tied yellow palm leaves to mark a safe passage.'],
  ['Bima','Try the radio. There’s a warning on 98.4 FM.'],
  ['Dina','The letters look wrong. Check the mirror.'],
  ['Raka','Flat tire. Empty tank. That village still has lights.'],
  ['Sari','There’s no wall in the mirror. Don’t trust what’s ahead.']
];
export class HUD {
  constructor(app) {
    this.app=app;this.node=get('hud');this.phase='';this.time=0;this.placeTime=0;this.titleTime=0;
    this.node.addEventListener('click',e=>{
      const key=e.target.closest('button')?.dataset.action;
      if(!key) return;
      if(key==='aimLeft'||key==='aimRight')app.command({type:'handLamp',side:key==='aimLeft'?-1:1});
      else if(key==='pause') app.panels.open('pause');
      else if(key==='route') app.panels.open('route');
      else if(key==='camera')app.input.switchCamera();
      else if(key==='mirror') app.input.mirrorToggle=!app.input.mirrorToggle;
      else app.command({type:key});
    });
  }
  set(phase) {
    this.phase=phase;
    this.node.classList.remove('fright','exterior');
    this.node.hidden=!phase||phase==='lobby'||phase==='won'||phase==='lost';
    if(this.node.hidden) {this.node.innerHTML='';return;}
    if(phase==='village') {
      this.node.innerHTML='<div id="objective"><div id="place"></div><div id="task"></div><div id="sanctuary"></div><div id="sealState"></div></div>'+
        '<div id="guideKey">'+keys('Tab')+' Field journal</div><div id="aim"></div><div id="hotspots"></div>'+
        '<div id="prompt"><span id="useAction"></span><small id="alternate"></small><div class="holdbar"><i></i></div></div>'+
        '<div id="vitals"><div id="stats"></div><div id="exert"><i></i></div><div id="fear"><i></i></div></div>'+
        '<div id="captureHint">Click to look around</div><div id="groupStatus"></div><div id="micState"></div><div id="darkness"></div>'+
        '<div id="location" hidden></div><div id="scareShade"></div>';
    } else {
      this.node.innerHTML='<div id="travelInfo"></div><div id="captions"></div><div id="carKeys"></div>'+
        '<div id="mirror" hidden></div><div id="carTop"></div><div id="cabVoice"></div><div id="cut"></div>'+
        (phase==='walk'?'<div id="bearing" aria-hidden="true"></div><div id="vitals"><div id="exert"><i></i></div></div><div id="groupStatus"></div>':'');
    }
    this.node.dataset.phase=phase;localize(this.node);
  }
  location(text,sub='') {
    const el=get('location');if(!el) return;
    this.placeTime=3.5;el.hidden=false;
    el.innerHTML='<strong>'+escapeText(t(text))+'</strong>'+(sub?'<small>'+escapeText(t(sub))+'</small>':'');
  }
  driving(s,dt) {
    const {app}=this,d=s.drive,driver=app.id===s.host,mirror=app.input.mirror;
    this.node.classList.toggle('exterior',app.input.outside&&!mirror&&s.phase!=='walk');
    const crash=s.phase==='crash',ending=d.escape,walking=s.phase==='walk';
    const pad=app.input.pad.used&&!walking,touch=app.input.touch&&!pad;
    const fork=clamp(d.fork,0,3),sign=(forksAt[ending?2:fork]+4)-d.pos;
    const early=crash&&d.damage!=='strip';
    const heading=walking||crash&&!early?'Desa Sukamaju':ending?'The last turn':early?'Collision':'Forest road';
    const gear=d.gear<0?'R':'D'+d.gear;
    const meta=walking?(app.p.atGate?t('Waiting for the others'):t('On foot')+'  ·  '+remaining(app.p)+' m'):
      t(driver?'Driver':'Passenger')+(crash?'':'  ·  '+gear+'  ·  '+Math.round(Math.abs(d.speed)*3.6)+' km/h');
    put('travelInfo','<strong>'+heading+'</strong><small>'+meta+'</small>');
    const camera=crash||walking?'':action((touch?'':keys(pad?'Y':'C'))+icon('camera',19),'camera','ico viewpoint',
      'aria-label="'+(app.input.outside?'Cockpit view':'Follow camera')+'" aria-pressed="'+!!app.input.outside+'"');
    put('carTop',camera+(crash?'':action(icon('book'),'route','ico','aria-label="Road map"'))+action(icon('pause'),'pause','ico','aria-label="Pause"'));
    const speaker=[...app.sound.streams].find(([,v])=>v.speaking);
    put('cabVoice',app.room?(app.room.track?.enabled?icon('mic',16)+' Live':app.room.mode==='push'?(touch?'Hold mic':'Hold V'):icon('micOff',16)+' Muted')+
      (speaker?' '+icon('speaker',15)+raw(s.players[speaker[0]]?.name):''):'');
    if(walking) {
      const p=app.p,ahead=nearestTrail(p,15);
      const angle=Math.atan2(p.x-ahead.x,p.z-ahead.z)-app.input.yaw;
      const tag=get('bearing');
      tag.hidden=!!p.atGate;
      tag.style.transform='rotate('+(-angle)+'rad)';
      show('exert',!p.atGate&&p.stamina<.995);
      get('exert').firstElementChild.style.width=p.stamina*100+'%';
      const waiting=Object.values(s.players).filter(q=>q.atGate).length;
      const companions=Object.values(s.players).filter(q=>q!==p);
      put('groupStatus',companions.map(q=>'<span>'+raw(q.name)+' · '+(q.atGate?t('At the gate'):Math.round(dist(q,p))+' m')+'</span>').join(''));
      put('captions',p.atGate?t('At the gate')+'  ·  '+waiting+' / '+(companions.length+1):'');
      put('carKeys',touch?'':'<span>'+keys('W A S D')+' Move</span><span>'+keys('Shift')+' Sprint</span><span>'+keys('F')+' Flashlight</span>');
      get('cut').style.opacity=clamp(1-s.phaseTime*1.7);
      return;
    }
    const link=(k,name,cmd)=>action((touch?'':keys(k)+' ')+name,cmd,'inline-control');
    const controls=driver?(touch?'':'<span>'+keys(pad?'LS':'A D')+' Steer</span><span>'+keys(pad?'RT':'W')+' Gas</span><span>'+keys(pad?'LT':'S')+' Brake / reverse</span><span>'+keys(pad?'A':'Space')+' Handbrake</span>'):
      link(pad?'←':'A','Aim left','aimLeft')+link(pad?'→':'D','Aim right','aimRight');
    put('carKeys',crash?'':controls+
      (driver?link(pad?'X':'H',d.lights?'Lights on':'Lights off','lights'):link(pad?'X':'F',app.p.handLamp?'Torch on':'Torch off','handLamp'))+
      link(pad?'RB':'R',['96.7','98.4','102.1'][d.radio]+' FM','radio')+link(pad?'LB':'M','Mirror','mirror')+link(pad?'B':'G',app.p.windowDown?'Roll up':'Roll down','windowDown'));
    let speech=crash?(early?['Dina',ending?'We’re not getting out of here.':'The engine’s gone. We’ll have to walk.']:lines[4]):
      ending?lines[5]:fork===0?(d.pos<22?lines[0]:lines[1]):fork===1?lines[2]:lines[3];
    if(!crash) {
      if(d.radio===1&&fork===1)speech=['98.4 FM','“Ojo ngiwa…” Don’t turn left. The chant keeps repeating.'];
      if(sign<19&&sign>-5&&fork===0&&d.lights)speech=['Sari','The yellow leaves are on the left post.'];
      if(ending&&!d.finalLie)speech=['Bima','The road home is to the right. Keep driving.'];
      if(!ending&&sign<-12)speech=null;
      if(d.guest)speech=['Dina','Who’s sitting behind us?'];
    }
    put('captions',speech&&(!mirror||crash)?'<b>'+speech[0]+'</b> '+speech[1]:'');
    show('mirror',mirror&&!crash);
    if(mirror) {
      const hint=d.guest&&(!driver||!app.room)?'A figure in white stares back from the rear seat.':fork===1&&d.radio!==1?'Static. Try 98.4 FM.':mirrorHints[fork];
      put('mirror',icon('eye')+'<span>'+hint+'</span>');
    }
    get('cut').style.opacity=crash?clamp((s.phaseTime-2.32)*1.62):clamp(1-s.phaseTime*1.58);
  }
  village(s,p,dt) {
    const {app}=this, touch=app.input.touch, panels=app.panels.current;
    const scare=!!(app.fx.kind&&app.fx.left>0);
    this.node.classList.toggle('fright',scare);
    this.placeTime-=dt;
    if(this.placeTime<=0) show('location',false);
    if(get('location')) get('location').style.opacity=String(clamp(this.placeTime));
    const t=focusTarget(s,p,app.input);
    app.focus=t;
    const name=p.house?HOUSE[p.house].name:'Desa Sukamaju';
    put('place',name);
    put('task',objective(s,p));
    const safe=Math.ceil(protectedTime(s));
    show('sanctuary',safe>0);
    if(safe>0)put('sanctuary',icon('seal',17)+'<span>Safe from Pocong</span> '+String(Math.floor(safe/60)).padStart(2,'0')+':'+String(safe%60).padStart(2,'0'));
    show('sealState',!!p.house);
    if(p.house) {
      const mark=warded(s,p.house),shut=closed(s,p.house);
      put('sealState',icon(mark?'seal':shut?'lock':'broken',17)+(mark?'Rajah intact':shut?'Latched · Seal broken':safe?'Door or window open':'Open · Pocong can enter'));
      get('sealState').classList.toggle('danger',!shut);
    }
    show('guideKey',!touch);show('aim',!p.down&&!p.hidden&&!(s.hunter.peek&&s.hunter.peek===t?.id));
    const active=!panels&&!p.down&&!scare;
    show('captureHint',active&&!touch&&!app.input.locked&&!app.input.dragged&&!p.hidden&&!t);
    let text='',alt='';
    if(p.hidden) text=(touch?'':keys('E')+'  ')+'Leave wardrobe';
    else if(t) {
      const timed=['brew','revive'].includes(t.type)||t.id==='lower'&&s.power;
      text=(timed?'<span>Hold</span> ':'')+(touch?'':keys('E')+'  ')+escapeText(hint(s,p,t));
      if(['door','interior','hide'].includes(t.type)||fake(p,t)) alt='<span>'+(touch?'Knock':keys('Q')+' Knock')+'</span>';
      if(canSeal(s,p,t)) alt+=(alt?' &nbsp; ':'')+(p.chalk?(touch?'<span>Hold seal</span>':'<span>Hold</span> '+keys('R'))+'<span> 3s · Redraw</span>':'<span>Find chalk by the entrance</span>');
    }
    if(p.hold) text=(touch?'':keys(p.holdLength===3&&p.hold.indexOf('revive')!==0?'R':'E')+' ')+(p.holdLength===15?'Lowering tire':p.holdLength===3.5?'Brewing coffee':p.hold.includes('revive')?'Reviving':'Drawing the rajah');
    show('prompt',active&&!!text);
    if(text) {
      put('useAction',text);put('alternate',p.hold?'':alt);
      const progress=this.node.querySelector('.holdbar');progress.hidden=!p.hold;
      if(p.hold) progress.firstElementChild.style.width=(100*p.holdProgress/p.holdLength)+'%';
    }
    put('stats',icon('lamp',16)+(p.light?'On':'Off')+'<i></i>'+icon('seal',18)+'Chalk × '+p.chalk);
    get('exert').firstElementChild.style.width=p.stamina*100+'%';
    get('fear').firstElementChild.style.width=p.fear*100+'%';
    show('fear',p.fear>.12);
    const groups=Object.values(s.players).filter(q=>q.id!==p.id);
    put('groupStatus',groups.map(q=>'<span class="'+(q.down?'injured':'')+'">'+(app.sound.streams.get(q.id)?.speaking?icon('speaker',15):'')+raw(q.name)+(q.down?' · Down':dist(q,p)<6?' · Nearby':'')+'</span>').join(''));
    const room=app.room;
    show('micState',!!room);
    if(room) put('micState',icon(room.track?.enabled?'mic':'micOff',16)+(room.track?.enabled?'Live':room.mode==='push'?(touch?'Hold mic':'Hold V'):'Muted'));
    const danger=s.hunter.target===p.id?clamp((13-dist(p,s.hunter))/11):0;
    get('darkness').style.opacity=p.hidden?.95:p.down?.84:Math.max(danger*.68,p.fear*.52);
    get('darkness').classList.toggle('hidden',!!p.hidden);
    get('scareShade').style.opacity=scare?.78:0;
    this.markers(active&&!p.hidden&&!scare?s:null,p,t);
  }
  markers(s,p,current) {
    const {app}=this;
    const list=s?nearby(s,p).filter(t=>t.type!=='window'&&t!==current):[];
    const layer=get('hotspots');
    while(layer.childElementCount>list.length) layer.lastElementChild.remove();
    list.forEach((t,i)=>{
      let el=layer.children[i];
      if(!el) {el=document.createElement('i');layer.append(el);}
      const pos=V(t.x,t.y,t.z).project(app.view.camera);
      el.hidden=pos.z>=1||pos.z<0||Math.abs(pos.x)>.963||Math.abs(pos.y)>.91;
      if(!el.hidden) {
        el.style.left=50*(pos.x+1)+'%';el.style.top=50*(1-pos.y)+'%';
        el.style.opacity=String(.99-clamp((dist(t,p)-1)*.33));
      }
    });
  }
  update(dt) {
    const {app}=this,s=app.s;
    if(!s) return;
    if(this.phase!==s.phase) this.set(s.phase);
    if(this.node.hidden) return;
    if(s.phase==='village') this.village(s,app.p,dt);
    else this.driving(s,dt);
  }
}
