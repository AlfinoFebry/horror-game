import {action,actions,escapeText,keys,controls,journal,routeMap,lockPanel,rhythmPanel,breakerPanel,repairPanel,fuelPanel,noteContent} from './journal.js';
import {icon} from './identity.js';
import {t as translate,localize} from './locale.js';
import {difficulty,difficulties,effectiveMode,TARGET} from '../shared/world.js';
import {levels} from '../art/renderer.js';
import {frameTargets} from '../art/resolution.js';
import {Studies} from './studies.js';

const get=id=>document.getElementById(id);
const label=(name,content)=>'<label class="form-row"><span>'+name+'</span>'+content+'</label>';
const select=(id,options,value)=>'<select id="'+id+'">'+options.map(([v,text])=>'<option value="'+v+'" '+(String(v)===String(value)?'selected':'')+'>'+text+'</option>').join('')+'</select>';
const descriptions=[
  'The signs lie. Each wrong turn makes the village more dangerous. Follow the clues for extra chalk.',
  'A lower driving speed, more stamina and chalk, fewer illusions and a slower Pocong.',
  'Four repair parts and a steady hunt. The turns do not change the difficulty.',
  'More tricks, fewer safe moments and a faster Pocong. Keep the house sealed.',
  'Find a fifth part. Unsealed doors can swing open. Pocong is at his fastest.'
];
const challengeField=(id,value)=>label('Difficulty',select(id,difficulties.map((name,i)=>[i,name]),value));
function preferences(app) {
  const s=app.settings;
  const range=(id,min,max,title,unit='')=>label(title,'<input type="range" id="'+id+'" min="'+min+'" max="'+max+'" value="'+s[id]+'"><output data-unit="'+unit+'">'+s[id]+unit+'</output>');
  const toggle=(id,title)=>label(title,'<input type="checkbox" id="'+id+'" '+(s[id]?'checked':'')+'>');
  return label('Language',select('language',[['id','Bahasa Indonesia'],['en','English']],s.language))+
    (!app.s?challengeField('challenge',s.challenge):'')+
    label('Graphics',select('quality',levels.map((l,i)=>[i,l]),s.quality))+
    '<p class="subtle" id="preset"></p>'+
    label('Dynamic resolution',select('frameTarget',frameTargets.map(n=>[n,n?'Aim for '+n+' FPS':'Off']),s.frameTarget))+
    range('brightness',60,180,'Brightness','%')+range('fov',55,97,'Field of view','°')+
    range('sensitivity',20,200,'Look sensitivity','%')+range('volume',0,100,'Master volume','%')+range('voice',0,130,'Voice volume','%')+
    toggle('muted','Mute audio')+toggle('reduced','Reduce flashes and camera shake')+toggle('fps','Show frame rate')+
    '<p class="subtle">'+escapeText(app.view.backend)+' · '+app.view.renderer.domElement.width+' × '+app.view.renderer.domElement.height+'</p>'+
    actions(['Apply settings','apply'],['Cancel','back','inline']);
}
const presetText=[
  'Lower resolution, simplified foliage and baked surface detail. Dynamic shadows and reflections are off.',
  'Full village detail, moon shadows, light bloom and three mist samples per pixel.',
  'Planar puddle reflections, ambient occlusion, flashlight shadows and six mist samples per pixel.',
  'Supersampling, 4× MSAA, 4K moon shadows, denser vegetation, high-resolution reflections and ten mist samples per pixel.'
];
export class Panels {
  constructor(app) {
    this.app=app;this.node=get('overlay');this.current=null;this.previous=null;
    this.node.addEventListener('click',e=>{
      const b=e.target.closest('[data-action]');
      if(!b||b.disabled) return;
      this.app.sound.play({type:'select'});
      this.run(b.dataset.action);
    });
    this.node.addEventListener('input',e=>{
      const t=e.target;
      if(t.id==='quality') get('preset').textContent=translate(presetText[Number(t.value)]);
      if(t.type==='range') {
        const out=t.nextElementSibling;
        out.value=t.value+out.dataset.unit;
        if(t.id==='brightness') this.app.view.exposure=t.value/100;
      }
    });
    this.node.addEventListener('change',e=>{
      if(e.target.id==='journeyMode')get('modeHint').textContent=translate(descriptions[Number(e.target.value)]);
      if(e.target.id==='roomMode')this.app.setChallenge(Number(e.target.value));
      if(e.target.id==='microphone') this.setMic(e.target.value);
    });
  }
  set(name,content,wide=false,canClose=true) {
    const toast=get('toast');
    // A message must never cover a puzzle button or a dialog heading.
    this.app.toast('');
    get('game').append(toast);
    get('ui').inert=true;get('hud').inert=true;
    this.node.innerHTML='<section class="dialog'+(wide?' wide':'')+'" role="dialog" aria-modal="true" aria-labelledby="dialogTitle"><header><h2 id="dialogTitle">'+name+'</h2>'+(canClose?action(icon('close',22),'back','ico close','aria-label="Back"'):'')+'</header><div class="body">'+content+'</div></section>';
    localize(this.node);
    this.node.hidden=false;
    this.node.firstElementChild.append(toast);
    this.node.querySelector('.body').scrollTop=0;
    if(this.current==='coop') get('name')?.focus({preventScroll:true});
  }
  close(relock=true) {
    if(!this.current) return;
    this.app.room?.talk(false);
    get('game').append(get('toast'));
    get('ui').inert=false;get('hud').inert=false;
    this.node.hidden=true;this.node.innerHTML='';
    this.current=null;this.previous=null;
    if(this.app.view)this.app.view.exposure=this.app.settings.brightness/100;
    this.app.updateInputs();
    if(relock&&this.app.input.onFoot) this.app.capture();
  }
  back() {
    const {app}=this;
    if(!this.current) return;
    if(this.current==='lobby'||this.current==='coop') return app.goHome();
    if(this.current==='won'||this.current==='lost') return;
    if(this.previous) {
      const id=this.previous;this.previous=null;
      app.view.exposure=app.settings.brightness/100;
      this.open(id);return;
    }
    this.close();
  }
  open(id,from=null) {
    const {app}=this,s=app.s,p=app.p,room=app.room;
    if(this.current==='studies') {this.studies=null;get('ui').hidden=false;app.view.key.shadow.needsUpdate=true;}
    this.current=id;this.previous=from;
    app.freeCursor();app.input.reset();
    this.value='';this.sequence=[];this.switches=['L','L','L','L'];this.timer=0;
    this.needle=0;
    const host=s?.host===app.id;
    switch(id) {
      case 'settings':
        this.set('Settings',preferences(app));get('preset').textContent=translate(presetText[app.settings.quality]);break;
      case 'journey': {
        const mode=app.settings.challenge;
        this.set('The road to Sukamaju',
          '<p>Steer through three forks in the rain. If you hit anything, you’ll have to walk the rest of the way.</p>'+
          challengeField('journeyMode',mode)+'<p class="subtle" id="modeHint">'+descriptions[mode]+'</p>'+
          '<div class="grace-note">'+icon('seal',21)+'<span>Pocong stays away for the first three minutes in the village. Kuntilanak is already inside.</span></div>'+
          actions(['Begin drive','depart'],['Start at village','startHere','inline']));
        break;
      }
      case 'help':this.set('How to play',controls()+actions(['Back','back','inline']));break;
      case 'credits': this.set('Credits','<h3>PAMALI · Desa Tanpa Nama</h3><p>An original story of a broken taboo, inspired by Indonesian folklore. The village, characters and events are fictional.</p><p>The village, the spirits and the storm are generated in your browser. Enter the cemetery to take a closer look at Pocong and Kuntilanak.</p><p class="subtle">Built with Three.js under the MIT License. Copyright © 2010–2026 Three.js Authors.</p>'+actions(['View spirits','studies'],['Back','back','inline']));break;
      case 'studies':
        get('ui').hidden=true;get('game').append(get('toast'));app.toast('');
        this.studies=new Studies(this.node);app.view.key.shadow.needsUpdate=true;break;
      case 'overwrite':this.set('Start a new game?','<p>Starting a new journey will replace your solo save.</p>'+actions(['New game','new'],['Keep save','back','inline']));break;
      case 'coop': {
        if(location.protocol==='file:') {
          this.set('Play together','<p>For co-op, start the included local Node server with <strong>npm run lan</strong> in the project folder. Use the printed address to open the game on each device.</p><p>The standalone file supports solo play. LAN microphone access requires HTTPS.</p>'+actions(['Back','back','inline']));
          break;
        }
        const name=escapeText(app.savedName||'');
        this.set('Play together','<p>Up to four players can share one van. Open this server on each device and join with the host’s room code.</p>'+
          label('Your name','<input type="text" maxlength="18" placeholder="Raka" id="name" value="'+name+'" autocomplete="off">')+
          '<div class="row-actions">'+action('Create room','host')+'</div>'+
          '<h3>Join a room</h3>'+label('Room code','<input type="text" maxlength="5" placeholder="ABCDE" id="code" spellcheck="false" autocomplete="off">')+
          actions(['Join room','join','tile'])+'<p role="status" id="roomMessage"></p>');break;
      }
      case 'lobby':
        this.set('Waiting for players','<p>Share this room code with your group.</p><div class="room-code"><span data-raw>'+room.code+'</span>'+action(icon('copy'),'copy','ico','aria-label="Copy room code"')+'</div><div id="roster"></div>'+this.voiceSelect()+'<div id="startGroup"></div>'+action('Leave room','home','inline'));
        this.refreshLobby();break;
      case 'pause': {
        const canSave=['village','walk'].includes(s.phase)&&!s.surge&&!p.down;
        this.set(room?'Group menu':'Paused',
          (room?'<p>Your group is still playing.</p><div id="roster"></div>'+this.voiceSelect():'')+
          '<p class="subtle"><span>Difficulty</span> · <span>'+difficulties[s.phase==='village'?effectiveMode(s):s.challenge]+'</span></p>'+
          actions(['Resume','back'])+
          (s.phase==='village'?action('Field journal','journal','inline'):s.phase==='crash'?'':action('Road map','route','inline'))+
          action('Settings','settings','inline')+action('How to play','help','inline')+
          action(room?'Leave room':canSave?'Save and exit':'Main menu',room?'confirmLeave':'home','inline'));
        if(room) this.refreshLobby();break;
      }
      case 'confirmLeave':
        this.set('Leave this group?','<p>You cannot rejoin a drive in progress. The remaining players can continue.</p>'+actions(['Leave room','home'],['Stay','back','inline']));break;
      case 'journal': this.set('Field journal',journal(s,app.id),true);break;
      case 'route': this.set(s.drive.escape?'Road to the coast':'The road to Sukamaju',routeMap(s,host,app.id));break;
      case 'check':this.set('Repair the van',journal(s,app.id,false));break;
      case 'safe':this.set('Gasoline locker',lockPanel());break;
      case 'rhythm':this.set('Kentongan',rhythmPanel());break;
      case 'breaker':this.set('Hoist breaker',breakerPanel());break;
      case 'repair':this.set('Change the tire',repairPanel(s));break;
      case 'fill':this.set('Fill the tank',fuelPanel());break;
      case 'lost':case 'won': {
        const won=id==='won',duration=Math.floor(s.elapsed);
        const lastDrive=s.drive.escape;
        const guidance=lastDrive?'Slow down near the last fork and check the mirror before turning.':'Get through the doorway and shut it behind you. A smiling face at a closed window cannot reach you.';
        const summary='<p class="subtle">'+difficulty(s)+' · '+Math.floor(duration/60)+' min '+duration%60+' sec · '+Object.keys(s.players).length+' aboard</p>';
        this.set(won?'Daybreak':'Taken by the village',(won?'<blockquote>“Did we pass a village last night?”</blockquote><p>The road unrolls into dawn. In the mirror, the houses are gone. A single red thread is caught in the back door.</p>':'<p>'+escapeText(s.reason)+'</p><p>'+guidance+'</p>')+
        summary+(host?actions([won?'Drive again':'Retry village',won?'again':'retry'],['Main menu','home','inline']):'<p>The driver can restart the game.</p>'+action('Main menu','home','inline')),false,false);break;
      }
      default: {
        const note=noteContent(id,s);
        if(note) this.set(...note);
        else this.close(false);
      }
    }
    app.updateInputs();
  }
  voiceSelect() {
    const room=this.app.room;
    return label('Microphone',select('microphone',[['off','Off'],['push','Push to talk'],['open','Open mic']],room.mode))+
      '<p class="subtle">Voice goes directly to the other players. Distance and walls change what you hear. '+(this.app.input.touch?'Hold the mic button to talk.':'Hold V to talk. Press B during play to mute.')+'</p>'+
      '<button id="testTalk" class="tile" hidden>'+icon('mic',17)+' Hold to talk</button><p id="micError" role="status"></p>';
  }
  async setMic(mode) {
    const node=get('microphone'),msg=get('micError');
    if(!node||!this.app.room) return;
    node.disabled=true;msg.textContent='';
    try {await this.app.room.microphone(mode);}
    catch(e) {msg.textContent=translate(e.message);}
    finally {node.disabled=false;node.value=this.app.room?.mode||'off';this.refreshLobby();this.app.updateInputs();}
  }
  refreshLobby() {
    const {s,room,id, sound}=this.app;
    if(!room||!s||!get('roster')) return;
    let html='';
    for(const p of Object.values(s.players)) {
      const mine=p.id===id,connected=room.peers.get(p.id)?.pc.connectionState;
      const active=mine?room.mode!=='off':room.modes.get(p.id)||sound.streams.get(p.id)?.speaking;
      const muted=room.silenced.has(p.id),button=mine?'':action(icon(muted?'muted':'speaker',17),'silence:'+p.id,'ico','aria-label="'+translate(muted?'Unmute ':'Mute ')+escapeText(p.name)+'" aria-pressed="'+muted+'"');
      html+='<div class="lobby-seat"><span>'+icon(active?'mic':'micOff',16)+'<span data-raw>'+escapeText(p.name)+'</span>'+(mine?' (you)':'')+'</span><small>'+
        (connected==='failed'?'Voice unavailable':p.id===s.host?'Driver':p.down?'Injured':'Passenger')+'</small>'+button+'</div>';
    }
    if(this.current==='lobby') {
      for(let i=Object.keys(s.players).length;i<4;i++) html+='<div class="lobby-seat empty">Empty seat</div>';
      const buttons=s.host===id?challengeField('roomMode',s.challenge)+
        '<p id="modeHint" class="subtle">'+descriptions[s.challenge]+'</p>'+
        actions(['Begin drive','again'],['Start at village','startVillage','tile']):
        '<p><span>Difficulty</span> · <span>'+difficulties[s.challenge]+'</span></p><p>Waiting for the driver to start.</p>';
      const start=get('startGroup');
      if(start!==this.startGroup||this.startButtons!==buttons) {
        start.innerHTML=buttons;localize(start);this.startButtons=buttons;this.startGroup=start;
      }
    }
    const roster=get('roster');
    if(this.roster!==roster||html!==this.rosterHtml) {
      roster.innerHTML=html;localize(roster);this.roster=roster;this.rosterHtml=html;
    }
    const button=get('testTalk');
    if(button) {
      button.hidden=room.mode!=='push';
      button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);room.talk(true);};
      button.onlostpointercapture=()=>room.talk(false);
    }
  }
  key(e) {
    if(e.key==='Escape') {e.preventDefault();this.back();return;}
    if(this.current==='studies') {
      if(e.key==='ArrowLeft'||e.key==='ArrowRight') {e.preventDefault();this.studies.angle+=e.key==='ArrowLeft'?-.33:.33;}
      if(e.key==='ArrowUp'||e.key==='ArrowDown') {e.preventDefault();this.studies.change();}
      if(e.code==='Space') {e.preventDefault();this.studies.focus();}
    }
    if(this.current==='coop'&&e.key==='Enter'&&get('code')&&e.target.tagName==='INPUT') {this.run(get('code').value?'join':'host');return;}
    if(['journal','route'].includes(this.current)&&e.key==='Tab') {e.preventDefault();this.back();return;}
    if(this.current==='safe') {
      if(/^\d$/.test(e.key)) this.run('pad:'+e.key);
      if(e.key==='Backspace') this.run('pad:Back');
      if(e.key==='Enter') {e.preventDefault();this.run('pad:Open');}
    }
    if(e.key==='Tab') {
      const els=[...this.node.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')];
      if(!els.length) return;
      const index=els.indexOf(document.activeElement);
      if(index===-1||(e.shiftKey&&index===0)||(!e.shiftKey&&index===els.length-1)) {
        e.preventDefault();els[e.shiftKey?els.length-1:0].focus();
      }
    }
  }
  update(dt) {
    this.timer+=dt;
    if(this.current==='fill') {
      this.needle=.5-.49*Math.cos(this.timer*2.36);
      get('needle').style.left=100*this.needle+'%';
    }
    if(this.current==='repair'&&get('repairStep')) get('repairStep').textContent=translate('Completed '+this.app.s.repairStep+' of 3 steps');
  }
  run(key) {
    const [id,v]=key.split(':'),{app}=this;
    const submit=value=>app.command({type:'submit',id:this.current,value});
    switch(id) {
      case 'back':return this.back();
      case 'studies':return this.open('studies','credits');
      case 'other':return this.studies.change();
      case 'zoom':return this.studies.focus();
      case 'home':return app.goHome();
      case 'silence':return app.room?.togglePeer(v);
      case 'confirmLeave':case 'settings':case 'help':case 'journal':case 'route':return this.open(id,this.current);
      case 'read':return this.open(v,this.current);
      case 'host':case 'join': {
        const roomCode=get('code').value.trim().toUpperCase();
        if(id==='join'&&!/^[A-Z0-9]{5}$/.test(roomCode)) {get('roomMessage').textContent=translate('Enter all five characters of the room code.');return;}
        return app.connect(get('name').value.trim(),id==='host'?'':roomCode);
      }
      case 'copy':
        if(!navigator.clipboard) return app.toast('Select the room code to copy it.');
        return navigator.clipboard.writeText(app.room.code).then(()=>app.toast('Room code copied.')).catch(()=>app.toast('Select the room code to copy it.'));
      case 'new':return this.open('journey');
      case 'depart':case 'startHere':
        app.setChallenge(Number(get('journeyMode').value));
        return app.startSolo(false,id==='startHere');
      case 'retry':case 'again':case 'startVillage':
        this.close(false);return app.command({type:id==='retry'?'retry':'start',skip:id==='startVillage'});
      case 'apply': {
        const cfg={...app.settings};
        for(const el of this.node.querySelectorAll('input,select')) cfg[el.id]=el.type==='checkbox'?el.checked:el.id==='language'?el.value:Number(el.value);
        app.applySettings(cfg);return this.back();
      }
      case 'pad':
        if(v==='Open') {submit(this.value);this.value='';}
        else if(v==='Clear') this.value='';
        else if(v==='Back') this.value=this.value.slice(0,-1);
        else if(this.value.length<4) this.value+=v;
        if(get('digits')) get('digits').textContent=this.value.padEnd(4,'–').split('').join(' ');
        break;
      case 'reset':case 'beat':
        if(id==='reset') this.sequence=[];
        else if(this.sequence.length<6) {this.sequence.push(v);app.sound.drum(v,TARGET.rhythm);app.command({type:'drum',kind:v,id:'rhythm'});}
        get('beats').innerHTML=Array.from({length:6},(_,i)=>'<i>'+translate(this.sequence[i]||'')+'</i>').join('');
        break;
      case 'submitBeat':submit(this.sequence.slice());if(get('beats')) this.run('reset');break;
      case 'wire':
        this.switches[v]=this.switches[v]==='R'?'L':'R';
        this.node.querySelector('[data-action="wire:'+v+'"]').innerHTML=icon(this.switches[v]==='R'?'right':'left',26);
        break;
      case 'submitWire':submit(this.switches.join(''));break;
      case 'fix':submit(v);break;
      case 'pour':submit(this.needle);break;
    }
  }
}
