// Test driver, never imported by the game. Follow visible tarmac by feeding
// only steering and pedal inputs to the production bicycle model.
import {clamp,exits} from '../game/shared/world.js';
import {roadAt} from '../game/shared/road.js';
export function steer(d,turns=exits,speed=10,binary=false) {
  const ahead=clamp(Math.abs(d.speed)*.53,4.5,8);
  const road=roadAt(d.pos+ahead);
  const side=d.escape?turns[3]||1:turns[road.index]||-1;
  const delta=road.center+side*road.gap-d.x;
  const bearing=d.yaw+Math.atan2(delta,ahead);
  const target=Math.atan2(5.68*Math.sin(bearing),Math.hypot(ahead,delta));
  const max=.542/(1+d.speed*d.speed*.019);
  const r=binary?clamp(Math.round((target-d.steer)*4/max),-1,1):clamp(target/max,-1,1);
  return {f:d.speed<speed?1:d.speed>speed+1?-1:0,r};
}
export function navigate(g,turns=exits,speed=10,dt=1/30,binary=false) {
  const s=g.s;
  for(let i=0;i<110/dt&&['drive','escape','crash'].includes(s.phase);i++) {
    g.setInput(s.host,steer(s.drive,turns,speed,binary));
    g.tick(dt);
  }
  return s;
}
