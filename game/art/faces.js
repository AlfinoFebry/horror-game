import * as T from 'three/webgpu';
import { Batch, TAU, group, canvas, tint } from './mesh.js';
import { anatomy, bell, complexion, mouthLine } from './sculpt.js';
export { sampleProfile,anatomy } from './sculpt.js';
import { rng, clamp } from '../shared/world.js';

function eyes(b,A,side,level,cornea) {
  const {woman,grin,point,eyeX,eyeY,height}=A;
  const width=woman?.0147:.0157;
  const low=woman?.0041:.0035,high=woman?.0061:.0048;
  const eyePoint=(u,v)=>{
    const s=2*u-1;
    const arc=Math.max(.0001,Math.sin(Math.PI*u))**.742;
    const x=side*(eyeX+s*width);
    const t=eyeY+.003*s+arc*((high+low)*v-low)/height;
    // Convex wet eye fitted between two almond-shaped lid rims.
    const p=point(x,t,.00146+.007*arc*(.67+.33*Math.sin(v*Math.PI)));
    return p;
  };
  const rand=rng(187+side);
  b.grid(cornea,level?58:37,level?26:14,(u,v)=>{
    const p=eyePoint(u,v),x=(Math.abs(p[0])-eyeX)*side,y=p[1]-(eyeY-.5)*height;
    const R=Math.hypot(x,y)/.00595,radial=Math.atan2(y,x);
    const stria=Math.sin(radial*47+R*2)*.118+.05*Math.sin(radial*11+R)+rand()*.23;
    const iris=clamp((.963-R)*8);
    const pupil=clamp((.44-R)*11);
    const cloudy=clamp(1-R**2);
    const c=new T.Color(woman?0x160e0d:0x211d1c);
    const color=new T.Color(woman?0x976e47:0x767166);
    color.multiplyScalar((.84+stria)*(.25+.68*cloudy));
    c.lerp(color,iris*(1-pupil*(woman?.82:.35)));
    const lidShade=clamp(.58+Math.sin(Math.PI*v)*.54-(v**4)*.54);
    c.multiplyScalar(lidShade*(woman?.73:.87));
    return [...p,c,u,v];
  },side<0);
  for(const top of [false,true]) {
    // Wrap the eyelid down to the skin, including a separate fold and
    // a thin moist rim. The ends taper into the corners.
    b.grid('skin',36,8,(u,v)=>{
      const p=eyePoint(u,top?1:0),a=Math.max(0,Math.sin(u*Math.PI))**.61;
      const t=p[1]/height+.5+(top?.037:-.035)*v*(.22+.78*a);
      const pos=point(p[0],t);
      const lip=.0014*Math.sin(v*Math.PI*2.03)*a;
      const z=(1-v)**1.41*(p[2]-pos[2]+.00032)+pos[2]+lip+.00012;
      return [p[0],pos[1],z,tint(top?0x453831:0x65534c,(.23+v*.652)*(1-.53*bell(v-.65,.097)))];
    },(side<0)!==!top);
    const rim=Array.from({length:20},(_,i)=>eyePoint(i/19,top?1:0));
    b.curve('dull',rim,t=>.00026+.00057*Math.sin(t*Math.PI),top?0x110c0b:0x3c2c28,5,32);
    if(top) for(let j=0;j<(woman?41:25);j++) {
      const u=.131+rand()*.854,p=eyePoint(u,1);
      const len=(.00074+.0029*rand())*(woman?1:.8);
      b.pipe('dull',p,[p[0]+side*u*.0026,p[1]+len,p[2]+len*.73],.00029,.00004,0x151211,4);
    }
  }
  const glint=eyePoint(.5-.043*side,.605);
  b.ball('ink',glint[0],glint[1],glint[2]+.00022,woman?.0008:.00059,.00061,.00036,woman?0xffc588:0x837d73,8);
  if(woman) {
    const p=eyePoint(.498,.416);
    b.ball('ink',p[0],p[1],p[2]+.00016,.00107,.0015,.00044,0x8f4f2f,9);
  }
}

function mouth(b,A,level) {
  const {woman,grin,point}=A;
  const width=grin?.049:woman?.029:.034;
  const open=grin?.032:woman?.006:.004;
  const envelope=u=>Math.max(.0001,Math.sin(u*Math.PI))**.71;
  const lip=(u,d,delta=0,dz=0)=>{
    const x=width*(2*u-1);
    const t=mouthLine(x,grin,woman)+d*envelope(u)*open+delta;
    return point(x,t,.00082+dz);
  };
  b.grid('dull',54,9,(u,v)=>[...lip(u,v*2-1),0x0e0809]);
  for(const side of [-1,1]) {
    b.grid('skin',level?78:40,13,(u,v)=>{
      const arc=envelope(u),center=bell(u-.5,.165);
      const t=v**1.37*arc*(side<0?-.034:.025-.009*center);
      const shape=.0018*(1-v)+.0038*Math.sin(Math.PI*v);
      const fissure=.00021*Math.cos(u*292+Math.sin(u*94+v*.5));
      const surface=lip(u,side,t,(shape+fissure)*arc);
      const color=new T.Color(side<0?0x472d2a:0x2d1b1c);
      color.lerp(new T.Color(woman?0x755653:0x79635a),v**2.8);
      color.multiplyScalar((.67+.15*Math.cos(u*148+v))*clamp(v*4+.24));
      return [...surface,color,u*.3,v*.07];
    },side<0);
    if(grin) for(let j=0;j<12;j++) {
      const middle=.084+(j+.5)*.832/12,size=.034*(.969+.035*Math.cos(j*7));
      const age=.3+.3*Math.cos(j*2.54)**2;
      b.grid('skin',9,8,(u,v)=>{
        const x=middle+(u-.5)*2*size*(1-(v**5)*.119)+.003*v*Math.sin(j*1.91);
        const chip=.034*(u-.5)*Math.sin(j*7)+.027*Math.cos(u*4.7+11*j);
        const base=(side>0?.056:.227)+.082*Math.cos(j*2.85+side);
        const y=(1-v)*1.05+(base+chip+.09*(2*u-1)**6)*v;
        const convex=.0014*envelope(u)*envelope(v*.73);
        const pt=lip(x,side*y,0,.00111+convex);
        const shade=(.51+.54*v)*age*(.64+envelope(u)*.37);
        return [...pt,tint(0xc7b88d,shade),u*.036,v*.04];
      },side>0);
    }
  }
}

export function makeFace(parent,m,woman=false,grin=false,level=2) {
  const root=group(parent),b=new Batch(m),A=anatomy(woman,grin);
  const skin=new T.MeshStandardMaterial({...(m.portraits?.[woman?2:grin?1:0]||complexion(A,level,canvas)),vertexColors:true,side:T.DoubleSide,
    roughness:woman?.537:.648,normalScale:new T.Vector2(.74,.74)});
  const eye=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.055,side:T.DoubleSide});
  // Spend the densest part of the mesh on the face rather than the back.
  b.grid(skin,[104,152,218,292][level],[78,116,157,212][level],(u,t)=>{
    const a=(u-.5)*TAU-.532*Math.sin((u-.5)*TAU);
    return [...A.surface(t,a),0xffffff,.5+a/TAU,t];
  });
  for(const side of [-1,1]) {
    eyes(b,A,side,level,eye);
    // Recessed nostril bed tapering under the alar cartilage.
    b.grid('dull',17,4,(u,v)=>{
      const x=(.0066+.0103*u)*side;
      const t=.328+Math.sin(u*2.68)*.009-.002*u+(v-.5)*.018*envelopeNose(u);
      return [...A.point(x,t,.0008),0x170f0e];
    },side<0);
  }
  mouth(b,A,level);
  b.finish(root,{name:'Face'});
  return root;
}
const envelopeNose=u=>Math.max(.001,Math.sin(Math.PI*u))**.65;
