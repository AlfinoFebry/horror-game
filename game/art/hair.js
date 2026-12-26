import * as T from 'three/webgpu';
import {vec3,positionLocal,sin,smoothstep} from 'three/tsl';
import {Batch,V,TAU,tint,canvas,pick} from './mesh.js';
import {rng,clamp} from '../shared/world.js';

// Wet clumps have a nearly opaque core, ribbons of fine strands around it
// and individual flyaway hairs. All layers share the same low-frequency motion.
function hairMaterials(m) {
  const random=rng(4633);
  const map=canvas(256,512,(ctx,w,h)=>{
    ctx.fillStyle='#a6a6a6';ctx.fillRect(26,0,w-52,h);
    for(let i=0;i<320;i++) {
      const x=random()*w;
      const c=65+Math.floor(189*random()),sway=(random()-.5)*22;
      ctx.strokeStyle='rgba('+c+','+c+','+c+','+(.51+random()*.49)+')';
      ctx.lineWidth=.58+random()**2*2.3;
      ctx.beginPath();ctx.moveTo(x,0);
      ctx.bezierCurveTo(x+sway,h*.31,x-sway,h*.61,x,h);ctx.stroke();
    }
  });
  const settings={side:T.DoubleSide,vertexColors:true};
  const mat=new T.MeshStandardNodeMaterial({...settings,roughness:.637,metalness:.23,map,alphaTest:.367});
  // Subpixel filaments should not each carry a full glossy lobe, which
  // sparkles like chrome in the rain. Reflections belong on the locks.
  const individual=new T.MeshLambertNodeMaterial(settings);
  const phase=positionLocal.z.mul(10).add(positionLocal.x.mul(6)).add(m.clock.mul(1.73));
  const flow=smoothstep(.07,.89,positionLocal.y.negate());
  const sway=sin(phase).mul(.042).add(sin(phase.mul(2.79)).mul(.011)).mul(flow);
  const pos=positionLocal.add(vec3(sway,flow.mul(.005),sway.mul(.57)));
  mat.positionNode=pos;individual.positionNode=pos;
  return {mat,individual};
}

export function hair(head,m,level) {
  const b=new Batch(m),r=rng(7254),{mat,individual}=hairMaterials(m);
  const colors=[0x201e1e,0x1e1d1d,0x242223,0x19191a,0x2b2829,0x161618,0x211e1d];
  // The crown continues behind the ears. At the forehead the part begins
  // just above the brows. The locks below cover the boundary of this volume.
  b.grid(individual,84,32,(u,t)=>{
    const a=(u-.5)*TAU,c=Math.cos(a);
    const y0=-.126+.212*clamp((c+.4)/1.4)**2-.002*Math.sin(16*a)**2;
    const height=y0+t*(.138-y0),q=(height-.023)/.115;
    const profile=Math.sqrt(clamp(1-q*q))+.0011*Math.cos(a*84);
    return [Math.sin(a)*.096*profile,height,.116*profile*c-.014,0x121213];
  });
  const count=[65,102,147,185][level],segments=[21,29,36,46][level];
  for(const side of [-1,1]) {
    for(let i=0;i<count;i++) {
      // The first third lies across the front of the kebaya. Remaining
      // strands spill behind the shoulders in progressively longer arcs.
      const front=i/count<.28,section=i/count,band=front?section/.28:(section-.28)/.72;
      const scatter=r()-.5;
      const sway=r()-.45,loose=r()>.74,phase=r()*TAU;
      const split=r()*.012+.002;
      const scale=r()*.009;
      const ring=.011*Math.cos(phase);
      const over=.01+.006*Math.sin(phase);
      const x0=front?band*.018+.072:.094-.084*band**3;
      const d=front?.059-.073*band:.003-.119*band;
      const mid=front?.138-.045*band:.012-.257*band**.548;
      const sink=front?.403+band*.201+r()*.164:.468+(.442+band*.19)*r();
      const bow=loose?.021:.008,wind=front?.067:.126;
      const X=front?.073+.047*band+r()*.015:.139+.034*(1-band)-.132*band**3;
      const tip=front?X+wind*sway+.013:Math.max(.027,X+wind*sway+.053);
      const top=front?.068-.057*band:.021-.13*band;
      const pts=[
        [split*.37,.128+over-.019*Math.abs(top)*8,top],
        [split+.026,.136+.34*scale-.016*band,top+.008],
        [.063+scale*.74,.115-.017*band,top+.012],
        [x0+scale,.081+.01*scatter,d+.018],
        [x0+scale+.013,.006,d+.006],
        [x0+scale+.019,-.086,d+ring+.016],
        [X+(loose?.033:.008)+ring,-.164,mid*.68+.007*scatter],
        [X+bow+ring,-.243,mid+(front?.013:0)],
        [X+bow*scatter,-sink*.68,mid+(front?.014:0)+.024*scatter],
        [tip+ring,-sink*.87,mid+.025*scatter],
        [tip+ring+sway*.066,-sink,mid+ring+.051*scatter]
      ].map(([x,y,z])=>V(x*side,y,z));
      const curve=new T.CatmullRomCurve3(pts);
      const width=r()<.28?.0022:.005+r()*.011;
      const shade=pick(r,colors);
      b.grid(mat,segments,4,(u,v)=>{
        const p=curve.getPoint(u);
        const end=clamp(1-u**3.8),weight=(v-.5)*2;
        const wave=Math.sin(24*u+phase)+.48*Math.cos(36*u+phase*.71);
        const twist=.3*Math.sin(u*9+phase);
        const a=clamp((u-.1)/.44)*(.498+band*1.06)+twist;
        const delta=(width*weight*end);
        p.x+=wave*.016*u+delta*Math.sin(a);
        p.y+=delta*.43*Math.cos(a)*(1-u)**4;
        p.z+=delta*Math.cos(a)+Math.cos(17*u+phase)*.016*u+.0034*(1-weight*weight)*end;
        return [p.x,p.y,p.z,tint(shade,.94+.33*Math.cos(v*33+phase)),v,u];
      });
    }
    const wisps=[41,84,134,208][level];
    for(let j=0;j<wisps;j++) {
      const t=r(),front=j%4!==0,phase=r()*TAU;
      const length=.32+r()*.487,fly=r()<.15;
      const face=j<Math.round(.14*wisps);
      const width=.00036+r()*.00049;
      const xx=face?.046+.024*t:.083+.036*t;
      const z=front?.114-.038*t:-.08;
      const drift=fly?.055+.073*r():.03*r();
      const end=.092+.053*t+drift;
      const points=[
        [.006,.112+r()*.034,.069-.048*t],[.057,.12+r()*.017,.062-.02*t],
        [xx,.057,z-.023],[xx+.009*Math.sin(phase),-.031,z-.013],
        [xx+.024+drift*.32,-.152,z+.007],[end,-.24,z+.021],
        [end-.041*Math.cos(phase),-length*.72,z+.062*Math.sin(phase)],
        [end+.036*Math.sin(phase),-length,z+.043]
      ].map(([x,y,z])=>[x*side,y,z]);
      b.curve(individual,points,u=>width*(1-.88*u**3),pick(r,colors),3,level?24:13);
    }
    // Short fine hairs at the part lie across the skin in staggered arcs.
    for(let i=0;i<(level?61:29);i++) {
      const k=r(),x=(.002+r()*.032)*side;
      const pts=[[x,.119,.038],[x*1.16,.099,.068],[side*(.026+k*.03),.083,.082],
        [side*(.049+.029*k),.048,.073],[side*(.069+.027*k),.028-.159*r(),.066-.032*k]];
      if(i%6===0) {pts[3][0]*=.63;pts[3][2]+=.018;pts[4][2]+=.022;}
      b.curve(individual,pts,u=>.00048*(1-.98*u),pick(r,colors),3,11);
    }
  }
  b.finish(head,{name:'Wet hair'});
}
