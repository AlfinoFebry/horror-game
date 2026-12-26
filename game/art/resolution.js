// Optional frame-time controller. A step changes only the 3D render targets.
// The DOM and browser input keep native resolution. Pauses, shader compilation
// stalls and resize events are not sustained GPU pressure.
export const frameTargets=[0,30,45,60];

// Bound input latency when a browser accepts work faster than the GPU finishes
// it. Tracking completion is asynchronous. Never wait on the render thread,
// especially while processing microphone, movement or co-op packets.
export class FrameQueue {
  constructor(queue) {
    this.queue=queue?.onSubmittedWorkDone?queue:null;
    this.pending=0;this.limit=3;this.quick=0;
  }
  get ready() {return !this.queue||this.pending<this.limit;}
  submitted() {
    if(!this.queue)return;
    const start=performance.now(),depth=++this.pending;
    this.queue.onSubmittedWorkDone().then(()=>{
      this.pending--;
      if(depth===this.limit)this.completed(performance.now()-start);
    },()=>{
      // A disposed device can reject outstanding fences during preset changes.
      this.pending--;this.queue=null;
    });
  }
  completed(latency) {
    // Always allow two frames for overlap. A one-frame queue starves the GPU
    // when work completes between browser animation callbacks.
    if(this.limit===3&&latency>86) {
      this.limit=2;this.quick=0;
    } else if(this.limit===2) {
      this.quick=latency<36?this.quick+1:0;
      if(this.quick===24)this.limit=3;
    }
  }
}

export class FrameBudget {
  constructor(target=0) {
    this.reset(target);
  }
  reset(target) {
    this.target=frameTargets.includes(target)?target:0;
    this.scale=1;this.wait=.85;this.clear();
  }
  clear() {
    this.elapsed=0;this.count=0;this.headroom=0;this.slow=0;
  }
  sample(dt) {
    if(!this.target||!Number.isFinite(dt)||dt<=0)return false;
    if(dt>1) {
      this.wait=.65;this.clear();return false;
    }
    if(dt>.19) {
      // A cut or one compilation stall is not a trend. A series of long
      // frames is real pressure, even when it exceeds the normal window.
      if(++this.slow<3||this.scale<=.6)return false;
      this.scale=Math.max(.6,Math.round(this.scale*16)/20);
      this.clear();this.wait=1.3;return true;
    }
    this.slow=0;
    if(this.wait>0) {this.wait-=dt;return false;}
    // Require a continuous sample. Clamping a single spike prevents a shader
    // or an asset upload from dropping resolution for the next few seconds.
    this.count++;
    this.elapsed+=Math.min(.1,dt);
    if(this.elapsed<1.65)return false;
    const rate=this.count/this.elapsed;
    this.count=this.elapsed=0;
    let next=this.scale;
    if(rate<this.target*.925) {
      const ratio=Math.sqrt(rate/this.target);
      next=Math.max(.60,Math.round(this.scale*Math.max(.81,Math.min(.94,ratio))*20)/20);
      this.headroom=0;
    } else if(rate>this.target*.986&&this.scale<1) {
      // Recover more slowly to avoid oscillation when entering/exiting a room.
      // At a 60 Hz refresh cap, probe for spare capacity after 15 seconds
      // of stable frames even though the browser cannot report >60 FPS.
      if(++this.headroom>=(rate>this.target*1.115?3:9))next=Math.min(1,Math.round(this.scale*20+1)/20);
    } else this.headroom=0;
    if(next===this.scale)return false;
    this.scale=next;this.wait=1.3;this.clear();
    return true;
  }
}
