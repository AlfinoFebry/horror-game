import * as T from 'three/webgpu';
import {positionLocal,vec3,sin,smoothstep} from 'three/tsl';
import {Batch,group,tint,V,TAU} from './mesh.js';
import {sampleProfile,makeFace} from './faces.js';
import {rng,clamp} from '../shared/world.js';
import {noise} from './materials.js';
import {cloth,woven} from './textiles.js';
import {hair} from './hair.js';

const bell=(x,r)=>Math.exp(-x*x/(r*r));
const laceColor=0xc2b7a0;
const lower=[[-.05,.288,.205],[.136,.254,.188],[.44,.219,.167],[.707,.188,.145],[.853,.173,.147],[1.035,.135,.104]];
const torso=[
  [.663,.207,.157],[.814,.181,.141],[.98,.145,.121],[1.074,.131,.108],
  [1.173,.149,.115],[1.236,.162,.129],[1.31,.173,.106],[1.35,.187,.091],
  [1.383,.164,.078],[1.406,.117,.072],[1.441,.067,.063],[1.52,.049,.058]
];

function skirtPoint(u,t) {
  const a=TAU*(u-.5);
  const fray=.037*Math.sin(a*13)+.018*Math.sin(a*31+2)+.023*Math.cos(a*8)+.011*Math.sin(a*55)+.007*Math.cos(a*129);
  const sweep=(1-t)**2.66;
  const y=.084+t*.932+fray*(1-t)**7+.063*Math.sin(a)*sweep;
  const w=sampleProfile(lower,y),d=sampleProfile(lower,y,2);
  const wave=a+.074*Math.sin(5*y+4*a)+.14*sweep;
  const drape=Math.sin(wave*12+1.28*y)+.53*Math.sin(wave*26+y*3)+.163*Math.cos(41*a+11*y);
  const crease=drape*(.008+.019*sweep)+.004*Math.sin(y*34+a*6.57)*sweep;
  const x=(w+crease)*Math.sin(a)+sweep*.113+.05*clamp(Math.sin(a))**3*(1-t)**2;
  const z=(d+crease)*Math.cos(a)-.035*sweep-.012;
  return [x,y,z,drape];
}
function rag(u,t) {
  const x=u-.046*t;
  // Patchy irregular splits in the lower folds, including narrow bridges
  // between adjacent tears. Both sides of every exposed fibre are shaded.
  const stain=noise(67*x,19*t)*.741+noise(143*x,93*t)*.259;
  const long=bell(x-.519,.013)*bell(t-.165,.089)+bell(x-.604,.016)*bell(t-.086,.064)+
    bell(x-.373,.008)*bell(t-.073,.093)+bell(x-.842,.016)*bell(t-.087,.1);
  return stain-.762*long+.483*t;
}
function skirt(root,m,level) {
  const b=new Batch(m),r=rng(421);
  const mat=new T.MeshStandardNodeMaterial({map:m.linen.map,normalMap:m.linen.normalMap,
    roughness:.9,vertexColors:true,side:T.DoubleSide});
  const weight=smoothstep(.1,1,positionLocal.y).oneMinus();
  const phase=m.clock.mul(1.8).add(positionLocal.z.mul(6)).add(positionLocal.x.mul(9));
  const shift=sin(phase).mul(weight);
  mat.positionNode=positionLocal.add(vec3(shift.mul(.038),shift.mul(.013),shift.mul(.024)));
  b.grid(mat,level?[0,147,211,288][level]:88,level?92:53,(u,t)=>{
    const p=skirtPoint(u,t);
    const fray=t<.359?clamp((.612-rag(u,t))*2.66):0;
    const mud=clamp(.61-t*2.8)+.72*fray;
    const c=cloth(u,t,p[3],0xece2cd,clamp(mud));
    c.multiplyScalar(.66+.29*clamp(t*4));
    return [p[0],p[1],p[2],c,u*3.7,t*2.41];
  },false,(u,t)=>t>.311||rag(u,t)>(t<.057?.403:.232));
  for(let i=0;i<(level?187:67);i++) {
    const u=r(),t=i%3?.017:r()*.236;
    const [x,y,z]=skirtPoint(u,t),length=r()**2*.164+.016,bend=.106*r()**2;
    b.curve(mat,[[x,y+.017,z],[x+.004,y,z],[x+bend*.6,y-.45*length,z-.027],[x+bend,y-length,z-.065]],
      t=>(i%5?.0014:.0041)*(1-t*.932),tint(0xb7b29f,.47+r()*.6),3,8);
  }
  // A few continuous strips pull away from the seam on the leeward side.
  for(const side of [-1,1]) for(let i=0;i<(side===1?3:1);i++) {
    const phase=r()*4;
    b.grid(mat,4,43,(u,t)=>{
      const drift=side===1?.22:.061;
      const a=side*(.159+drift*t**1.53+.022*Math.sin(6*t+phase));
      const y=.773-.593*t+.032*Math.sin(t*6+phase)+.017*(u-.5);
      const z=-.041-.116*t+.022*Math.sin(t*24+phase)+.047*i-.025*u;
      return [a+side*(.018*(u-.5)+.006*Math.sin(u*7))*clamp(1-t**3),y,z,tint(0xd3cab3,.78-u*.21),u,t];
    });
  }
  b.finish(root,{name:'Tattered skirt'});
}

function upper(a,y) {
  const sin=Math.sin(a),cos=Math.cos(a);
  const x=sampleProfile(torso,y)*sin,z=sampleProfile(torso,y,2)*cos;
  const neck=clamp((y-1.313)*7.1);
  const tendon=bell(Math.abs(x)-(.025+(y-1.39)*.28),.014)*neck;
  const clavicle=bell(y-(1.319+.2*Math.abs(x)),.011)*clamp(1.03-Math.abs(x)*3);
  return [x,y,z-.012+neck*.054+.006*tendon+.008*clavicle];
}

function panelPoint(side,u,t,depth=0) {
  const edge=.005+.039*Math.exp(-t*13)+.57*(1-t)**6+.003*Math.cos(79*t);
  const a=side*(edge+(Math.PI-edge)*u);
  const scallop=.017*Math.sin(61*u+.11)+.006*Math.sin(137*u)+.005*Math.sin(191*u);
  const waist=.653+.215*bell(u,.075)+.115*bell(u-.402,.172)+scallop;
  const shoulder=1.373-.118*bell(u,.13)+.018*Math.sin(u*Math.PI);
  const y=waist+(shoulder-waist)*t;
  const p=upper(a,y);
  const fold=1.22*Math.sin(12*a+1.5*Math.sin(y*6.3))*(1-t)**2+.566*Math.sin(26*a+3*t)
    +.27*Math.sin(41*a+11*t)+.542*Math.sin(y*64+Math.sin(7*a)*4)*bell(y-1.02,.116);
  const offset=.0062+fold*.0038+depth+.018*(1-t)**4;
  return [p[0]+Math.sin(a)*offset,y,p[2]+Math.cos(a)*offset,fold];
}

function embroidered(b,side,level) {
  const edge=(u,t,dz=.0045)=>panelPoint(side,u,t,dz).slice(0,3);
  const random=rng(side+151);
  // A woven scalloped border with a vine of small alternating leaves.
  for(const off of [0,.027,.044]) {
    const route=Array.from({length:85},(_,j)=>edge(off+.004*Math.cos(j*1.76),j/84));
    b.curve('linen',route,off?.0015:.0036,laceColor,5,96);
  }
  const flowers=level?39:23;
  for(let j=0;j<flowers;j++) {
    const t=(j+.53)/flowers;
    const u=.024+.004*Math.sin(t*9);
    const leaf=[];
    for(let k=0;k<=12;k++) {
      const a=k/12*TAU;
      leaf.push(edge(u+.019*Math.cos(a)+.009*Math.sin(a)*Math.cos(t*39),t+.015*Math.sin(a),.0067));
    }
    b.curve('linen',leaf,.0017,tint(laceColor,.77+.35*random()),4,13);
    const eye=edge(u,t,.006);
    b.ball('linen',...eye,.0037,.0037,.0022,0xddcfaa,6);
  }
  const across=Array.from({length:95},(_,j)=>edge(j/96,.012,.006));
  b.curve('linen',across,.0039,laceColor,5,151);
  for(let j=0;j<(level?81:34);j++) {
    const u=random(),at=edge(u,.002,.003);
    b.pipe('linen',at,[at[0]+.013*side,at[1]-random()*.035,at[2]+.004],.0011,.00011,0xab9f83,4);
  }
}
function kebaya(root,m,level) {
  const b=new Batch(m);
  // The neck continues into the visible V between the two panels.
  b.grid('skin',78,32,(u,t)=>{
    const a=(u-.5)*TAU,y=1.17+.354*t;
    const p=upper(a,y),shade=.78+.047*Math.sin(a*6.8)-.23*bell(y-1.468,.061)+.109*noise(u*54,t*33);
    return [...p,tint(0xb9aca6,shade),u+.13,t*.24];
  });
  for(const side of [-1,1]) {
    const edge=(u,t)=>t>.063||noise(146*u,107*t)>.34;
    b.grid('linen',level?99:57,level?89:51,(u,t)=>{
      const p=panelPoint(side,u,t);
      const stain=(.34*bell(t,.14)+.184*bell(u-.5,.076)+.11*bell(u-.991,.11));
      return [p[0],p[1],p[2],cloth(u,t,p[3],0xeee7d9,stain),u*1.53,t*2.05];
    },side<0,edge);
    embroidered(b,side,level);
    // Shoulder yoke, joined to the collar at the back and the sleeve cap.
    b.grid('linen',64,16,(u,t)=>{
      const p=panelPoint(side,u,1);
      const a=side*(.325+(Math.PI-.325)*u),q=upper(a,1.393+.014*Math.sin(u*Math.PI));
      const collar=clamp(t*t*3);
      const x=p[0]*(1-t)+q[0]*t;
      const z=p[2]*(1-t)+q[2]*t+.011*Math.cos(3*u);
      return [x,p[1]*(1-t)+q[1]*t+.008*collar,z,cloth(u,t,.34,0xeee7d9),u*1.7,t*.35];
    },side<0,(u,t)=>u>.071+t*.029);
  }
  for(let i=0;i<10;i++) {
    const y=.86+i*.036,p=upper(0,y);
    b.ball('metal',0,y,p[2]+.014,.0047,.0047,.003,0x867963,8);
  }
  b.finish(root,{name:'Kebaya'});
}

function hand(b,side,level) {
  const r=rng(608+side);
  const left=side<0;
  // Wrist, thenar eminence and palm share an uninterrupted surface.
  const palm=[
    [0,.033,.029,.004],[.25,.03,.023,.005],[.46,.037,.026,.005],
    [.63,.045,.024,.002],[.88,.044,.019,-.002],[1,.036,.014,-.006]
  ];
  const pos=(x,y,z)=>{
    const twist=left?1.13:.716,c=Math.cos(twist),s=Math.sin(twist);
    return [side*(.077+x*c+z*s+y*(left?-.071:-.177)),-.481-y,.118+x*s-z*c+(left?.231:.511)*y];
  };
  b.grid('skin',37,31,(u,t)=>{
    const a=u*TAU,x=sampleProfile(palm,t)*Math.sin(a),z=sampleProfile(palm,t,2)*Math.cos(a);
    const y=.149*t-.013*t**4*clamp(x*23);
    const tendon=.0027*Math.cos(x*276)*bell(t-.576,.29)*clamp(Math.cos(a)+.31);
    return [...pos(x,y,z+sampleProfile(palm,t,3)+tendon),tint(0xc5bab3,.69+.24*noise(u*31,t*19)),u*.46,t*.43];
  },side<0);
  for(let i=0;i<4;i++) {
    const dx=(i-1.5)*.0215,middle=dx+.007;
    const y=.127-.008*Math.abs(i-1.33),lengths=[.084,.097,.088,.074];
    const curl=[.033,.037,.04,.047][i]+(left?.006:0);
    const len=lengths[i],endX=middle+dx*.08-(left?.017:.006);
    const major=pos(dx,y+len*.49,.006+.008*i);
    const minor=pos(middle+dx*.09,y+len*.821,curl*.63);
    const tip=pos(endX,y+len*(left?.869:.96),curl+.013);
    const shaft=[pos(dx,y,-.004),pos(dx*1.06,y+.009,-.004),major,minor,tip];
    anatomyDigit(b,shaft,.0125-i*.00072,r,level);
    const ridge=[pos(dx*.49,.048,-.021),pos(dx*.89,.085,-.022),pos(dx,.125,-.021)];
    b.curve('skin',ridge,.00143,0xa79691,4,9);
    const nail=pos(endX-.0007,y+len*(left?.908:.99),curl+.019);
    b.curve('dull',[pos(middle+.004,y+len*.87,curl*.655),nail,pos(endX-.006,y+len*.909,curl+.027)],t=>.0044-.0039*t,0x513734,6,7);
  }
  const thumb=[pos(-.013,.059,.006),pos(-.041,.079,.008),pos(-.059,.099,.026),pos(-.063,.119,.039),pos(-.057,.132,.055)];
  anatomyDigit(b,thumb,.0155,r,level);
  b.ball('dull',...pos(-.064,.13,.054),.005,.009,.004,0x59413b,7,-.26,0,side*.38);
}
function anatomyDigit(b,points,width,rand,level) {
  const profile=[[0,1],[.14,.918],[.31,.804],[.46,.9],[.58,.73],[.71,.785],[.875,.657],[.96,.56],[1,.115]];
  b.curve('skin',points,t=>width*sampleProfile(profile,t),tint(0xb5a4a0,.81+rand()*.18),level?12:7,level?19:12);
  b.ball('skin',...points.at(-1),width*.48,width*.46,width*.45,0x987b78,8);
}
function sleeve(parent,side,m,level) {
  const arm=group(parent,.167*side,1.354,-.001),b=new Batch(m);
  const armRadius=[[0,.003],[.052,.047],[.16,.068],[.44,.058],[.64,.064],[.77,.055],[.917,.058],[1,.079]];
  const sleevePoint=(u,v)=>{
    const a=(u-.5)*TAU;
    const fold=Math.cos(9*a+6*v)+.98*Math.sin(45*v+2.91*Math.sin(a*2))*bell(v-.639,.18)+.34*Math.sin(16*a+u+v*8);
    const radius=sampleProfile(armRadius,v)*(1+.086*fold);
    const x=side*(.075*v+.026*bell(v-.63,.18))+.87*radius*Math.sin(a);
    const y=.038-v*.577-(.017*Math.sin(14*a)+.005*Math.sin(33*a))*v**5;
    const z=.116*v**2.72+radius*Math.cos(a);
    return [x,y,z,fold];
  };
  b.grid('linen',level?67:39,63,(u,v)=>{
    const p=sleevePoint(u,v);
    return [p[0],p[1],p[2],cloth(u,v,p[3],0xe7e0d2,.35*bell(v-.97,.15)),u*.84,v*1.73];
  },true);
  for(const ring of [.94,.973,.991]) {
    const trim=Array.from({length:91},(_,i)=>sleevePoint(i/91,ring).slice(0,3));
    b.curve('linen',trim,.0026,laceColor,4,103,true);
  }
  const random=rng(763+side);
  for(let k=0;k<(level?47:21);k++) {
    const [x,y,z]=sleevePoint(random(),.981),len=random()**3*.117+.016;
    b.curve('linen',[[x,y,z],[x+.012*side,y-len*.4,z+.004],[x+.016*side,y-len,z-.013]],t=>.0016*(1-.81*t),laceColor,3,6);
  }
  hand(b,side,level);
  b.finish(arm,{name:'Sleeve and hand'});
  return arm;
}

function foot(root,m,side,level) {
  const b=new Batch(m),leg=group(root,side*.067,.242,side===1?-.052:.013,side*.09);
  const ankle=[[0,.058,.056,0],[.44,.046,.045,-.01],[.634,.034,.039,-.012],[.714,.037,.046,-.008],
    [.816,.035,.038,.015],[.93,.044,.031,.054],[1,.043,.024,.067]];
  const height=side===1?.381:.412,rand=rng(13);
  b.grid('skin',42,46,(u,v)=>{
    const a=u*TAU;
    const w=sampleProfile(ankle,v),d=sampleProfile(ankle,v,2),stride=sampleProfile(ankle,v,3);
    return [Math.sin(a)*w,-v*height,Math.cos(a)*d+stride,tint(0xa69796,.681+.265*noise(u*26,v*17)-.19*v),u*.35,v*.83];
  },true);
  for(let i=0;i<5;i++) {
    const x=side*(-.032+.0177*i),size=.0148-.00135*i;
    const y=-height,z=.073-.002*i;
    const tip=[x*1.034,y-.042+.0048*i,z+.018];
    anatomyDigit(b,[[x,y+.022,z-.01],[x,y-.012,z],[x*1.05,y-.032+.0034*i,z+.016],tip],size,rand,level);
    b.ball('dull',tip[0],tip[1]+.006,tip[2]+size*.53,size*.48,size*.56,.0026,0x756563,7,-.14);
  }
  b.finish(leg,{name:'Foot'});
  return leg;
}

export function kuntilanak(parent,m,level) {
  woven(m,level);
  const root=group(parent),head=group(root,0,1.582,.054);
  root.detail={rig:root,distances:[3.85,8.9]};
  makeFace(head,m,true,false,level);
  hair(head,m,level);
  kebaya(root,m,level);skirt(root,m,level);
  const arms=[sleeve(root,-1,m,level),sleeve(root,1,m,level)];
  const feet=[foot(root,m,-1,level),foot(root,m,1,level)];
  root.visible=false;
  return {root,head,arms,feet};
}
