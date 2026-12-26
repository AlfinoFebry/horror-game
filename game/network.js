// The server forwards signaling only. Audio is sent directly between the
// browsers over WebRTC. No external discovery server is used for LAN rooms.
export class RoomClient {
  constructor(audio,{onJoin,onUpdate,onClose,onError,onVoice}) {
    this.audio=audio;
    this.hooks={onJoin,onUpdate,onClose,onError,onVoice};
    this.peers=new Map();this.modes=new Map();this.iceServers=[];
    this.closed=false;this.mode='off';this.pressed=false;this.sequence=0;
    this.silenced=new Set();
  }
  connect(name,code='') {
    const ws=this.ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/coop');
    ws.onopen=()=>this.send({type:code?'join':'create',name,code});
    ws.onmessage=event=>{
      if(this.closed) return;
      const msg=JSON.parse(event.data);
      if(msg.type==='joined') {
        this.id=msg.id;this.code=msg.code;
        // Public hosts can advertise a STUN service for peers behind NAT.
        // File and LAN sessions never require a third-party server.
        if(typeof msg.stunUrl==='string'&&msg.stunUrl.startsWith('stun:'))this.iceServers=[{urls:msg.stunUrl}];
        this.hooks.onJoin(msg);
      } else if(msg.type==='snapshot') {
        const ids=Object.keys(msg.s.players).filter(id=>id!==this.id);
        for(const id of ids) if(!this.peers.has(id)) this.addPeer(id);
        for(const id of this.peers.keys()) if(!ids.includes(id)) this.dropPeer(id);
        this.hooks.onUpdate(msg.s,msg.events);
      } else if(msg.type==='signal') this.signal(msg.from,msg.data);
      else if(msg.type==='voice') {this.modes.set(msg.id,msg.enabled);this.hooks.onVoice();}
      else if(msg.type==='error') {this.hooks.onError(msg.message);this.close();}
    };
    ws.onclose=()=>{if(!this.closed) {this.close();this.hooks.onClose(!!this.id);}};
    ws.onerror=()=>{};
  }
  send(data) {
    if(this.ws?.readyState===WebSocket.OPEN&&!this.closed) this.ws.send(JSON.stringify(data));
  }
  command(cmd) {this.send({type:'act',cmd});}
  input(u) {this.send({type:'input',u});}
  addPeer(id) {
    if(!window.RTCPeerConnection) return;
    let pc;
    try {pc=new RTCPeerConnection({iceServers:this.iceServers});}
    catch {return;} // A disabled or unavailable voice transport must not block the room.
    const initiator=this.id<id;
    const peer={pc,id,queue:[],sender:null,stream:null,playback:null};
    this.peers.set(id,peer);
    pc.onicecandidate=e=>{if(e.candidate) this.send({type:'signal',to:id,data:{candidate:e.candidate}});};
    pc.ontrack=e=>{
      if(e.track.kind!=='audio') return;
      const stream=new MediaStream([e.track]);
      peer.stream=stream;
      // Chromium needs a media element consuming the remote track even
      // when Web Audio is responsible for all audible output.
      const audio=new Audio();audio.muted=true;audio.autoplay=true;audio.srcObject=stream;
      audio.play().catch(()=>{});peer.playback=audio;
      this.audio.addVoice(id,stream);
      this.audio.muteVoice(id,this.silenced.has(id));
    };
    pc.onconnectionstatechange=()=>{this.hooks.onVoice();};
    if(initiator) {
      peer.sender=pc.addTransceiver('audio',{direction:'sendrecv'}).sender;
      this.offer(peer).catch(()=>this.hooks.onVoice());
    }
  }
  async offer(peer) {
    if(this.track) await peer.sender.replaceTrack(this.track);
    await peer.pc.setLocalDescription(await peer.pc.createOffer());
    this.send({type:'signal',to:peer.id,data:{description:peer.pc.localDescription}});
  }
  async signal(id,data) {
    const peer=this.peers.get(id);
    if(!peer||!data) return;
    const {pc}=peer;
    try {
      if(data.description) {
        if(!['answer','offer'].includes(data.description.type)) return;
        await pc.setRemoteDescription(data.description);
        for(const c of peer.queue.splice(0)) await pc.addIceCandidate(c);
        if(data.description.type==='offer') {
          const tr=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
          if(!tr) return;
          tr.direction='sendrecv';
          peer.sender=tr.sender;
          if(this.track) await peer.sender.replaceTrack(this.track);
          await pc.setLocalDescription(await pc.createAnswer());
          this.send({type:'signal',to:id,data:{description:pc.localDescription}});
        }
      } else if(data.candidate) {
        if(pc.remoteDescription) await pc.addIceCandidate(data.candidate);
        else if(peer.queue.length<50) peer.queue.push(data.candidate);
      }
    } catch {this.hooks.onVoice();}
  }
  dropPeer(id) {
    const peer=this.peers.get(id);if(!peer) return;
    this.audio.removeVoice(id);
    if(peer.playback) {peer.playback.pause();peer.playback.srcObject=null;}
    peer.pc.close();this.peers.delete(id);this.modes.delete(id);this.silenced.delete(id);
  }
  togglePeer(id) {
    if(!this.peers.has(id)) return;
    if(this.silenced.has(id)) this.silenced.delete(id);
    else this.silenced.add(id);
    this.audio.muteVoice(id,this.silenced.has(id));this.hooks.onVoice();
  }
  async microphone(mode) {
    const seq=++this.sequence;
    if(mode==='off') {
      this.mode='off';this.pressed=false;
      if(this.track) {
        this.track.onended=null;this.track.stop();this.track=null;
        for(const peer of this.peers.values()) peer.sender?.replaceTrack(null).catch(()=>{});
      }
      this.send({type:'voice',enabled:false});this.hooks.onVoice();return;
    }
    if(!isSecureContext||!navigator.mediaDevices?.getUserMedia) throw new Error('Microphones need HTTPS on the LAN or localhost on this device.');
    if(!window.RTCPeerConnection) throw new Error('Voice chat needs a browser with WebRTC.');
    if(!this.track) {
      let capture;
      try {
        capture=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      } catch (e) {
        throw new Error(e.name==='NotFoundError'?'No microphone found. Connect one and try again.':'Could not open your microphone. Check site permissions or play muted.');
      }
      const track=capture.getAudioTracks()[0];
      if(this.closed||seq!==this.sequence) {capture.getTracks().forEach(t=>t.stop());return;}
      track.enabled=false;this.track=track;
      track.onended=()=>this.microphone('off');
      // Peers may leave while the permission dialog is open. A closed
      // connection must not strand a live microphone on the remaining ones.
      await Promise.allSettled([...this.peers.values()].map(p=>p.sender?.replaceTrack(track)));
    }
    if(this.closed||seq!==this.sequence) return;
    this.mode=mode;this.talk(false);
    this.send({type:'voice',enabled:true});this.hooks.onVoice();
  }
  talk(value) {
    this.pressed=value;
    if(this.track) this.track.enabled=this.mode==='open'||this.mode==='push'&&value;
  }
  close() {
    if(this.closed) return;
    this.closed=true;
    this.microphone('off');
    for(const id of this.peers.keys()) this.dropPeer(id);
    this.ws?.close();
  }
}
