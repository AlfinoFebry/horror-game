import {clamp} from './shared/world.js';

// Only the browser's standard mapping is predictable across controllers.
// Sample button edges, not object references. Some browsers mutate the same
// Gamepad object between frames. The network still receives ordinary inputs.
function axis(raw) {
  const magnitude=clamp((Math.abs(raw)-.15)/.85);
  return Math.sign(raw)*magnitude*(.64+.36*magnitude);
}
const value=(pad,index)=>pad.buttons[index]?.value||0;
const pedal=(pad,index)=>clamp((value(pad,index)-.055)/.945);
const mask=(pad,i)=>pad.buttons[i]?.pressed?1<<i:0;
export class DrivePad {
  constructor() {this.reset();}
  reset() {
    this.index=-1;this.buttons=0;this.pressed=0;this.used=false;
    this.r=this.f=this.lookX=this.lookY=0;
    this.mirror=this.handbrake=false;
  }
  sample(pads) {
    let connected=false;
    for(const pad of pads) {
      if(!pad||pad.mapping!=='standard'||pad.connected===false)continue;
      const current=pad.index===this.index;
      const brake=pedal(pad,6),f=brake?-brake:pedal(pad,7);
      const r=axis(pad.axes[0]||0),lookX=axis(pad.axes[2]||0),lookY=axis(pad.axes[3]||0);
      let buttons=0;
      for(const i of [0,1,2,3,4,5,14,15])buttons|=mask(pad,i);
      if(!buttons&&!r&&!f&&!lookX&&!lookY) {
        if(current)connected=true;
        continue;
      }
      this.pressed=buttons&~(current?this.buttons:0);
      this.index=pad.index;this.buttons=buttons;this.used=true;
      this.r=r;this.f=f;this.lookX=lookX;this.lookY=lookY;
      this.handbrake=!!(buttons&1);this.mirror=!!(buttons&16);
      return;
    }
    // Retain the prompts while coasting, release every held control on loss.
    const previous=this.index,used=this.used;
    this.reset();
    if(connected){this.index=previous;this.used=used;}
  }
  tap(button) {return !!(this.pressed&(1<<button));}
}
