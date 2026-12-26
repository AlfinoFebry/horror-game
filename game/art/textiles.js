import * as T from 'three/webgpu';
import {noise,fbm} from './materials.js';
import {tint,TAU} from './mesh.js';
import {clamp,rng} from '../shared/world.js';

// A cross-woven fabric whose dirt and tufts stay anchored as the wearer
// moves. Macro dirt follows the garment UVs. Threads and wear repeat in metres.
export function woven(m,level) {
  if(m.linen) return;
  const N=[256,384,512,768][level];
  const yarn=[52,83,107,149][level];
  const n=N*N,seed=rng(90752);
  const albedo=new Uint8Array(n*4),bump=new Uint8Array(n*4),height=new Float32Array(n);
  const map=bytes=>{
    const tex=new T.DataTexture(bytes,N,N,T.RGBAFormat);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=4;tex.generateMipmaps=true;
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
    return tex;
  };
  for(let j=0;j<N;j++) for(let i=0;i<N;i++) {
    const u=i/N,v=j/N,k=i+j*N,patch=noise(7*u,7*v,7),dirt=noise(29*u,29*v,29);
    const grain=noise(122*u,122*v,122),dust=seed();
    const p=u*yarn+.116*patch+.061*grain,q=v*yarn+.071*dirt;
    const x=Math.sin(TAU*p),y=Math.sin(TAU*q);
    const yarnDepth=x*.13+y*.13+.165*Math.sin(Math.PI*p)*Math.cos(Math.PI*q);
    const rip=Math.max(0,.564-.43*patch-.261*grain-.32*dirt-.084*dust);
    const stain=clamp((rip-.072)*4.39);
    const gray=.714+.119*dust+yarnDepth*.341+.1*grain-stain*.376;
    albedo[4*k]=255*clamp(gray);
    albedo[4*k+1]=255*clamp(gray-.048*stain);
    albedo[4*k+2]=255*clamp(gray-.102*stain);
    albedo[4*k+3]=255;
    height[k]=yarnDepth+.108*dust+.14*patch+.19*grain-.15*stain;
  }
  for(let j=0;j<N;j++) for(let i=0;i<N;i++) {
    const p=i+j*N,id=4*p;
    const dx=height[(i+N-1)%N+j*N]-height[(i+1)%N+j*N];
    const dy=height[i+((j+N-1)%N)*N]-height[i+((j+1)%N)*N];
    const f=127/Math.hypot(dx,dy,1);
    bump[id]=128+dx*f;bump[id+1]=128+dy*f;bump[id+2]=128+f;bump[id+3]=255;
  }
  const texture=map(albedo),normalMap=map(bump);
  const base={map:texture,normalMap,normalScale:new T.Vector2(.68,.68),roughness:.924,vertexColors:true,side:T.DoubleSide};
  m.linen=new T.MeshStandardMaterial(base);
  m.hemp=new T.MeshStandardMaterial({...base,normalScale:new T.Vector2(1.46,1.46),roughness:.934});
}

export function cloth(u,v,fold=0,base=0xdddcd3,wet=0) {
  const n=fbm(u*16.7+.13,v*19.2,4);
  const marks=clamp((.455-n)*5.6);
  const f=clamp(.931+fold*.132+.168*(n-.498)-marks*.245-wet*.63,.166,1.076);
  const color=tint(base,f);
  color.g*=1-.048*marks-.045*wet;
  color.b*=1-.137*marks-.107*wet;
  return color;
}
