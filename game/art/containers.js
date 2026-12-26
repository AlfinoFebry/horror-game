import {Batch,group,plaque,tint} from './mesh.js';
import {lettering} from './landmarks.js';

const wood=0x67432d,band=0x44433a,steel=0x969483,blue=0x465f50,brass=0xb7944e;

function jerryCan(b) {
  const c=0x993921;
  b.box('car',0,.278,0,.51,.528,.262,c);
  b.box('car',.056,.572,0,.412,.094,.26,c);
  b.box('car',-.193,.539,0,.151,.095,.257,c,0,0,.434);
  for(const side of [-1,1]) {
    b.box('metal',side*.253,.275,0,.012,.519,.259,0x8d3b22);
    for(const other of [-1,1]) b.beam('car',[.019,.29,side*.132],[.192*other,.28+.183*other*side,side*.134],.031,.028,0x9e4226);
    b.beam('car',[-.19,.469,side*.133],[.192,.1,side*.133],.036,.028,c);
    b.beam('car',[-.19,.095,side*.133],[.192,.471,side*.133],.036,.028,c);
    b.curve('car',[[-.058,.608,side*.082],[-.037,.691,side*.082],[.174,.689,side*.082],[.222,.599,side*.082]],.027,c,9,10);
    b.box('metal',0,.023,side*.129,.53,.042,.025,band);
  }
  b.pipe('metal',[-.2,.541,0],[-.233,.617,0],.077,.08,band,12);
  b.pipe('metal',[-.231,.612,0],[-.238,.639,0],.093,.095,brass,12);
  b.box('metal',-.231,.64,0,.096,.021,.186,band,0,0,.4);
}

function wrench(b) {
  for(let j=0;j<4;j++) {
    const a=j*Math.PI/2+.56,point=r=>[Math.cos(a)*r,Math.sin(a)*r+.29,.093];
    b.pipe('metal',point(0),point(.244),.019,.021,steel,10);
    b.pipe('metal',point(.221),point(.254),.02,.038,steel,12);
    b.pipe('metal',point(.254),point(.321),.038,.039,0xb6b19c,12);
    b.pipe('metal',point(.321),point(.323),.03,.03,0x24231c,6);
  }
  b.ball('metal',0,.29,.093,.054,.048,.032,band,14);
  b.pipe('metal',[0,.29,.122],[0,.29,.133],.024,.025,brass,6);
}

export function bottleJack(b,x,y,z) {
  const red=0x9d3520;
  b.box('car',x,y+.025,z,.349,.051,.267,red);
  const barrel=(a,d,w,c,offset=0)=>b.pipe('metal',[x+offset,y+a,z],[x+offset,y+d,z],w,w,c,18);
  barrel(.048,.313,.104,red);
  barrel(.068,.12,.113,0x771f14);
  barrel(.265,.314,.114,0x6a2118);
  barrel(.312,.346,.093,band);
  barrel(.344,.417,.066,steel);
  barrel(.417,.441,.084,band);
  barrel(.047,.19,.042,red,.14);
  barrel(.19,.228,.033,steel,.14);
  for(let i=0;i<7;i++) barrel(.349+i*.008,.352+i*.008,.071,band);
  b.pipe('metal',[x+.14,y+.22,z],[x+.271,y+.532,z],.021,.019,steel,9);
  b.pipe('dull',[x+.248,y+.479,z],[x+.295,y+.579,z],.024,.024,band,9);
  b.box('plaster',x,y+.194,z+.103,.096,.082,.012,0xd8b76d);
}

function lock(root,m,x,y,z) {
  const body=group(root,x,y,z),b=new Batch(m);
  b.ring('metal',0,.086,0,.065,.018,steel);
  b.box('metal',0,0,0,.183,.159,.072,brass);
  b.box('metal',0,-.069,0,.19,.025,.076,0x735329);
  b.box('dull',0,.003,.038,.025,.049,.011,0x241911);
  b.ball('dull',0,.024,.04,.02,.02,.006,0x241911,9);
  b.finish(body);
  return body;
}

// A mesh cage for the petrol, two hinged wooden trunks for the other tools.
// State is shared but the easing is local, so late packets cannot jam a lid.
export function container(root,m,h,p,b,dynamic) {
  const {w,d,y,lx:x,lz:z}=p,cage=p.type==='cabinet';
  const material=cage?'metal':'wood',col=cage?blue:wood;
  const piece=cage?'gas':h.id==='ronda'?'wrench':'jack';
  const floor=cage?.678:y-.496;
  b.box(material,x,floor*.5,z,w,floor,d,col);
  b.box(material,x,y*.5,z-d*.5+.035,w,y,.07,tint(col,.66));
  b.box(material,x,floor,z,w,.069,d,tint(col,.67));
  for(const side of [-1,1]) {
    b.box(material,x+side*(w*.5-.034),y*.5,z,.07,y,d,col);
    b.box('metal',x+side*(w*.5-.046),y*.5,z+d*.5,.089,y,.038,band);
    for(let j=0;j<5;j++) b.ball('metal',x+side*(w*.5-.046),.135+j*(y-.21)*.25,z+d*.5+.019,.017,.017,.011,steel,6);
  }
  const lid=group(root,x,cage?y-.084:y-.127,z-d*.5);
  const top=new Batch(m),item=group(root,x,floor+.035,z),kit=new Batch(m);
  let hasp;
  if(cage) {
    b.box('metal',x,y,z,w+.061,.099,d+.056,band);
    b.box('metal',x,floor-.008,z+d*.5,w,.081,.042,band);
    for(let i=0;i<8;i++) b.box('metal',x,floor*.36+.032*i,z+d*.5,w*.51,.014,.022,0x29352c,.24);
    for(let i=1;i<5;i++) b.box('metal',x,floor+.205*i,z+d*.5,w,.018,.027,0x383a31);
    for(let j=-10;j<=10;j++) b.box('metal',x+j*.079,floor+.54,z+d*.5,.016,1.081,.024,band);
    plaque(root,x,y-.173,z+d*.5+.044,.716,.212,lettering('BENSIN',{width:512,height:154,bg:'#792a1b',fg:'#ecd9a0'}),0,false,false);
    hasp=lock(root,m,x,1.13,z+d*.5+.106);
    jerryCan(kit);
  } else {
    b.box('wood',x,y*.5-.07,z+d*.5-.044,w,y-.14,.084,col);
    for(const side of [-1,1]) {
      b.box('metal',x+side*w*.348,y*.5-.068,z+d*.5,.077,y-.139,.043,band);
      top.box('metal',side*w*.348,.067,d*.5,.077,.155,d+.046,band);
      top.pipe('metal',[side*w*.348-.071,.016,0],[side*w*.348+.071,.016,0],.044,.044,steel,8);
    }
    top.box('wood',0,.061,d*.5,w+.037,.125,d+.046,0x855b37);
    top.box('metal',0,.007,d+.038,.091,.194,.039,band);
    top.finish(lid,{name:'Hinged lid'});
    hasp=lock(root,m,x,y-.244,z+d*.5+.072);
    if(piece==='jack') bottleJack(kit,0,0,0);
    else wrench(kit);
  }
  kit.finish(item,{name:piece});
  dynamic.push((s,player,time,dt)=>{
    const unlocked=cage?s?.items.gas:piece==='jack'?s?.ritual:s?.rhythm;
    item.visible=!s?.items[piece]&&!!(cage||unlocked);
    hasp.visible=!unlocked;
    if(cage) return;
    lid.rotation.x+=((unlocked?-1.62:0)-lid.rotation.x)*(1-Math.exp(-dt*5.6));
    item.position.y=floor+.035+Math.max(0,-lid.rotation.x-.51)*.365;
  });
}
