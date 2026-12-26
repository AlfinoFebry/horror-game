import * as T from 'three/webgpu';
import {V,Batch,group,canvas,tint,plaque,grain,TAU,pick,mesh} from './mesh.js';
import {lettering} from './landmarks.js';
import {glow} from './materials.js';
import {rng,world,walls,doors,windows,props,targets,HOUSES,doorWidth,windowWidth,clamp} from '../shared/world.js';
import {furnish} from './props.js';

const wood=0x765237,trim=0x553820,lightWood=0xa07a4e,iron=0x40372c,brass=0xc49450;
const palettes={
  warung:[0xbda572,0x547568,0x83432a,0x8b6346],
  ronda:[0xb59460,0x716039,0x73523c,0x6c5843],
  joglo:[0xb59a6e,0x6e4430,0x6e3a27,0x88603a],
  bengkel:[0x9e9a81,0x405657,0x4a5253,0x6a6150]
};
function sigil() {
  return canvas(256,256,(ctx,w,h)=>{
    ctx.translate(128,128);
    ctx.strokeStyle='#f5e4cc';ctx.lineWidth=5;ctx.lineCap='round';
    const r=rng(9183);
    function line(a,b,c,d) {
      ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();
    }
    for(let i=0;i<2;i++) {
      ctx.beginPath();ctx.arc(0,0,73+i*9,.2+i*.59,TAU-.15+i*.59);ctx.stroke();
    }
    for(let i=0;i<4;i++) {
      line(0,-111,0,0);line(0,-93,46,-6);line(0,-93,-46,-6);
      line(12,-96,-12,-105);line(19,-89,-19,-98);
      ctx.rotate(Math.PI/2);
    }
    ctx.globalCompositeOperation='destination-out';
    for(let i=0;i<1800;i++) ctx.fillRect(r()*256-128,r()*256-128,r()*4,r()*6);
    grain(ctx,w,h,32);
  });
}
function roof(b,h,y,w,d,rise,col) {
  const X=w*.5,Z=d*.5,R=Math.max(.61,X-Z+.89),r=b.random;
  // Four sloping tiled surfaces, a ridge, tile rolls and carved eaves.
  for(const s of [-1,1]) {
    const a=[-X,y,Z*s],c=[X,y,Z*s],e=[R,y+rise,0],f=[-R,y+rise,0];
    const slope=Math.hypot(Z,rise);
    b.grid('roof',26,12,(u,v)=>{
      const x=(u*2-1)*(X-(X-R)*v);
      return [x,y+rise*v+.079*Math.pow(Math.abs(u*2-1),7)*(1-v),s*Z*(1-v),col,x,v*slope];
    },s<0);
    b.grid('roof',18,10,(u,v)=>{
      const z=(u*2-1)*Z*(1-v);
      return [s*(X-(X-R)*v),y+rise*v+.078*Math.pow(Math.abs(u*2-1),7)*(1-v),z,col,z,v*slope];
    },s>0);
    b.box('wood',0,y-.116,Z*s,w+.07,.26,.139,trim);
    b.box('wood',X*s,y-.116,0,.145,.26,d+.064,trim);
    b.box('wood',0,y-.184,Z*s,w+.14,.04,.19,lightWood);
    b.box('wood',X*s,y-.184,0,.188,.04,d+.11,lightWood);
    for(let i=-X+.07;i<X;i+=.22) {
      b.pipe('roof',[i,y+.018,s*(Z+.1)],[i,y+.018+rise*.059,s*(Z*.94)],.099,.1,tint(col,.73+r()*.51),7,true);
      if(h.id==='joglo') b.box('wood',i,y-.286,Z*s,.102,.19,.091,wood,0,0,.39);
    }
    for(let i=-Z+.09;i<Z;i+=.22) b.pipe('roof',[s*(X+.11),y+.018,i],[s*(X-.34),y+.018+rise*.059,i],.098,.094,tint(col,.74+r()*.52),7,true);
    for(const sign of [-1,1]) {
      b.pipe('stone',[s*X,y+.086,sign*Z],[s*R,y+rise+.075,0],.127,.148,0x745746,9);
      b.pipe('stone',[s*X,y+.09,sign*Z],[s*(X+.16),y+.239,sign*(Z+.15)],.14,.036,0x725144);
    }
  }
  b.pipe('stone',[-R-.19,y+rise+.081,0],[R+.19,y+rise+.081,0],.167,.167,0x8a6751,10);
  for(const s of [-1,1]) b.curve('wood',[[s*(R-.45),y+rise+.107,0],[s*R,y+rise+.16,0],[s*(R+.34),y+rise+.47,0]],f=>.12-.093*f,0x845541,6,7);
}
function buildDoor(home,b,m,h,t,sealTex) {
  const inside=t.type==='interior',width=inside?1.45:doorWidth;
  const x=t.lx,z=t.lz,sign=t.side;
  const base=group(home,x,0,z,sign===1?0:Math.PI);
  const hinge=group(base,-width/2+.041,.065,0),slab=new Batch(m);
  const w=width-.093;
  const c=inside?0x78928a:h.type==='bengkel'?0x73584a:0x795135;
  for(const s of [-1,1]) b.box('wood',x+s*width*.5,1.247,z,.13,2.45,.3,trim);
  b.box('wood',x,2.44,z,width+.27,.165,.31,trim);
  b.box('plaster',x,2.79,z,width,.59,.18,palettes[h.id][0]);
  b.box('wood',x,2.57,z,width+.41,.082,.36,wood);
  b.box('stone',x,.057,z,width+.17,.092,.27,0x8b7861);
  slab.box('wood',w*.5,1.142,0,w,2.286,.101,c);
  for(const s of [-1,1]) {
    for(const xx of [.078,w-.078]) slab.box('wood',xx,1.143,s*.066,.147,2.286,.039,tint(c,.85));
    for(const y of [.105,1.085,2.184]) slab.box('wood',w*.5,y,s*.065,w-.19,.194,.042,tint(c,.91));
    for(const xx of [w*.29,w*.71]) for(const y of [.59,1.628]) {
      const hh=y>1?.797:.693;
      slab.box('wood',xx,y,s*.069,w*.339,hh,.043,tint(c,.69));
      slab.box('wood',xx,y,s*.095,w*.296,hh-.083,.036,tint(c,1.04));
    }
    slab.box('metal',w-.129,1.056,.105*s,.133,.31,.022,iron);
    slab.pipe('metal',[w-.13,1.115,s*.1],[w-.13,1.115,s*.169],.03,.035,brass);
    slab.ball('metal',w-.128,1.114,.185*s,.065,.061,.066,brass,13);
    for(const y of [.26,1.91]) slab.box('metal',.071,y,.088*s,.162,.14,.047,iron);
  }
  slab.finish(hinge,{name:t.id});
  const bar=group(hinge,w/2,.91,-.153);
  const brace=new Batch(m);
  brace.box('wood',0,0,0,w+.106,.086,.078,0x99653b);
  for(const xx of [-.47,.47]) brace.box('metal',xx,0,-.059,.062,.134,.039,iron);
  brace.finish(bar);
  const seal=group(hinge,w*.5,1.61,0);
  if(!inside) {
    for(const side of [-1,1]) plaque(seal,0,0,side*.12,.547,.547,sealTex,side>0?0:Math.PI,true);
  } else {
    const tex=lettering(h.id==='joglo'?'KAMAR MANDI':'GUDANG',{width:384,height:99,bg:'#294242',size:.38});
    plaque(seal,0,0,.135,.78,.205,tex);
  }
  const disguise=group(base,0,0,-.189),bathroom=group(base,0,0,-.184),fake=new Batch(m);
  if(!inside) {
    fake.box('wood',0,1.19,0,width+.09,2.4,.23,0x493122);
    for(const side of [-1,1]) {
      fake.box('wood',side*.376,1.2,-.15,.709,2.186,.086,0x755038);
      fake.box('wood',side*.38,1.16,-.204,.56,1.922,.054,0x63432d);
      fake.ball('metal',side*.111,1.117,-.269,.057,.056,.047,brass);
      for(let k=0;k<6;k++) fake.box('wood',side*.38,1.66+k*.073,-.251,.411,.044,.063,0x38231b);
    }
    fake.box('wood',0,2.37,0,width+.215,.161,.52,wood);
    fake.finish(disguise);
    fake.box('wood',0,1.185,0,width-.035,2.377,.143,0x5d817a);
    fake.box('wood',0,1.17,-.101,width-.21,2.211,.067,0x78928a);
    for(let k=0;k<8;k++) fake.box('wood',0,.27+.071*k,-.153,.893,.047,.05,0x334b42,.28);
    fake.box('metal',-.586,1.13,-.176,.108,.231,.054,iron);
    fake.ball('metal',-.586,1.157,-.238,.063,.064,.052,brass,14);
    fake.finish(bathroom);
    plaque(bathroom,0,1.71,-.153,.86,.21,lettering('KAMAR MANDI',{width:384,height:99,bg:'#294242',size:.38}),Math.PI);
  }
  disguise.visible=bathroom.visible=false;
  return {t,hinge,seal,bar,disguise,bathroom,inside};
}
function buildWindow(home,b,m,h,t) {
  const w=windowWidth,x=t.lx,z=t.lz;
  const [plaster,lower]=palettes[h.id];
  b.box('plaster',x,.506,z,w,.989,.18,lower);
  b.box('plaster',x,2.762,z,w,.632,.18,plaster);
  for(const y of [.98,2.429]) b.box('wood',x,y,z,w+.287,.137,.321,trim);
  b.box('wood',x,.857,z,w+.37,.093,.429,wood);
  for(const side of [-1,1]) b.box('wood',x+side*w/2,1.69,z,.108,1.418,.289,wood);
  // An unobstructed eye-height central pane for the watching face.
  for(const side of [-1,1]) b.box('wood',x+side*.562,1.69,z,.043,1.38,.101,trim);
  b.box('wood',x,2.129,z,w,.055,.125,trim);
  b.box('wood',x,1.237,z,w,.05,.121,trim);
  const win=group(home,x-w*.5,1.702,z),pane=new Batch(m);
  pane.box('pane',w*.5,0,0,w-.055,1.373,.012,0x9faea6);
  pane.box('metal',w*.5,-.467,-.127,.266,.067,.046,brass);
  pane.finish(win);
  for(const sign of [-1,1]) {
    const sheet=group(home,x+sign*.692,1.71,z-.179);
    const fabric=new Batch(m);
    fabric.grid('cloth',18,8,(u,v)=>{
      const xx=.482*(u-.5)*(.59+v*.48+Math.abs(v-.38)*.46);
      const yy=(v-.5)*1.69+.039*Math.sin(u*18);
      return [xx,yy,.068*Math.sin(29*u)+.02*Math.sin(9*v+u*6),tint(h.id==='joglo'?0xb2774e:0xb89565,.73+.23*Math.cos(29*u)),u*.36,v*.98];
    });
    fabric.finish(sheet);
    b.box('wood',x+sign*1.195,1.696,z+.149,.57,1.421,.075,lower);
    for(let k=0;k<8;k++) b.box('wood',x+sign*1.195,1.12+k*.163,z+.214,.44,.109,.083,tint(lower,1.24),-.39);
  }
  return {t,win};
}

function fixture(home,m,h,b,lamps,x,z,y,power,porch) {
  const source=world(h,x,z);
  const warm=porch?0xffa34f:h.id==='bengkel'?0x9fcae3:0xffb665;
  b.pipe('dull',[x,3.236,z],[x,y+.237,z],.013,.013,0x272014,6);
  b.pipe('metal',[x,y+.072,z],[x,y+.25,z],.083,.042,0x635441,8);
  b.pipe('metal',[x,y+.039,z],[x,y+.172,z],.26,.082,0x77664e,15,true);
  b.ball('bulb',x,y,z,.091,.117,.091,warm,14);
  const glowSprite=glow(home,m,x,y-.046,z,porch?3.5:2.5,warm,.58);
  lamps.push({...source,y:y-.13,power,color:warm,range:porch?7:8.7,mist:porch?.48:.21,glow:glowSprite,
    house:h.id,porch,weight:porch?1.14:1.38});
}
export function houses(parent,m,lamps) {
  const sealTex=sigil(),doorsMeshes=[],windowMeshes=[],dynamic=[],homes=[];
  for(const h of HOUSES) {
    const root=group(parent,h.x,0,h.z,h.rot),b=new Batch(m,1044+h.id.length),r=b.random;
    const X=h.w*.5,Z=h.d*.5,[plaster,lower,tile,floor]=palettes[h.id];
    root.detail={origin:h,distances:[9.5,16]};
    const openings=group(root),interior=group(root);
    homes.push({id:h.id,root});
    const floorMat=h.id==='warung'||h.id==='bengkel'?'stone':'wood';
    b.box('masonry',0,-.136,.64,h.w+.54,.358,h.d+1.99,0x796c60);
    for(let j=-Z+.12;j<Z+1.58;j+=.274) b.box(floorMat,0,.04,j,h.w+.27,.074,.267,tint(floor,.71+r()*.35));
    b.box('wood',0,3.137,0,h.w+.39,.112,h.d+.41,0x523b26);
    for(const wall of walls.filter(w=>w.h===h.id&&w.kind!=='door'&&w.kind!=='window')) {
      const vertical=wall.d>wall.w,len=vertical?wall.d:wall.w;
      const x=wall.lx,z=wall.lz;
      const band=(y,height,thick,mat,c)=>b.box(mat,x,y,z,wall.w+(vertical?thick:0),height,wall.d+(vertical?0:thick),c);
      band(1.55,3.084,0,h.id==='ronda'?'wood':'plaster',plaster);
      band(.552,1.052,.028,h.id==='bengkel'?'masonry':'wood',lower);
      band(1.045,.075,.078,'wood',wood);
      band(.158,.168,.058,'wood',trim);
      band(2.943,.16,.078,'wood',trim);
      for(let a=-len/2+.14;a<len/2;a+=.237) {
        const y=h.id==='ronda'?1.54:.568;
        b.box('wood',x+(vertical?0:a),y,z+(vertical?a:0),vertical?.228:.022,h.id==='ronda'?2.84:.878,vertical?.022:.228,tint(lower,.68+r()*.46));
      }
      for(let i=0;i<Math.ceil(len/.84);i++) {
        const pos=(i+.5)*len/Math.ceil(len/.84)-len/2;
        if(len<.57) continue;
        b.box('wood',x+(vertical?0:pos),2.742,z+(vertical?pos:0),vertical?.236:.47,.201,vertical?.47:.236,trim);
        for(let j=-1;j<=1;j++) b.box('dull',x+(vertical?0:pos+j*.124),2.753,z+(vertical?pos+j*.124:0),vertical?.242:.068,.13,vertical?.068:.242,0x181512);
      }
    }
    for(const d of doors.filter(d=>d.h===h.id)) doorsMeshes.push(buildDoor(d.type==='interior'?interior:openings,b,m,h,d,sealTex));
    for(const w of windows.filter(w=>w.h===h.id)) windowMeshes.push(buildWindow(openings,b,m,h,w));
    for(const sign of [-1,1]) {
      for(const z of [-Z,Z]) b.box('wood',sign*X,1.6,z,.255,3.234,.259,trim);
      for(const xx of [X-.26,.98]) {
        const x=sign*xx,z=Z+1.3;
        b.box('wood',x,1.525,z,.162,3.06,.162,wood);
        b.box('stone',x,.259,z,.273,.48,.27,0x716858);
        b.box('wood',x,2.82,z,.247,.238,.25,lightWood);
        b.beam('wood',[x,2.456,z],[x+sign*.51,2.971,z],.088,.126,wood);
        b.beam('wood',[x,2.456,z],[x-sign*.51,2.971,z],.088,.126,wood);
      }
      for(const y of [.459,.861]) b.box('wood',sign*(X/2+.372),y,Z+1.31,X-1.21,.09,.092,wood);
      for(let i=1.25;i<X-.36;i+=.282) b.box('wood',i*sign,.665,Z+1.31,.047,.38,.052,wood,0,0,.24);
    }
    for(let xx=-X;xx<=X;xx+=.721) b.box('wood',xx,3.054,.47,.081,.132,h.d+2.56,0x48321f);
    for(let z=-Z;z<=Z+1.2;z+=1.531) b.box('wood',0,2.971,z,h.w+.49,.169,.155,wood);
    b.box('wood',0,2.969,Z+1.3,h.w+.84,.19,.247,trim);
    b.box('wood',0,3.138,.615,h.w+.99,.157,h.d+2.51,0x64432a);
    roof(b,h,3.21,h.w+1.55,h.d+2.85,h.id==='joglo'?1.66:2.1,tile);
    if(h.id==='joglo') {
      b.box('wood',0,4.64,0,4.63,.86,3.97,wood);
      roof(b,h,4.89,6.07,5.45,2.17,0x78422e);
    }
    const title=h.id==='joglo'?'RUMAH PAK RT':h.name.toUpperCase();
    const tex=lettering(title,{width:890,height:162,bg:h.id==='warung'?'#994421':h.id==='bengkel'?'#275369':'#3f3124',fg:'#f9e4b7',size:.52});
    b.box('wood',-.33,2.59,Z+1.385,3.48,.685,.139,0x493525);
    plaque(root,-.33,2.59,Z+1.463,3.366,.587,tex,0,false,false);
    fixture(root,m,h,b,lamps,1.637,Z+1.536,2.494,8.6,true);
    fixture(root,m,h,b,lamps,.32,.59,2.547,h.id==='joglo'?15:12,false);
    fixture(root,m,h,b,lamps,-.18,-Z+1.03,2.47,5.9,false);
    b.finish(root,{name:h.name});
    furnish(interior,m,h,dynamic,lamps);
    // Small pickups, notes, containers and utensils are behind the facade.
    // Windows, doors and the lit shell remain visible across the village.
    m.detail.track({x:h.x,z:h.z,hx:X,hz:Z},[11],tier=>{interior.visible=!tier;});
  }
  return (s,p,dt,time,exterior)=>{
    for(const h of homes)h.root.visible=exterior||p?.house===h.id;
    for(const {t,hinge,seal,bar,disguise,bathroom,inside} of doorsMeshes) {
      const open=!!s?.open[t.id];
      hinge.rotation.y+=((open?-1.62:0)-hinge.rotation.y)*(1-Math.exp(-dt*11));
      const fake=p?.illusion===t.id;
      bar.visible=!inside&&!open&&!fake;
      seal.visible=inside||!!s?.seals[t.h]&&!fake;
      disguise.visible=fake&&p.disguise===0;
      bathroom.visible=fake&&p.disguise===1;
    }
    for(const {t,win} of windowMeshes) win.rotation.y+=((s?.open[t.id]?-1.22:0)-win.rotation.y)*(1-Math.exp(-dt*12));
    for(const fn of dynamic) fn(s,p,time,dt);
  };
}
