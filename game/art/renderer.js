import * as T from 'three/webgpu';
import { pass,uniform,texture,vec3,vec2,vec4,float,positionLocal,screenUV,screenCoordinate,normalize,
  smoothstep,clamp as sat,mix,max,min,abs,dot,exp,pow,fract,sin,reflector,Fn,If } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { makeMaterials, wetGroundMaterial } from './materials.js';
import { V,mesh } from './mesh.js';
import { clamp } from '../shared/world.js';
import { SceneDetail } from './detail.js';
import { FrameBudget,FrameQueue } from './resolution.js';

export const levels=['Low','Medium','High','Ultra'];
const settings=[
  {scale:.72,cap:1,shadow:0,beam:0,samples:0,ao:0,reflection:0,fogSteps:0,px:1000000},
  {scale:.9,cap:1,shadow:1024,beam:0,samples:0,ao:0,reflection:0,fogSteps:3,px:2100000},
  {scale:1,cap:1.45,shadow:2048,beam:1024,samples:0,ao:8,reflection:.42,fogSteps:6,px:3700000},
  {scale:1.13,cap:2,shadow:4096,beam:2048,samples:4,ao:16,reflection:.72,fogSteps:10,px:8400000}
];
export function preferredQuality() {
  try {
    const c=document.createElement('canvas'),gl=c.getContext('webgl2');
    if(!gl) return navigator.gpu?2:0;
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    const name=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if(/swiftshader|llvmpipe|software|microsoft basic/i.test(name)) return 0;
    if(/mali|adreno|intel.*HD graphics/i.test(name)||innerWidth<750) return 1;
    return 2;
  } catch {return 1;}
}
const moon=V(.224,.456,-1).normalize();
function skyDome(scene,m) {
  const sky=new T.MeshBasicNodeMaterial({side:T.BackSide,fog:false,depthWrite:false});
  const ray=normalize(positionLocal);
  const elevation=max(ray.y,0);
  const theta=ray.sub(uniform(moon)).length();
  const tc=ray.xz.div(max(ray.y,.048).add(.17)).mul(.1);
  const flow=m.clock.mul(.00063);
  const field=texture(m.cloud,tc.add(vec2(flow,flow.mul(.38))));
  const grain=texture(m.cloud,tc.mul(4.7).sub(vec2(flow,0)));
  const density=field.r.mul(.71).add(grain.g.mul(.29));
  const nimbus=smoothstep(.27,.67,density);
  const skyColor=mix(vec3(.093,.16,.181),vec3(.005,.012,.028),pow(elevation,.59));
  const aura=exp(theta.mul(-5.8)).mul(.47).add(exp(theta.mul(-22)).mul(.63));
  const crater=texture(m.cloud,ray.xy.mul(16.12));
  const lunar=crater.r.mul(.66).add(crater.g.mul(.38)).add(.18);
  const disk=float(1).sub(smoothstep(.0208,.0223,theta)).mul(2.57).mul(lunar);
  const haze=vec3(.48,.73,.88).mul(aura);
  const glow=vec3(.83,.94,1).mul(disk);
  sky.colorNode=skyColor.add(haze).add(glow).mul(nimbus.mul(-.84).add(1)).add(nimbus.mul(vec3(.018,.034,.045)));
  const dome=mesh(scene,new T.SphereGeometry(98,40,24),sky,0,0,0,false);
  // Let the opaque world fill depth first so the expensive moving sky is
  // shaded only through gaps between the buildings and the tree crowns.
  dome.renderOrder=900;dome.frustumCulled=false;
  return dome;
}

function makePipeline(view) {
  const {renderer,scene,camera,config:c,m,level}=view;
  const pipeline=new T.RenderPipeline(renderer);
  const layer=pass(scene,camera,{samples:c.samples});
  const source=layer.getTextureNode('output');
  const z=layer.getViewZNode().negate();
  const bloomNode=level>0?bloom(source,level>=2?.45:.36,.67,.69):null;
  const occlusion=c.ao?ao(layer.getTextureNode('depth'),null,camera):null;
  if(occlusion) {
    occlusion.resolutionScale=level===3?.82:.52;
    occlusion.samples.value=c.ao;occlusion.radius.value=.58;occlusion.thickness.value=.42;
    occlusion.scale.value=1.28;occlusion.distanceFallOff.value=.72;
  }
  const eye=uniform(V()),right=uniform(V()),up=uniform(V()),front=uniform(V());
  const atmosphere=uniform(1),storm=uniform(0),vignette=uniform(1);
  const grove=uniform(0),beamDir=uniform(V(.745,1,-.429).normalize());
  const lampOrigin=uniform(V()),lampAxis=uniform(V(0,0,-1)),lampSide=uniform(V(1,0,0)),lampPower=uniform(0);
  const glowPoints=[0,1].map(()=>uniform(new T.Vector4(0,-50,0,0)));
  const composite=Fn(()=>{
    const coords=screenUV.mul(2).sub(1);
    const relative=front.add(right.mul(coords.x)).sub(up.mul(coords.y));
    const dir=normalize(relative);
    const end=min(z.mul(relative.length()),55);
    const center=dot(coords,coords);
    const col=source.rgb.toVar();
    if(occlusion) {
      const shadow=occlusion.getTextureNode().sample(screenUV).r;
      col.mulAssign(mix(float(1),shadow,smoothstep(2,28,z).oneMinus().mul(.81)));
    }
    if(bloomNode) col.addAssign(bloomNode.rgb);
    if(c.fogSteps) {
      // Midpoint integration through animated pockets of low mist. Depth
      // terminates the ray at the first wall, including in the car.
      const fog=float(0).toVar();
      for(let i=0;i<c.fogSteps;i++) {
        const d=end.mul((i+.5)/c.fogSteps);
        const sample=eye.add(dir.mul(d));
        const n=texture(m.cloud,sample.xz.mul(.029).add(vec2(m.clock.mul(.0036),sample.y.mul(.069))));
        const h=max(sample.y.add(n.g.sub(.5).mul(2.3)),0);
        fog.addAssign(n.r.mul(n.r).mul(exp(h.mul(-.91))));
      }
      const haze=float(1).sub(exp(fog.mul(end).mul(-.109/c.fogSteps).mul(atmosphere)));
      const forwardScatter=pow(max(0,dot(dir,uniform(moon))),14);
      const sky=vec3(.069,.124,.13).add(vec3(.19,.39,.47).mul(forwardScatter)).add(storm.mul(.29));
      col.assign(mix(col,sky,haze.mul(smoothstep(1,8,end))));
      // Two low beams through moist air. Stop at the depth buffer so the
      // light shafts cannot shine through the bonnet, a post or the cabin.
      if(level>=2)If(lampPower.greaterThan(.001),()=>{
        const steps=level===3?10:6,extent=min(end,35);
        const scatter=float(0).toVar();
        for(let i=0;i<steps;i++) {
          const sample=eye.add(dir.mul(extent.mul((i+.53)/steps)));
          const v=sample.sub(lampOrigin),axial=dot(v,lampAxis);
          const dx=abs(dot(v,lampSide)).sub(axial.mul(.056).add(.713));
          const dy=sample.y.sub(lampOrigin.y).sub(axial.mul(lampAxis.y));
          const radial=dx.mul(dx).add(dy.mul(dy).mul(3.8));
          const width=max(.12,axial.mul(.312).add(.068));
          const intensity=smoothstep(.047,1,radial.div(width.mul(width))).oneMinus()
            .mul(smoothstep(.024,1.15,axial)).mul(smoothstep(10,34,axial).oneMinus());
          const fog=texture(m.cloud,sample.xz.mul(.089).add(m.clock.mul(.015))).g;
          scatter.addAssign(intensity.mul(fog.add(.34)).div(max(1,axial.mul(.207))));
        }
        const beam=scatter.mul(extent.mul(.0069/steps)).mul(lampPower);
        col.addAssign(vec3(.87,.89,.733).mul(beam));
      });
      // The gap in the canopy beside the graves. Evaluate finite shafts
      // analytically in world space. The closest point of approach must be
      // between the camera and the depth sample, including on moving hair.
      If(grove.greaterThan(.001),()=>{
        const toOrigin=vec3(.12,-.24,-13.61).sub(eye);
        const cosAngle=dot(dir,beamDir);
        const denom=max(.001,float(1).sub(cosAngle.mul(cosAngle)));
        const along=dot(dir,toOrigin).sub(dot(beamDir,toOrigin).mul(cosAngle)).div(denom);
        const delta=dir.mul(along).sub(toOrigin);
        const axial=dot(delta,beamDir);
        const radial=delta.sub(beamDir.mul(axial));
        const radius2=dot(radial,radial);
        const spread=exp(radius2.mul(-.42));
        const fade=smoothstep(-.24,3.8,axial).mul(smoothstep(4.1,6.8,axial).oneMinus());
        const through=smoothstep(-.67,.63,end.sub(along)).mul(smoothstep(.04,.83,along));
        const streak=radial.x.sub(radial.y.mul(.745)).add(m.clock.mul(.038).sin().mul(.082));
        const n=texture(m.cloud,vec2(streak.mul(.14),m.clock.mul(.0017).add(.14))).b;
        const scattering=spread.mul(fade).mul(through).mul(n.pow(1.61).mul(.91).add(.13));
        col.addAssign(vec3(.164,.245,.29).mul(scattering).mul(grove));
      });
      for(const lamp of glowPoints) {
        const delta=lamp.xyz.sub(eye),along=dot(delta,dir);
        const radius=delta.sub(dir.mul(sat(along,0,end))).length();
        const illumination=exp(radius.mul(-1.15)).mul(smoothstep(0,1.1,along)).mul(lamp.w);
        col.addAssign(vec3(.214,.093,.032).mul(illumination).mul(smoothstep(1,6,end)));
      }
    }
    const noise=fract(sin(dot(screenCoordinate.xy,vec2(12.9898,78.233)).add(m.clock.mul(2))).mul(43758.55));
    col.mulAssign(noise.sub(.5).mul(.049).add(1));
    const edge=smoothstep(.22,2.15,center);
    col.mulAssign(max(.25,float(1).sub(edge.mul(vignette).mul(.44))));
    return vec4(col,1);
  });
  pipeline.outputNode=composite();
  view.pipeline=pipeline;
  view.updatePass=(fog,flash,lights,headlights,heading)=>{
    const mat=camera.matrixWorld,t=Math.tan(camera.fov*Math.PI/360);
    right.value.setFromMatrixColumn(mat,0).multiplyScalar(t*camera.aspect);
    up.value.setFromMatrixColumn(mat,1).multiplyScalar(t);
    front.value.setFromMatrixColumn(mat,2).negate();
    lampPower.value=headlights?1:0;
    if(headlights) {
      lampOrigin.value.copy(view.torch.position).lerp(view.fillLight.position,.5);
      lampSide.value.set(Math.cos(heading),0,-Math.sin(heading));
      lampAxis.value.copy(view.torch.target.position).lerp(view.fillLight.target.position,.5).sub(lampOrigin.value).normalize();
    }
    eye.value.copy(camera.position);atmosphere.value=fog;storm.value=flash;
    grove.value=clamp((11-Math.hypot(camera.position.x,camera.position.z+13.61))*.25)*clamp((fog-.45)*3);
    for(let i=0;i<glowPoints.length;i++) {
      const l=lights[i],u=glowPoints[i].value;
      if(l) u.set(l.x,l.y,l.z,l.mist||0);
      else u.w=0;
    }
  };
}
export async function createRenderer(canvas,level,forceGL=false) {
  const c=settings[level];
  const renderer=new T.WebGPURenderer({canvas,forceWebGL:forceGL,antialias:false,alpha:false,powerPreference:'high-performance'});
  await renderer.init();
  renderer.shadowMap.enabled=!!c.shadow;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.02;
  const scene=new T.Scene();
  scene.background=new T.Color(0x486977);
  scene.fog=new T.FogExp2(0x42616b,.042);
  const camera=new T.PerspectiveCamera(56,1,.035,116);
  camera.rotation.order='YXZ';scene.add(camera);
  const m=makeMaterials(level);
  m.detail=new SceneDetail(level);
  const water=c.reflection?reflector({resolutionScale:c.reflection,bounces:false}):null;
  if(water) {water.target.rotateX(-Math.PI/2);water.target.position.y=.015;scene.add(water.target);}
  m.puddles=wetGroundMaterial(m,water);
  const dome=skyDome(scene,m);
  const hemi=new T.HemisphereLight(0xaed6eb,0x364044,.89);
  const key=new T.DirectionalLight(0xb7e2ff,1.49);
  key.position.copy(moon).multiplyScalar(43);key.position.y+=13;
  if(c.shadow) {
    key.castShadow=true;
    key.shadow.mapSize.set(c.shadow,c.shadow);
    Object.assign(key.shadow.camera,{left:-27,right:27,top:27,bottom:-27,near:1,far:94});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias=-.00026;key.shadow.normalBias=.039;key.shadow.radius=2.2;
    key.shadow.autoUpdate=false;key.shadow.needsUpdate=true;
  }
  const torch=new T.SpotLight(0xfff1da,0,27,.46,.67,1.6);
  torch.castShadow=!!c.beam;
  if(c.beam) {
    torch.shadow.autoUpdate=false;
    torch.shadow.mapSize.set(c.beam,c.beam);
    torch.shadow.camera.near=.14;torch.shadow.camera.far=29;
    torch.shadow.bias=-.00024;torch.shadow.normalBias=.022;torch.shadow.radius=2;
  }
  scene.add(hemi,key,key.target,torch,torch.target);
  const pendant=new T.SpotLight(0xffbd78,0,8,1.22,.55,1.82);
  pendant.castShadow=!!c.beam;
  if(c.beam) {
    pendant.shadow.mapSize.set(c.beam,c.beam);
    pendant.shadow.bias=-.0004;pendant.shadow.normalBias=.023;
    pendant.shadow.camera.near=.12;
    pendant.shadow.autoUpdate=false;pendant.shadow.needsUpdate=true;
  }
  scene.add(pendant,pendant.target);
  const lights=Array.from({length:[3,4,5,7][level]},()=>{
    const p=new T.PointLight(0xffa44c,0,8,2);scene.add(p);return p;
  });
  const view={renderer,scene,camera,m,config:c,level,hemi,key,torch,fillLight:pendant,lights,dome,water,
    budget:new FrameBudget(),frames:new FrameQueue(renderer.backend.device?.queue),
    backend:renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2',exposure:1,lightSet:[],lastShadow:0};
  makePipeline(view);
  view.resize=()=>{
    const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    const pixelRatio=Math.min(c.cap,devicePixelRatio*c.scale,Math.sqrt(c.px/(w*h)));
    renderer.setDrawingBufferSize(w,h,pixelRatio*view.budget.scale);
  };
  view.target=target=>{
    if(target===view.budget.target)return;
    const scaled=view.budget.scale!==1;
    view.budget.reset(target);
    if(scaled)view.resize();
  };
  view.resize();
  view.render=(time,{indoors=false,mist=1,flash=0,flashlight=false,menu=false,drive=false,road=false,lamps=[],scare=0,subject=null,heading=0,pitch=0,axle,beforeRender}={})=>{
    const pos=camera.position;
    const fog=mist*(indoors?.21:1);
    m.clock.value=time;
    camera.updateMatrixWorld();
    m.detail.update(camera);
    dome.position.copy(pos);
    scene.fog.density=(road?.035:indoors?.035:.043)*mist;
    scene.fog.color.setHex(indoors?0x344854:0x38515b).multiplyScalar(1+flash*1.52);
    hemi.intensity=(indoors?.51:menu?.9:drive?1.08:.83)+flash*1.4;
    key.intensity=(indoors?.14:menu?1.74:1.35)+flash*3.5;
    const keyX=road?Math.round(pos.x/10)*10:0,keyZ=road?Math.round(pos.z/10)*10:0;
    if(road!==view.onRoad||key.target.position.x!==keyX||key.target.position.z!==keyZ) {
      view.onRoad=road;
      key.target.position.set(keyX,0,keyZ);
      key.position.copy(moon).multiplyScalar(43).add(key.target.position);key.position.y+=13;
      key.shadow.needsUpdate=true;
    }
    if(!menu&&time-view.lastShadow>(level===3?.06:.36)) {key.shadow.needsUpdate=true;view.lastShadow=time;}
    const dir=V();camera.getWorldDirection(dir);
    if(drive) dir.set(-Math.sin(heading),Math.sin(pitch),-Math.cos(heading));
    torch.distance=drive?47:27;
    if(c.beam)torch.shadow.camera.far=drive?48:29;
    torch.position.copy(axle||pos).addScaledVector(dir,drive?1.74:.16);
    torch.position.y-=drive?.62:.032;
    torch.target.position.copy(axle||pos).addScaledVector(dir,drive?17:12);
    if(drive) {
      const across=V(Math.cos(heading),0,-Math.sin(heading));
      torch.position.addScaledVector(across,-.713);
      torch.target.position.y-=1.05;torch.target.position.addScaledVector(across,-1.21);
      pendant.position.copy(torch.position).addScaledVector(across,1.426);
      pendant.target.position.copy(torch.target.position).addScaledVector(across,2.79);
    }
    torch.intensity=flashlight?(drive?91:indoors?11.4:34)*(1+.006*Math.sin(time*38)):0;
    // Never generate a black flashlight's shadow map in the menu or with
    // the torch off. Refresh once per lit frame, including the reflected view.
    torch.shadow.needsUpdate=!!flashlight;
    // Eye adaptation to white cloth in the beam. Preserve weave and
    // surface contrast at arm's length, with a gradual falloff at the edge.
    if(subject&&flashlight) {
      const delta=subject.clone().sub(pos);delta.y+=1.48;
      const distance=delta.length(),aim=clamp((delta.normalize().dot(dir)-.864)*9);
      const close=clamp(1-distance*distance/(indoors?7.4:29));
      torch.intensity*=1-aim*close*.944;
    }
    const roomPower=1-.916*clamp(scare*1.67);
    torch.angle=drive?.361:.49;
    const rank=lamps.map(l=>({l,d:Math.hypot(l.x-pos.x,l.y-pos.y,l.z-pos.z)/(l.weight||1)})).sort((a,b)=>a.d-b.d);
    const near=rank.slice(0,lights.length).map(a=>a.l);
    const lamp=indoors&&level>1?near.find(l=>l.house&&!l.porch&&l.y>2.12):null;
    if(drive) {
      pendant.angle=.391;pendant.distance=43;pendant.penumbra=.72;
      pendant.color.set(0xffebbe);pendant.intensity=flashlight?84:0;
      pendant.shadow.needsUpdate=!!flashlight;view.pendant=null;
    } else if(lamp) {
      pendant.angle=1.22;pendant.distance=8;pendant.penumbra=.55;
      if(view.pendant!==lamp) {
        pendant.position.set(lamp.x,lamp.y-.075,lamp.z);
        pendant.target.position.set(lamp.x,.04,lamp.z);
        view.pendant=lamp;pendant.shadow.needsUpdate=true;
      }
      if(Math.abs(time-view.lastShadow)<.001) pendant.shadow.needsUpdate=true;
      pendant.color.set(lamp.color);
      pendant.intensity=lamp.power*.85*roomPower*(lamp.occluded??1);
    } else {pendant.intensity=0;pendant.shadow.needsUpdate=false;}
    lights.forEach((light,i)=>{
      const l=near[i];
      if(!l) {light.intensity=0;return;}
      light.position.set(l.x,l.y,l.z);
      light.color.set(l.color||0xffa951);light.distance=l.range||8;light.intensity=l.power*(l===lamp?.59:1)*(l.spirit?1:roomPower)*(l.occluded??1);
    });
    const mistLights=rank.filter(a=>a.l.mist>0).slice(0,2).map(a=>a.l);
    view.updatePass(fog,flash,mistLights,drive&&flashlight,heading);
    renderer.toneMappingExposure=view.exposure*(menu?1.01:indoors?1.17:1.08)*(1+scare*.21);
    beforeRender?.();
    view.pipeline.render();
  };
  return view;
}
