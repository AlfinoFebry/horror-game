import * as T from 'three/webgpu';
import {mesh,V,tint,TAU} from './mesh.js';
import {clamp} from '../shared/world.js';

// One continuous hand around the rim, measured in millimetres. Blend the
// palm, wrist, phalanges and finger pads in a scalar field. A surface net
// extracts the outer skin only. The left hand reuses the same geometry.
function sculpture(step) {
  const x0=101,y0=-139,z0=-56;
  const nx=Math.ceil(182/step),ny=Math.ceil(231/step),nz=Math.ceil(218/step);
  const plane=nx*ny,field=new Float32Array(plane*nz).fill(50);
  function stamp(xa,ya,za,xb,yb,zb,k,distance) {
    const startX=Math.max(0,Math.floor((xa-x0)/step)),endX=Math.min(nx,Math.ceil((xb-x0)/step));
    const startY=Math.max(0,Math.floor((ya-y0)/step)),endY=Math.min(ny,Math.ceil((yb-y0)/step));
    const startZ=Math.max(0,Math.floor((za-z0)/step)),endZ=Math.min(nz,Math.ceil((zb-z0)/step));
    for(let z=startZ;z<endZ;z++)for(let y=startY;y<endY;y++) {
      const wy=y0+y*step,wz=z0+z*step;
      let i=z*plane+y*nx+startX;
      for(let x=startX;x<endX;x++,i++) {
        const d=distance(x0+x*step,wy,wz);
        const h=Math.max(0,k-Math.abs(field[i]-d));
        field[i]=Math.min(field[i],d)-h*h/(4*k);
      }
    }
  }
  function palm(x,y,z,a,b,c,angle) {
    const co=Math.cos(angle),si=Math.sin(angle);
    const extent=Math.max(a,b,c)+26;
    stamp(x-extent,y-extent,z-extent,x+extent,y+extent,z+extent,11,(u,v,w)=>{
      const dx=(u-x)/a,dy=((v-y)*co+(w-z)*si)/b,dz=((w-z)*co-(v-y)*si)/c;
      return (Math.sqrt(dx*dx+dy*dy+dz*dz)-1)*c;
    });
  }
  function bone([x,y,z,r],[u,v,w,s],soft) {
    const a=u-x,b=v-y,c=w-z,l=a*a+b*b+c*c,h=Math.max(r,s)+soft+3;
    stamp(Math.min(x,u)-h,Math.min(y,v)-h,Math.min(z,w)-h,
      Math.max(x,u)+h,Math.max(y,v)+h,Math.max(z,w)+h,soft,(X,Y,Z)=>{
        const dx=X-x,dy=Y-y,dz=Z-z,t=clamp((dx*a+dy*b+dz*c)/l);
        const i=dx-a*t,j=dy-b*t,k=dz-c*t;
        return Math.sqrt(i*i+j*j+k*k)-r-(s-r)*t;
      });
  }
  palm(198,7,26,36,47,24,-.45);
  palm(201,-23,43,32,36,22,-.62);
  bone([199,-18,37,28],[218,-63,81,30.5],13);
  const knuckles=[];
  // Follow the curvature of the wheel rather than a straight row of fingers.
  for(let j=0;j<4;j++) {
    const y=53-j*21.8,r=[10.45,10.7,9.92,9.3][j];
    const x=Math.sqrt(177*177-y*y);
    const path=[
      [197,y-19,29-j,11.6-j*.47],[x+30,y-8,19,r+.7],
      [x+32,y-3,2,r],[x+25,y+1,-16,r+.3],
      [x+8,y+2,-27,r-.5],[x-10,y+2,-25,r-.95],
      [x-23,y,-14,r-1.4],[x-26,y-2,-5,r-1.45]
    ];
    knuckles.push(path[1]);
    for(let i=1;i<path.length;i++)bone(path[i-1],path[i],i===1?5.4:2.35);
  }
  const thumb=[[193,-27,49,19],[172,-4,41,16.6],[157,12,34,14],
    [146,26,23,12.4],[142,38,10,11.3],[143,47,1,10.7]];
  for(let i=1;i<thumb.length;i++)bone(thumb[i-1],thumb[i],i===1?10:3.3);

  const cells=new Int32Array(field.length).fill(-1);
  const positions=[],normals=[],colors=[],uv=[],indices=[];
  const offsets=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1];
  const edges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const skin=new T.Color(0xb67a58),normal=V();
  function quad(cell,du,dv,inside) {
    const a=cells[cell],b=cells[cell-du],c=cells[cell-du-dv],d=cells[cell-dv];
    if(b<0||c<0||d<0)return;
    if(inside)indices.push(a,b,c,a,c,d);
    else indices.push(a,c,b,a,d,c);
  }
  const values=new Float32Array(8);
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++) {
    const cell=x+nx*y+plane*z;
    if(Math.abs(field[cell])>step*2.7)continue;
    let mask=0;
    for(let j=0;j<8;j++) {
      values[j]=field[cell+offsets[j]];
      if(values[j]<0)mask|=1<<j;
    }
    if(!mask||mask===255)continue;
    let u=0,v=0,w=0,n=0;
    for(let j=0;j<12;j++) {
      const [a,b]=edges[j],da=values[a],db=values[b];
      if((da<0)===(db<0))continue;
      const t=da/(da-db);
      u+=j<4?t:a&1;
      v+=j>=4&&j<8?t:(a>>1)&1;
      w+=j>=8?t:a>>2;
      n++;
    }
    const X=x0+step*(x+u/n),Y=y0+step*(y+v/n),Z=z0+step*(z+w/n);
    const [a,b,c,d,e,f,g,h]=values;
    normal.set(b+d+f+h-a-c-e-g,c+d+g+h-a-b-e-f,e+f+g+h-a-b-c-d).normalize();
    cells[cell]=positions.length/3;
    positions.push(X*.001,Y*.001,Z*.001);
    normals.push(normal.x,normal.y,normal.z);
    uv.push((X+Z*.41)*.0041,(Y-Z*.27)*.0041);
    // Warm the bony areas and darken creases and contact with the leather.
    let blush=0;
    for(const [kx,ky,kz] of knuckles) {
      const d2=(X-kx)**2+(Y-ky)**2+(Z-kz)**2;
      blush+=Math.exp(-d2/336);
    }
    const rim=Math.hypot(Math.hypot(X,Y)-177,Z)-18.2;
    const pressure=clamp((9-rim)/12);
    const fold=clamp((.19-normal.z)*.37)*clamp((Y+39)/31);
    let tone=1-.36*pressure-.13*fold+.022*Math.sin(X*1.92+Y*.27)*Math.sin(Z*.78);
    // The thumbnail and fine creases follow the final curved skin. No
    // floating plates when contact flattens the thumb against the wheel.
    let nail=0,tip=0;
    if(X<167&&Y>3) {
      const along=(Y-Z-28)*.707,across=(X-134.5)*.734+(Y+Z-60)*.48;
      const edge=Math.hypot(along/8.86,across/6.72);
      const dorsal=clamp((-normal.x*.68+(normal.y+normal.z)*.52)*3-1.4);
      nail=clamp((1.06-edge)*4)*dorsal;
      tip=clamp((along-5.3)*.43)*nail;
      tone*=1-.22*dorsal*Math.exp(-((edge-1.08)**2)/.016);
      const ridge=Y-Z+.08*(X-146)**2;
      tone*=1-.16*Math.exp(-((ridge-5)**2)/3.3)-.11*Math.exp(-ridge*ridge/2.1);
    }
    colors.push(skin.r*tone*(1+.091*blush+.28*nail)+tip*.13,
      skin.g*tone*(1-.036*blush+.52*nail)+tip*.11,skin.b*tone*(1+.86*nail)+tip*.11);
    const inside=a<0;
    if(inside!==(b<0))quad(cell,nx,plane,inside);
    if(inside!==(c<0))quad(cell,plane,1,inside);
    if(inside!==(e<0))quad(cell,1,nx,inside);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

// Solve a two-link arm in wheel-column space. The wrist follows the
// rotating grip while the shoulder stays against the driver's seat.
function arm(column,side,material,level) {
  const rows=level?40:24,sides=level?22:15;
  const geo=new T.BufferGeometry(),n=(rows+1)*(sides+1);
  const pos=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  const norm=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  const uv=[],indices=[],shade=[],radius=[];
  const denim=new T.Color(0x3a4846);
  for(let i=0;i<=rows;i++)for(let j=0;j<=sides;j++) {
    const k=i*(sides+1)+j,t=i/rows,a=TAU*j/sides;
    const folds=Math.sin(68*t+.68*Math.sin(a*3))+Math.sin(107*t+a*.4)*.49;
    const r=.047+.026*Math.sin(Math.min(1,t*1.68)*1.57)+.012*clamp((t-.58)*4);
    radius.push((r+.0036*folds+.002*Math.cos(a*6+t*7))*(i===rows?.68:1));
    const c=.85+.106*folds+.09*Math.cos(6*a+2*t);
    shade.push(denim.r*c,denim.g*c,denim.b*c);
    uv.push(j/sides*.39,t*.77);
    if(i&&j)indices.push(k-sides-2,k-sides-1,k-1,k-1,k-sides-1,k);
  }
  geo.setAttribute('position',pos);geo.setAttribute('normal',norm);
  geo.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  geo.boundingSphere=new T.Sphere(V(side*.2,-.13,.26),.5);
  const shirt=mesh(column,geo,material,0,0,0,false);
  shirt.name='Driver sleeve';
  const shoulder=V(side*.176,-.116,.509),wrist=V(),elbow=V();
  const axis=V(),bend=V(),dir=V(),ring=V(),u=V(),v=V(),offset=V(),Z=V(0,0,1);
  const path=Array.from({length:7},()=>V());
  const curve=new T.CatmullRomCurve3(path);
  let last=10;
  return (angle,show)=>{
    shirt.visible=show;
    if(!show||Math.abs(last-angle)<.0001)return;
    last=angle;
    wrist.set(side*.212,-.052,.071).applyAxisAngle(Z,angle);
    const length=axis.subVectors(shoulder,wrist).length();axis.normalize();
    bend.set(side*.43,-.898,-.46);
    bend.addScaledVector(axis,-axis.dot(bend)).normalize();
    const along=(length*length+.307**2-.311**2)/(2*length);
    elbow.copy(wrist).addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,.307**2-along**2)));
    path[0].set(.108*side,-.187,.208).applyAxisAngle(Z,angle);
    path[1].copy(path[0]).multiplyScalar(.161).add(wrist);
    path[0].multiplyScalar(.049).add(wrist);
    path[2].lerpVectors(wrist,elbow,.46);
    path[3].lerpVectors(wrist,elbow,.87);
    path[4].lerpVectors(elbow,shoulder,.15);
    path[5].copy(shoulder);
    path[6].set(side*.134,-.138,.627);
    u.set(.866,side*.5,0).applyAxisAngle(Z,angle);
    for(let i=0;i<=rows;i++) {
      curve.getPoint(i/rows,ring);curve.getTangent(i/rows,dir);
      u.addScaledVector(dir,-dir.dot(u)).normalize();v.crossVectors(dir,u);
      for(let j=0;j<=sides;j++) {
        const k=i*(sides+1)+j,a=TAU*j/sides;
        offset.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
        norm.setXYZ(k,offset.x,offset.y,offset.z);
        offset.multiplyScalar(radius[k]).add(ring);
        pos.setXYZ(k,offset.x,offset.y,offset.z);
      }
    }
    pos.needsUpdate=norm.needsUpdate=true;
  };
}
function cuff(b,side) {
  const pt=(x,y,z)=>[side*x,y,z];
  // Woven, ribbed cuffs around the wrist with a stitched edge and soft folds.
  const base=V(.212,-.052,.071),dir=V(.108,-.187,.208),u=V(.866,.5,0).normalize();
  const v=V().crossVectors(dir,u).normalize();
  const point=(t,a,r)=>{
    const p=base.clone().addScaledVector(dir,t).addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*.92*Math.sin(a));
    return pt(p.x,p.y,p.z);
  };
  b.grid('cloth',9,72,(t,k)=>{
    const a=k*TAU;
    const radius=.025+.022*Math.sin(Math.min(1,t*4)*1.57)+.0008*Math.sin(33*a);
    return [...point(.12*t,a,radius),tint(0x48554f,.96-.17*Math.cos(a*33)),k*.41,t*.07];
  },side===1);
  for(let i=0;i<38;i++){
    const a=TAU*i/38;
    b.pipe('cloth',point(.047,a,.0474),point(.047,a+.101,.0474),.00055,.00055,0x97876a,4);
  }
}
export function driverGrip(parent,details,m,level) {
  const shape=sculpture([4.1,3.25,2.55,2.05][level]);
  const skin=m.skin.clone();skin.roughness=.66;skin.normalScale.set(.12,.12);
  const arms=[];
  for(const side of [-1,1]) {
    const hand=mesh(parent,shape,skin,0,0,0,false);
    hand.name='Driver hand';hand.scale.x=side;
    cuff(details,side);
    arms.push(arm(parent.parent,side,m.cloth,level));
  }
  return show=>{for(const update of arms)update(parent.rotation.z,show);};
}
