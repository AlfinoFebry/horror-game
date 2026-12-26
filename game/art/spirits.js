import {V} from './mesh.js';
import {clamp,dist,face,HOUSE,TARGET,world,lerpAngle,hunterActive} from '../shared/world.js';
import {hunter} from './pocong.js';
import {kuntilanak} from './kuntilanak.js';

export function spirits(view,parent) {
  const {m,level,camera}=view;
  const P=hunter(parent,m,level),K=kuntilanak(parent,m,level);
  const light={x:0,y:1.7,z:0,color:0xb3cccb,power:.36,weight:2.1,range:2.78};
  let lastPeek=null;
  const desired=V(),camDir=V(),side=V(),up=V();
  function update(s,p,dt,time,fx,menu=false) {
    const g=s?.hunter;
    K.root.visible=false;
    P.root.visible=menu||!!s&&hunterActive(s);
    let lit=false,smile=false;
    P.root.rotation.x=0;P.root.rotation.z=0;
    P.body.rotation.set(0,0,0);
    P.head.rotation.set(.042,.01,.02);
    K.feet.forEach((foot,i)=>foot.rotation.x=.067*Math.sin(time*2.19+Math.PI*i));
    if(menu) {
      P.root.position.set(.52,.029,6.23);
      P.root.rotation.y=-.075;
      P.head.rotation.z=.11+.044*Math.sin(time*.53);
      P.body.position.y=.026;
    } else if(g&&P.root.visible) {
      desired.set(g.x,0,g.z);
      if(g.peek) {
        const w=TARGET[g.peek],h=HOUSE[w.h],at=world(h,w.lx,w.lz+.315);
        desired.set(at.x,.031+Math.sin(time*.91)*.027,at.z);
        smile=true;lit=true;
        P.head.rotation.z=.194+.046*Math.sin(time*1.6);
        P.head.rotation.y=clamp(lerpAngle(g.yaw,face(g,p)+Math.PI,1)-g.yaw,-.51,.51);
        P.head.rotation.x=.071+.021*Math.sin(time*.85);
        P.body.position.y=0;
        P.root.rotation.y=g.yaw;
        Object.assign(light,{...world(h,w.lx+.24,w.lz+.037),y:1.56,power:.071,color:0xacc6de,range:.86});
      } else {
        const stride=g.step%1,fraction=clamp((stride-.069)/.887);
        const step=g.walk>0?4*fraction*(1-fraction):0;
        const drop=fx.manifest>0?Math.max(0,(fx.manifest-.6)/.44)**2*1.39:0;
        P.body.position.y=.026+step*(g.mode==='chase'?.351:.247)+drop;
        P.body.rotation.x=step*.099;
        P.body.rotation.z=step*Math.sin(g.step*Math.PI)*.038;
        P.head.rotation.x=.04-.072*Math.sin(stride*6.28)*step;
        P.head.rotation.z=Math.sin(time*1.2)*.063-P.body.rotation.z*.61;
        if(g.lungeAt===p.id) P.head.rotation.x=-.075;
        P.root.rotation.y=lerpAngle(P.root.rotation.y,g.yaw,clamp(dt*12));
      }
      P.root.position.lerp(desired,dist(g,P.root.position)>3||lastPeek!==g.peek?1:clamp(dt*19));
      lastPeek=g.peek;
    }
    P.grim.visible=!smile;P.grin.visible=smile;
    P.root.fullDetail=smile||fx?.kind==='caught'&&fx.left>0;
    K.root.fullDetail=fx?.kind==='kuntilanak'&&fx.left>0;
    if(fx?.kind&&fx.left>0) {
      const caught=fx.kind==='caught',object=caught?P:K;
      const life=1-fx.left/fx.length;
      const approach=clamp((life-.085)/.273);
      const back=clamp((life-.65)/.34);
      const D=.354+(1-approach)**3*1.71+Math.pow(back,2)*2.91;
      const offset=fx.variant===1?.32:fx.variant===2?-.32:0;
      camera.getWorldDirection(camDir);
      side.setFromMatrixColumn(camera.matrixWorld,0);
      up.setFromMatrixColumn(camera.matrixWorld,1);
      desired.copy(camera.position).addScaledVector(camDir,D)
        .addScaledVector(side,offset*(1-approach)+Math.sin(time*47)*.006)
        .addScaledVector(up,.009+.006*Math.sin(time*65));
      object.root.visible=true;
      if(!caught) P.root.visible=false;
      object.root.position.copy(desired);
      object.root.rotation.set(camera.rotation.x,camera.rotation.y,0,'YXZ');
      object.root.position.addScaledVector(V(0,1,0).applyQuaternion(object.root.quaternion),-object.head.position.y);
      object.head.rotation.set(.1+Math.sin(time*35)*.033,.035,Math.sin(time*19)*.108+(fx.variant===2?-.273:.151));
      if(caught) {P.body.position.y=0;P.body.rotation.x=0;}
      else for(let i=0;i<2;i++) {
        const reach=clamp(approach*(i===0?1.11:.946));
        K.arms[i].rotation.set(-.16-reach*1.166,0,(i?1:-1)*(.06+.162*reach));
      }
      lit=true;
      const pt=desired.clone().addScaledVector(camDir,-.269).addScaledVector(side,-.176).addScaledVector(up,.136);
      Object.assign(light,{x:pt.x,y:pt.y,z:pt.z,color:0xc3dcf8,power:caught?.108:.121,range:.98,weight:3,spirit:true});
    } else if(p?.illusion&&p.house&&p.illusionLeft>11.94) {
      const d=TARGET[p.illusion],h=HOUSE[p.house];
      const a=world(h,d.side===1?.64:-.64,d.lz-d.side*.54);
      K.root.visible=true;
      K.root.position.set(a.x,.368+Math.sin(time*2)*.043,a.z);
      K.root.rotation.set(0,face(a,p)+Math.PI,0);
      K.head.rotation.set(.123+Math.sin(time*.964)*.053,0,.12+.07*Math.sin(time*1.55));
      K.arms.forEach((arm,i)=>arm.rotation.set((i===1?-.217:.074)+Math.sin(time*2+i*2)*.076,0,i===1?.042:-.042));
      Object.assign(light,{x:a.x+.34,y:1.93,z:a.z+.461,color:0xbcd7ef,power:.35,range:1.72,weight:1.5,spirit:true});
      lit=true;
    }
    return lit?light:null;
  }
  return {P,K,update};
}
