import * as T from 'three/webgpu';
import {rng,HOUSES} from '../shared/world.js';

const roofs=HOUSES.map(h=>({...h,c:Math.cos(h.rot),s:Math.sin(h.rot)}));
function sheltered(x,z) {
  for(const h of roofs) {
    const dx=x-h.x,dz=z-h.z;
    if(Math.abs(dx)>8.5||Math.abs(dz)>8.5) continue;
    if(Math.abs(dx*h.c-dz*h.s)<h.w/2+.53&&Math.abs(dx*h.s+dz*h.c-.55)<h.d/2+1.12) return true;
  }
  return false;
}
// Wrap at the far edge instead of dragging the storm along with the camera.
const repeat=(p,center,span)=>p+Math.round((center-p)/span)*span;

export function weather(view) {
  const {scene,camera,level}=view;
  const count=[520,1260,2290,4010][level],rand=rng(187);
  const data=new Float32Array(count*6),color=new Float32Array(count*6);
  const streaks=Array.from({length:count},(_,i)=>{
    const a=.19+.71*rand();
    color.set([.012,.021,.025,.46*a,.69*a,.83*a],i*6);
    return {x:rand()*34-17,z:rand()*34-17,y:rand()*11,s:7.5+rand()*4.9,len:.085+rand()*.21};
  });
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);geometry.setAttribute('color',new T.BufferAttribute(color,3));
  const drops=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.215,blending:T.AdditiveBlending,depthWrite:false}));
  drops.frustumCulled=false;drops.renderOrder=5;scene.add(drops);
  const motesCount=level?160:55;
  const motes=new Float32Array(motesCount*3);
  const mist=new T.BufferGeometry();
  const particles=Array.from({length:motesCount},()=>({x:rand()*34-17,y:.16+rand()*2.61,z:rand()*39-15,s:rand()*6.28}));
  const sparks=new T.Points(mist,new T.PointsMaterial({color:0xffab56,size:.019,transparent:true,opacity:.56,
    blending:T.AdditiveBlending,depthWrite:false}));
  sparks.frustumCulled=false;
  mist.setAttribute('position',new T.BufferAttribute(motes,3));scene.add(sparks);
  const ringCount=[29,85,165,260][level];
  const ripples=new T.InstancedMesh(new T.RingGeometry(.92,1,12),new T.MeshBasicMaterial({color:0x789ea5,opacity:.145,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}),ringCount);
  ripples.frustumCulled=false;ripples.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(ripples);
  const o=new T.Object3D();o.rotation.x=-Math.PI/2;
  const rings=Array.from({length:ringCount},()=>({x:rand()*16-8,z:rand()*22-11,s:rand(),t:rand()}));
  function update(time,dt,indoors,drive,walking=false) {
    const eye=camera.position,road=!!(drive||walking);
    sparks.visible=!road;ripples.visible=!road;
    {
      const gust=.149+.061*Math.sin(time*.758);
      for(let i=0;i<streaks.length;i++) {
        const p=streaks[i];
        p.y-=p.s*dt;
        if(p.y<0) {p.y+=11;p.x=rand()*34-17;p.z=rand()*34-17;}
        const j=i*6;
        const x=repeat(p.x,eye.x,34)+(2-p.y)*gust,z=repeat(p.z,eye.z-(drive?9:2),34);
        // Keep the downpour visible through a latched window. The eaves
        // mask it locally, including when viewed from outside.
        if(drive?Math.abs(x-eye.x)<1.97&&Math.abs(z-eye.z)<2.38:!walking&&p.y<3.53&&sheltered(x,z)) {
          data[j+1]=data[j+4]=-8;data[j]=data[j+3]=x;data[j+2]=data[j+5]=z;
          continue;
        }
        const len=p.len,y=road?p.y+eye.y-2.69:p.y;
        data[j]=x;data[j+1]=y+len;data[j+2]=z;
        data[j+3]=x+gust*len;data[j+4]=y;data[j+5]=z+.014;
      }
      pos.needsUpdate=true;
    }
    if(!road) {
      for(let i=0;i<particles.length;i++) {
        const a=particles[i],j=i*3;
        motes[j]=a.x+Math.sin(time*.39+a.s)*.48;
        motes[j+1]=a.y+Math.cos(time*.73+a.s)*.17;
        motes[j+2]=a.z+.79*Math.sin(time*.47+a.s);
      }
      mist.attributes.position.needsUpdate=true;
      for(let i=0;i<rings.length;i++) {
        const a=rings[i];
        a.t+=dt*(.91+a.s);
        if(a.t>1) {a.t=0;a.x=rand()*16-8;a.z=rand()*22-11;}
        const x=repeat(a.x,eye.x,16),z=repeat(a.z,eye.z,22);
        o.position.set(x,sheltered(x,z)?-3:.013,z);
        const s=.016+.114*a.t;
        o.scale.set(s,s,s);o.updateMatrix();ripples.setMatrixAt(i,o.matrix);
      }
      ripples.instanceMatrix.needsUpdate=true;
    }
  }
  return update;
}
