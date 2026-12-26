import * as T from 'three/webgpu';
import {V,Batch,Scatter,group,canvas,tint,color,TAU,pick} from './mesh.js';
import {noise,fbm,windMaterial} from './materials.js';
import {rng,clamp,HOUSES,local,dist,TREE} from '../shared/world.js';

function leafCluster(seed,palm=false) {
  return canvas(512,512,(ctx,w,h)=>{
    const r=rng(seed);
    function leaf(x,y,angle,len,width,c) {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=c;
      ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(width,-len*.4,0,-len);ctx.quadraticCurveTo(-width*.78,-len*.63,0,0);ctx.fill();
      ctx.restore();
    }
    function branch(x,y,angle,len,depth) {
      const X=x+Math.sin(angle)*len,Y=y-Math.cos(angle)*len;
      ctx.strokeStyle=depth>1?'#685c39':'#827948';ctx.lineWidth=depth*1.5+.84;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
      if(depth>0) {
        for(let i=-1;i<=1;i++) {
          const f=.7+r()*.3;
          branch(x+(X-x)*f,y+(Y-y)*f,angle*.89+i*(.61+r()*.27)+r()*.38-.19,len*(.52+r()*.33),depth-1);
        }
      } else {
        for(let j=0;j<16;j++) {
          const f=r()*1.3;
          const c=pick(r,['#89966a','#8a9253','#586244','#8fa266','#cfcc91','#bad38b','#b5c481']);
          leaf(x+f*(X-x),y+(Y-y)*f,angle+(j%2?1:-1)*(.2+1.39*r()),13+r()*25,7+r()*11,c);
        }
      }
    }
    if(!palm) {
      for(let i=0;i<5;i++) branch(256,509,(i-2)*.31,70+r()*62,3);
    } else {
      ctx.beginPath();ctx.moveTo(256,515);ctx.lineTo(256,18);
      ctx.strokeStyle='#babc79';ctx.lineWidth=5;ctx.stroke();
      for(let j=0;j<88;j++) {
        const f=j/88;
        for(const s of [-1,1]) {
          const len=(.19+.81*Math.sin(Math.PI*(f*.87+.115)))*(154+r()*92);
          leaf(256,500-f*465,s*(1.12-.42*f+r()*.25),len,6+r()*16,pick(r,['#b0c66f','#d4de99','#80916a','#b0bd89']));
        }
      }
    }
  });
}

export function plants(m) {
  m.branch=windMaterial(leafCluster(52),m.clock,.072);
  m.frond=windMaterial(leafCluster(10,true),m.clock,.084);
  m.blade=windMaterial(canvas(128,256,(ctx,w,h)=>{
    const r=rng(643);
    for(let i=0;i<43;i++) {
      const x=r()*w,tx=x+r()*51-25,ty=r()*191;
      ctx.beginPath();ctx.moveTo(x-3,259);ctx.quadraticCurveTo(x-3,ty+28,tx,ty);ctx.quadraticCurveTo(x+3,ty+59,x+2,259);
      ctx.fillStyle=pick(r,['#b1c670','#d4d095','#81935d','#acb164']);ctx.fill();
    }
  }),m.clock,.039);
  m.blade.userData.noShadow=true;
}

const leafTints=[0x658556,0x556d47,0x7a9058,0x62794c,0x7e924f];
function crown(b,r,x,y,z,size,n) {
  for(let i=0;i<n;i++) {
    const a=r()*TAU,tilt=r()*.92+.19,L=(.69+r()*.53)*size;
    const start=V(x,y,z),end=V(x+Math.sin(a)*L*Math.sin(tilt),y+L*Math.cos(tilt),z+Math.cos(a)*L*Math.sin(tilt));
    const edge=V(Math.cos(a)*L*.7,0,-Math.sin(a)*L*.7);
    const c=tint(pick(r,leafTints),.74+r()*.54);
    b.quad('branch',start.clone().sub(edge).toArray(),start.add(edge).toArray(),end.clone().add(edge).toArray(),end.sub(edge).toArray(),c);
  }
}
export function tree(b,r,x,z,H=9,R=.34,depth=2,ancient=false) {
  const base=V(x,-.24,z),rake=r()*TAU;
  function limb(start,dir,len,w,d) {
    const v=dir.clone().normalize();
    const mid=start.clone().addScaledVector(v,len*.5);mid.x+=w*(r()-.5);mid.z+=w*(r()-.5);
    const end=start.clone().addScaledVector(v,len);
    const c=tint(ancient?0x807157:0x635b4b,.72+r()*.36);
    b.pipe('bark',start,mid,w,w*.83,c,d>0?9:5,true);
    b.pipe('bark',mid,end,w*.85,w*.53,c,d>0?9:5,true);
    if(ancient&&d>=1) {
      for(let j=0;j<5;j++) {
        const a=j*1.27,ofs=V(Math.cos(a),0,Math.sin(a));
        b.curve('bark',[start.clone().addScaledVector(ofs,w*.92),mid.clone().addScaledVector(ofs,w*.83),end.clone().addScaledVector(ofs,w*.48)],f=>w*(.195-.128*f),tint(c,1.11),5,6);
      }
    }
    if(d>0) {
      const count=d===depth?(ancient?6:4):3;
      const phase=r()*TAU;
      for(let j=0;j<count;j++) {
        const a=j*TAU/count+phase+.55*r();
        const rise=.19+r()*.97;
        const vec=V(Math.cos(a),rise,Math.sin(a)).addScaledVector(v,.66);
        limb(end.clone().lerp(mid,j===0?0:r()*.74),vec,len*(.55+r()*.45),w*(.35+r()*.21),d-1);
      }
    } else crown(b,r,end.x,end.y-.26,end.z,Math.max(1.5,len*1.2),depth>1?4:3);
    if(ancient&&d<depth) {
      for(let i=0;i<4;i++) {
        const a=mid.clone().lerp(end,r());
        const len=Math.min(a.y-.1,.9+r()*5.7);
        b.curve('bark',[a,a.clone().add(V(.17,-len*.21,-.04)),a.clone().add(V(.12,-len*.63,.1)),a.clone().add(V(-.11,-len,0))],f=>.028*(1-.84*f),0x544730,4,6);
      }
    }
  }
  limb(base,V(Math.sin(rake)*.19,1,Math.cos(rake)*.14),H*.48,R,depth);
  if(depth>=2) {
    for(let j=0;j<(ancient?16:6);j++) {
      const a=j*2.4+r()*.5,len=R*(1.5+2.4*r());
      const root=V(x+Math.cos(a)*len,-.09,z+Math.sin(a)*len);
      b.curve('bark',[V(x,R*(1.2+r()),z),V(x+Math.cos(a)*R,R*.47,z+Math.sin(a)*R),root],u=>R*(.44-.39*u),0x53483a,6,6);
    }
  }
}

function coconut(b,r,x,z,H) {
  const lean=V((r()-.5)*3,H,(r()-.5)*2.7);
  const p=V(x,-.12,z);
  const tip=t=>p.clone().addScaledVector(lean,t).add(V(Math.sin(t*3)*.74,0,0));
  const end=tip(1);
  const count=Math.round(H*4);
  // One continuous skin around the bent trunk. Raised leaf scars weather
  // to a pale grey on one edge and collect rain in the narrow groove.
  const tones=Array.from({length:count},()=>.74+.27*r());
  const radial=H>12?10:13;
  b.grid('bark',radial,count*4,(u,t)=>{
    const a=u*TAU,band=t*count,along=band%1,line=Math.round(band*4)%4;
    const scar=.64+.24*Math.cos(a*3+band*.35);
    const age=noise(u*6,t*H*3);
    const rad=.176-t*.088+.071*Math.exp(-t*21)+.014*(age-.39)+[.012,.004,-.001,-.006][line]*scar;
    const point=tip(t);
    const shade=tones[Math.min(count-1,Math.floor(band))]*(.67+.47*age)*[1.16,.96,.92,.64][line];
    return [point.x+rad*Math.sin(a),point.y+.027*Math.sin(a*2+band*.38)+.011*Math.cos(a+along),point.z+rad*Math.cos(a),
      tint(t<.07?0x5e6546:0x716550,shade),u*.99,t*H];
  });
  for(let j=0;j<18;j++) {
    const a=j*2.4,rise=.4+r()*1.2,L=2.8+r()*2.7;
    const cc=tint(0x536c40,.61+r()*.62);
    b.grid('frond',9,2,(u,v)=>{
      const width=(v-.5)*L*.58;
      const y=end.y+L*(u*rise-u*u*(j<8?1.25:.73))-.59*Math.abs(width);
      return [end.x+Math.cos(a)*L*u+Math.sin(a)*width,y,end.z+Math.sin(a)*L*u-Math.cos(a)*width,cc,v,u];
    });
  }
}
export function banana(b,r,x,z,H=2.8) {
  const top=V(x+r()*.36-.18,H,z+r()*.4-.2);
  b.pipe('bark',[x,-.16,z],top,.14,.079,0x92a364,7);
  for(let i=0;i<10;i++) {
    const a=2.4*i+.26*r(),L=(.46+r()*.66)*H,rise=(i*.124+.34)*L;
    const c=tint(pick(r,[0x48732e,0x51733d,0x879c4a,0x34603c,0x6e8943]),.68+r()*.48);
    const end=i===9?.1:1;
    const point=(u,v,split=1)=>{
      const width=v*L*.143*Math.pow(Math.max(0,Math.sin(u*Math.PI)),.58)*split;
      const y=top.y+u*rise-L*.928*u*u*end-.46*Math.abs(width)+Math.sin(u*8)*width*.29;
      return [top.x+Math.cos(a)*L*u*end+Math.sin(a)*width,y,top.z+Math.sin(a)*L*u*end-Math.cos(a)*width];
    };
    b.curve('leaf',Array.from({length:6},(_,n)=>point(n/5,0)),f=>.018*(1-.8*f),0x91a754,4,9);
    for(const side of [-1,1]) {
      const cuts=Array.from({length:19},()=>r()<.18?.3+r()*.52:.91+.11*r());
      b.grid('leaf',18,4,(u,v,j)=>{
        const pt=point(u,side*v,v>0?cuts[j]:1);
        return [...pt,tint(c,(.91+.055*Math.sin(2.5*j)+.17*u)*(v===0?1.27:1))];
      },side<0);
    }
  }
}

function undergrowth(b,r,x,z,size,rich) {
  for(let j=0;j<(rich?8:4);j++) {
    const a=j*2.4+r()*.5,L=size*(.34+r()*.7),rise=.4+r()*.9;
    const c=tint(pick(r,leafTints),.52+r()*.72);
    const kind=rich&&j%3===1?'frond':'leaf';
    b.grid(kind,rich?6:3,2,(u,v)=>{
      const w=(v-.5)*L*(kind==='frond'?.48:.26*Math.pow(Math.max(0,Math.sin(u*Math.PI)),.82));
      return [x+Math.cos(a)*u*L+Math.sin(a)*w,L*(rise*u-.67*u*u+u*.25)-Math.abs(w)*.56,
        z+Math.sin(a)*u*L-Math.cos(a)*w,tint(c,.42+u*.63+(v===.5?.2:0)),v,u];
    });
  }
}
function grass(b,r,x,z,size) {
  const c=tint(0x809450,.53+r()*.62);
  for(let j=0;j<2;j++) {
    const a=r()*3.14,dx=Math.cos(a)*size*.59,dz=Math.sin(a)*size*.59;
    const lean=(j?1:-1)*size*.33,tip=size*(.74+r()*.31);
    b.quad('blade',[x-dx,-.047,z-dz],[x+dx,-.047,z+dz],[x+dx*1.14+lean,tip,z+dz*1.16],[x-dx*1.14+lean,tip*.81,z-dz*1.16],c);
  }
}

export function villageForest(parent,m,level) {
  const root=group(parent),r=rng(45611);
  const hero=new Scatter(m,11);
  tree(hero.at(TREE.x,TREE.z),r,TREE.x,TREE.z,10.4,.91,2,true);
  for(const [x,z,h,w] of [[-6.8,20,10.4,.65],[6.7,20.9,9.2,.42],[-5.1,14,12,.53],[5.7,14.3,10.4,.26],
    [-4.6,25.1,13,.67],[10.35,14.8,12,.72],[-2.7,-12.4,9.7,.46],[2.9,-14.8,9,.25]]) tree(hero.at(x,z),r,x,z,h,w);
  for(const [x,z,h] of [[-4.3,15.4,8.4],[6.4,17.6,10],[-14,12,10],[12.4,5,8.7],[5.73,-.4,8.4],[-3.82,-.77,9.3],
    [1.8,-14,10],[-1.74,-16,12],[-10.4,-14.2,9.75]]) coconut(hero.at(x,z),r,x,z,h);
  for(const [x,z,h] of [[-5.17,19.3,2.54],[5.47,18.6,2.84],[-5.7,17,3.3],[6.9,19.26,3.6],
    [4.96,14.6,2.49],[-4.56,13.27,3.54],[3.1,.08,1.59],[-3.29,.32,1.62],[15.6,9.4,3.01],[-15.4,1.4,2.8],
    [15.76,-3.17,3.24],[-3.19,-15.41,1.89]]) banana(hero.at(x,z),r,x,z,h);
  hero.finish(root,[5,13.5],{name:'Canopy'});
  const forestCount=[64,96,134,178][level];
  for(let k=0;k<6;k++) {
    const batch=new Batch(m);
    for(let i=0;i<forestCount/6;i++) {
      const a=(k+r())*TAU/6,rad=22+r()*18;
      const x=rad*Math.sin(a),z=5+rad*1.25*Math.cos(a);
      if(r()<.16) coconut(batch,r,x,z,8+r()*10);
      else tree(batch,r,x,z,7.1+r()*14,.12+r()*.61,1);
      if(i%2===0) crown(batch,r,x,.7+r()*3,z,4.1,4);
    }
    const angle=(k+.5)*TAU/6;
    const origin={x:30*Math.sin(angle),z:5+37.5*Math.cos(angle)};
    batch.finish(root,{shadow:false,name:'Jungle',lod:{origin,distances:[8,19]}});
  }
  const scatter=new Scatter(m,14);
  const clear=(x,z)=>{
    if(Math.abs(x)<(z>12?3:2.48)) return false;
    for(const h of HOUSES) {
      const p=local(h,{x,z});
      if(Math.abs(p.x)<h.w/2+.55&&Math.abs(p.z)<h.d/2+1.9) return false;
    }
    return true;
  };
  for(let i=0;i<[1500,2500,3400,5000][level];i++) {
    const x=(r()-.5)*44,z=-22+r()*52;
    if(!clear(x,z)) continue;
    const floor=scatter.at(x,z),thick=Math.abs(x)>16||z>13||z< -16;
    if(i%9===0) undergrowth(floor,r,x,z,(.32+r())*(thick?1.19:.72),level>0&&i%3===0);
    else grass(floor,r,x,z,(.18+r()*.7)*(thick?1:.51));
  }
  for(let i=0;i<220;i++) {
    const side=i%2===0?1:-1,z=12+r()*15,x=side*(2.8+r()*2.72);
    if(!clear(x,z)) continue;
    const floor=scatter.at(x,z);
    if(i%4===0) undergrowth(floor,r,x,z,.44+r()*1.11,level>0);
    else grass(floor,r,x,z,.25+r()*.77);
  }
  scatter.finish(root,[4,11,26],{shadow:false,receive:true,name:'Undergrowth'});
  return root;
}

// Delegate the route's cross-section to the shared driving model.
export function mountainTrees(b,r,begin,end,road,level) {
  for(const side of [-1,1]) {
    const xy=(s,off)=>{
      const a=road(s);return a.center+side*(a.outer+off);
    };
    for(let k=0;k<(level===0?10:level===3?24:16);k++) {
      const s=begin+(end-begin)*r(),x=xy(s,1.65+r()*12);
      tree(b,r,x,-s,7+r()*11,.18+r()*.52,1);
      crown(b,r,x,.31+r()*1.3,-s,2.9,4);
    }
    for(let j=0;j<(level===0?52:level===3?137:94);j++) {
      const s=begin+(end-begin)*r(),x=xy(s,.33+r()*4.76);
      if(j%11===0)undergrowth(b,r,x,-s,.69+r()*1.2,level>0);
      else grass(b,r,x,-s,.22+r());
    }
    const s=begin+r()*(end-begin);
    if(r()<.88)banana(b,r,xy(s,1.9+r()*1.53),-s,2.43+r()*1.55);
    for(let i=0;i<6;i++) {
      const s=begin+(end-begin)*r(),a=road(s);
      if(a.gap>4.6)grass(b,r,a.center+side*(a.inside-.85)*r(),-s,r()*.92+.3);
    }
  }
}
