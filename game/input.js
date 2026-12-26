import {t} from './interface/locale.js';
import {DrivePad} from './drivepad.js';
import {clamp} from './shared/world.js';
import {focusTarget} from './shared/actions.js';
import {icon} from './interface/identity.js';

const codes=['KeyW','KeyS','KeyA','KeyD','KeyE','KeyQ','KeyF','KeyR','KeyH','KeyG','KeyC','KeyV','KeyX','KeyM','KeyB','KeyJ','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Tab','Space'];
export class Input {
  constructor(app) {
    this.app=app;this.keys=new Set();this.x=0;this.y=0;this.yaw=0;this.pitch=0;this.mirrorToggle=false;this.outside=false;
    this.pad=new DrivePad();
    this.touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&innerWidth<1024;
    this.stick={x:0,y:0};this.look=null;this.dragged=false;
    this.touchNode=document.getElementById('touch');
    addEventListener('keydown',e=>this.keyDown(e));
    addEventListener('keyup',e=>this.up(e.code));
    addEventListener('blur',()=>this.blur());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.blur();});
    document.addEventListener('pointerlockchange',()=>{
      if(this.locked) {this.hadLock=true;this.dragged=false;}
      else if(this.hadLock) {
        this.hadLock=false;
        if(!app.panels.current&&this.onFoot&&!app.p?.down&&!app.loading) app.panels.open('pause');
      }
    });
    document.addEventListener('mousemove',e=>{
      this.x=e.clientX/innerWidth-.5;this.y=e.clientY/innerHeight-.5;
      if(this.locked) this.aim(e.movementX,e.movementY);
    });
    document.addEventListener('pointerdown',e=>{
      if(e.target.id!=='screen'||!this.active) return;
      if(e.pointerType==='touch'&&!this.touch) {this.touch=true;this.controls();}
      if(!this.touch&&!this.locked&&this.onFoot) app.capture();
      if(!this.locked) {this.look={id:e.pointerId,x:e.clientX,y:e.clientY};e.target.setPointerCapture(e.pointerId);}
    });
    document.addEventListener('pointermove',e=>{
      if(this.locked||e.pointerId!==this.look?.id||!this.active) return;
      const dx=e.clientX-this.look.x,dy=e.clientY-this.look.y;
      this.aim(dx*(this.touch?2.1:1),dy*(this.touch?2.1:1));
      this.look.x=e.clientX;this.look.y=e.clientY;
      if(dx||dy) this.dragged=true;
    });
    for(const evt of ['pointerup','pointercancel']) document.addEventListener(evt,e=>{if(e.pointerId===this.look?.id)this.look=null;});
    document.addEventListener('contextmenu',e=>{if(this.active)e.preventDefault();});
  }
  get onFoot() {return ['walk','village'].includes(this.app.s?.phase);}
  get active() {return (this.onFoot||['drive','escape'].includes(this.app.s?.phase))&&!this.app.panels.current&&!this.app.p?.down;}
  switchCamera() {
    if(!['drive','escape'].includes(this.app.s?.phase))return;
    this.outside=!this.outside;this.mirrorToggle=false;this.yaw=this.pitch=0;
  }
  get mirror() {return this.pad.mirror||this.mirrorToggle||this.keys.has('KeyM');}
  get locked() {return !!document.pointerLockElement;}
  reset() {
    this.pad.reset();this.keys.clear();this.look=null;this.stick={x:0,y:0};this.crouchToggle=false;
    this.touchNode.querySelector('[data-key=KeyC]')?.setAttribute('aria-pressed','false');
    this.app.room?.talk(false);
  }
  blur() {
    this.reset();
    const {app}=this;
    if(app.s&&!app.room&&!app.panels.current&&['village','drive','escape','crash','walk'].includes(app.s.phase)) app.panels.open('pause');
  }
  aim(dx,dy) {
    if(!this.active||!Number.isFinite(dx+dy)) return;
    const factor=.00214*this.app.settings.sensitivity/100;
    if(!this.onFoot) {
      const limit=this.outside?Math.PI:1.42;
      this.yaw=clamp(this.yaw-dx*factor*(this.outside?2:1),-limit,limit);
      this.pitch=clamp(this.pitch-dy*factor,-.61,.59);
      return;
    }
    this.yaw-=dx*factor;
    this.pitch=clamp(this.pitch-dy*factor,-1.421,1.421);
    if(Math.abs(this.yaw)>1000) this.yaw%=Math.PI*2;
  }
  keyDown(e) {
    const {app}=this;
    if(app.loading) {
      if(!app.running&&!e.repeat) {
        if(app.panels.current)app.panels.key(e);
        else if(e.code==='Escape') {app.pending=null;document.getElementById('loadText').textContent=t('Entering Desa Sukamaju');}
        else app.menuKey?.(e);
      }
      return;
    }
    if(e.code==='KeyV'&&app.room&&e.target.tagName!=='INPUT') {app.room.talk(true);return;}
    if(e.repeat&&e.code!=='Backspace') return;
    if(app.panels.current) {app.panels.key(e);return;}
    if(!app.s) {app.menuKey?.(e);return;}
    if(!codes.includes(e.code)&&e.code!=='Escape') return;
    e.preventDefault();this.press(e.code);
  }
  press(code) {
    const {app}=this,s=app.s,p=app.p;
    if(!s||!p) return;
    this.pad.used=false;
    this.keys.add(code);
    if(code==='Escape') {app.panels.open('pause');return;}
    if(code==='KeyV') app.room?.talk(true);
    if(code==='KeyB'&&app.room) {
      const room=app.room;
      if(room.mode!=='off') {this.lastMode=room.mode;room.microphone('off');app.toast('Microphone muted');}
      else if(this.lastMode) room.microphone(this.lastMode).then(()=>app.toast('Voice chat enabled.')).catch(e=>app.toast(e.message));
      else app.toast('Enable your microphone in the pause menu.');
    }
    if(s.phase==='walk') {
      if(code==='KeyF')app.command({type:'light'});
      if(code==='Tab'||code==='KeyJ')app.panels.open('route');
      return;
    }
    if(s.phase!=='village') {
      if(code==='KeyC')this.switchCamera();
      if(code==='KeyH') app.command({type:'lights'});
      if(code==='KeyR') app.command({type:'radio'});
      if(code==='KeyG') app.command({type:'windowDown'});
      if(code==='KeyF'&&s.host!==app.id) app.command({type:'handLamp'});
      if((code==='Tab'||code==='KeyJ')&&['drive','escape'].includes(s.phase)) app.panels.open('route');
      if(app.id!==s.host) {
        if(code==='KeyA'||code==='ArrowLeft')app.command({type:'handLamp',side:-1});
        if(code==='KeyD'||code==='ArrowRight')app.command({type:'handLamp',side:1});
      }
      return;
    }
    if(code==='Tab'||code==='KeyJ') {app.panels.open('journal');return;}
    if(p.down) return;
    const target=focusTarget(s,p,this);
    if(code==='KeyE') {if(target||p.hidden) app.command({type:'use',id:target?.id});}
    if(code==='KeyF') app.command({type:'light'});
    if(code==='KeyX') app.command({type:'shout'});
    if(code==='KeyQ'&&target) app.command({type:'knock',id:target.id});
    if(code==='KeyR'&&!p.chalk) app.toast('Look for chalk by the front door.');
  }
  up(code) {this.keys.delete(code);if(code==='KeyV') this.app.room?.talk(false);}
  readDriverPad() {
    const {pad,app}=this;
    if(!this.active||!navigator.getGamepads||this.padBlocked||!document.hasFocus()) {
      pad.reset();return;
    }
    try {pad.sample(navigator.getGamepads());}
    catch {this.padBlocked=true;pad.reset();return;}
    if(pad.tap(3))this.switchCamera();
    if(pad.tap(1))app.command({type:'windowDown'});
    if(pad.tap(5))app.command({type:'radio'});
    const driver=app.id===app.s.host;
    if(pad.tap(2))app.command({type:driver?'lights':'handLamp'});
    if(!driver&&(pad.tap(14)||pad.tap(15)))app.command({type:'handLamp',side:pad.tap(14)?-1:1});
  }
  read(dt) {
    const has=c=>this.keys.has(c)?1:0;
    const foot=this.onFoot,pad=this.pad;
    if(!foot)this.readDriverPad();
    if(foot) {
      this.yaw+=(has('ArrowLeft')-has('ArrowRight'))*dt*1.97;
      this.pitch=clamp(this.pitch+(has('ArrowUp')-has('ArrowDown'))*dt*1.51,-1.42,1.42);
    } else if(!this.look) {
      const blend=1-Math.exp(-dt*(pad.lookX||pad.lookY?11:6.8));
      this.yaw+=(-pad.lookX*(this.outside?Math.PI:1.42)-this.yaw)*blend;
      this.pitch+=(-pad.lookY*.59-this.pitch)*blend;
    }
    const f=has('KeyW')-has('KeyS')+(foot?-this.stick.y:has('ArrowUp')-has('ArrowDown'));
    const r=has('KeyD')-has('KeyA')+this.stick.x+(foot?0:has('ArrowRight')-has('ArrowLeft'));
    return {f:clamp(f||(foot?0:pad.f),-1,1),r:clamp(r||(foot?0:pad.r),-1,1),
      yaw:this.yaw,pitch:this.pitch,crouch:this.crouchToggle||!!has('KeyC'),run:!!(has('ShiftLeft')||has('ShiftRight')||Math.hypot(this.stick.x,this.stick.y)>.93),
      handbrake:pad.handbrake||!!has('Space'),hold:!!has('KeyE'),seal:!!has('KeyR'),mirror:this.mirror};
  }
  controls() {
    const layer=this.touchNode;
    const walking=this.app.s?.phase==='walk',drive=['drive','escape'].includes(this.app.s?.phase);
    layer.hidden=!this.touch||!(drive||this.onFoot)||!!this.app.panels.current;
    layer.classList.toggle('driving',drive);
    if(layer.hidden) return;
    const button=(key,sym,text)=>'<button data-key="'+key+'" aria-label="'+t(text)+'">'+icon(sym,21)+'</button>';
    const voice=this.app.room?.mode==='push'?button('KeyV','mic','Push to talk'):'';
    const padHTML='<div id="stick" role="group" aria-label="'+t(drive?'Steer':'Move')+'"><i></i></div>';
    if(drive) {
      const driver=this.app.s.host===this.app.id;
      layer.innerHTML=(driver?padHTML+'<div class="touch-drive">'+button('Space','handbrake','Handbrake')+
        button('KeyS','brake','Brake and reverse')+button('KeyW','gas','Accelerate')+'</div>':'')+'<div class="touch-speak">'+voice+'</div>';
    } else {
      layer.innerHTML=(walking?'':'<div class="touch-top">'+button('Tab','book','Journal')+button('Escape','pause','Pause')+'</div>')+
        padHTML+'<div class="touch-buttons">'+button('KeyF','lamp','Flashlight')+
        (walking?'':button('KeyQ','knock','Knock')+button('KeyR','seal','Redraw seal'))+
        button('KeyC','crouch','Toggle crouch')+(walking?'':(this.app.room?button('KeyX','speaker','Shout'):'')+button('KeyE','hand','Interact'))+
        '</div><div class="touch-voice">'+voice+'</div>';
    }
    for(const b of layer.querySelectorAll('button')) {
      if(b.dataset.key==='KeyC') {
        b.setAttribute('aria-pressed',String(!!this.crouchToggle));
        b.onclick=()=>{this.crouchToggle=!this.crouchToggle;b.setAttribute('aria-pressed',String(this.crouchToggle));};
        continue;
      }
      b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);this.press(b.dataset.key);};
      b.onlostpointercapture=()=>this.up(b.dataset.key);
    }
    const stick=layer.querySelector('#stick');
    if(!stick)return;
    const knob=stick.firstElementChild;
    let pad=null;
    const adjust=e=>{
      if(e.pointerId!==pad) return;
      const rect=stick.getBoundingClientRect();
      let x=(e.clientX-rect.left-rect.width/2)/(.36*rect.width),y=(e.clientY-rect.top-rect.height/2)/(.36*rect.height);
      if(drive)y=0;
      const mag=Math.max(1,Math.hypot(x,y));x/=mag;y/=mag;
      this.stick={x,y};knob.style.transform='translate('+x*rect.width*.31+'px,'+y*rect.height*.31+'px)';
    };
    stick.onpointerdown=e=>{pad=e.pointerId;stick.setPointerCapture(pad);adjust(e);};
    stick.onpointermove=adjust;
    stick.onlostpointercapture=()=>{pad=null;knob.style.transform='';this.stick={x:0,y:0};};
  }
}
