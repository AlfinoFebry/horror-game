import {Batch,V,pick,tint,TAU} from './mesh.js';
import {rng,clamp} from '../shared/world.js';
import {noise} from './materials.js';
import {tree,banana} from './forest.js';

const profile=[[0,.133],[.08,.18],[.174,.142],[.58,.161],[.694,.201],[.73,.191],[.81,.113],[.852,.099],[.88,.129],[.96,.076],[1,.014]];
function grave(b,x,z,height,color,r) {
  const lean=.031-r()*.062,rot=r()*.11;
  for(const [side,depth] of [[1,.082],[-1,-.082]]) {
    // Worn shoulders, chamfered crown and traces of damp moss.
    for(let i=1;i<profile.length;i++) {
      const [prev,w0]=profile[i-1],[top,w1]=profile[i];
      const low=.117+height*prev,high=.117+height*top;
      const pt=(yy,w,sgn,d)=>[x+w*sgn+lean*yy,yy,z+d+rot*w*sgn];
      const c=tint(color,.6+.38*r()+.24*top);
      b.quad('stone',pt(low,w0,-side,depth),pt(low,w0,side,depth),pt(high,w1,side,depth),pt(high,w1,-side,depth),c,w0*2,high-low);
      b.quad('stone',pt(low,w0,side,depth),pt(low,w0,side,-depth),pt(high,w1,side,-depth),pt(high,w1,side,depth),tint(color,.72),.164,high-low);
    }
  }
  b.box('stone',x,.173,z,.382,.164,.254,tint(color,.7),0,-rot);
  for(let i=0;i<14;i++) {
    const yy=.19+r()*.31,xx=x+(r()-.5)*.27;
    b.ball('stone',xx,yy,z+.079+(xx-x)*rot,.008+r()*.054,.009+r()*.046,.009,tint(0x596038,.52+r()*.48),5,0,0,r());
  }
}

function fern(b,x,y,z,r,size,level) {
  const fronds=level?9:5;
  for(let i=0;i<fronds;i++) {
    const a=i*2.42+r()*.36,s=Math.sin(a),c=Math.cos(a);
    const length=size*(.54+r()*.61),bend=r()*.62+.165;
    const color=pick(r,[0x718a42,0x42713e,0x567632,0x536e36]);
    const tip=(t,v=0)=>[x+s*t*length+c*v,y+length*(t*(1.3-bend)-t*t*.813)-Math.abs(v)*.436,z+c*t*length-s*v];
    const stem=Array.from({length:7},(_,j)=>tip(j/6));
    b.curve('leaf',stem,t=>length*.009*(1.012-t),0x8a974d,3,6);
    for(let j=0;j<(level?13:8);j++) {
      const t=.115+.809*(j/(level?13:8)),w=length*.143*Math.sin(t*3.119)**.814;
      for(const side of [-1,1]) {
        const end=tip(t+.152,side*w);
        b.quad('leaf',tip(t),tip(t+.051),tip(t+.123,side*w*.782),end,tint(color,.581+t*.543));
      }
    }
  }
}
export function cemetery(parent,m,level) {
  const r=rng(1618),b=new Batch(m),floor=new Batch(m);
  for(let j=0;j<20;j++) {
    const x=(j%7-3)*1.76-3.4,z=-16.3-Math.floor(j/7)*2.42;
    const color=pick(r,[0x697251,0x98927a,0x81755e,0x807856]);
    b.box('stone',x,.057,z,1.03,.18,1.89,tint(color,.57+r()*.41));
    for(const s of [-1,1]) {
      b.box('stone',x+s*.462,.162,z,.12,.063,1.854,tint(color,.91));
      b.box('stone',x,.165,z+s*.867,.917,.063,.101,tint(color,.82));
      grave(b,x,z+s*.684,.399+r()*.556,color,r);
    }
    for(let k=0;k<26;k++) b.ball('stone',x+(r()-.5)*.73,.166,z+(r()-.5)*1.06,.046*r()+.031,.034,.077,tint(0x54543f,.36+r()*.77),5,r(),r());
    if(j%3!==1) fern(floor,x+.467,.02,z+.81,r,.41+r()*.52,level);
  }
  // The public path remains clear. Plants overlap the far fence and grow
  // around the graves, with an opening in the centre toward the rising fog.
  for(const [x,z,h] of [[-2.16,-16.14,2.76],[3.85,-17.1,3.6],[-5.73,-18.91,2.98],[1.99,-21.47,3.12]]) banana(b,r,x,z,h);
  for(let j=0;j<9;j++) {
    const x=(j-4)*2.74+r()-.5;
    tree(b,r,x,-21.5-r()*2.94,7.6+r()*5.38,.107+r()*.27,1);
    fern(floor,x,.021,-20.56+r()*.78,r,1.74+r(),level);
  }
  for(let j=0;j<(level===0?9:26);j++) {
    const side=j%2===0?-1:1;
    fern(floor,.59+side*(1.11+r()*2.56),-.04,-12.26-2.61*r(),r,.26+r()*.55,level);
  }
  for(let j=0;j<(level?1100:486);j++) {
    const x=.7+(r()-.5)*8,z=-12.78+r()*5.41-2.6,shade=.33+.65*noise(x*3,z*3);
    const len=.038+r()*.106,rot=r()*TAU;
    const c=tint(pick(r,[0x887553,0xb88746,0x485124,0xa3773f,0x695837]),shade);
    const dx=Math.cos(rot)*len,dz=Math.sin(rot)*len;
    const y=-.011+r()*.032;
    floor.quad('leaf',[x-dx*.49,y,z-dz*.49],[x+dz*.22,y+.019,z-dx*.22],[x+dx*.64,y+.026,z+dz*.64],[x-dz*.22,y,z+dx*.22],c);
    if(j%4===0) floor.ball('stone',x,y,z,len*.45,len*.208,len*.36,tint(0x686454,shade),5,0,rot);
  }
  // Roots curling across the oldest graves. Narrow buttresses and hanging
  // tendrils break up the straight outlines of the path and the boundary.
  for(const side of [-1,1]) {
    const x=.58+side*2.41,z=side<0?-14.61:-16.89;
    const point=(t,off=0)=>[x+side*(.61*t+.145*Math.sin(t*5))+off,6.72*t,z+.53*t];
    b.curve('bark',Array.from({length:9},(_,i)=>point(i/8)),u=>.322-.142*u+Math.exp(-u*10)*.247,0x665c4a,12,26);
    const branch=[point(.402),[x-.23*side,3.67,z-.2],[x-side*1.07,4.36,z-.45],[x-side*2.67,4.72,z-.48]];
    b.curve('bark',branch,u=>.17-.111*u,0x6d6149,8,17);
    for(let j=0;j<11;j++) {
      const a=j*2.4,c=Math.cos(a),s=Math.sin(a),len=.63+r()*.82;
      b.curve('bark',[[x+.27*side+.231*c,1.59+r()*.53,z+.236*s+.18],[x+.28*c+.13*side,.62,z+.32*s],
        [x+c*.481,.135,z+.512*s],[x+c*.846,.054,z+.741*s],[x+c*len,-.02,z+len*s]],
        u=>.12-.081*u+.025*Math.sin(u*9),tint(0x66593a,.86+r()*.26),7,12);
    }
    for(let j=0;j<23;j++) {
      const xx=x-side*(.71+r()*1.81),y=4.29+(x-xx)*side*.143,zz=z-.27+r()*.15;
      const length=.36+r()**2*2.82;
      b.curve('bark',[[xx,y,zz],[xx+.083,y-.23,zz-.069],[xx-.047,y-length*.69,zz],[xx+.017,y-length,zz+.036]],u=>.011*(1-u*.93),0x635635,4,6);
      const width=.71+r()*.76;
      b.quad('branch',[xx+width,y,zz],[xx-width,y,zz],[xx-width,y-1.03,zz+.7],[xx+width,y-1.03,zz+.57],tint(0x779650,.6+.44*r()));
    }
  }
  const origin={x:-3,z:-18,hx:5.5,hz:3.5};
  b.finish(parent,{name:'Cemetery',lod:{origin,distances:[5,12]}});
  floor.finish(parent,{shadow:false,receive:true,name:'Cemetery floor',lod:{origin,distances:[5,9,19]}});
}
