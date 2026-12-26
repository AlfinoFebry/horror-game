import * as T from 'three/webgpu';
import {createRenderer,preferredQuality,levels} from './art/renderer.js';
import {village,titleCamera} from './art/village.js';
import {spirits} from './art/spirits.js';
import {paintPortraits} from './art/portraits.js';
import {driveWorld,parkedVan} from './art/van.js';
import {avatars} from './art/avatars.js';
import {weather} from './art/weather.js';
import {ash,handheld} from './art/effects.js';
import {t,setLanguage} from './interface/locale.js';
import {menu} from './interface/menu.js';
import {twilight} from './interface/threshold.js';
import {icon} from './interface/identity.js';
import {Panels} from './interface/panels.js';
import {HUD} from './interface/hud.js';
import {Input} from './input.js';
import {Game,neutral} from './shared/simulation.js';
import {HOUSE,clamp,difficulty,dist,locked,walkInput,lerpAngle,houseAt,validChallenge,effectiveMode,difficulties,SAFE_TIME} from './shared/world.js';
import {hike,driveData} from './shared/road.js';
import {Soundscape} from './sound.js';
import {RoomClient} from './network.js';

const $=id=>document.getElementById(id);
const nextPaint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
function read(key) {
  try{return JSON.parse(localStorage.getItem('dt-'+key));}catch{return null;}
}
function store(key,value) {
  try {
    if(value===null) localStorage.removeItem('dt-'+key);
    else localStorage.setItem('dt-'+key,JSON.stringify(value));
    return true;
  } catch {return false;}
}
function settings() {
  const chosen=read('settings')||{},params=new URLSearchParams(location.search);
  const defaults={quality:preferredQuality(),volume:68,voice:96,sensitivity:100,brightness:100,fov:72,muted:false,fps:false,
    frameTarget:0,challenge:0,language:'id',reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
  for(const k of Object.keys(defaults)) if(typeof chosen[k]===typeof defaults[k]) defaults[k]=chosen[k];
  if(params.has('quality')) defaults.quality=Number(params.get('quality'));
  if(params.has('lang'))defaults.language=params.get('lang');
  defaults.language=defaults.language==='en'?'en':'id';
  defaults.challenge=validChallenge(defaults.challenge);
  if(!levels[defaults.quality]) defaults.quality=1;
  return defaults;
}
class Application {
  constructor() {
    this.settings=settings();this.language(this.settings.language);
    this.sound=new Soundscape(this.settings);
    this.s=null;this.p=null;this.id='solo';this.game=null;this.room=null;
    this.fx={};this.running=false;this.loading=true;this.frame=0;this.elapsed=0;this.accumulator=0;
    this.saveTime=0;this.inputTime=0;this.toastTime=0;this.fpsTime=0;this.steps=0;
    this.savedName=read('name')||'';this.lastPhase=null;this.look={x:0,y:0};
    this.panels=new Panels(this);this.hud=new HUD(this);this.input=new Input(this);
    this.fps=document.createElement('div');this.fps.id='frameRate';$('game').append(this.fps);
    this.fps.hidden=!this.settings.fps;
    addEventListener('resize',()=>this.view?.resize());
    addEventListener('pagehide',()=>{this.save();this.room?.close();});
    document.addEventListener('fullscreenchange',()=>{
      if($('full')) $('full').innerHTML=icon(document.fullscreenElement?'shrink':'expand',22);
    });
    document.addEventListener('pointerdown',()=>this.sound.start(),{once:true});
    document.addEventListener('keydown',()=>this.sound.start(),{once:true});
  }
  language(value) {
    setLanguage(value);
    $('screen').setAttribute('aria-label',t('First-person view of Desa Sukamaju'));
    $('loading').setAttribute('aria-label',t('Starting game'));
    $('loadText').textContent=t('Entering Desa Sukamaju');
  }
  setChallenge(value) {
    this.settings.challenge=validChallenge(value);
    store('settings',this.settings);
    if(this.room&&this.s?.phase==='lobby'&&this.id===this.s.host)this.command({type:'difficulty',value:this.settings.challenge});
  }
  async graphics() {
    this.loading=true;
    this.freeCursor();
    const loading=$('loading');
    this.dismissIntro?.();this.dismissIntro=null;
    if(!this.running) {
      $('game').insertBefore(loading,$('ui'));
      this.dismissIntro=twilight(loading);
      this.showMenu();
    }
    loading.classList.remove('ready');
    loading.hidden=false;loading.style.opacity='1';
    $('loadText').textContent=t('Entering Desa Sukamaju');$('track').firstElementChild.style.width='12%';
    await nextPaint();
    if(this.view) {
      this.disposeGraphics();
      const screen=$('screen').cloneNode();$('screen').replaceWith(screen);
    }
    const gl=new URLSearchParams(location.search).has('webgl');
    const portraits=paintPortraits(this.settings.quality).catch(()=>[]);
    try {
      this.view=await createRenderer($('screen'),this.settings.quality,gl);
    } catch(error) {
      console.warn('WebGPU initialization failed, trying WebGL 2.',error);
      const screen=$('screen').cloneNode();$('screen').replaceWith(screen);
      this.view=await createRenderer(screen,Math.min(1,this.settings.quality),true);
    }
    const v=this.view;
    v.target(this.settings.frameTarget);
    v.exposure=this.settings.brightness/100;
    $('track').firstElementChild.style.width='42%';
    await nextPaint();
    this.world=village(v);
    this.van=parkedVan(this.world.exterior,v);
    this.weather=weather(v);
    this.ash=ash(v,this.world.root);
    this.handheld=handheld(v);
    $('track').firstElementChild.style.width='66%';
    await nextPaint();
    v.m.portraits=await portraits;
    this.ghosts=spirits(v,this.world.root);
    v.dynamic=[this.ghosts.P.root,this.ghosts.K.root];
    this.avatars=avatars(this.world.root,v.m,v.level,v.dynamic);
    this.drive=null;
    $('track').firstElementChild.style.width='87%';
    await nextPaint();
    this.render(.016);
    $('track').firstElementChild.style.width='100%';
    await nextPaint();
    this.loading=false;
    this.stamp=this.lastDraw=performance.now();
    loading.classList.add('ready');
    loading.style.opacity='0';
    setTimeout(()=>{
      if(!this.loading) {loading.hidden=true;this.dismissIntro?.();this.dismissIntro=null;}
    },400);
    if(!this.running) {this.running=true;requestAnimationFrame(t=>this.loop(t));}
    if(this.pending) {
      const action=this.pending;this.pending=null;
      this.menuAction(action,true);
    }
  }
  disposeGraphics() {
    const v=this.view,seen=new Set();
    this.drive?.dispose();this.van?.dispose();
    function free(obj) {if(obj?.dispose&&!seen.has(obj)) {seen.add(obj);obj.dispose();}}
    v.scene.traverse(n=>{
      free(n.geometry);
      if(n.material) {
        for(const value of Object.values(n.material)) if(value?.isTexture) free(value);
        free(n.material);
      }
    });
    free(v.pipeline);free(v.renderer);
  }
  showMenu() {
    const options=[];
    if(this.hasSave()) options.push(['Continue','continue']);
    options.push(['New Game','play'],['Co-op','coop'],['How to Play','help'],['Settings','settings'],['Credits','credits']);
    this.menuKey=menu($('ui'),options,action=>this.menuAction(action),this.settings);
    this.hud.set(null);
  }
  async menuAction(action,queued=false) {
    if(!queued){this.sound.start();this.sound.play({type:'select'});}
    if(action==='language') {
      this.settings.language=this.settings.language==='id'?'en':'id';
      this.language(this.settings.language);store('settings',this.settings);
      this.showMenu();
      return;
    }
    if(this.loading&&!['volume','full'].includes(action)) {
      if(!this.running&&action==='help') {
        this.pending=null;$('loadText').textContent=t('Entering Desa Sukamaju');
        this.panels.open('help');return;
      }
      this.pending=action;
      $('loadText').textContent=t(({play:'Starting the drive',continue:'Returning to the village',
        coop:'Opening co-op',settings:'Opening settings',credits:'Opening credits'})[action]||'Entering Desa Sukamaju');
      return;
    }
    if(action==='play') return this.panels.open(this.hasSave()?'overwrite':'journey');
    if(action==='continue') return this.startSolo(true);
    if(action==='full') {
      try {if(document.fullscreenElement) await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
      catch{this.toast('Fullscreen is unavailable in this browser.');}
      return;
    }
    if(action==='volume') {
      this.settings.muted=!this.settings.muted;
      this.sound.apply();store('settings',this.settings);
      $('soundToggle').innerHTML=icon(this.settings.muted?'muted':'speaker',21);return;
    }
    if(action==='coop') $('ui').innerHTML='';
    this.panels.open(action);
  }
  hasSave() {
    const s=read('save');return s?.v===2&&['walk','village'].includes(s.phase)&&!!s?.players?.solo&&!s.surge;
  }
  save() {
    if(!this.game||this.room||!['village','walk'].includes(this.s?.phase)||this.p?.down||this.s.surge) return;
    const ok=store('save',this.s);
    if(!ok&&!this.saveWarning) {this.saveWarning=true;this.toast('This browser could not save progress.');}
  }
  startSolo(resume=false,skip=false) {
    this.panels.close(false);$('ui').innerHTML='';this.toast('');
    this.id='solo';this.game=new Game();this.game.add(this.id,'Raka');
    if(resume&&this.hasSave()) {
      const s=this.game.s=read('save'),p=s.players.solo;
      if(!s.drive.choices) {
        s.drive={...driveData(),amulet:!!s.drive.amulet};
        s.challenge=0;s.wrong=s.traps;s.route=[];
        s.ambushAt=Math.max(SAFE_TIME+26,s.ambushAt);
        if(s.elapsed<SAFE_TIME) {
          s.hunter={...new Game(1).s.hunter};
          p.grace=0;
        }
      }
      this.game.inputs.solo={...neutral(),yaw:p.yaw,pitch:p.pitch};
      p.grace=4;p.hold=null;p.holdLength=p.holdProgress=0;
      this.sync(s,[]);this.capture();
    } else {
      this.game.start(skip,false,this.settings.challenge);
      this.sync(this.game.s,this.game.collect());
    }
  }
  goHome() {
    this.save();this.freeCursor();
    this.room?.close();this.room=null;this.game=null;
    this.s=null;this.p=null;this.id='solo';this.lastPhase=null;this.fx={};
    this.panels.close(false);this.input.reset();this.input.mirrorToggle=false;this.input.outside=false;this.updateInputs();
    this.toast('');this.showMenu();
    this.view.key.shadow.needsUpdate=true;
  }
  connect(name,code) {
    if(this.room) this.room.close();
    this.savedName=name;store('name',name);
    if($('roomMessage')) $('roomMessage').textContent=t('Connecting…');
    const fail=message=>{
      if(this.room!==room) return;
      this.room=null;
      if($('roomMessage')) $('roomMessage').textContent=t(message);
      else {this.goHome();this.toast(message);}
    };
    const room=this.room=new RoomClient(this.sound,{
      onJoin:msg=>{this.id=msg.id;},
      onUpdate:(s,events)=>{if(room===this.room) this.sync(s,events);},
      onClose:joined=>fail(joined?'The room connection closed.':'Could not reach the co-op server. Start the included Node server.'),
      onError:fail,
      onVoice:()=>{if(this.room===room)this.panels.refreshLobby();}
    });
    try {room.connect(name,code);}catch{fail('The server could not be reached. Use the Node server for co-op.');}
  }
  sync(state,events) {
    const phaseChange=state.phase!==this.lastPhase,hostChanged=state.host!==this.s?.host;
    const before=this.p;
    this.s=state;this.p=state.players[this.id];
    if(!this.p) return;
    if(this.room&&before&&!phaseChange&&['walk','village'].includes(state.phase)&&before.house===this.p.house&&dist(before,this.p)<.68) {
      this.p.x=before.x*.65+this.p.x*.35;
      this.p.z=before.z*.65+this.p.z*.35;
    }
    if(phaseChange) {
      this.lastPhase=state.phase;
      // Hide the title-screen rigs immediately, including on frames where
      // GPU backpressure defers the first draw of the new world.
      this.ghosts.P.root.visible=false;this.ghosts.K.root.visible=false;
      if(state.phase!=='village'&&state.phase!=='walk') this.freeCursor();
      this.input.reset();this.input.mirrorToggle=false;this.fx={};this.focus=null;
      this.panels.close(false);$('ui').innerHTML='';this.toast('');
      this.hud.set(state.phase);
      this.view.key.shadow.needsUpdate=true;
      if(state.phase==='lobby') {
        this.panels.open('lobby');
        if(state.host===this.id&&state.challenge!==this.settings.challenge)this.command({type:'difficulty',value:this.settings.challenge});
      }
      if(['drive','escape'].includes(state.phase)) {
        this.input.yaw=0;this.input.pitch=0;
        if(state.phase==='drive')this.input.outside=false;
        if(!this.room&&state.phase==='drive')store('save',null);
      }
      if(state.phase==='village'||state.phase==='walk') {
        this.input.yaw=this.p.yaw;this.input.pitch=this.p.pitch;
        if(state.phase==='village')this.hud.location(difficulty(state),difficulties[effectiveMode(state)]);
        this.save();
        if(!this.room&&document.hasFocus()) this.capture();
      }
      if(state.phase==='lost'||state.phase==='won') {
        if(state.phase==='won'&&!this.room) store('save',null);
        this.freeCursor();this.endDelay=state.phase==='lost'?1.81:.82;
      }
      this.updateInputs();
    } else if(state.phase==='lobby'||this.panels.current==='pause'&&this.room) this.panels.refreshLobby();
    if(hostChanged&&!phaseChange) {
      this.updateInputs();
      if(locked(state)&&this.panels.current===state.phase)this.panels.open(state.phase);
    }
    for(const e of events) if(!e.to||e.to===this.id) this.event(e);
    if(this.panels.current&&this.room&&this.p.down&&state.phase==='village'&&this.panels.current!=='pause') this.panels.close(false);
  }
  event(e) {
    this.sound.play(e.type==='caught'&&e.indoors?{...e,type:'kuntilanak'}:e);
    this.ash.event(e);
    switch(e.type) {
      case 'message':this.toast(e.text);break;
      case 'enter':this.hud.location(HOUSE[e.h].name);break;
      case 'panel':this.panels.open(e.id);break;
      case 'close':if(this.panels.current===e.id) this.panels.close();break;
      case 'drum':if(e.by!==this.id)this.sound.drum(e.kind,e);break;
      case 'pickup':this.toast(e.label+' collected');this.save();break;
      case 'arrival':this.toast(e.walked?'Our van is here. We left it on the mountain.':'Find the repair parts. Check your journal for the map.',4.3);break;
      case 'awakening':this.toast('The protection has faded. Pocong is hunting.',4.2);break;
      case 'disembark':this.toast('The van is wrecked. Follow the road to the village.',4.5);break;
      case 'seal':this.toast('The rajah has been restored.');break;
      case 'surge':this.toast('Get in the van. Now!',3);break;
      case 'amulet':this.toast('Your amulet shattered. Run!');break;
      case 'window':this.fx.tap=1;break;
      case 'manifest':
        if(this.id===e.by&&!this.p.house) this.fx.manifest=1.04;
        break;
      case 'shout':this.toast((e.by===this.id?t('You'):e.name)+'  ·  '+t('“Stop! Check the door!”'));break;
      case 'thunder':this.fx.thunder=1.04;break;
      case 'kuntilanak':case 'caught': {
        if(e.type==='kuntilanak'&&!this.p.house) break;
        if(this.panels.current&&!['pause','settings','help'].includes(this.panels.current))this.panels.close(false);
        this.fx={kind:e.indoors?'kuntilanak':e.type,variant:e.variant||0,left:1.42,length:1.42};break;
      }
      case 'breach':case 'slam':case 'creak':this.view.key.shadow.needsUpdate=true;break;
    }
  }
  command(cmd) {
    if(this.room) this.room.command(cmd);
    else if(this.game) {
      this.game.act(this.id,cmd);
      this.sync(this.game.s,this.game.collect());
    }
  }
  freeCursor() {
    this.input.hadLock=false;
    if(document.pointerLockElement) document.exitPointerLock();
  }
  capture() {
    if(this.input.locked||this.input.touch||!this.input.active||!this.input.onFoot||this.loading) return;
    try {$('screen').requestPointerLock?.()?.catch?.(()=>{});} catch {}
  }
  toast(message,seconds=2.91) {
    const el=$('toast');el.textContent=t(message);el.hidden=!message;this.toastTime=seconds;
  }
  updateInputs() {this.input.controls();}
  applySettings(config) {
    const changed=config.quality!==this.settings.quality,language=config.language!==this.settings.language;
    this.settings=config;this.sound.settings=config;this.sound.apply();store('settings',config);
    this.view.exposure=config.brightness/100;this.fps.hidden=!config.fps;
    if(language) {
      this.language(config.language);
      if(!this.s)this.showMenu();else this.hud.set(this.s.phase);
    }
    if(!changed)this.view.target(config.frameTarget);
    if(!this.s&&$('soundToggle')) $('soundToggle').innerHTML=icon(config.muted?'muted':'speaker',21);
    if(changed) this.graphics().catch(fail);
  }
  get paused() {
    return !this.room&&!!this.panels.current&&!['safe','rhythm','breaker','fill','repair'].includes(this.panels.current);
  }
  tick(dt) {
    const s=this.s;
    if(!s||s.phase==='lobby') return;
    if(locked(s)) {
      this.endDelay-=dt;
      if(this.endDelay<=0&&!this.panels.current) this.panels.open(s.phase);
      return;
    }
    if(this.paused) return;
    const u=this.input.read(dt);
    if(this.game) {
      this.game.setInput(this.id,u);
      this.accumulator+=dt;
      while(this.accumulator>=1/60) {this.game.tick(1/60);this.accumulator-=1/60;}
      const events=this.game.collect();
      if(events.length||s.phase!==this.lastPhase) this.sync(s,events);
      this.saveTime+=dt;
      if(this.saveTime>=5) {this.saveTime=0;this.save();}
    } else if(this.room) {
      this.inputTime+=dt;
      if(this.inputTime>=.033) {this.inputTime=0;this.room.input(u);}
      if((s.phase==='village'||s.phase==='walk')&&!this.p.down) {
        if(s.phase==='walk')hike(this.p,u,s.drive,dt);
        else walkInput(this.p,u,s.open,dt);
        this.p.yaw=u.yaw;this.p.pitch=u.pitch;
      }
    }
  }
  render(dt) {
    const {s,p,view,input,world,fx}=this,time=this.elapsed,camera=view.camera;
    const menu=!s||s.phase==='lobby',driving=s&&(['drive','crash','escape'].includes(s.phase)||locked(s)&&s.drive.escape);
    const walking=s?.phase==='walk',road=driving||walking;
    const reduced=this.settings.reduced;
    const flash=!reduced&&fx.thunder>0?(.29+.32*Math.sin(fx.thunder*37))*fx.thunder:0;
    if(fx.thunder>0)fx.thunder-=dt;
    if(fx.left>0)fx.left-=dt;
    if(fx.tap>0)fx.tap-=dt;
    if(fx.manifest>0)fx.manifest-=dt;
    const scare=fx.left>0?Math.sin((1-fx.left/fx.length)*Math.PI):0;
    const firstRoad=road&&!this.drive;
    if(firstRoad)this.drive=driveWorld(view,this.ghosts,this.van);
    world.root.visible=!road;
    this.ash.tick(dt);
    this.handheld(driving||menu?null:p,input,dt,time,reduced,scare);
    if(this.drive)this.drive.root.visible=!!road;
    if(road) {
      view.footFov=this.settings.fov;
      // Warm the paint, glass, cubemap and exterior pipelines under the
      // opening fade. The first camera switch can otherwise block steering
      // while the graphics driver compiles the van in the middle of a bend.
      if(firstRoad&&driving&&!input.outside&&s.phase!=='crash') {
        const outside=this.drive.update(s,time,{outside:true,yaw:0,pitch:0},p,reduced,0,false);
        this.avatars(s,p,time,0,outside.seats,null,true);
        view.render(time,outside);
      }
      const info=this.drive.update(s,time,input,p,reduced,dt,!!this.room);
      const others=this.avatars(s,p,time,dt,info.seats,walking?this.drive.root:null,info.exterior);
      if(walking){info.lamps.push(...others);info.beforeRender=this.van.capture;}
      this.weather(time,dt,false,driving&&!info.exterior,walking||info.exterior);
      view.render(time,info);return;
    }
    this.weather(time,dt,!!p?.house&&!menu,false);
    this.van.update(s,menu,time);
    if(this.panels.current==='studies') {
      this.panels.studies.draw(this,dt,time);
      return;
    }
    if(menu) {
      this.look.x+=(input.x-this.look.x)*clamp(dt*3);this.look.y+=(input.y-this.look.y)*clamp(dt*3);
      titleCamera(camera,reduced?0:time,reduced?undefined:this.look);
    } else {
      const bob=p.moving&&!reduced?(p.running?.043:.019)*Math.sin(time*(p.running?21.64:14.5)):0;
      this.eyeHeight=(this.eyeHeight||1.62)+((p.crouch?1.07:p.down&&!scare?.56:1.62)-(this.eyeHeight||1.62))*clamp(dt*10);
      const shake=reduced?0:scare*.025;
      camera.position.set(p.x,this.eyeHeight+bob+.007*Math.sin(time*2.2),p.z);
      camera.rotation.set(input.pitch+Math.sin(time*53)*shake,input.yaw+shake*Math.cos(time*41),bob*.1+shake*Math.cos(time*35),'YXZ');
      camera.fov=this.settings.fov+(p.running&&!reduced?3.2:0)+shake*71;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    world.update(s,p,dt,time);
    const ghostLight=this.ghosts.update(s,p,dt,time,fx,menu);
    if(!world.exterior.visible&&!(fx.kind==='caught'&&fx.left>0))this.ghosts.P.root.visible=false;
    const others=this.avatars(menu?null:s,p,time,dt);
    const lights=world.lamps.filter(l=>!p?.house||!l.house||l.house===p.house);
    const dim=!!(p?.illusion&&this.ghosts.K.root.visible);
    for(const light of lights) if(light.house) {
      const target=dim&&light.house===p.house?.19:1;
      light.occluded=(light.occluded??1)+(target-(light.occluded??1))*clamp(dt*5);
    }
    if(ghostLight) lights.push(ghostLight);
    if(!menu) lights.push(this.van.lamp,...others);
    const sudden=!reduced&&fx.manifest>.65?Math.sin((fx.manifest-.65)*7.99)*.54:0;
    const actor=this.ghosts.K.root.visible?this.ghosts.K.root:this.ghosts.P.root;
    const subject=!menu&&actor.visible?actor.position:null;
    view.render(time,{beforeRender:!menu&&!p.house?this.van.capture:null,indoors:!!p?.house&&!menu,mist:s?.traps?1.19:1,menu,lamps:lights,flash:Math.max(0,flash,sudden),scare,subject,
      flashlight:!menu&&p.light&&!p.hidden&&!p.down&&scare<.1&&!(s.hunter.peek&&p.house&&fx.tap>0)});
  }
  loop(t) {
    if(this.loading) {requestAnimationFrame(z=>this.loop(z));return;}
    try {
      const raw=Math.max(.001,(t-this.stamp)/1000),dt=clamp(raw,.001,.1);
      this.stamp=t;this.elapsed+=dt;
      this.tick(dt);
      this.sound.update(this.s,this.p,dt,this.paused,this.input.mirror,this.input.yaw,this.elapsed);
      const {frames,budget}=this.view;
      if(frames.ready) {
        const frameTime=Math.max(.001,(t-this.lastDraw)/1000);
        this.lastDraw=t;
        if(!document.hidden&&this.panels.current!=='settings'&&budget.sample(frameTime))this.view.resize();
        this.render(Math.min(frameTime,.1));
        frames.submitted();this.frame++;
        if(this.settings.fps)this.steps++;
      }
      this.hud.update(dt);
      if(this.panels.current)this.panels.update(dt);
      if(this.toastTime>0) {this.toastTime-=dt;if(this.toastTime<=0)$('toast').hidden=true;}
      if(this.settings.fps) {
        this.fpsTime+=raw;
        if(this.fpsTime>.55) {
          const scale=this.view.budget;
          this.fps.textContent=Math.round(this.steps/this.fpsTime)+' FPS · '+this.view.backend+
            (scale.target?' · '+Math.round(100*scale.scale)+'%':'');
          this.fpsTime=0;this.steps=0;
        }
      }
    } catch(e) {fail(e);return;}
    requestAnimationFrame(z=>this.loop(z));
  }
}
function fail(error) {
  console.error(error);
  const box=$('loading');box.hidden=false;box.style.opacity=1;
  box.classList.remove('intro','ready');box.querySelector('canvas')?.remove();
  $('loadText').textContent=t('Could not render the game');
  $('track').hidden=true;
  const retry=document.createElement('button');
  retry.textContent=t('Retry in low graphics with WebGL 2');
  retry.onclick=()=>location.assign('?webgl&quality=0');
  box.append(retry);
}
const app=new Application();
app.graphics().catch(fail);
