import {elevation} from './shared/road.js';
import {SAFE_TIME,rng,dist,clamp,forward,clearSight,houseAt,seatOf,TARGET,world,HOUSE,TREE} from './shared/world.js';

// A dry path and a short, procedurally generated room impulse share the same
// distance/occlusion rules. The mic never passes through the effects bus.
const ramp=(param,val,t,s=.043)=>param.setTargetAtTime(val,t,s);
export function acoustics(s,listener,at,voice=false) {
  if(!listener||!at||!s||(s.phase!=='village'&&s.phase!=='walk')) return {gain:1,cutoff:17500,distance:0};
  const distance=dist(listener,at),range=voice?16:32;
  const wall=s.phase==='village'&&!clearSight(listener,at,s.open);
  const differentRoom=s.phase==='village'&&houseAt(listener)!==houseAt(at);
  const hidden=at.hidden||listener.hidden;
  const obstruction=(wall?.32:differentRoom?.76:1)*(hidden?.38:1);
  const taper=clamp((range-distance)/(range*.35));
  const gain=taper*taper*obstruction/(1+(distance/(voice?4.45:5.75))**1.68);
  return {distance,gain,cutoff:hidden?520:wall?830:differentRoom?5100:17300};
}
export class Soundscape {
  constructor(settings) {
    this.settings=settings;this.ambient=[];this.streams=new Map();
    this.beatAt=0;this.breathAt=0;this.cicadaAt=1;this.nextCall=15;
    this.lastDoor=null;
  }
  start() {
    if(this.ctx) {if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});return;}
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    const c=this.ctx=new AC({latencyHint:'interactive'});
    const limiter=c.createDynamicsCompressor();
    Object.assign(limiter.threshold,{value:-13});limiter.ratio.value=7;limiter.attack.value=.004;limiter.release.value=.24;
    limiter.connect(c.destination);
    this.master=this.gain(0,limiter);
    this.effects=this.gain(.75,this.master);
    this.voice=this.gain(1,this.master);
    this.reverb=c.createConvolver();
    this.reverb.buffer=this.noise(1.97,2,(x,i)=>Math.pow(1-x,3.16)*(i<214?0:1));
    this.wet=this.gain(.16,this.effects);
    this.reverb.connect(this.wet);
    this.static=this.noise(3.71,2);
    this.mono=this.noise(2.57,1);
    this.apply();
    const bed=(kind,freq,Q,volume,rate=1)=>{
      const filter=this.filter(kind,freq,Q),volumeNode=this.gain(volume,this.effects);
      filter.connect(volumeNode);
      const n=c.createBufferSource();n.loop=true;n.buffer=this.static;n.playbackRate.value=rate;
      n.connect(filter);n.start(0,Math.random()*2);
      return {n,filter,volume:volumeNode.gain};
    };
    this.wind=bed('lowpass',348,.91,.136,.81);
    this.rain=bed('bandpass',3900,.46,.083);
    this.roof=bed('bandpass',780,1.29,0,.64);
    this.rumble=bed('bandpass',63,2.33,.37,.59);
    this.radio=bed('bandpass',2165,.79,0,1.26);
    this.motor=c.createOscillator();this.motor.type='sawtooth';this.motor.frequency.value=43;
    this.engine=this.gain(0,this.effects);
    // Combustion pulses (two per crank revolution), a lower crankshaft
    // harmonic and speed-dependent tyre hiss are deliberately independent.
    this.intake=this.filter('lowpass',188,1.2,this.engine);
    this.motor.connect(this.intake);this.motor.start();
    this.shaft=c.createOscillator();this.shaft.type='triangle';
    this.shaft.connect(this.gain(.53,this.engine));this.shaft.start();
    this.rolling=bed('bandpass',556,.74,0,.73);
    this.diesel=bed('bandpass',244,2.81,0,.63);
    this.skid=bed('bandpass',1229,3.6,0,1.24);
    this.ambientLoop(world(HOUSE.warung,2.64,-1.51),'highpass',4500,.062,1.31);
    this.ambientLoop(world(HOUSE.warung,2.53,-.38),'bandpass',845,.162,.64);
    this.ambientLoop(TREE,'lowpass',205,.36,.68);
    this.ambientLoop(TARGET.egg,'bandpass',1705,.069,.78);
    this.ambientLoop(TARGET.lower,'bandpass',228,.29,.47,'hoist');
    c.resume().catch(()=>{});
  }
  apply() {
    if(!this.ctx) return;
    this.muted=this.settings.muted;
    ramp(this.master.gain,this.muted?0:this.settings.volume/100,this.ctx.currentTime);
    ramp(this.voice.gain,this.settings.voice/100,this.ctx.currentTime);
  }
  gain(v=1,dest) {
    const g=this.ctx.createGain();g.gain.value=v;
    if(dest) g.connect(dest);
    return g;
  }
  filter(type,f,Q=1,dest) {
    const n=this.ctx.createBiquadFilter();n.type=type;n.frequency.value=f;n.Q.value=Q;
    if(dest) n.connect(dest);return n;
  }
  noise(seconds,channels=1,scale=()=>1) {
    const c=this.ctx,buf=c.createBuffer(channels,Math.floor(c.sampleRate*seconds),c.sampleRate);
    const random=rng(132635);
    for(let j=0;j<channels;j++) {
      const data=buf.getChannelData(j);
      for(let i=0;i<data.length;i++) data[i]=(random()*2-1)*scale(i/data.length,i);
    }
    return buf;
  }
  spatial(at,voice=false) {
    const c=this.ctx;
    const pan=c.createPanner();
    pan.panningModel='HRTF';pan.distanceModel='linear';pan.rolloffFactor=0;pan.maxDistance=120;
    const filter=this.filter('lowpass',17300,.55,pan);
    const volume=this.gain(0,voice?this.voice:this.effects);
    pan.connect(volume);
    if(!voice) volume.connect(this.reverb);
    const node={at,filter,pan,volume,voice};
    this.place(node,at,true);
    return node;
  }
  place(node,at,now=false,gain=1) {
    const t=this.ctx.currentTime,s=this.state;
    const {pan,volume,filter,voice}=node;
    const a=acoustics(s,this.listener,at,voice);
    const rate=now?0:.072;
    const set=(pr,v)=>rate?ramp(pr,v,t,rate):pr.setValueAtTime(v,t);
    const seat=s&&s.phase!=='village'&&s.phase!=='walk'&&voice?seatOf(s,at.id):null;
    set(pan.positionX,seat?seat.x:at.x);
    set(pan.positionY,seat?1.54+seat.y:(at.y??(at.crouch?1.03:1.52))+(s?.phase==='walk'?elevation(-at.z):0));
    set(pan.positionZ,seat?seat.z:at.z);
    set(volume.gain,a.gain*gain);
    set(filter.frequency,a.cutoff);
  }
  ambientLoop(at,type,freq,volume,rate,when='') {
    const pos=this.spatial(at);
    const c=this.ctx,n=c.createBufferSource();n.buffer=this.mono;n.loop=true;n.playbackRate.value=rate;
    n.connect(this.filter(type,freq,1.8,pos.filter));n.start(0,Math.random());
    pos.volume.gain.value=0;
    this.ambient.push({pos,at,volume,when});
  }
  addVoice(id,stream) {
    if(!this.ctx) return;
    this.removeVoice(id);
    const source=this.ctx.createMediaStreamSource(stream);
    const node=this.spatial(this.state?.players[id]??{x:0,z:0,index:0},true);
    const meter=this.ctx.createAnalyser();meter.fftSize=256;
    const high=this.filter('highpass',95,.55,meter);
    source.connect(high);meter.connect(node.filter);
    const analysis=new Uint8Array(meter.fftSize);
    this.streams.set(id,{source,node,meter,analysis,speaking:false,muted:false});
  }
  removeVoice(id) {
    const v=this.streams.get(id);if(!v) return;
    v.source.disconnect();v.node.volume.disconnect();v.node.filter.disconnect();v.meter.disconnect();this.streams.delete(id);
  }
  muteVoice(id,muted) {
    const v=this.streams.get(id);if(!v) return;
    v.muted=muted;
    if(muted) {v.speaking=false;ramp(v.node.volume.gain,0,this.ctx.currentTime,.008);}
  }
  // Short synthesis voices stop themselves. Parameters are in Hz and seconds.
  tone(dest,type,f0,f1,length,level,delay=0,attack=.008) {
    const c=this.ctx,t=c.currentTime+delay,osc=c.createOscillator(),a=this.gain(.00001,dest);
    osc.type=type;osc.frequency.setValueAtTime(f0,t);osc.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+length);
    a.gain.setValueAtTime(.00001,t);a.gain.exponentialRampToValueAtTime(Math.max(.0001,level),t+attack);
    a.gain.exponentialRampToValueAtTime(.00001,t+length);
    osc.connect(a);osc.start(t);osc.stop(t+length+.022);
  }
  spray(dest,freq,q,length,level,delay=0,attack=.004,type='bandpass') {
    const c=this.ctx,t=c.currentTime+delay,n=c.createBufferSource(),a=this.gain(.0001,dest);
    n.buffer=this.mono;n.loop=true;
    const f=this.filter(type,freq,q,a);n.connect(f);
    a.gain.setValueAtTime(.00001,t);a.gain.exponentialRampToValueAtTime(level,t+attack);a.gain.exponentialRampToValueAtTime(.00001,t+length);
    n.start(t,Math.random());n.stop(t+length+.033);
  }
  breath(dest,delay,level) {
    this.spray(dest,983,1.9,.72,.16*level,delay,.229);
    this.spray(dest,480,1.4,.74,.12*level,delay+.42,.067);
  }
  laugh(dest,loud=false) {
    const a=loud?.8:.23;
    for(let j=0;j<6;j++) {
      const start=j*.154+(j%2)*.009,f0=427-j*32+Math.sin(j)*32;
      for(const k of [1,2,3,4,7]) this.tone(dest,'sine',f0*k*.84,f0*k*1.18,.19,a*.127/k,start,.036);
      this.spray(dest,1504,7,.157,a*.195,start,.041);
      this.spray(dest,3718,4,.161,a*.080,start+.025,.032);
    }
  }
  drum(kind,at) {
    if(!this.ctx||kind==='pause') return;
    const d=at?this.spatial(at).filter:this.effects;
    this.tone(d,'sine',kind==='slow'?255:398,kind==='slow'?192:326,.47,.29);
    this.tone(d,'sine',713,698,.26,.109);
    this.spray(d,980,.57,.086,.36);
  }
  play(event) {
    if(!this.ctx||!event||this.muted) return;
    const at=Number.isFinite(event.x)&&Number.isFinite(event.z)&&event.by!==this.localId&&(this.state?.phase==='village'||this.state?.phase==='walk');
    if(at&&this.listener&&dist(event,this.listener)>33) return;
    const d=at?this.spatial(event).filter:this.effects;
    const tone=(...args)=>this.tone(d,...args),n=(...args)=>this.spray(d,...args);
    switch(event.type) {
      case 'step': {
        const a=event.soft?.19:event.run?1.1:.74;
        n(event.indoors?372:625,.91,.23,.27*a);
        tone('sine',112+Math.random()*25,52,.201,.071*a);
        if(!event.indoors) {n(2800,1.1,.144,.108*a,.017);n(919,2.72,.29,.143*a,.053);}
        else tone('triangle',169,133,.144,.031*a,.018);
        break;
      }
      case 'hop':
        tone('sine',112,28,.6,.41);
        n(194,.91,.65,.66);n(1654,.61,.413,.17,.022);
        n(680,2.05,.297,.19,.274,.113);
        if(event.fast) tone('sawtooth',52,38,.427,.064,.012,.041);
        break;
      case 'windup':n(1438,2.61,.37,.31,0,.12);tone('triangle',66,294,.31,.174,0,.17);break;
      case 'switch':case 'select':n(1872,1.2,.09,.14);tone('sine',352,151,.084,.063,.024);break;
      case 'knock':for(let j=0;j<2;j++) {tone('sine',286,229,.21,.222,j*.189);n(689,2,.114,.327,j*.189);}break;
      case 'touch':n(253,1.1,.51,.264);n(1377,4.46,.29,.082,.096);break;
      case 'wet': n(260,.81,.68,.53);n(2106,2.46,.42,.186,.09);this.laugh(d);break;
      case 'slam':tone('triangle',149,52,.49,.31);n(276,.73,.5,.62);n(2760,.74,.152,.21,.067);break;
      case 'creak':tone('sawtooth',194,417,.82,.069,0,.14);n(670,9,.78,.31,.038,.106);n(177,.96,.41,.38);break;
      case 'breach':case 'gong':case 'surge':
        for(const [i,f] of [71,107,166.7,255.3,385,613,890].entries()) {
          tone('sine',f*1.043,f,3.73-i*.21,.304/(i+1),0,.016);
          tone('sine',f*1.019,f*.987,3.53-i*.21,.149/(i+1),.017,.043);
        }
        n(131,1,1.8,.31);if(event.type==='surge'&&this.state?.elapsed>=SAFE_TIME) this.play({type:'chase'});break;
      case 'chalk':case 'paper':n(2637,.93,.404,.117);n(3927,1.02,.343,.106,.14);break;
      case 'seal':case 'dispel':case 'amulet':case 'revive':
        n(3041,3,.91,.204,.03,.074);tone('sine',918,887,1.19,.099);tone('sine',1355,1322,1.17,.044);break;
      case 'pickup':case 'metal':n(3824,.71,.139,.15);tone('triangle',521,385,.29,.109);tone('sine',751,639,.25,.043,.053);break;
      case 'wrong':tone('square',122,81,.167,.042);n(226,.8,.207,.27);break;
      case 'whisper':case 'guest':this.laugh(d);this.breath(d,.63,.81);break;
      case 'window':for(let j=0;j<3;j++) {n(2623,6,.156,.28,.27*j);tone('sine',1118,748,.229,.122,.27*j);}this.breath(d,.74,1.83);break;
      case 'manifest':case 'chase':case 'caught':case 'kuntilanak': {
        const severe=event.type!=='chase';
        tone('sawtooth',severe?154:114,32,1.51,.175,.006,.056);
        tone('sine',125,23,1.73,.52);
        n(166,.7,1.51,.83);n(1275,1.6,severe?1.32:.61,.357,.01,.067);
        if(event.type==='kuntilanak') {
          this.laugh(d,true);
          for(const f of [519,542,1041,1630]) tone('triangle',f,f*.58,1.16,.1,.043,.121);
          n(2980,4,1.04,.281,.058,.111);
        } else {tone('sawtooth',79,32,1.8,.104,.12,.17);n(336,4,1.58,.63,.14,.217);}
        break;
      }
      case 'crash': {
        const hard=event.damage!=='strip',force=hard?clamp(.5+event.impact/20):.86;
        n(218,.67,.55,.91*force);n(1622,.91,.81,.74*force);tone('sine',216,33,.98,.5*force);
        if(hard) {
          n(3260,1.18,.63,.45*force,.019);
          for(let i=0;i<12;i++) {
            const f=1650+Math.random()*4100;
            tone('sine',f,.95*f,.11+Math.random()*.12,.043*force,.056+Math.random()*.77);
          }
        }else tone('sawtooth',833,279,1.19,.091,.04,.16);
        break;
      }
      case 'gear':n(267,1.92,.147,.183);tone('triangle',102,53,.19,.08);break;
      case 'disembark':n(195,.83,.44,.59);n(1565,2.9,.105,.31,.046);tone('triangle',177,69,.26,.17);break;
      case 'awakening':n(99,1.21,2.64,.727,.015,.35);n(843,.67,1.52,.12,.227,.72);break;
      case 'engine':tone('sawtooth',63,152,1.2,.093);n(238,2,.931,.38);break;
      case 'windGlass':n(431,2.4,.74,.204,.01,.27);tone('triangle',149,82,.59,.068,.02,.18);n(224,1.2,.125,.217,.49);break;
      case 'boil':case 'power':case 'hoist':n(836,2.5,1.6,.266);tone('triangle',63,158,1.9,.146);break;
      case 'radio':case 'tape':n(1559,.67,.59,.278);n(4463,1,.3,.197);break;
      case 'shout':n(786,2.33,.59,.46);tone('sawtooth',220,93,.557,.11,.04,.081);break;
      case 'thunder':case 'arrival':
        n(106,.8,4,.896,.08,.119);n(275,1.3,2.5,.387,.114,.05);n(56,.53,5.8,.79,.47,.653);
        if(event.type==='arrival') for(const delay of [1.12,1.79]) tone('sine',251,196,.52,.112,delay);
        break;
    }
  }
  update(s,p,dt,paused=false,mirror=false,look=0,time=s?.time||0) {
    if(!this.ctx) return;
    const c=this.ctx,t=c.currentTime;
    this.state=s;this.listener=p;this.localId=p?.id;
    const inVillage=s?.phase==='village',driving=s?.phase==='drive'||s?.phase==='escape';
    const walking=s?.phase==='walk',foot=inVillage||walking;
    const indoor=inVillage&&p?.house;
    const dest=c.listener,seat=seatOf(s,p?.id);
    const f=forward(foot?p?.yaw||0:mirror?Math.atan2(seat.x+.3,seat.z+.603):look);
    const pitch=foot?p.pitch||0:0,cp=Math.cos(pitch),sp=Math.sin(pitch);
    if(dest.positionX) {
      dest.positionX.value=foot?p.x:seat.x;
      dest.positionY.value=foot?(p?.crouch?1.05:p?.down?.56:1.59)+(walking?elevation(-p.z):0):1.59+seat.y;
      dest.positionZ.value=foot?p.z:seat.z;
      dest.forwardX.value=f.x*cp;dest.forwardY.value=sp;dest.forwardZ.value=f.z*cp;
      dest.upX.value=-f.x*sp;dest.upY.value=cp;dest.upZ.value=-f.z*sp;
    }
    const windowAir=driving?(p?.windowDown?1:Object.values(s.players).some(q=>q.windowDown)?.26:0):0;
    ramp(this.effects.gain,paused?.24:.76,t,.15);
    ramp(this.rain.volume,indoor?.022:driving?.045+.101*windowAir:.091,t,.23);
    ramp(this.wind.volume,indoor?.037:driving?.055+windowAir*(.11+.008*Math.abs(s.drive.speed)):.143,t,.236);
    ramp(this.wind.filter.frequency,316+87*Math.sin(t*.38)+55*Math.sin(t*.153)+382*windowAir,t,.166);
    ramp(this.roof.volume,indoor?.112:driving?.085:.009,t,.24);
    ramp(this.wet.gain,indoor?.29:.127,t,.18);
    const drive=s?.drive,rpm=driving?drive.engine:0,speed=driving?Math.abs(drive.speed):0;
    const rotation=rpm/60+.26*Math.sin(t*13.7)+.16*Math.cos(t*27);
    const load=driving?drive.load:0;
    ramp(this.engine.gain,driving?.048+.054*load+.016*speed/21:0,t,.077);
    ramp(this.motor.frequency,Math.max(16,rotation*2),t,.027);
    ramp(this.shaft.frequency,Math.max(13,rotation),t,.038);
    ramp(this.intake.frequency,128+rpm*.063+112*load,t);
    ramp(this.diesel.volume,driving?.064+.091*load:0,t,.09);
    ramp(this.diesel.filter.frequency,195+rpm*.081,t);
    ramp(this.rolling.volume,clamp(speed/17)*(drive?.gravel?.255:.135),t,.083);
    ramp(this.rolling.filter.frequency,drive?.gravel?224:370+speed*28,t);
    ramp(this.rolling.n.playbackRate,.54+speed*.042,t);
    const skid=driving?clamp((Math.abs(drive.angular)*speed-5.8)/3+(drive.handbrake?.84:0)):0;
    ramp(this.skid.volume,skid*.197*clamp(speed/9),t,.056);
    ramp(this.skid.filter.frequency,876+speed*24,t);
    const sweep=Math.floor(time*3.22/Math.PI);
    if(driving&&this.sweep!==undefined&&this.sweep!==sweep&&!paused) {
      this.spray(this.effects,sweep%2?827:602,1.3,.56,.091,0,.2);
      this.spray(this.effects,188,1.1,.122,.19);
    }
    this.sweep=sweep;
    const station=driving?s.drive.radio:0;
    ramp(this.radio.volume,station===1?.127:station?.047:0,t);
    if(driving&&station===1&&s.drive.fork===1&&t>this.chantAt) {
      this.chantAt=t+1.69;
      this.spray(this.effects,639,7,1.46,.291,0,1.19);
      this.tone(this.effects,'triangle',87,149,1.23,.1,.1,.948);
    }
    if(!driving||station!==1||!this.chantAt) this.chantAt=t;
    for(const a of this.ambient) {
      const on=inVillage&&(!a.when||Object.values(s.players).some(v=>v.hold==='lower'));
      this.place(a.pos,a.at,false,on?a.volume:0);
    }
    for(const [id,v] of this.streams) {
      const q=s?.players[id];
      if(!q) continue;
      this.place(v.node,q,false,v.muted?0:1);
      v.meter.getByteTimeDomainData(v.analysis);
      v.speaking=!v.muted&&v.analysis.some(a=>Math.abs(a-128)>8)&&v.node.volume.gain.value>.012;
    }
    if(!foot||paused) {this.lastDoor=null;return;}
    const door=p.illusion&&TARGET[p.illusion];
    if(!door) this.lastDoor=null;
    else if(this.lastDoor!==p.illusion&&dist(door,p)<1.86&&clearSight(p,door,s.open,door.id)) {
      const delta=((door.x-p.x)*f.x+(door.z-p.z)*f.z)/Math.max(.001,dist(door,p));
      if(delta>.89) {this.lastDoor=p.illusion;this.play({type:'touch',x:door.x,z:door.z});}
    }
    const danger=inVillage?clamp((s.hunter.target===p.id?.72:.14)+p.fear*.56):0;
    if(t>this.beatAt&&danger>.29&&!p.down) {
      this.beatAt=t+1.09-.595*danger;
      this.tone(this.effects,'sine',84,42,.238,danger*.224);
      this.tone(this.effects,'sine',71,39,.219,danger*.148,.17);
    }
    if(t>this.breathAt&&(p.running||p.tired||p.fear>.53)) {
      this.breathAt=t+1.38;this.breath(this.effects,0,.48+p.fear);
    }
    if(t>this.cicadaAt) {
      this.cicadaAt=t+1.2+Math.random()*4.3;
      const a=Math.random()*Math.PI*2,position={x:p.x+Math.sin(a)*7,z:p.z+Math.cos(a)*7};
      const d=this.spatial(position).filter;
      for(let j=0;j<5;j++) this.tone(d,'sine',3700,4267,.062,.026,.071*j,.021);
    }
    if(inVillage&&t>this.nextCall) {
      this.nextCall=t+19+Math.random()*22;
      const d=this.spatial({x:p.x-6,z:p.z+6}).filter;
      if(indoor) this.laugh(d);
      else for(let j=0;j<3;j++) this.spray(d,484-j*81,14,.421,.211,j*.274,.08);
    }
  }
}
