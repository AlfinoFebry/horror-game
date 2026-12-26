import * as T from 'three/webgpu';
import {V,Batch,Scatter,TAU,group,canvas,tint,plaque,grain,pick} from './mesh.js';
import {fbm,noise,glow} from './materials.js';
import {CAR,TREE,HOUSES,world,rng,clamp} from '../shared/world.js';

export function lettering(title,{bg='#392f24',fg='#f2d9a3',byline='',width=1024,height=256,decor=true,size=.61}={}) {
  return canvas(width,height,(ctx,w,h)=>{
    const r=rng(944);
    if(bg) {ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);}
    if(decor) {
      ctx.lineWidth=h*.017;ctx.strokeStyle=fg;
      ctx.strokeRect(w*.015,h*.065,w*.97,h*.87);
      ctx.lineWidth=h*.005;ctx.strokeRect(w*.022,h*.095,w*.956,h*.81);
    }
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=fg;
    ctx.font='bold '+Math.floor(h*size)+'px Georgia, serif';
    ctx.letterSpacing=Math.floor(w*.004)+'px';
    ctx.fillText(title,w*.5,byline?h*.39:h*.55,w*.9);
    if(byline) {
      ctx.font='bold '+Math.floor(h*.21)+'px Arial, sans-serif';
      ctx.letterSpacing=Math.floor(w*.008)+'px';
      ctx.fillText(byline,w*.5,h*.76,w*.86);
    }
    for(let i=0;i<1000;i++) {
      ctx.fillStyle='rgba(22,15,7,'+(r()*.22)+')';
      ctx.fillRect(r()*w,r()*h,r()*3,1+Math.pow(r(),5)*h*.7);
    }
    for(let i=0;i<6700;i++) {
      ctx.fillStyle=r()<.8?'rgba(18,18,16,.46)':'rgba(235,219,170,.19)';
      ctx.fillRect(r()*w,r()*h,1+r()*3,.6+r()*4);
    }
    grain(ctx,w,h,38);
  });
}
export function ground(parent,m,level) {
  const r=rng(2601),b=new Batch(m);
  const steps=level>0?174:96;
  b.grid('puddles',steps,steps,(u,v)=>{
    const x=69*(u-.5),z=72*(v-.5)+4;
    const road=clamp((Math.abs(x)+noise(x*.9,z*.63)*.91-2.75)*1.6);
    const salt=fbm(x*.47,z*.47,4);
    const col=new T.Color(0x646157).lerp(new T.Color(0x514936),road).multiplyScalar(.44+.72*salt);
    const rut=(Math.abs(Math.abs(x)-1.09)<.42);
    if(rut) col.multiplyScalar(.82);
    return [x,-.025+(salt-.5)*(.093+road*.09),z,col,x,z];
  },true);
  b.finish(parent,{shadow:false,receive:true,name:'Wet ground'});
  const scatter=new Scatter(m,14);
  for(let i=0;i<[1200,2250,3400,5200][level];i++) {
    let x=(r()-.5)*36,z=r()*47-19;
    if(i%4===0) {x=(r()-.5)*10;z=13+14*r();}
    const c=scatter.at(x,z),mid=Math.abs(x)<2.46;
    const s=(r()**4*.265+.018)*(mid?.36:1);
    if(i%5===0) c.ball('stone',x,-.012,z,s,s*.299,s*.68,tint(0x6b6758,.42+r()),6,r()*.4,r()*TAU);
    else {
      const a=r()*TAU,l=.04+r()*.16,w=l*(.28+r()*.46),y=.001+r()*.019;
      const X=Math.cos(a)*l,Z=Math.sin(a)*l;
      c.quad('leaf',[x-X*.5,y,z-Z*.5],[x+Z*w,y+.008,z-X*w],[x+X*.5,y+.015,z+Z*.5],[x-Z*w,y+.001,z+X*w],
        tint(pick(r,[0x766039,0x66523b,0x725a29,0x3e4125,0x827043]),.6+r()*.61));
    }
  }
  scatter.finish(parent,[3.4,7.7,18],{shadow:false,receive:true,name:'Detritus'});
  const c=new Batch(m);
  // Cracks and long tyre marks break up the regularity of the road material.
  for(let j=0;j<43;j++) {
    const x=r()*6-3,z=-17+r()*45;
    const a=r()*TAU;
    const length=.35+r()*2;
    const pts=Array.from({length:8},(_,i)=>[x+Math.cos(a)*i*length/8+r()*.16,.002,z+Math.sin(a)*i*length/8+r()*.16]);
    c.curve('dull',pts,f=>.002+.011*Math.sin(f*Math.PI),0x151512,3,10);
  }
  for(const h of HOUSES) {
    for(let i=0;i<6;i++) {
      const p=world(h,0,h.d*.5+1.56+i*.45);
      c.box('stone',p.x,.007,p.z,1.56,.047,.417,tint(0x807563,.68+r()*.35),0,h.rot+r()*.03);
    }
  }
  for(let i=0;i<45;i++) {
    const a=r()*TAU,d=1.26+r()*.29;
    c.ball('stone',TREE.x+Math.cos(a)*d,.1,TREE.z+Math.sin(a)*d,.29,.19,.23,0x5c5e52,7,.37,a);
  }
  c.finish(parent,{shadow:false,receive:true,name:'Detritus'});
}
function gateLamp(root,b,m,x,y,z) {
  b.pipe('metal',[x,y-.33,z],[x,y+.37,z],.092,.09,0x302619,6);
  b.pipe('metal',[x,y+.245,z],[x,y+.388,z],.275,.065,0x342b25,6);
  b.pipe('metal',[x,y-.3,z],[x,y-.235,z],.14,.23,0x271f16,6);
  b.pipe('hot',[x,y-.228,z],[x,y+.237,z],.146,.182,0xffab53,6);
  for(let i=0;i<6;i++) {
    const a=i*TAU/6,dx=Math.sin(a),dz=Math.cos(a);
    b.pipe('metal',[x+dx*.152,y-.25,z+dz*.152],[x+dx*.189,y+.25,z+dz*.189],.014,.014,0x30271d,5);
  }
  const g=glow(root,m,x,y,z+.198,3.7,0xff832e,.54);
  return {x,y,z:z+.33,color:0xff8d37,power:4.5,mist:.47,range:5.8,weight:1.4,glow:g};
}
export function arch(parent,m,lamps) {
  const root=group(parent),b=new Batch(m),r=rng(1661);
  for(const s of [-1,1]) {
    const x=3.6*s,z=16;
    const block=(y,w,h,d,c=0x756d58,kind='stone')=>b.box(kind,x,y,z,w,h,d,c);
    block(.21,1.78,.48,1.62,0x534e41);
    block(.53,1.53,.21,1.45);
    block(.78,1.36,.31,1.29,0x736751,'masonry');
    block(1.015,1.47,.16,1.35);
    block(1.16,1.32,.125,1.25);
    block(2.33,1.15,2.26,1.09,0x958773,'masonry');
    block(3.46,1.24,.16,1.2);
    block(3.62,1.45,.15,1.38);
    block(3.775,1.63,.18,1.57,0x665d4f);
    block(3.975,1.42,.24,1.37);
    block(4.49,1.19,.83,1.19,0x6b6051,'masonry');
    block(4.96,1.41,.15,1.39);
    block(5.11,1.54,.14,1.52,0x53493e);
    for(let i=0;i<5;i++) block(5.26+.17*i,1.32-.205*i,.185,1.33-.21*i,0x686552);
    block(6.115,.36,.23,.36);
    b.pipe('stone',[x,6.16,z],[x,6.46,z],.242,.02,0x837d62,4);
    for(const dz of [-1,1]) {
      b.box('stone',x,2.31,z+dz*.558,.81,1.97,.103,0x504d43);
      b.box('plaster',x,2.33,z+dz*.621,.65,1.78,.051,0x93866c);
      for(const dx of [-1,1]) {
        b.box('stone',x+dx*.518,2.33,z+dz*.56,.127,2.22,.143,0x736e56);
        b.box('stone',x+dx*.546,4.46,z+dz*.566,.107,.79,.145,0x675947);
      }
      b.box('stone',x,4.47,z+dz*.613,.53,.53,.116,0x968567,0,0,Math.PI*.25);
      b.box('stone',x,4.47,z+dz*.698,.34,.34,.08,0x645843,0,0,Math.PI*.25);
      b.ball('stone',x,4.49,z+dz*.77,.16,.16,.057,0x948164,8);
    }
    for(let j=0;j<8;j++) {
      b.box('stone',x-s*(.27+.076*j),3.27+j*.099,z,.66,.112,.95,tint(0x786853,.67+r()*.48));
    }
    for(let j=0;j<24;j++) {
      const xx=x+(r()-.5)*1.54,zz=z+.77+r()*.03,yy=r()<.53?5.17:3.81;
      const len=.16+r()**2*1.34;
      b.curve('bark',[[xx,yy,zz],[xx+.03,yy-len*.37,zz+.08],[xx-.056,yy-len,zz+.07]],.01,0x445031,3,4);
      for(let i=0;i<9;i++) {
        const a=i*2.4;
        b.ball('leaf',xx+Math.sin(a)*.066,yy-i*len/9,zz+.08,.059,.097,.018,tint(0x576239,.55+r()*.73),5,.29,a*.35,Math.cos(a));
      }
    }
    const l=gateLamp(root,b,m,x,2.67,z+.79);lamps.push(l);
    for(const dir of [-1,1]) {
      const a=x+s*2.62;
      b.box('masonry',a,.53,z,4.1,1.2,.65,0x696553);
      b.box('stone',a,1.19,z,4.32,.19,.76,0x635e4c);
      b.box('stone',a,1.33,z,4.43,.09,.86,0x82735a);
      b.box('stone',a+dir*1.95,.74,z,.53,1.65,.86,0x79715e);
    }
  }
  b.box('stone',0,4.37,16,6.13,1.01,.67,0x796e5a);
  b.box('stone',0,4.955,16,6.43,.19,.89,0x93816b);
  b.box('stone',0,3.855,16,6.4,.16,.83,0x594f41);
  b.box('stone',0,5.11,16,6.13,.13,1.03,0x635e53);
  for(const side of [-1,1]) {
    const tex=lettering('DESA SUKAMAJU',{bg:'#313629',fg:'#f4e3bd',width:1536,height:221,size:.61});
    const sign=plaque(root,0,4.375,16+side*.345,5.84,.836,tex,side>0?0:Math.PI,false,false);
    sign.material.emissiveMap=tex;
    sign.material.emissive.setHex(0xd7aa7e).multiplyScalar(.127);
    b.box('wood',0,5.34,16+side*.3,6.41,.13,.9,0x685444,.41*side);
  }
  for(let j=0;j<32;j++) {
    b.pipe('roof',[-3.18+j*.206,5.54,16],[-3.18+j*.206,5.198,16.79],.107,.105,tint(0x885b42,.63+r()*.5),8,true);
    b.pipe('roof',[-3.18+j*.206,5.54,16],[-3.18+j*.206,5.198,15.21],.107,.105,0x77523d,8,true);
  }
  b.pipe('stone',[-3.33,5.56,16],[3.33,5.56,16],.127,.12,0x917460,8);
  // A raised stone crown and a hand-painted sunburst over the arch.
  b.box('stone',0,5.55,16,.69,.69,.74,0x7e7058,0,0,Math.PI*.25);
  b.ring('stone',0,5.55,16.39,.25,.052,0xaea084);
  b.ball('stone',0,5.55,16.404,.197,.197,.05,0x776553,12);
  b.finish(root,{name:'Sukamaju gate',lod:{origin:{x:0,z:16,hx:3.6},distances:[5,13]}});
  return root;
}

export function roadsides(parent,m,lamps) {
  const root=group(parent),b=new Batch(m),r=rng(3716);
  for(const s of [-1,1]) {
    for(let i=0;i<=18;i++) {
      const z=15.88+i*.693,x=s*(4.8+.3*r());
      b.pipe('wood',[x,-.16,z],[x+r()*.17,1.03+r()*.47,z],.065,.052,0x6f593a);
      if(i%3===1) b.pipe('wood',[x,-.11,z+.066],[x+.02,1.09,z+.16],.048,.041,0x817047);
    }
    for(const y of [.45,.91]) b.pipe('wood',[s*4.96,y,15.5],[s*4.96,y-.13,28.4],.037,.048,0x856f4d);
    const points=[[s*5.85,7.7,29],[s*3.65,7.5,13.54],[s*3.45,7.13,1],[s*4.4,6.9,-15]];
    for(const [x,h,z] of points) {
      b.pipe('stone',[x,-.12,z],[x,h,z],.118,.077,0x7f7965,8);
      b.box('metal',x,h-.3,z,1.47,.081,.12,0x352f27);
      for(const dx of [-.58,-.25,.25,.58]) b.pipe('metal',[x+dx,h-.29,z],[x+dx,h+.012,z],.064,.047,0x4c4841);
    }
    for(let j=0;j<3;j++) {
      const a=points[j],d=points[j+1];
      for(const dx of [-.58,-.25,.25,.58]) {
        b.curve('dull',[[a[0]+dx,a[1],a[2]],[(a[0]+d[0])/2+dx,(a[1]+d[1])*.5-.79-r()*.54,(a[2]+d[2])/2],[d[0]+dx,d[1],d[2]]],.013,0x191a17,4,12);
      }
    }
    if(s===1) {
      for(const [x,h,z] of points.slice(1,3)) {
        b.curve('metal',[[x,4.22,z],[x-.24,4.71,z],[x-.95,4.94,z],[x-1.65,4.96,z]],.043,0x39332a,6,7);
        b.pipe('metal',[x-1.62,4.83,z],[x-1.62,5.04,z],.259,.07,0x433b31,10);
        b.ball('bulb',x-1.62,4.78,z,.12,.078,.12,0xffc880,12);
        glow(root,m,x-1.62,4.72,z,5.33,0xff9f50,.48);
        lamps.push({x:x-1.62,y:4.49,z,color:0xffb767,power:24,mist:.76,weight:1.31,range:9});
      }
    }
  }
  for(const s of [-1,1]) for(let j=0;j<33;j++) {
    const z=-20+j*1.5;
    b.pipe('wood',[s*19.2,-.22,z],[s*19.2+r()*.172,1.3+r()*.46,z],.088,.068,0x615843);
    for(const h of [.46,1.15]) b.pipe('wood',[s*19,h,z-.01],[s*19,h-.027,z+1.52],.048,.049,0x6a604a);
  }
  for(const z of [-20.6,28.75]) {
    for(let j=-18;j<=18;j+=1.5) b.pipe('bark',[j,-.1,z],[j+r()*.23,1.27+r()*.27,z],.079,.078,0x6e5e43);
    for(const y of [.56,1.14]) b.pipe('wood',[-19,y,z],[19,y,z],.054,.054,0x726144);
  }
  // Incense, petals and the forbidden thread around the banyan.
  for(let j=0;j<3;j++) b.ring('cloth',TREE.x,1.55+j*.094,TREE.z,1.018+j*.013,.047,0x8d2015,Math.PI/2+.08,j*.08,.1,38);
  for(let i=0;i<9;i++) {
    const x=TREE.x+.43*r()-.18,z=TREE.z+1.49+r()*.3;
    b.pipe('wood',[x,.14,z],[x+r()*.08,.45+r()*.24,z],.008,.006,0xb47f40,4);
    b.ball('hot',x,.55,z,.011,.024,.011,0xff480e,5);
  }
  b.finish(root,{name:'Verge',lod:{origin:{x:0,z:2},distances:[2,8]}});
  return root;
}
