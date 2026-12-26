import * as T from 'three/webgpu';
import { Batch,canvas,plaque,group,grain,tint,pick,mesh,TAU,V } from './mesh.js';
import { lettering } from './landmarks.js';
import { glow } from './materials.js';
import { container } from './containers.js';
import { props,targets,world,rng,clamp } from '../shared/world.js';

const teak=0x8c5c36,oak=0x62452c,iron=0x474840,steel=0xa2a29a,jar=0x8e9e85,rubber=0x242321;
export function wheel(b,x,y,z,r=.39,w=.18,axis=0) {
  const end=r*.61;
  for(const s of [-1,1]) {
    b.ring('dull',x,y,z+s*w*.22,r*.797,r*.197,rubber,0,0,0,28);
    b.ring('metal',x,y,z+s*w*.38,end,.024,steel,0,0,0,23);
  }
  b.pipe('metal',[x,y,z-w*.29],[x,y,z+w*.29],end,end,0x747674,20);
  for(let i=0;i<28;i++) {
    const a=TAU*i/28;
    b.box('dull',x+Math.cos(a)*r,y+Math.sin(a)*r,z,r*.066,r*.153,w*.88,0x272826,0,.2,a);
    if(i%4===0) {
      b.ball('dull',x+Math.cos(a)*end*.71,y+Math.sin(a)*end*.71,z+w*.303,r*.093,r*.093,.009,0x171817,8);
      b.ball('metal',x+Math.cos(a)*end*.32,y+Math.sin(a)*end*.32,z+w*.35,r*.05,r*.05,.026,steel,7);
    }
  }
}
function cup(b,x,y,z,s,fill=0x382718) {
  b.pipe('dull',[x,y,z],[x,y+.125*s,z],.054*s,.073*s,0xd1c6ad,13);
  b.ring('dull',x,y+.079*s,z+.076*s,.038*s,.009*s,0xc5baa5,0,Math.PI/2,0,11);
  b.ring('metal',x,y+.126*s,z,.069*s,.008*s,0x415956,Math.PI/2,0,0,14);
  b.pipe('dull',[x,y+.126*s,z],[x,y+.128*s,z],.064*s,.064*s,fill,13);
}
function bottle(b,x,y,z,height,c) {
  const w=height*.179;
  b.pipe('car',[x,y,z],[x,y+height*.68,z],w,w,c,9);
  b.pipe('car',[x,y+height*.68,z],[x,y+height*.793,z],w,w*.47,c,9);
  b.pipe('car',[x,y+height*.789,z],[x,y+height,z],w*.48,w*.43,c,9);
  b.pipe('metal',[x,y+height,z],[x,y+height*1.048,z],w*.53,w*.53,0xa99966,9);
  b.pipe('dull',[x,y+height*.17,z],[x,y+height*.51,z],w*1.013,w*1.013,0xc19769,9);
}
function noteTex(name) {
  return canvas(256,360,(ctx,w,h)=>{
    const r=rng(name.length*35);
    ctx.fillStyle='#d7c69a';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#622a18';ctx.font='bold 27px Georgia';ctx.textAlign='center';ctx.fillText(name,128,48,221);
    ctx.fillStyle='#695336';
    for(let i=0;i<15;i++) {
      const y=i*16+77;
      for(let x=18;x<209;x+=21+r()*20) ctx.fillRect(x,y,16+r()*17,1.1+r()*1.7);
    }
    ctx.strokeStyle='#954126';ctx.lineWidth=3;ctx.beginPath();ctx.arc(192,299,29,0,TAU);ctx.stroke();
    grain(ctx,w,h,38);
  });
}
function paper(home,b,x,y,z,name,wall=false,angle=0) {
  const p=plaque(home,x,y,z,wall?.47:.32,wall?.68:.46,noteTex(name),wall?angle:0,false,false);
  if(!wall) {p.rotation.x=-Math.PI*.5;p.rotation.z=angle;}
  else b.ball('metal',x,y+.29,z,.027,.03,.028,iron,6);
}
function stool(b,x,y,z,w,d,c) {
  b.box('wood',x,y-.061,z,w,.12,d,c);
  for(const a of [-1,1]) for(const v of [-1,1]) b.box('wood',x+a*(w*.5-.066),y*.49,z+v*(d*.5-.066),.086,y*.98,.087,tint(c,.76));
  for(const a of [-1,1]) {
    b.box('wood',x+a*(w*.5-.066),y-.152,z,.075,.13,d-.13,oak);
    b.box('wood',x,y-.16,z+a*(d*.5-.066),w-.09,.144,.072,oak);
  }
}
function crate(b,x,y,z,w,d,h,c=teak) {
  b.box('wood',x,y+h*.5,z,w,h,d,c);
  for(const s of [-1,1]) {
    for(const xx of [-1,1]) b.box('wood',x+xx*(w*.5-.072),y+h*.5,z+s*d*.5,.135,h,.068,oak);
    for(const yy of [.07,h-.07]) b.box('wood',x,y+yy,z+s*d*.5,w,.125,.071,oak);
    b.beam('wood',[x-w*.42,y+.07,z+s*(d*.5+.028)],[x+w*.42,y+h-.07,z+s*(d*.5+.028)],.09,.043,teak);
  }
}

function buildProp(b,p,h) {
  const x=p.lx,z=p.lz,{w,d,y,type}=p,r=b.random;
  switch(type) {
    case 'bench':case 'table':case 'stool':case 'counter':case 'altar':
      stool(b,x,y,z,w,d,type==='altar'?0x755132:teak);
      if(type==='counter') b.box('wood',x,y*.5,z,w-.107,y-.105,d-.13,oak);
      if(type==='altar') {
        b.box('cloth',x,y+.009,z,w+.04,.022,d+.035,0x7f271d);
        for(const side of [-1,1]) b.box('cloth',x,y-.139,z+side*(d*.5+.019),w,.31,.029,0x6e2419);
        for(let j=0;j<36;j++) {
          b.box('metal',x-w*.46+j*w*.026,y-.222,z+d*.5+.039,.044,.042,.009,0xbe9750,0,0,.785);
        }
        for(const dx of [-.66,0,.66]) {
          b.pipe('wood',[x+dx,y+.01,z],[x+dx,y+.075,z],.157,.211,0xbe9a56,13);
          b.ring('leaf',x+dx,y+.067,z,.189,.021,0x8eaf4d,Math.PI/2);
        }
      }
      break;
    case 'wardrobe':
      b.box('wood',x,y*.5,z,w,y,d,0x513421);
      for(const s of [-1,1]) {
        b.box('wood',x+w*.501,y*.51,z+s*d*.24,.087,y-.21,d*.456,teak);
        for(const k of [1,2]) b.box('wood',x+w*.54,y*(k===1?.313:.716),z+s*d*.24,.049,.754,d*.363,oak);
        b.ball('metal',x+w*.604,y*.55,z+s*.095,.058,.059,.058,0xb18744,10);
        for(let j=0;j<6;j++) b.box('wood',x+w*.565,1.42+j*.065,z+s*d*.24,.04,.034,.277,0x372318);
      }
      b.box('wood',x,y,z,w+.129,.15,d+.14,0x614128);break;
    case 'rack':case 'shelf':
      for(const a of [-1,1]) for(const s of [-1,1]) b.box('metal',x+a*w*.48,y*.5,z+s*d*.48,.043,y,.043,iron);
      for(let j=0;j<4;j++) {
        const yy=.27+j*.51;
        b.box('wood',x,yy,z,w,.069,d,oak);
        for(let i=0;i<9;i++) {
          const zz=z+(r()-.5)*d*.87;
          if(type==='rack') b.box('metal',x,yy+.116,zz,.22,.16,.217,tint(iron,.56+r()));
          else bottle(b,x,yy+.035,zz,.17+r()*.247,pick(r,[0x57693e,0x6f3724,0x8d6936,0x45604b]));
        }
      }
      break;
    case 'stove':
      b.box('metal',x,y*.5,z,w,y,d,0x71736c);
      for(const s of [-1,1]) {
        b.ring('metal',x,y+.042,z+s*.65,.29,.056,0x202222,Math.PI*.5);
        b.pipe('metal',[x,y+.066,z+s*.65],[x,y+.313,z+s*.65],.217,.216,steel,16);
        b.pipe('metal',[x,y+.313,z+s*.65],[x,y+.363,z+s*.65],.243,.091,0xc2bdad,16);
        b.ball('dull',x,y+.389,z+s*.65,.072,.051,.071,0x201c1b,8);
      }
      cup(b,x-.343,y,z+.27,1.13);
      break;
    case 'coop':
      for(const s of [-1,1]) {
        for(const dx of [-1,1]) b.box('wood',x+dx*w*.5,y*.5,z+s*d*.5,.1,y,.103,oak);
        b.box('wood',x,y*.54,z+s*d*.5,w,.08,.065,teak);
        for(let j=0;j<19;j++) b.box('wood',x-w*.45+j*w*.05,y*.686,z+s*d*.5,.03,.882,.036,lightRattan);
        b.box('roof',x,y+.107,z+s*d*.283,w+.331,.102,d*.669,0x66412a,s*.432);
      }
      b.box('wood',x,.48,z,w,.093,d,oak);
      for(let i=0;i<99;i++) b.box('bark',x+r()*1.9-.95,.55+.062*r(),z+.37*r()+.22,.249,.021,.016,lightRattan,.21,r()*TAU);
      break;
    case 'bath':
      b.box('stone',x,y*.42,z,w,y*.82,d,0x949183);
      for(const s of [-1,1]) {
        b.box('plaster',x+s*w*.45,y*.876,z,.137,.286,d,0xb3b297);
        b.box('plaster',x,y*.876,z+s*d*.47,w,.286,.127,0xa09a84);
      }
      b.box('car',x,y*.84,z,w-.16,.046,d-.187,0x436765);
      b.pipe('car',[x+.43,.084,z+1.38],[x+.43,.49,z+1.38],.162,.218,0x486a75,14,true);
      break;
    case 'drum':
      b.pipe('bark',[x,.81,z],[x,2.211,z],.215,.207,0xb78144,18);
      b.box('dull',x,1.467,z+.208,.089,.848,.02,0x1d110b);
      for(const yy of [.939,2.07]) b.ring('wood',x,yy,z,.213,.022,0x4c341f,Math.PI/2);
      b.curve('bark',[[x-.15,2.08,z],[x,2.987,z],[x+.151,2.08,z]],.017,lightRattan);
      b.pipe('wood',[x-.47,1.138,z],[x-.259,1.65,z],.051,.046,lightRattan);
      break;
    case 'hoist':
      for(const s of [-1,1]) b.box('metal',x+s*w*.463,1.452,z,.137,2.879,.153,0x9f631e);
      b.box('metal',x,2.868,z,w+.16,.195,.169,0xb06d21);
      b.box('metal',x,2.719,z,.52,.31,.341,iron);
      b.box('metal',x+w*.46,1.3,z+.13,.231,.42,.172,iron);
      b.ball('ink',x+w*.46,1.29,z+.233,.061,.058,.033,0xcf4930);
      b.box('dull',x,.082,z,w,.039,d,0x161a1b);
      for(let i=0;i<12;i++) b.box('metal',x-w*.47+i*w*.085,.12,z,.054,.05,d,iron);
      break;
    case 'bike':
      for(const s of [-1,1]) {
        const zz=z+s*.746;
        b.ring('dull',x,.426,zz,.296,.075,rubber,0,Math.PI/2,0,28);
        b.ring('metal',x,.426,zz,.23,.031,steel,0,Math.PI/2,0,22);
        for(let k=0;k<10;k++) b.pipe('metal',[x,.426,zz],[x,.426+.228*Math.sin(k*.628),zz+.228*Math.cos(k*.628)],.008,.008,steel,3);
        b.pipe('metal',[x,.426,zz],[x,.923,z+s*.517],.062,.051,steel);
      }
      b.ball('car',x,.792,z,.293,.251,.742,0x773327,14);
      b.ball('dull',x,1.032,z-.24,.265,.104,.55,rubber,15);
      b.pipe('metal',[x,.789,z+.585],[x,1.43,z+.57],.047,.046,steel);
      b.pipe('metal',[x-.395,1.397,z+.57],[x+.398,1.397,z+.57],.028,.027,iron);
      b.ball('car',x,1.266,z+.59,.213,.163,.125,0x944e28);
      b.ball('dull',x,1.25,z+.702,.101,.1,.023,0xd4b87e);
      break;
    case 'crate':crate(b,x,.082,z,w,d,y-.08);break;
  }
}
const lightRattan=0xb5975b;
function flowers(b,x,y,z,count) {
  const r=b.random;
  for(let i=0;i<count;i++) {
    const a=r()*TAU,radius=Math.sqrt(r())*.176;
    b.ball('cloth',x+Math.cos(a)*radius,y+.018+r()*.051,z+Math.sin(a)*radius,.038,.036,.027,
      pick(r,[0xce3929,0xe2c24a,0xe1c9a3,0xd67a92,0xfcdfc3,0x879a65]),6,a,r()*3);
  }
}

export function furnish(root,m,h,dynamic,lamps) {
  const b=new Batch(m,1134+h.name.length),r=b.random;
  for(const p of props.filter(p=>p.h===h.id)) {
    if(p.type==='cabinet'||p.type==='chest') container(root,m,h,p,b,dynamic);
    else buildProp(b,p,h);
    if(p.y>.28) b.quad('shadow',[p.lx-p.w,p.y*.001+.084,p.lz+p.d],[p.lx+p.w,.084,p.lz+p.d],[p.lx+p.w,.084,p.lz-p.d],[p.lx-p.w,.084,p.lz-p.d],0x0b0a07);
  }
  for(const t of targets.filter(t=>t.h===h.id)) {
    const x=t.lx,z=t.lz,y=t.y;
    if(t.type==='chalk'||t.type==='pickup') {
      const obj=group(root,x,y,z),o=new Batch(m);
      if(t.type==='chalk') {
        for(let j=0;j<4;j++) o.pipe('dull',[-.091,-.087,j*.051-.074],[.091,-.087,j*.051-.078],.023,.022,0xe4dbcc,9);
      } else if(t.id==='egg') o.ball('dull',0,-.145,.023,.083,.104,.079,0xe7d3ad,14,.47,0,.18);
      else if(t.id==='flowers') {
        flowers(o,0,0,0,49);
        o.pipe('wood',[0,-.17,0],[0,-.005,0],.132,.211,0x805338,12);
      } else if(t.id==='coolant') {
        o.box('car',0,.079,0,.3,.424,.23,0x375884);
        o.pipe('metal',[.096,.292,0],[.096,.369,0],.06,.061,iron);
      } else {
        o.pipe('dull',[-.137,.018,0],[.137,.018,0],.063,.062,0xe0d9ca,12);
        for(const s of [-1,1]) o.pipe('metal',[s*.092,.018,0],[s*.158,.018,0],.068,.067,0xbf924e,10);
      }
      o.finish(obj);
      dynamic.push(s=>obj.visible=!s?.items[t.id]&&(t.id!=='fuse3'||!s?.traps)&&(t.id!=='coolant'||s?.traps===3));
    }
  }
  if(h.id==='warung') {
    for(let i=0;i<4;i++) {
      const x=-2.45,z=-.256+i*.618;
      b.pipe('dull',[x,.829,z],[x,.976,z],.097,.202,0xd4c7ac,17);
      b.pipe('car',[x,.977,z],[x,.98,z],.174,.185,0x8d602c,17);
      b.ring('dull',x,.975,z,.2,.013,0x628276,Math.PI*.5,0,0,16);
      b.pipe('metal',[x,.972,z],[x+.219,1.112,z-.12],.016,.01,steel);
      for(let j=0;j<9;j++) b.ball('leaf',x+r()*.199-.09,.982,z+r()*.171-.08,.029,.011,.027,pick(r,[0x779145,0xa06b25,0xf5cc85]),5);
      b.box('plaster',x+.443,.859,z,.238,.017,.152,0xd6bd82,0,.16);
      if(i%2) cup(b,x-.39,.837,z+.097,.91);
    }
    b.box('cloth',2.418,1.052,1.48,.48,.067,.574,0x55362b,0,.148);
    paper(root,b,2.415,1.093,1.494,'BUKU UTANG',false,.148);
    paper(root,b,-1.153,1.62,-3.682,'PERINGATAN',true);
    b.pipe('metal',[2.58,1.039,-.696],[2.58,1.536,-.696],.354,.373,steel,22);
    b.pipe('metal',[2.58,1.536,-.696],[2.58,1.576,-.696],.395,.358,steel,22,true);
    b.ring('metal',2.58,1.511,-.696,.388,.024,iron,Math.PI/2);
    const steam=Array.from({length:8},(_,i)=>glow(root,m,2.58,1.65,-.696,.94,0xccccaf,.37));
    dynamic.push((s,p,time)=>steam.forEach((a,i)=>{
      const t=(time*.39+i*.125)%1;
      a.position.set(2.58+Math.sin(time+i)*.147,1.53+t*.94,-.69+Math.cos(i*3.9+t)*.21);
      a.material.opacity=Math.sin(t*Math.PI)*.123;a.scale.setScalar(.61+t*.55);
    }));
    for(let k=0;k<3;k++) bottle(b,2.31,1.02,.08+k*.236,.26,0x634f35);
    const tv=group(root,2.631,1.346,-1.795,-Math.PI/2);
    const electronics=new Batch(m);
    electronics.box('dull',0,0,0,.827,.656,.53,0x342e29);
    electronics.box('metal',-.064,0,.266,.636,.515,.052,0x191716);
    for(const y of [-.1,.097]) electronics.ball('metal',.317,y,.281,.046,.047,.037,0x8d7152,8);
    electronics.finish(tv);
    const staticMap=canvas(128,96,(ctx,w,h)=>{
      for(let j=0;j<96;j++) for(let k=0;k<128;k++) {const value=Math.floor(64+r()*145);ctx.fillStyle='rgb('+value+','+value+','+(value+12)+')';ctx.fillRect(k,j,1,1);}
    });
    staticMap.wrapS=staticMap.wrapT=T.RepeatWrapping;
    plaque(tv,-.048,0,.296,.588,.446,staticMap,0,true,false);
    dynamic.push((s,p,time)=>staticMap.offset.set(time*47.19,time*7.13));
    lamps.push({...world(h,2.08,-1.786),y:1.46,power:.89,color:0x97c9ff,range:2.8,house:h.id});
  } else if(h.id==='ronda') {
    paper(root,b,3.667,1.629,-.883,'POS RONDA',true,-Math.PI/2);
    b.box('dull',-1.948,.989,1.058,.642,.314,.257,0x39342e);
    for(const dx of [-.204,.204]) b.pipe('metal',[-1.95+dx,.989,1.178],[-1.95+dx,.989,1.212],.103,.102,0x1d211c,12);
    b.box('dull',-1.946,.993,1.209,.147,.124,.018,0x867857);
    b.pipe('metal',[-2.147,1.129,1.061],[-2.386,1.611,1.084],.012,.007,steel);
    cup(b,-2.17,.81,.276,1.09);
    paper(root,b,-2.47,.809,1.704,'RONDA',false,-.1);
  } else if(h.id==='joglo') {
    paper(root,b,2.97,.826,1.48,'CATATAN',false,.144);
    b.box('cloth',2.96,.819,1.48,.43,.079,.55,0x713824,0,.14);
    paper(root,b,2.97,.862,1.48,'CATATAN',false,.144);
    cup(b,3.63,.826,1.96,1);
    for(let i=0;i<129;i++) b.ball('cloth',r()*5-3.29,.098,r()*2.89+.14,.018,.009,.03,0xead5a3,5,r(),r()*3);
    const altar=group(root,-1.55,1.04,.64),o=new Batch(m);
    flowers(o,-.66,0,0,31);cup(o,0,0,0,1.18);o.ball('dull',.66,.081,0,.07,.079,.069,0xdfc8ac);
    o.finish(altar);dynamic.push(s=>altar.visible=!!s?.ritual);
    for(const dx of [-.96,.96]) {
      const x=-1.55+dx,z=.347;
      b.pipe('dull',[x,1,z],[x,1.311,z],.05,.043,0xc99f59);
      b.ball('hot',x,1.366,z,.019,.052,.021,0xff9c28,8);
      glow(root,m,x,1.38,z,.81,0xff9037,.7);
    }
    lamps.push({...world(h,-1.55,.561),y:1.5,power:1.9,color:0xff8842,range:2.79,house:h.id});
  } else {
    const tire=group(root,-2.19,2.132,-1.61),o=new Batch(m);
    wheel(o,0,0,0,.414,.21);
    o.finish(tire);
    const chain=group(root,-2.19,2.661,-1.61),links=new Batch(m);
    for(let i=0;i<24;i++) links.ring('metal',0,-.087*i,0,.053,.012,0x9f8a68,0,i%2?1.57:0,0,8);
    links.finish(chain);
    dynamic.push(s=>{
      const t=(s?.lower||0)/15;
      tire.position.y=2.136-t*1.543;tire.visible=!s?.items.tire;
      chain.scale.y=.182+t*.782;
    });
    b.box('metal',-1.83,1.411,-4.04,.77,.974,.219,iron);
    for(const dx of [-.139,.139]) b.box('dull',-1.83+dx,1.473,-3.914,.156,.377,.073,0xa39266);
    b.ball('ink',-1.83,1.104,-3.918,.049,.048,.029,0xf74015);
  }
  b.finish(root,{name:h.id+' furnishings'});
}
