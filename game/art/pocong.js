import {group,Batch,TAU,tint} from './mesh.js';
import {rng,clamp} from '../shared/world.js';
import {makeFace,sampleProfile} from './faces.js';
import {cloth,woven} from './textiles.js';

const fiber=0xb09971;
const wraps=[
  [0,.255,.204],[.032,.204,.167],[.09,.159,.132],[.18,.124,.108],[.21,.114,.1],
  [.247,.129,.109],[.324,.143,.12],[.433,.149,.128],[.507,.145,.13],[.521,.144,.128],
  [.568,.158,.144],[.712,.186,.16],[.875,.19,.169],[.988,.181,.155],[1.037,.167,.145],
  [1.066,.194,.164],[1.117,.235,.191],[1.159,.248,.201],[1.246,.241,.196],[1.345,.229,.19],
  [1.385,.224,.182],[1.454,.197,.162],[1.504,.143,.133],[1.56,.089,.104],[1.592,.081,.098]
];
const ties=[.211,.523,1.037,1.354,1.55];
const bell=(x,r)=>Math.exp(-x*x/(r*r));
// Gather the cloth into each tie. At elbows and knees the broad folds
// continue through both sides of the joint instead of inflating evenly.
function shroudPoint(a,y) {
  const gap=Math.min(...ties.map(t=>Math.abs(t-y)));
  const compression=bell(gap,.017),free=1-.88*compression;
  const sway=.021*Math.sin(a*3)+.008*Math.sin(a*7.3);
  const width=sampleProfile(wraps,y),depth=sampleProfile(wraps,y,2);
  const thigh=bell(y-.771,.171),arm=bell(y-1.238,.15);
  // Broad diagonal folds radiate from the overhand knot and soften as
  // they run toward the elbows. The two sides bear different tension.
  const pull=.35*bell(y-1.109,.094)+.12*bell(y-.948,.089);
  const curve=a+.103*Math.cos(a*2+y*5)+.058*Math.cos(y*12+a*5)+Math.sin(a*2)*pull;
  const main=Math.sin(11*curve+(y-.9)*1.46)+.34*Math.cos(8*curve+5*y);
  const detail=Math.sin(25*curve+.44*Math.sin(8*y))* .424+.23*Math.cos(a*37-y*9);
  const tension=.72*Math.sin((y+sway)*123+a*6)*bell(gap,.04);
  const shoulder=.7*Math.cos(15*a+7*y)*bell(y-1.442,.114);
  const knee=.32*Math.sin(y*79+.6*Math.sin(13*a))*bell(y-.594,.118);
  const stress=.84*bell(y-1.121,.112)*Math.sin(14*a+Math.sin(a*2.1)*y*11+3*y);
  const fold=main+detail+tension+shoulder+knee+stress;
  const hem=clamp(1-y/.224);
  const offset=(fold*(.0084+.0053*arm+.006*hem)+.003*detail)*free;
  const flat=1-.034*compression;
  const x=Math.sin(a)*(width*flat+offset)+.004*Math.sin(y*7.4);
  // Tuck the upper edge of the body cloth inside the moving cowl. Above
  // the neck rope its front must stay behind the chin even at maximum tilt.
  const neck=clamp((y-1.552)/.04);
  const front=Math.max(0,Math.cos(a));
  const tuck=front*neck*(2-neck);
  const z=Math.cos(a)*(depth*flat+offset)-.007*Math.sin(y*3.76)-.047*tuck;
  const ridge=bell(Math.sin(a),.13);
  const indent=ridge*(.009*thigh+.011*arm+.024*hem);
  const ripple=(.011*Math.sin(14*a)+.0053*Math.cos(29*a)+.0062*Math.cos(39*a))*hem**3;
  return [x,y+ripple-.011*tuck,z-Math.sign(z)*indent,fold-compression*1.22-ridge*.72];
}

function bindings(b,level,y,width,depth,index,tail=true) {
  const random=rng(812+index),sides=level?5:4,turns=Math.round(width*108+4);
  const winds=level===0?105:Math.max(120,turns*7);
  const radius=index===4?.009:.0077;
  const centerZ=-.007*Math.sin(y*3.76);
  const centerX=.004*Math.sin(y*7.4);
  const frontZ=centerZ+depth;
  const cordPoint=(a,phase)=>{
    const dx=Math.sin(a),dz=Math.cos(a),th=turns*a+phase;
    const edge=Math.cos(th)*radius*.593;
    return [centerX+dx*(width+edge),y+Math.sin(th)*radius*.598+.0031*Math.sin(2*a+index),centerZ+dz*(depth+edge)];
  };
  for(let strand=0;strand<3;strand++) {
    const phase=strand*TAU/3;
    const coiled=Array.from({length:winds},(_,i)=>cordPoint(TAU*i/winds,phase));
    b.curve('hemp',coiled,radius*.612,tint(fiber,.75+strand*.21),sides,winds,true);
  }
  for(let i=0;i<(level?84:21);i++) {
    const a=random()*TAU,p=cordPoint(a,random()*TAU);
    b.pipe('hemp',p,[p[0]+.013*Math.sin(a+.47),p[1]-.016*random(),p[2]+.011*Math.cos(a)],.00068,.00013,0xb0a184,3);
  }
  if(!tail) return;
  // Overhand knot. The vertical cord continues under it.
  const q=(x,dy,z)=>[x+centerX,y+dy,frontZ+z];
  for(const s of [-1,1]) {
    b.curve('hemp',[q(-s*.023,0,-.002),q(0,s*.013,.009),q(s*.015,.001,.014),
      q(-s*.009,-.014,.019),q(-s*.018,.006,.012),q(0,.015,0)],.0069,tint(fiber,s===1?.82:1.14),6,22);
  }
  const count=[2,0,2,1,0][index];
  for(let j=0;j<count;j++) {
    const side=j===0?1:-1,length=[.089,.068,.127,.101,0][index]*(.75+random()*.47);
    const bend=.022+.033*random();
    const end=q(side*bend,-length,.051);
    for(let t=0;t<2;t++) b.curve('hemp',[q(0,-.007,.021),q(side*.014,-.021,.034),
      q(side*(.023+t*.006),-length*.65,.047),end],.0047,tint(fiber,.87+t*.21),6,14);
    for(let j=0;j<17;j++) {
      const spread=random()-.5;
      b.curve('hemp',[end,q(bend*side+spread*.017,-length-.009,.052),
        q((bend+.013)*side+spread*.042,-length-.019-random()*.027,.052+random()*.022)],u=>.00151*(1-u*.94),tint(fiber,.73+random()*.77),3,5);
    }
  }
}

function shroud(b,level) {
  const wrinkleCount=[88,122,156,208][level];
  const height=[126,161,197,248][level];
  b.grid('linen',wrinkleCount,height,(u,t)=>{
    const a=(u-.5)*TAU,y=t*1.592,p=shroudPoint(a,y);
    const wet=clamp(.17-y)*3.68;
    const c=cloth(u,t,p[3],0xece1cd,wet);
    return [p[0],p[1],p[2],c,u*3.15,t*4.1];
  });
  for(const [i,y] of ties.entries()) {
    const w=sampleProfile(wraps,y)*.979+.005;
    const d=sampleProfile(wraps,y,2)*.979+.005;
    bindings(b,level,y,w,d,i);
  }
  for(let k=0;k<3;k++) {
    const points=[];
    for(let j=0;j<=168;j++) {
      const y=.205+j/168*1.348,theta=y*167+k*TAU/3;
      const z=shroudPoint(0,y)[2]+.013;
      points.push([.0039*Math.sin(theta)+.005*Math.cos(y*6),
        y,z+.0032*Math.cos(theta)+.005+.001*Math.sin(y*52)]);
    }
    b.curve('hemp',points,.0044,tint(fiber,.87+k*.15),5,186);
  }
  const random=rng(983);
  for(let i=0;i<(level?496:177);i++) {
    const a=random()*TAU,y=i%2?.008:random()*1.53;
    const [x,h,z]=shroudPoint(a,y);
    const len=random()*.042+.014;
    b.curve('linen',[[x,h,z],[x+Math.sin(a)*.011,h-.007,z+Math.cos(a)*.01],
      [x+Math.sin(a)*.013,h-len,z+Math.cos(a)*.006]],t=>.0014*(1-.91*t),0xcabda6,3,5);
  }
}

const cowlShape=[
  [0,.07,.082,0],[.064,.088,.103,.022],[.145,.098,.115,.046],
  [.3,.111,.13,.06],[.5,.116,.135,.073],[.675,.112,.127,.067],
  [.799,.099,.11,.038],[.912,.078,.089,.007],[.948,.058,.081,0],[1,.046,.061,0]
];
function hood(b,level) {
  const aperture=t=>Math.asin(clamp(sampleProfile(cowlShape,t,3)/sampleProfile(cowlShape,t),0,.92));
  const gather=(u,t)=>{
    const edge=aperture(t),a=edge+u*(TAU-2*edge),w=sampleProfile(cowlShape,t),d=sampleProfile(cowlShape,t,2);
    const fold=.772*Math.cos(12*a+3*t+1.2*Math.sin(7*t))+.62*Math.sin(26*a+4*t)+.39*Math.sin(a*43+3*t);
    const seam=clamp(Math.min(u,1-u)*27);
    const off=fold*.005*seam;
    return [Math.sin(a)*(w+off),-.157+t*.322,Math.cos(a)*(d+off)-.008,fold];
  };
  b.grid('linen',level?142:91,level?96:57,(u,t)=>{
    const [x,y,z,fold]=gather(u,t);
    return [x,y,z,cloth(u,t,fold,0xe6e0d4),u*1.68,t*.83];
  });
  // Folded edges cross above the brow and under the jaw. Layered fabric
  // goes right back to the cheek so that the face is never a floating mask.
  for(const side of [-1,1]) {
    b.grid('linen',35,89,(u,t)=>{
      const hem=clamp((.17-t)*5.92)+clamp((t-.794)*6.21);
      const a=aperture(t);
      const w=sampleProfile(cowlShape,t),d=sampleProfile(cowlShape,t,2);
      const bias=clamp((u-.142)*1.17);
      const theta=a+bias*(.537+hem*.35);
      const layer=.0058*Math.sin(u*16.6+1.24*t)+.0028*Math.cos(u*36+t*4)+.02*Math.sin(Math.PI*u);
      const fold=.021*u+layer;
      const merge=clamp(u/.201);
      const x=side*((w+layer*.36)*Math.sin(theta)-.018*(1-u)*hem-.0082*(1-u)**2);
      const y=-.15+t*.306+.023*(u-.4)*Math.sin((t-.5)*Math.PI);
      const z=(d+fold)*Math.cos(theta)-.011-.066*(1-merge)+.014*hem*side;
      const c=cloth(u,t,layer*55-1.77*(1-merge),0xdcd8ca);
      return [x,y,z,c,u*.314,t*.8];
    },side<0);
  }
  // Gathered fan with a frayed cut edge above the knot.
  function fan(a,t) {
    const pleat=.014*Math.sin(8*a+1.1*t)+.009*Math.cos(13*a+2*t)+.005*Math.sin(23*a+t);
    const radius=.04+Math.sin(1.91*t)*.039+pleat*(.16+t);
    return [radius*Math.sin(a)+t**2*.007,
      .144+t*(.107-.032*Math.abs(Math.sin(a))**2+.009*Math.sin(a*11)+.004*Math.sin(a*37)),
      radius*Math.cos(a)*.85-.019*t,pleat];
  }
  b.grid('linen',119,38,(u,t)=>{
    const p=fan(u*TAU,t);
    return [p[0],p[1],p[2],cloth(u,t,p[3]*46,0xe1ddcf),u*1.22,t*.394];
  });
  const r=rng(9774);
  for(let j=0;j<171;j++) {
    const a=r()*TAU,[x,y,z]=fan(a,.982);
    b.pipe('linen',[x,y,z],[x+.019*(r()-.5),y+r()*.014,z+.016*(r()-.5)],.00091,.00012,0xd5cdbb,3);
  }
  bindings(b,level,.155,.059,.074,4,false);
}

export function hunter(parent,m,level) {
  woven(m,level);
  const root=group(parent),body=group(root),head=group(body,0,1.692,.024);
  root.detail={rig:root,distances:[3.85,8.9]};
  const linen=new Batch(m),cowl=new Batch(m);
  shroud(linen,level);linen.finish(body,{name:'Kafan'});
  hood(cowl,level);cowl.finish(head,{name:'Cowl'});
  const grim=makeFace(head,m,false,false,level),grin=makeFace(head,m,false,true,level);
  const shadow=new Batch(m);
  shadow.quad('shadow',[-.55,.024,.54],[.55,.024,.54],[.55,.024,-.54],[-.55,.024,-.54],0x030404);
  shadow.finish(root,{shadow:false});
  grin.visible=false;
  return {root,body,head,grin,grim};
}
