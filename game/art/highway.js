import * as T from 'three/webgpu';
import {group,Batch,plaque,TAU,tint,canvas,grain} from './mesh.js';
import {mountainTrees,tree,banana} from './forest.js';
import {glow} from './materials.js';
import {lettering} from './landmarks.js';
import {rng,clamp,forks} from '../shared/world.js';
import {roadAt,roadCenter,roadPosts,forksAt,grade,elevation,GATE,BEGIN,STRIP} from '../shared/road.js';

function followGrade(b) {
  // Bend vertices only once, in the same coordinate system as the tyres.
  for(const v of b.buffers.values()) {
    for(let n=0;n<v.pos.length;n+=3) {
      const s=-v.pos[n+2];
      v.pos[n+1]+=elevation(s);
      v.norm[n+2]+=v.norm[n+1]*grade(s);
    }
  }
}
const edge=(s,side,offset=0)=>{
  const a=roadAt(s);return a.center+side*(a.outer+offset);
};
function roadbed(b,r,start,end) {
  const divisions=Math.ceil((end-start)*1.8);
  b.grid('stone',divisions,14,(u,v)=>{
    const s=start+(end-start)*u,a=roadAt(s),x=(v-.5)*64;
    const bank=clamp((Math.abs(x)-a.outer-1.16)/8);
    return [a.center+x,-.048+bank*(.11+Math.sin(s*.09+x*.65)*.18+1.93*bank),-s,tint(0x675941,.64+bank*.33+.17*r()),x*.68,s*.52];
  },true);
  for(const side of [-1,1]) {
    // Each half of the road opens around a raised island, with no doubled
    // planes, so the centre seam stays clean from windscreen to rear mirror.
    b.grid('tar',divisions,10,(u,v)=>{
      const s=start+(end-start)*u,a=roadAt(s);
      const x=a.center+side*(a.inside+(a.outer-a.inside)*v);
      const water=Math.sin(2.14*s+x*7)*.053;
      const rut=Math.exp(-Math.pow((v-.62)*6,2))+.54*Math.exp(-Math.pow((v-.19)*8,2));
      const paint=tint(0x635f57,(.85+.17*r()+water)*(1-rut*.19)*(v>.97?.71:1));
      return [x,.003-.016*v,-s,paint,x,s];
    },side>0);
    b.grid('stone',divisions,3,(u,v)=>{
      const s=start+(end-start)*u;
      const x=edge(s,side,1.12*v);
      return [x,-.013-.016*v,-s,tint(0x857d6a,.67+.32*r()),x,s];
    },side>0);
    b.grid('plaster',divisions,1,(u,v)=>{
      const s=start+(end-start)*u;
      const x=edge(s,side,-.28+.096*v);
      return [x,.002,-s,tint(0xdddcc0,.64+.32*r()),s,0];
    },side>0);
    for(let i=0;i<end-start;i++) {
      const s=start+i,e=s+1,a=roadAt(s);
      if(a.inside>.05&&roadAt(e).inside>.05) {
        const curb=(p,d)=>{const a=roadAt(p);return [a.center+side*(a.inside+d),.016,-p];};
        b.quad('plaster',curb(s,.034),curb(e,.034),curb(e,.148),curb(s,.148),0xd3c58f);
        b.beam('stone',curb(s,-.24),curb(e,-.24),.26,.29,i%4<2?0x363a36:0xa69d78);
      }
      if(i%3===0) {
        const px=edge(s,side,.66);
        b.box('metal',px,.355,-s,.097,.842,.123,0x585c53);
        b.box('dull',px,.79,-s,.112,.205,.123,0x343937);
        b.box('ink',px,.799,-s+.064,.066,.102,.01,side===1?0xd38748:0xcad5b6);
        b.box('ink',px,.799,-s-.064,.066,.102,.01,0x912c13);
        for(const y of [.466,.638]) {
          const x=edge(s,side,.723),xx=edge(s+3,side,.723);
          b.beam('metal',[x,y,-s],[xx,y,-s-3],.066,.176,0x797870);
          b.beam('metal',[x-.042*side,y+.064,-s],[xx-.042*side,y+.064,-s-3],.022,.036,0x9e9d94);
        }
      }
    }
    for(let i=0;i<91;i++) {
      const s=start+r()*(end-start),x=edge(s,side,r()-.19),size=.015+r()*.061;
      b.ball('stone',x,-.011,-s,size,size*.39,size*1.44,tint(0x846d58,.66+.53*r()),4,0,r()*6);
    }
  }
  for(let s=start;s<end;s++) {
    const a=roadAt(s),next=roadAt(s+1);
    if(a.gap<.62&&next.gap<.62&&(s+400)%5<2) {
      const x=a.center,xx=next.center;
      b.quad('plaster',[x-.057,.018,-s],[x+.057,.018,-s],[xx+.057,.018,-s-1],[xx-.057,.018,-s-1],tint(0xeacfa4,.65+r()*.3));
    }
    if(a.gap>.66&&a.gap<3&&s%2===0)for(const side of [-1,1]) {
      const xi=roadCenter(s),xe=roadCenter(s-1)+side*Math.min(1.8,a.gap*.77);
      b.quad('plaster',[xi,.021,-s],[xi,.021,-s+.16],[xe,.021,-s+1.16],[xe,.021,-s+1],0xcabc8b);
    }
    if(a.inside>.48) {
      b.box('stone',a.center,.016,-s-.5,2*a.inside-.39,.14,1.11,0x49402e);
    }
    for(let j=0;j<3;j++) {
      const x=a.center+(r()-.5)*2*a.outer;
      if(Math.abs(x-a.center)<a.inside)continue;
      const l=.045+r()*.121;
      b.ball('dull',x,.01,-s-r(),.027,.005,l,tint(0x8b6134,.41+r()*.61),4,0,r()*TAU);
    }
  }
}
function direction(text,side) {
  return canvas(896,231,(ctx,w,h)=>{
    ctx.fillStyle='#223b30';ctx.fillRect(0,0,w,h);ctx.lineWidth=6;
    ctx.strokeStyle='#ede2b6';ctx.strokeRect(8,8,w-16,h-16);ctx.fillStyle='#fff0d1';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 100px Arial';
    ctx.fillText(text.toUpperCase(),w*.5-side*72,h*.52,w-210);
    ctx.save();ctx.translate(side>0?w-91:91,h*.5);ctx.scale(side,1);
    ctx.lineJoin='round';ctx.lineWidth=23;ctx.beginPath();ctx.moveTo(-55,0);ctx.lineTo(49,0);
    ctx.moveTo(1,-50);ctx.lineTo(51,0);ctx.lineTo(1,51);ctx.stroke();ctx.restore();
    const r=rng(2871);
    for(let i=0;i<900;i++){ctx.fillStyle='rgba(36,26,9,'+r()*.31+')';ctx.fillRect(r()*w,r()*h,2+r()*5,1+r()**6*44);}
    grain(ctx,w,h,28);
  });
}
function roadSigns(parent,b,p,m,sets) {
  const {x,z,side,index}=p,y=elevation(-z);
  const a=group(parent,x,y,z,-.165*side);
  const local=new Batch(m);
  local.pipe('wood',[0,-.08,0],[0,3.19,0],.106,.085,0x89735d,10);
  for(let i=0;i<2;i++)local.box('metal',0,2.1+.61*i,.091,3.54,.097,.118,0x686862);
  local.box('wood',0,2.4,.176,3.57,.983,.094,0x5e4e31);
  for(const yy of [.49,.78,1.07])local.pipe('plaster',[0,yy,0],[0,yy+.137,0],.116,.109,0xe4d4a2,10);
  local.finish(a,{name:'Wayfinding'});
  const add=(n,escape)=>{
    const face=plaque(a,0,2.4,.228,3.48,.886,direction(forks[n][side===1?1:0],side),0,false,false);
    face.material.emissiveMap=face.material.map;
    face.material.emissive.setRGB(.33,.32,.28);
    sets.push({face,escape,index,side});
  };
  add(index,false);if(index===2)add(3,true);
  if(index===0&&side<0) {
    for(let i=0;i<9;i++)b.curve('cloth',[[x,1.93,z+.1],[x+Math.sin(i*3.48)*.43,1.63,z+.27],
      [x+Math.sin(i*3.48)*.61,.99+.37*Math.sin(i),z+.42]],u=>.036*(1-u*.9),0xffc632,4,6);
  }
  if(index===2&&side===1) {
    const sap=new Batch(m);
    for(let i=0;i<14;i++) {
      const x=.9*Math.sin(i*12.1);
      sap.pipe('car',[x,2.36,.235],[x,1.74+.35*Math.sin(i),.239],.017,.006,0x6e211b);
    }
    const marks=group(a);sap.finish(marks,{name:'Sap'});sets.push({marks});
  }
}
function overhead(b,s,lights,parent,m) {
  const x=edge(s,-1,1.2),last=edge(s-24,-1,1.2);
  b.pipe('stone',[x,-.25,-s],[x,7.2,-s],.151,.083,0xa3a18c,9);
  b.box('metal',x,6.83,-s,1.27,.077,.098,0x645a42);
  for(const w of [-.53,.04,.54]) {
    b.pipe('dull',[x+w,6.83,-s],[x+w,7.14,-s],.047,.073,0x3c3e3a);
    b.curve('dull',[[x+w,7.14,-s],[(x+last)*.5+w,6.21,12-s],[last+w,7.14,24-s]],.014,0x151b1b,4,12);
  }
  if(s%48!==12)return;
  b.curve('metal',[[x,5.06,-s],[x+.62,5.63,-s],[x+1.97,5.9,-s],[x+2.3,5.81,-s]],.047,0x6d6956,6,9);
  b.ball('metal',x+2.3,5.76,-s,.37,.149,.231,0x696351,12);
  b.ball('bulb',x+2.3,5.69,-s,.307,.093,.201,0xffb468,10);
  const y=5.51+elevation(s);
  glow(parent,m,x+2.3,y+.12,-s,3.41,0xff8f43,.66);
  lights.push({x:x+2.3,z:-s,y,power:23,range:12.1,color:0xffaa5d,mist:.4});
}
function gateway(parent,m,lights) {
  const root=group(parent,roadCenter(GATE),elevation(GATE),-GATE),b=new Batch(m);
  for(const side of [-1,1]) {
    const x=4.65*side;
    b.box('masonry',x,2,0,.83,4,1.04,0x894f34);
    for(let i=0;i<5;i++)b.box('stone',x,.48*i,0,1.49-i*.17,.34,1.66-i*.149,0x65574a);
    b.box('metal',x,2.87,.65,.529,.93,.48,0x574027);
    b.box('bulb',x,2.86,.895,.41,.79,.06,0xffb866);
    glow(root,m,x,2.86,1.11,3.15,0xff953d,.78);
    lights.push({x:x+root.position.x,z:1.12-GATE,y:2.86+root.position.y,color:0xffa951,power:12,mist:.41,range:10});
    for(let i=0;i<4;i++)b.box('wood',x,4+i*.164,0,1.14+i*.32,.168,1.33+i*.259,0x7c4e2c);
    b.box('roof',0,5.03,.559*side,12.6,.164,1.44,0x7c4733,.49*side);
    for(let i=0;i<2;i++) {
      const px=side*(4.3+2*i),z=-14-i*8;
      b.box('wood',px,1.3,z,4,2.5,5,0x784e34);
      b.box('roof',px,2.67,z,5.1,.42,6.13,0x4d3327);
      b.box('ink',px,1.51,z+2.515,1.26,.9,.08,0xef9448);
    }
  }
  b.box('wood',0,4.16,0,9.5,1.1,.76,0x523920);
  for(let i=-12;i<=12;i++)b.pipe('bark',[i*.303,0,GATE-STRIP],[i*.303,.161,GATE-STRIP+.104],.081,.007,0x92693e,7);
  b.finish(root,{name:'Village approach'});
  plaque(root,0,4.16,.39,7.49,1.04,lettering('DESA SUKAMAJU',{fg:'#ead7a8',bg:'#492f20',size:.65}),0,true,false);
}
export function highway(parent,m,level) {
  const lights=[],signs=[],r=rng(1778);
  if(!m.tar) {
    m.tar=m.road.clone();m.tar.roughness=.876;m.tar.metalness=.043;
    m.tar.normalScale=new T.Vector2(.47,.47);
  }
  const far=[52,62,73,83][level];
  for(let first=-24;first<447;first+=24) {
    const b=new Batch(m),plants=new Batch(m);
    const end=first+24,s=first+12;
    const lod={origin:{x:roadCenter(s),z:-s,hz:12,hx:13},distances:[10,27,far]};
    roadbed(b,r,first,end);
    mountainTrees(plants,r,first,end,roadAt,level);
    if(s>0&&s<GATE)overhead(b,s,lights,parent,m);
    for(const p of roadPosts) {
      if(-p.z<first||-p.z>=end)continue;
      const {x,z}=p;
      if(p.kind==='sign')roadSigns(parent,b,p,m,signs);
      else if(p.kind==='tree') {
        tree(plants,r,x,z,12.6,p.r,1);
        if(p.side===undefined)banana(plants,r,x+.54,z-.7,3.39);
      } else if(p.kind==='rock') {
        b.ball('stone',x,.34,z,p.r,p.r*1.25,p.r,0x695f50,10,0,r(),.17);
      } else {
        b.pipe('metal',[x,0,z],[x,1.63,z],.093,.073,0x57564a,8);
        b.box('metal',x,1.213,z,.873,.731,.164,0x191c16);
        for(const side of [-1,1])for(const dy of [-1,1]) {
          b.box('ink',x+side*.17,1.213+dy*.128,z+.09,.112,.37,.033,0xe5a444,0,0,side*dy*.72);
        }
      }
    }
    followGrade(b);followGrade(plants);
    b.finish(parent,{name:'Mountain pass',lod});
    plants.finish(parent,{shadow:false,name:'Roadside forest',lod});
  }
  gateway(parent,m,lights);
  const block=group(parent,roadCenter(forksAt[2]+34,1),elevation(forksAt[2]+34),-forksAt[2]-34),wall=new Batch(m);
  wall.box('masonry',0,2.7,0,6.4,5.45,.4,0x805b45);wall.finish(block);
  return (d,p,driver,walking)=>{
    for(const entry of signs) {
      if(entry.marks){entry.marks.visible=!d.escape;continue;}
      const {face,escape,index,side}=entry;
      face.visible=escape===d.escape;
      if(face.visible)face.material.emissiveIntensity=walking?.66:p.handLamp===side?2.35:d.lights?1:.22;
    }
    // The false barrier dissolves at close range. The rear-view hint gives
    // passengers a way to warn a driver before deciding where to steer.
    block.visible=d.escape&&d.finalLie&&driver&&d.pos<forksAt[2]+23;
    const near=(walking?p:d).z;
    return lights.filter(l=>Math.abs(l.z-near)<27);
  };
}
