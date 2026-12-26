import * as T from 'three/webgpu';
import {cameraPosition,positionWorld,normalWorld,vec3,reflect,normalize,smoothstep,cubeTexture,texture,dot} from 'three/tsl';
import {rng} from '../shared/world.js';

// Form one small tile of beads, rivulets and dry gaps in the clear coat.
// Compute derivatives across the wrap so the same normal field works on
// the curved sides, roof, and glass at different physical scales.
function beadNormals(n) {
  const height=new Float32Array(n*n),pixels=new Uint8Array(n*n*4),r=rng(74247);
  const index=(x,y)=>((y+n)%n)*n+(x+n)%n;
  for(let i=0;i<2896;i++) {
    let x=r()*n,y=r()*n;
    const radius=(.68+3.58*r()**3.4)*n/512;
    const long=radius>2.4&&r()<.36,steps=long?Math.ceil(11+r()*n*.12):1;
    for(let k=0;k<steps;k++) {
      const z=k/steps,ry=radius*(1-.73*z),rx=ry*.87;
      const b=Math.ceil(ry);
      for(let a=-b;a<=b;a++)for(let c=-b;c<=b;c++) {
        const xx=Math.floor(x+a),yy=Math.floor(y+c);
        const smooth=1-((x-xx)/rx)**2-((y-yy)/ry)**2;
        if(smooth<=0)continue;
        const j=index(xx,yy);
        height[j]=Math.max(height[j],Math.sqrt(smooth)*rx*(1-.9*z));
      }
      y+=.92;x+=.12*Math.sin(k*.23+i*4);
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const dx=(height[index(x-1,y)]-height[index(x+1,y)])*.61;
    const dy=(height[index(x,y-1)]-height[index(x,y+1)])*.61;
    const factor=127/Math.hypot(dx,dy,1),k=(y*n+x)*4;
    pixels[k]=128+dx*factor;pixels[k+1]=128+dy*factor;pixels[k+2]=128+factor;pixels[k+3]=255;
  }
  const map=new T.DataTexture(pixels,n,n,T.RGBAFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return map;
}

export function finishPaint(view,root) {
  const {level,renderer,scene,camera,m}=view;
  const incident=normalize(positionWorld.sub(cameraPosition));
  const ray=reflect(incident,normalWorld);
  const grazing=dot(incident,normalWorld).abs().oneMinus().pow(3);
  const cloud=texture(m.cloud,ray.xz.mul(.31).add(positionWorld.xz.mul(.032))).r;
  const sky=smoothstep(.18,.61,ray.y.add(cloud.mul(.49)));
  const tint=sky.mul(cloud.pow(2.3)).mul(vec3(.147,.193,.211));
  const env=level>=2?new T.CubeRenderTarget(level===3?384:192,{type:T.HalfFloatType,generateMipmaps:false}):null;
  const probe=env?new T.CubeCamera(.12,77,env):null;
  const reflected=env?cubeTexture(env.texture,normalize(ray.add(positionWorld.sub(cameraPosition).mul(.002)))).rgb.min(vec3(2.7)):tint.mul(2.35);
  const wet=level?beadNormals(level>=2?512:256):null;
  const paint=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide,metalness:.37,roughness:.255,
    normalMap:wet,normalScale:new T.Vector2(.17,.17)});
  paint.emissiveNode=reflected.mul(grazing.mul(.36).add(.097)).add(tint.mul(.196));
  const glass=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    opacity:.59,roughness:.19,metalness:.19,depthWrite:false,normalMap:wet,normalScale:new T.Vector2(.49,.5)});
  glass.emissiveNode=reflected.mul(grazing.mul(.68).add(.466)).add(tint.mul(.47)).add(vec3(.002,.004,.006));
  m.lacquer=paint;m.windshield=glass;
  // The moving bonnet has no baked-in village reflection.
  const bonnet=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide,metalness:.28,roughness:.31,
    normalMap:wet,normalScale:new T.Vector2(.12,.12)});
  bonnet.emissiveNode=tint.mul(.51);
  m.bonnet=bonnet;
  m.blackVinyl=new T.MeshStandardMaterial({vertexColors:true,roughness:.638,normalMap:m.cloth.normalMap,normalScale:new T.Vector2(.18,.18),side:T.DoubleSide});

  // The van is parked in either the village or on a single stretch of
  // mountain road. Capture once per location. Keep people, torches and the
  // car out of its own reflections and avoid a recursive puddle reflection.
  const ground=[];
  if(env)scene.traverse(o=>{if(o.material===m.puddles)ground.push(o);});
  let location='';
  return {capture() {
    if(!env||!root.visible||!root.parent?.visible)return;
    const key=root.moving?'forest':root.position.x.toFixed(1)+','+root.position.z.toFixed(1);
    if(location===key)return;
    const omit=[camera,root,...(view.dynamic||[])],flags=omit.map(o=>o.visible);
    const torch=view.torch.intensity;
    omit.forEach(o=>o.visible=false);
    for(const g of ground)g.material=m.road;
    view.torch.intensity=0;
    probe.position.copy(root.position);probe.position.y+=1.34;
    try {
      probe.update(renderer,scene);
      location=key;
    } finally {
      view.torch.intensity=torch;
      for(const g of ground)g.material=m.puddles;
      omit.forEach((o,i)=>o.visible=flags[i]);
      view.key.shadow.needsUpdate=true;
      view.torch.shadow.needsUpdate=!!torch;
    }
  },dispose(){env?.dispose();}};
}
