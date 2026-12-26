import {rng} from '../shared/world.js';
import {fbm} from '../art/noise.js';

// A cheap, deterministic view of the mountain pass while the GPU compiles
// the village. This layer fades out as soon as the first live frame is ready.
export function twilight(loading) {
  const r=rng(718),canvas=document.createElement('canvas');
  const tall=innerHeight>innerWidth*1.21;
  const w=canvas.width=tall?640:1280,h=canvas.height=tall?1040:738;
  const x=tall?w*.526:w*.713,y=tall?h*.108:h*.242;
  const c=canvas.getContext('2d');
  const sky=c.createRadialGradient(x,y,4,x,y,w*.761);
  for(const [t,color] of [[0,'#d4dfd9'],[.027,'#829ea1'],[.1,'#46646b'],[.286,'#253e47'],[.614,'#102229'],[1,'#071114']])sky.addColorStop(t,color);
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  c.fillStyle='#dbe5dd';c.beginPath();c.arc(x,y,w*.018,0,2*Math.PI);c.fill();
  const haze=()=>{
    const a=c.createLinearGradient(0,0,0,h*.76);
    a.addColorStop(0,'#7499a100');a.addColorStop(.61,'#7da4ab32');a.addColorStop(1,'#22617402');
    c.fillStyle=a;c.fillRect(0,0,w,h);
  };
  for(let j=0;j<5;j++) {
    const points=[];
    const base=h*(tall?.28:.458)+h*j*.093;
    for(let i=0;i<=w;i+=2) {
      const ridges=fbm(i*.0031,j*8.82,7);
      const top=base+(ridges-.46)*h*.22-h*.132*Math.min(1,Math.abs(i-x)*2/w);
      points.push([i,top]);
    }
    c.fillStyle=['#29424a','#1c353e','#142a32','#0d1e23','#081417'][j];
    c.beginPath();c.moveTo(0,h);
    for(const [px,py] of points)c.lineTo(px,py);
    c.lineTo(w,h);c.closePath();c.fill();
    for(const [px,py] of points) {
      const size=3+r()**3*(j+1)**2*2.6;
      c.fillRect(px,py-size,1+j/4,size+2);
      for(let k=0;k<6;k++) {
        const u=.18+r()*.7;
        c.beginPath();c.ellipse(px+size*(r()-.5)*.45,py-size*u,size*(.052+r()*.151),size*.084,(r()-.5)*1.3,0,Math.PI*2);c.fill();
      }
    }
    if(j<4)haze();
  }
  const p=c.getImageData(0,0,w,h),d=p.data;
  for(let i=0;i<d.length;i+=4) {
    const u=i/4%w,v=Math.floor(i/(w*4));
    const mist=fbm(u*.005,v*.025,4);
    const tone=12*r()-6+(mist-.5)*28;
    d[i]+=tone;d[i+1]+=tone;d[i+2]+=tone;
  }
  c.putImageData(p,0,0);
  loading.prepend(canvas);
  loading.classList.add('intro');
  return ()=>{loading.classList.remove('intro');canvas.remove();};
}
