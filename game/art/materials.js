import * as T from 'three/webgpu';
import {positionLocal,positionWorld,uniform,vec3,sin,cos,uv,texture,normalMap,mix,float,smoothstep} from 'three/tsl';
import {rng,clamp} from '../shared/world.js';
import {canvas,grain,TAU} from './mesh.js';

import { noise,fbm } from './noise.js';
export { noise,fbm };
const frac=v=>v-Math.floor(v);
const tile=(u,v,x,y=x)=>noise(u*x,v*y,x,y);
function dataTexture(bytes,w,h,repeat=1) {
  const t=new T.DataTexture(bytes,w,h,T.RGBAFormat);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.generateMipmaps=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;
  t.repeat.set(repeat,repeat);t.needsUpdate=true;
  return t;
}
export function cloudTexture(size=256) {
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const i=(y*size+x)*4,u=x/size,v=y/size;
    let a=0,b=0;
    for(let j=2;j<=size;j*=2) {
      a+=tile(u,v,j)*1.02/j;
      b+=tile(v,u,j)*1.02/j;
    }
    data[i]=255*clamp(a);data[i+1]=255*clamp(b);data[i+2]=tile(u,v,32)*255;data[i+3]=255;
  }
  return dataTexture(data,size,size);
}
function surface(type,N,scale,strength) {
  const n=N*N,random=rng(8610+type.length);
  const color=new Uint8Array(n*4),normal=new Uint8Array(n*4),height=new Float32Array(n),rough=new Uint8Array(n*4);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++) {
    const u=x/N,v=y/N,i=x+y*N;
    const a=tile(u,v,4),b=tile(u,v,11),c=tile(u,v,34),d=tile(u,v,91),e=random();
    const base=a*.42+b*.24+c*.18+d*.1+e*.06;
    let albedo,relief,wet=.88,soil=0;
    switch(type) {
      case 'wood': {
        const wave=v+.027*(a-.5)+.012*b+.003*c;
        const knot=tile(u,wave,5,14);
        const curve=wave+.017*Math.pow(knot,3);
        const stripes=Math.pow(Math.abs(Math.sin((curve*29+knot*.42+c*.04)*TAU)),.24);
        const grain=tile(u,curve,9,220),scratch=tile(u,curve,5,173);
        const split=Math.pow(clamp((.28-scratch)*5),4);
        albedo=.08+.21*stripes+.33*base+.18*grain+.2*scratch+.13*e-split*.45;
        relief=.2*base+stripes*.25+.17*grain+scratch*.14-.38*split+.04*e;
        wet=.52+.27*d;soil=split*.3;
        break;
      }
      case 'bark': {
        const stripe=u+.04*(a-.5)+.017*b+.02*c+.004*d;
        const groove=tile(stripe,v,46,5);
        const scale=tile(stripe,v,113,17);
        const cuts=Math.pow(1-groove,4);
        albedo=.1+.48*base+.25*groove+.25*scale+.14*e-.38*cuts;
        relief=.12*c+.29*base+.22*groove-.28*cuts+.21*scale+.065*e;
        soil=Math.max(0,a-.6)*.56;break;
      }
      case 'masonry': {
        const row=Math.floor(v*10),tx=frac(u*4+.5*(row%2)),ty=frac(v*10);
        const edge=Math.min(Math.min(tx,1-tx)*2.5,Math.min(ty,1-ty));
        const mortar=clamp((.076-edge+.06*(d-.5)+.045*e)*14);
        const brick=tile(Math.floor(u*4+.5*(row%2))/4,row/10,4,10);
        relief=.37+.21*brick+.2*base+.09*e-.37*mortar;
        albedo=.15+.5*base+.2*e+.29*brick-.29*mortar;
        soil=mortar*.4;
        break;
      }
      case 'plaster': {
        const peeling=clamp((.356-base)*28);
        relief=.47+.12*c+.04*d+.05*e-peeling*.34;
        albedo=.39+.37*base+.19*e+.16*d-.35*peeling;
        soil=peeling*.77;
        break;
      }
      case 'cloth': {
        const thread=.5+.21*Math.sin(u*TAU*112)+.21*Math.cos(v*TAU*119);
        const stain=clamp((.443-base)*8);
        relief=.37+.16*base+.19*thread+.07*e+.12*tile(u,v,7,64);
        albedo=.34+.39*base+.32*thread+.12*e-stain*.3;
        soil=stain*.75;wet=.93;break;
      }
      case 'roof': {
        const row=frac(v*5),ridge=frac(u*7);
        const lip=Math.pow(1-row,19);
        const rib=Math.pow(.5+.5*Math.cos(ridge*TAU),2);
        const moss=clamp((base-.54)*6);
        relief=.12+.34*rib+.19*row-.28*lip+.05*e+.11*d;
        albedo=.22+.44*base+.17*e+.09*c+.18*rib-.35*lip-moss*.23;soil=moss*.57;
        wet=.43+.37*d;
        break;
      }
      case 'road': {
        const rock=tile(u,v,164);
        const pit=clamp((.39-c)*6)*clamp((.55-b)*4);
        const fleck=clamp((d-.7)*6);
        const water=clamp((.546-(.43*a+.365*b+.162*c+.043*d))*10);
        relief=(.46*base+.21*d+.12*rock+.13*e-.26*pit+.09*fleck)*(1-.85*water);
        albedo=(.18+.39*base+.24*d+.28*rock+.23*e-.21*pit+.17*fleck)*(1-.43*water);
        wet=(.53+.28*rock)*(1-.9*water);
        soil=clamp(.6-b);
        break;
      }
      default: {
        const chips=clamp((.29-c*.55-d*.3-e*.15)*7);
        relief=.56*base+.08*e+.16*d-.15*chips;
        albedo=.14+.45*base+.18*d+.29*e+.09*b-.33*chips;
        soil=clamp((.36-a)*3)*.39;wet=.56+.26*c;
      }
    }
    height[i]=relief;
    color[i*4]=255*clamp(albedo*(1-soil*.12));
    color[i*4+1]=255*clamp(albedo*(1-soil*.18));
    color[i*4+2]=255*clamp(albedo*(1-soil*.38));
    color[i*4+3]=255;
    rough[i*4]=rough[i*4+1]=rough[i*4+2]=255*clamp(wet);
    rough[i*4+3]=255;
  }
  for(let y=0;y<N;y++) for(let x=0;x<N;x++) {
    const k=y*N+x,i=k*4;
    const dx=(height[y*N+(x+N-1)%N]-height[y*N+(x+1)%N])*strength;
    const dy=(height[(y+N-1)%N*N+x]-height[(y+1)%N*N+x])*strength;
    const f=127/Math.sqrt(1+dx*dx+dy*dy);
    normal[i]=128+dx*f;normal[i+1]=128+dy*f;normal[i+2]=128+f;normal[i+3]=255;
  }
  return {map:dataTexture(color,N,N,scale),normalMap:dataTexture(normal,N,N,scale),roughnessMap:dataTexture(rough,N,N,scale)};
}
export function softMap(type='glow') {
  return canvas(256,256,(ctx,w,h)=>{
    const grad=ctx.createRadialGradient(128,128,0,128,128,128);
    const stops=type==='shadow'?[1,.99,.84,.39,.04,0]:[1,.5,.176,.076,.025,0];
    const points=type==='shadow'?[0,.32,.56,.77,.94,1]:[0,.05,.18,.38,.69,1];
    stops.forEach((s,i)=>grad.addColorStop(points[i],'rgba(255,255,255,'+s+')'));
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  },false);
}
function leafVeins() {
  // Fine waxy ribs and dead margins for the large split banana leaves.
  const size=256,albedo=new Uint8Array(size*size*4),normal=new Uint8Array(size*size*4);
  const random=rng(7366);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const i=4*(x+y*size),u=x/size,v=y/size;
    const stain=tile(u,v,16,6),fine=tile(u,v,73,4);
    const rib=u*193.2-v*23.6+Math.sin(6*v+4*u)*2.26+stain;
    const edge=sq(clamp((v-.82)*6.6));
    const vein=Math.exp(-v*36);
    const c=clamp(.66+.11*fine+.12*stain+.057*Math.sin(rib)+vein*.28+(random()-.5)*.049);
    albedo[i]=255*clamp(c+edge*.1+vein*.1);
    albedo[i+1]=255*clamp(c-.1*edge);
    albedo[i+2]=255*clamp(c-.29*edge-vein*.17);
    albedo[i+3]=normal[i+3]=255;
    normal[i]=128+24*Math.cos(rib)+random()*6;
    normal[i+1]=128-13*Math.cos(rib)+41*vein;
    normal[i+2]=250;
  }
  return {map:dataTexture(albedo,size,size),normalMap:dataTexture(normal,size,size)};
}
const sq=v=>v*v;
export function makeMaterials(quality) {
  const m={};
  const std=(params={})=>new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide,...params});
  const basic=(params={})=>new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,...params});
  for(const [kind,size,scale,strength] of [
    ['wood',512,.67,1.4],['stone',512,.64,1.46],['bark',512,.57,2.15],['cloth',512,1.4,1.7],
    ['masonry',512,.54,1.42],['plaster',512,.47,1.3],['roof',512,.74,1.25],['road',quality>=2?1024:512,.161,1.48]
  ]) {
    const params=surface(kind,quality===0&&kind!=='road'?256:size,scale,strength);
    m[kind]=std({...params,roughness:1});
  }
  m.metal=std({roughness:.38,metalness:.53,normalMap:m.stone.normalMap,normalScale:new T.Vector2(.24,.24)});
  m.car=std({roughness:.22,metalness:.36});
  m.dull=std();m.leaf=std({roughness:.52,...leafVeins()});
  m.skin=std({roughness:.57,normalMap:m.plaster.normalMap,normalScale:new T.Vector2(.41,.41)});
  m.glass=std({color:0x6b8e9c,metalness:.025,roughness:.45,transparent:true,opacity:.127,depthWrite:false});
  m.pane=basic({color:0x799396,transparent:true,opacity:.058,depthWrite:false});
  m.ink=basic();
  m.hot=basic({color:new T.Color(4.9,4.9,4.9)});
  m.bulb=basic({color:new T.Color(11.5,11.5,11.5)});
  m.shadow=basic({transparent:true,map:softMap('shadow'),opacity:.74,depthWrite:false});
  m.glow=softMap();m.cloud=cloudTexture(quality===0?256:512);
  m.clock=uniform(0);
  return m;
}
export function wetGroundMaterial(m,reflection) {
  // The same wetness field controls specular width and the planar reflection.
  const params=m.road;
  const surface=new T.MeshStandardNodeMaterial({vertexColors:true,map:params.map,normalMap:params.normalMap,
    roughnessMap:params.roughnessMap,roughness:.92,metalness:.06,side:T.DoubleSide});
  if(reflection) {
    const wet=texture(params.roughnessMap).g.oneMinus().pow(2.2);
    const freq=m.clock.mul(.47);
    const ripples=texture(m.cloud,positionWorld.xz.mul(.72).add(freq.mul(.05))).b.sub(.5);
    const rough=texture(params.normalMap).rg.sub(.5);
    reflection.uvNode=reflection.uvNode.add(rough.mul(.057)).add(ripples.mul(.009));
    surface.emissiveNode=reflection.rgb.mul(wet.mul(.51).add(.089));
  }
  return surface;
}
export function windMaterial(map,clock,intensity=.026) {
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true,map,alphaTest:.39,roughness:.67});
  const phase=positionLocal.x.mul(.98).add(positionLocal.z.mul(.65)).add(clock.mul(1.54));
  const wav=sin(phase).add(cos(phase.mul(1.7)).mul(.48)).mul(uv().y).mul(intensity);
  mat.positionNode=positionLocal.add(vec3(wav,wav.mul(.42),wav.mul(.27)));
  return mat;
}
export function glow(parent,m,x,y,z,size,c,opacity=.75) {
  const mat=new T.SpriteMaterial({map:m.glow,color:c,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false});
  const sprite=new T.Sprite(mat);
  sprite.position.set(x,y,z);sprite.scale.set(size,size,1);
  parent.add(sprite);return sprite;
}
