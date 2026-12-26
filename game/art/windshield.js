import * as T from 'three/webgpu';
import {rng} from '../shared/world.js';
import {canvas} from './mesh.js';

// Positions are in metres along the windscreen. Both blade rigs and the
// droplets use this same coordinate system and the same sweep angle.
export const pivots=[.366,-.438],windshieldTilt=.585;
export const sweepAt=time=>(1-Math.cos(time*3.22))*.551;
const halfWidth=.873,height=.762;
function fracture(seed) {
  const rand=rng(seed),segments=[];
  for(let i=0;i<15;i++) {
    const theta=Math.PI*2*(i+rand()*.45)/15,len=rand()**2*.311+.047;
    let x=0,y=0;
    const steps=5+Math.ceil(len*34);
    for(let j=1;j<=steps;j++) {
      const a=theta+(rand()-.5)*.71;
      const dx=Math.cos(a)*len/steps,dy=Math.sin(a)*len/steps;
      segments.push([x,y,x+dx,y+dy,.9-.54*j/steps]);
      if(j>2&&rand()<.35)segments.push([x,y,x+dx-dy*2,y+dy+dx*2,.32]);
      x+=dx;y+=dy;
    }
  }
  return segments;
}
// A small atlas contains one compact bead and one with a long rivulet.
// It is painted once. The whole glass surface is one indexed draw, with
// physical parallax and depth occlusion from the wipers, mirror and pillars.
function water() {
  const map=canvas(256,320,ctx=>{
    for(const x of [64,192]) {
      ctx.save();ctx.translate(x,252);
      if(x>128) {
        const trail=ctx.createLinearGradient(0,-242,0,-27);
        trail.addColorStop(0,'#bddeff00');trail.addColorStop(.72,'#a8c8d344');trail.addColorStop(1,'#81aac176');
        ctx.fillStyle=trail;
        ctx.beginPath();ctx.moveTo(-4,-24);
        ctx.bezierCurveTo(10,-58,-5,-127,12,-246);
        ctx.bezierCurveTo(13,-144,2,-76,14,-28);ctx.fill();
      }
      ctx.scale(1,1.28);
      const dye=ctx.createRadialGradient(3,15,5,0,0,42);
      dye.addColorStop(0,'#c1d8dc16');dye.addColorStop(.44,'#0a111532');
      dye.addColorStop(.75,'#010a1081');dye.addColorStop(.93,'#020506c5');dye.addColorStop(1,'#02080a07');
      ctx.fillStyle=dye;
      ctx.beginPath();ctx.moveTo(0,-42);
      ctx.bezierCurveTo(38,-36,58,23,16,38);
      ctx.bezierCurveTo(-31,56,-64,-22,0,-42);ctx.fill();
      ctx.lineCap='round';ctx.strokeStyle='#cde7f3c9';ctx.lineWidth=8;
      ctx.beginPath();ctx.arc(2,1,34,.42,2.13);ctx.stroke();
      ctx.fillStyle='#e6f4ffd1';ctx.beginPath();ctx.ellipse(-16,-23,10,4,-.57,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#d5eefea6';ctx.beginPath();ctx.arc(12,22,6,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }
  });
  map.anisotropy=1;
  return map;
}

function crackedGlass(panel) {
  const positions=[],colors=[];
  for(const [x,y,xx,yy,a] of fracture(713)) {
    positions.push(x,y,0,xx,yy,0);
    for(let i=0;i<2;i++)colors.push(.67,.79,.84,a*.77);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  const cracks=new T.LineSegments(geo,new T.LineBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,fog:false
  }));
  cracks.name='Impact fracture';cracks.renderOrder=8;
  panel.add(cracks);
  return cracks;
}
export function windshield(cabin,level) {
  const panel=new T.Group();
  panel.position.set(0,-.262,-.968);
  panel.rotation.x=windshieldTilt;
  cabin.add(panel);
  const rand=rng(2935),count=[182,315,574,810][level];
  const positions=new Float32Array(count*12),colors=new Uint8Array(count*16).fill(255);
  const indices=[],uv=[];
  const drops=Array.from({length:count},(_,i)=>{
    const x=-.354+halfWidth*(2*rand()-1),y=rand()*height,r=.43+rand()**3*2.34;
    const trail=r>2.13,u=trail?.5:0,v=trail?1:.425;
    const j=i*4;
    uv.push(u,0,u+.5,0,u+.5,v,u,v);
    indices.push(j,j+1,j+2,j,j+2,j+3);
    const radius=r*[.00244,.0022,.00208,.00196][level];
    return {x,y,r,opacity:rand(),width:radius*1.6,bottom:radius*1.7,top:radius*(trail?6.3:1.7)};
  });
  const geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
  const color=new T.BufferAttribute(colors,4,true).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('color',color);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  geo.boundingSphere=new T.Sphere(new T.Vector3(-.354,height*.5,0),1);
  const rain=new T.Mesh(geo,new T.MeshBasicMaterial({map:water(),vertexColors:true,
    transparent:true,depthWrite:false,fog:false}));
  rain.name='Rain on glass';rain.renderOrder=7;
  panel.add(rain);
  const cracks=crackedGlass(panel);
  let last=null;
  return (time,dt,d)=>{
    const sweep=sweepAt(time),lo=Math.min(last??sweep,sweep)-.036,hi=Math.max(last??sweep,sweep)+.037;
    last=sweep;
    const pressure=Math.abs(d.speed)/22;
    for(let i=0;i<count;i++) {
      const p=drops[i],x=p.x,y=p.y;
      for(const pivot of pivots) {
        const dx=pivot-x,r2=dx*dx+y*y;
        if(r2<.039||r2>.547)continue;
        const angle=Math.atan2(y,dx)-.094;
        if(angle>lo&&angle<hi)p.opacity=0;
      }
      p.opacity=Math.min(1,p.opacity+dt*(.384+pressure*.49));
      p.y-=dt*(.0021*p.r*p.r+.0011-pressure*.0026);
      p.x+=dt*(.002+d.angular*.013)*p.r;
      if(p.y<0||p.y>height||Math.abs(p.x+.354)>halfWidth) {
        p.y=.59+rand()*.156;p.x=-.354+halfWidth*(2*rand()-1);p.opacity=.12;
      }
      const j=i*12,k=i*16;
      positions[j]=positions[j+9]=x-p.width;
      positions[j+3]=positions[j+6]=x+p.width;
      positions[j+1]=positions[j+4]=y-p.bottom;
      positions[j+7]=positions[j+10]=y+p.top;
      colors[k+3]=colors[k+7]=colors[k+11]=colors[k+15]=Math.round(p.opacity*233);
    }
    pos.needsUpdate=color.needsUpdate=true;
    cracks.visible=!!d.damage&&d.damage!=='strip'&&!d.rear;
    if(cracks.visible)cracks.position.set(d.side<0?-.597:.292,.31,.001);
  };
}
