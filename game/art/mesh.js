import * as T from 'three/webgpu';
import { rng, clamp } from '../shared/world.js';
import { primitivePatch,buildRanges } from './detail.js';

export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const TAU=Math.PI*2;
export const color=c=>c?.isColor?c:new T.Color(c);
export const tint=(c,v)=>color(c).clone().multiplyScalar(v);
export const pick=(r,a)=>a[Math.floor(r()*a.length)];

// Keep foliage and gravel batched by material, but within a small world
// region. Culling or decimating a distant field must not affect nearby feet.
export class Scatter {
  constructor(materials,size=14) {
    this.materials=materials;this.size=size;this.cells=new Map();
  }
  at(x,z) {
    const s=this.size,i=Math.round(x/s),j=Math.round((z-4)/s),key=i*128+j;
    if(!this.cells.has(key))this.cells.set(key,{
      origin:{x:i*s,z:j*s+4,hx:s*.5,hz:s*.5},batch:new Batch(this.materials)
    });
    return this.cells.get(key).batch;
  }
  finish(parent,distances,options) {
    for(const {batch,origin} of this.cells.values())batch.finish(parent,{...options,lod:{origin,distances}});
    this.cells.clear();
  }
}
export function group(parent,x=0,y=0,z=0,ry=0) {
  const g=new T.Group();
  g.position.set(x,y,z);g.rotation.y=ry;
  if(parent) parent.add(g);
  return g;
}
export function mesh(parent,geo,mat,x=0,y=0,z=0,shadow=true) {
  const m=new T.Mesh(geo,mat);
  m.position.set(x,y,z);
  m.castShadow=shadow && !mat.transparent&&!mat.isMeshBasicMaterial;
  m.receiveShadow=shadow;
  parent.add(m);return m;
}
export function canvas(w,h,draw,srgb=true) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c);
  if(srgb) tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}
export function plaque(root,x,y,z,w,h,tex,ry=0,lit=false,transparent=true) {
  const mat=lit?new T.MeshBasicMaterial({map:tex,transparent,side:T.DoubleSide,depthWrite:!transparent}):
    new T.MeshStandardMaterial({map:tex,roughness:.84,transparent,side:T.DoubleSide,depthWrite:!transparent});
  const m=mesh(root,new T.PlaneGeometry(w,h),mat,x,y,z,false);
  m.receiveShadow=!lit;
  m.rotation.y=ry;return m;
}
export function grain(ctx,w,h,amount,seed=123) {
  const rand=rng(seed),img=ctx.getImageData(0,0,w,h),p=img.data;
  for(let i=0;i<p.length;i+=4) {
    const n=(rand()+rand()-1)*amount;
    p[i]+=n;p[i+1]+=n;p[i+2]+=n;
  }
  ctx.putImageData(img,0,0);
}

const primitiveCache=new Map();
const getPrimitive=(key,make)=>{
  if(!primitiveCache.has(key)) primitiveCache.set(key,make());
  return primitiveCache.get(key);
};
const axisY=V(0,1,0),v=V(),p=V(),n=V(),q=new T.Quaternion(),euler=new T.Euler(),tmp=new T.Matrix4();
const normalMatrix=new T.Matrix3(),scale=V();
const cache=new Map();
function rgb(c) {
  if(c?.isColor) return c;
  if(cache.has(c)) return cache.get(c);
  const result=new T.Color(c);
  if(cache.size<1500) cache.set(c,result);
  return result;
}

// One indexed vertex stream per material per chunk. UV density is specified
// in metres. The small objects in a house don't each require a draw call.
export class Batch {
  constructor(materials,seed=15) {
    this.mat=materials;
    this.buffers=new Map();
    this.random=rng(seed);
  }
  buffer(kind) {
    if(!this.buffers.has(kind)) this.buffers.set(kind,{pos:[],uv:[],norm:[],color:[],idx:[],patches:[]});
    return this.buffers.get(kind);
  }
  add(kind,geo,matrix,col=0xffffff,uvx=1,uvy=1,box=undefined,shade=0) {
    const b=this.buffer(kind),base=b.pos.length/3;
    const {position:ps,normal:ns,uv:uvs,color:colors}=geo.attributes,idx=geo.index;
    normalMatrix.getNormalMatrix(matrix);
    const c=rgb(col),u0=this.random()*5,v0=this.random()*5;
    for(let i=0;i<ps.count;i++) {
      p.fromBufferAttribute(ps,i).applyMatrix4(matrix);
      n.fromBufferAttribute(ns,i).applyNormalMatrix(normalMatrix);
      b.pos.push(p.x,p.y,p.z);b.norm.push(n.x,n.y,n.z);
      const f=shade?1-(1-n.y)*.5*shade:1;
      if(colors) b.color.push(c.r*f*colors.getX(i),c.g*f*colors.getY(i),c.b*f*colors.getZ(i));
      else b.color.push(c.r*f,c.g*f,c.b*f);
      if(box) {
        const side=Math.floor(i/8);
        let u=(side===0?box.z:box.x)*(uvs.getX(i)-.5), vv=(side===1?box.z:box.y)*(uvs.getY(i)-.5);
        if((kind==='wood'||kind==='bark')&& (side===1?box.z:box.y)>(side===0?box.z:box.x)) [u,vv]=[vv,u];
        b.uv.push(u+u0,vv+v0);
      } else b.uv.push(uvs?uvs.getX(i)*uvx:0,uvs?uvs.getY(i)*uvy:0);
    }
    const first=b.idx.length;
    if(idx) for(let j=0;j<idx.count;j++) b.idx.push(base+idx.getX(j));
    else for(let j=0;j<ps.count;j++) b.idx.push(base+j);
    primitivePatch(b,first,base,geo);
    return this;
  }
  box(kind,x,y,z,w,h,d,c,rx=0,ry=0,rz=0) {
    q.setFromEuler(euler.set(rx,ry,rz,'YXZ'));
    tmp.compose(v.set(x,y,z),q,scale.set(w,h,d));
    return this.add(kind,getPrimitive('box',()=>new T.BoxGeometry(1,1,1)),tmp,c,1,1,scale,.22);
  }
  ball(kind,x,y,z,rx,ry,rz,c,segments=10,ax=0,ay=0,az=0) {
    q.setFromEuler(euler.set(ax,ay,az,'YXZ'));
    tmp.compose(v.set(x,y,z),q,scale.set(rx,ry,rz));
    return this.add(kind,getPrimitive('ball'+segments,()=>new T.SphereGeometry(1,segments,Math.max(5,Math.ceil(segments*.66)))),tmp,c,TAU*rx,Math.PI*ry,undefined,.26);
  }
  pipe(kind,a,b,r1,r2,c,sides=8,open=false) {
    if(!a.isVector3) a=V(...a);
    if(!b.isVector3) b=V(...b);
    const len=a.distanceTo(b);
    if(len<1e-5||r1<=0) return this;
    q.setFromUnitVectors(axisY,v.subVectors(b,a).normalize());
    const ratio=Math.round(clamp(r2/r1,0,5)*20)/20;
    const key='pipe:'+sides+'-'+ratio+'-'+open;
    tmp.compose(v.lerpVectors(a,b,.5),q,scale.set(r1,len,r1));
    return this.add(kind,getPrimitive(key,()=>new T.CylinderGeometry(ratio,1,1,sides,1,open)),tmp,c,r1*TAU,len,undefined,.18);
  }
  beam(kind,a,b,w,d,c) {
    if(!a.isVector3) a=V(...a);
    if(!b.isVector3) b=V(...b);
    const len=a.distanceTo(b);
    q.setFromUnitVectors(axisY,v.subVectors(b,a).normalize());
    tmp.compose(v.lerpVectors(a,b,.5),q,scale.set(w,len,d));
    return this.add(kind,getPrimitive('box',()=>new T.BoxGeometry()),tmp,c,1,1,scale,.21);
  }
  curve(kind,points,r,c,sides=5,steps=0,closed=false) {
    const curve=new T.CatmullRomCurve3(points.map(a=>a.isVector3?a:V(...a)),closed);
    const seg=steps||Math.max(4,points.length*2);
    if(typeof r==='number') {
      const tube=new T.TubeGeometry(curve,seg,r,sides,closed);
      this.add(kind,tube,tmp.identity(),c,curve.getLength(),Math.max(.03,r*TAU));
      return this;
    }
    const frames=curve.computeFrenetFrames(seg,closed);
    return this.grid(kind,seg,sides,(u,t,i)=>{
      const a=t*TAU,rad=r(u),point=curve.getPointAt(u);
      point.addScaledVector(frames.normals[i],-Math.cos(a)*rad);
      point.addScaledVector(frames.binormals[i],Math.sin(a)*rad);
      return [point.x,point.y,point.z,c,u*2,t*.6];
    });
  }
  ring(kind,x,y,z,r,thick,c,rx=0,ry=0,rz=0,segments=24) {
    q.setFromEuler(euler.set(rx,ry,rz,'YXZ'));
    tmp.compose(v.set(x,y,z),q,scale.set(1,1,1));
    const torus=new T.TorusGeometry(r,thick,6,segments);
    return this.add(kind,torus,tmp,c,r*TAU,thick*TAU);
  }
  quad(kind,a,b,c,d,col,uw=1,vh=1,cols=null,offset=0) {
    const buf=this.buffer(kind),base=buf.pos.length/3;
    const norm=v.subVectors(V(...b),V(...a)).cross(n.subVectors(V(...d),V(...a))).normalize();
    let i=0;
    for(const point of [a,b,c,d]) {
      const val=rgb(cols?cols[i]:col);
      buf.pos.push(...point);buf.norm.push(norm.x,norm.y,norm.z);
      buf.color.push(val.r,val.g,val.b);i++;
    }
    buf.uv.push(offset,0,offset+uw,0,offset+uw,vh,offset,vh);
    buf.idx.push(base,base+1,base+2,base,base+2,base+3);
    return this;
  }
  grid(kind,nu,nv,fn,flip=false,keep=null) {
    const b=this.buffer(kind),base=b.pos.length/3,first=b.idx.length;
    for(let i=0;i<=nu;i++) for(let j=0;j<=nv;j++) {
      const u=i/nu,w=j/nv;
      const [x,y,z,col=0xffffff,s=u,t=w]=fn(u,w,i,j);
      const c=rgb(col);
      b.pos.push(x,y,z);b.norm.push(0,0,0);b.color.push(c.r,c.g,c.b);b.uv.push(s,t);
      if(i&&j&&(!keep||keep((i-.5)/nu,(j-.5)/nv))) {
        const a=base+(i-1)*(nv+1)+j-1,d=a+1,bb=a+nv+1,cc=bb+1;
        if(flip) b.idx.push(a,d,bb,bb,d,cc);
        else b.idx.push(a,bb,d,bb,cc,d);
      }
    }
    b.patches.push({first,end:b.idx.length,base,u:nu,v:nv,flip,keep});
    b.compute=true;
    return this;
  }
  finish(parent,{shadow=true,receive=shadow,name='',lod=null}={}) {
    const levels=[];
    for(let n=parent;n&&!lod;n=n.parent)lod=n.detail;
    for(const [key,b] of this.buffers) {
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(b.color,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      geo.setIndex(b.idx);
      if(b.compute) geo.computeVertexNormals();
      else geo.setAttribute('normal',new T.Float32BufferAttribute(b.norm,3));
      geo.computeBoundingSphere();
      const mat=typeof key==='string'?this.mat[key]:key;
      if(!mat) throw new Error('No material named '+key);
      const m=mesh(parent,geo,mat,0,0,0,shadow);
      m.receiveShadow=receive;
      m.name=name+' '+(typeof key==='string'?key:'detail');
      if(mat.transparent||mat.isMeshBasicMaterial||mat.userData.noShadow) m.castShadow=false;
      if(lod)levels.push([m,buildRanges(geo,b)]);
    }
    if(lod)this.mat.detail.batch(lod,levels);
    this.buffers.clear();
    return parent;
  }
}
