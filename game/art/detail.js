// Share the procedural mesh's vertex streams (positions, UVs, normals, colour)
// across LODs. Only the index ranges change. This preserves the original skin,
// weave and wind animation and requires no mesh jobs on the render thread.
export function primitivePatch(buffer,first,base,geometry) {
  const p=geometry.parameters;
  if(!p)return;
  let u,v,shape;
  switch(geometry.type) {
    case 'SphereGeometry':u=p.heightSegments;v=p.widthSegments;shape='sphere';break;
    case 'CylinderGeometry':u=p.heightSegments;v=p.radialSegments;shape='pipe';break;
    case 'TubeGeometry':u=p.tubularSegments;v=p.radialSegments;shape='tube';break;
    case 'TorusGeometry':u=p.radialSegments;v=p.tubularSegments;shape='ring';break;
    default:return;
  }
  buffer.patches.push({first,end:buffer.idx.length,base,u,v,shape,p});
}

function coarser(dst,src,patch,tier) {
  const {first,end,base,u,v,shape,flip,keep,p}=patch;
  const step=tier===1?2:5;
  // Retain the seam vertices on either side of every surface. Even irregular
  // counts (three-sided cords, low-poly tree stems) must stay closed.
  const count=(n,min)=>Math.min(n,Math.max(min,Math.ceil(n/step)));
  let rows=count(u,3),cols=count(v,3);
  if(shape==='sphere') {
    rows=count(u,tier===1?3:2);cols=count(v,tier===1?4:3);
  } else if(shape==='pipe') {
    rows=u;cols=count(v,tier===1?5:3);
  } else if(shape==='tube') {
    rows=count(u,p.closed?12:3);
  } else if(shape==='ring') {
    cols=count(v,8);
  } else {
    // The broad silhouette of each banana leaf and fern stays curved.
    // Keep both halves of its spine, even in the coarsest version.
    if(v===2||v===4)cols=Math.min(v,2);
    if(v===2)rows=count(u,tier===1?3:2);
    if(v<=5&&u>5)rows=count(u,tier===1?5:3);
    if(u>40&&v>20) {
      rows=count(u,12);cols=count(v,10);
    }
  }
  if(rows===u&&cols===v) {
    for(let k=first;k<end;k++)dst.push(src[k]);
    return;
  }
  let row=0;
  for(let i=1;i<=rows;i++) {
    const next=Math.round(i*u/rows);
    let col=0;
    for(let j=1;j<=cols;j++) {
      const right=Math.round(j*v/cols);
      if(!keep||keep((row+next)/(2*u),(col+right)/(2*v))) {
        const a=base+row*(v+1)+col,b=base+next*(v+1)+col;
        const c=b+right-col,d=a+right-col;
        if(shape==='sphere') {
          if(i>1)dst.push(d,a,c);
          if(i<rows)dst.push(a,b,c);
        } else if(shape==='pipe') {
          if(p.radiusTop||i>1)dst.push(a,b,d);
          if(p.radiusBottom||i<rows)dst.push(b,c,d);
        } else if(flip||shape==='ring') dst.push(a,d,b,b,d,c);
        else dst.push(a,b,d,b,c,d);
      }
      col=right;
    }
    row=next;
  }
  if(shape==='pipe'&&!p.openEnded) {
    let start=base+(u+1)*(v+1);
    for(const top of [true,false]) {
      if(!(top?p.radiusTop:p.radiusBottom))continue;
      for(let j=0;j<cols;j++) {
        const a=start+v+Math.round(j*v/cols),b=start+v+Math.round((j+1)*v/cols);
        if(top)dst.push(a,b,start);
        else dst.push(b,a,start);
      }
      start+=v*2+1;
    }
  }
}

// Unmodified parts of a batch (quads, boxes) are copied exactly. Compute
// normals on the original index only, before appending the reduced ranges.
export function buildRanges(geometry,buffer) {
  const src=buffer.idx;
  const ranges=[[0,src.length]];
  if(!buffer.patches.length||src.length<360)return ranges;
  const extra=[];
  for(let tier=1;tier<=2;tier++) {
    let cursor=0;
    const start=extra.length;
    for(const patch of buffer.patches) {
      for(;cursor<patch.first;cursor++)extra.push(src[cursor]);
      coarser(extra,src,patch,tier);
      cursor=patch.end;
    }
    for(;cursor<src.length;cursor++)extra.push(src[cursor]);
    const count=extra.length-start;
    if(count>=ranges.at(-1)[1]*.93) {
      extra.length=start;
      ranges.push(ranges.at(-1));
    } else ranges.push([start+src.length,count]);
  }
  if(extra.length) {
    const attr=geometry.index;
    const indices=new attr.array.constructor(src.length+extra.length);
    indices.set(attr.array);indices.set(extra,src.length);
    geometry.setIndex(new attr.constructor(indices,1));
    geometry.setDrawRange(0,src.length);
  }
  return ranges;
}

// A Schmitt trigger keeps a camera bob or small network corrections from
// switching back and forth. Quality and lens angle change the thresholds.
export function chooseTier(previous,distance,limits) {
  let tier=Math.max(0,previous);
  while(tier<limits.length&&distance>limits[tier]*(previous<0?1:1.06))tier++;
  while(tier&&distance<limits[tier-1]*.91)tier--;
  return tier;
}

export class SceneDetail {
  constructor(quality) {
    this.scale=[.74,.89,1,1.18][quality];
    this.groups=[];
  }
  track(origin,limits,apply,pinned=null) {
    this.groups.push({origin,limits,apply,pinned,tier:-1});
  }
  // Geometry within a material batch switches together, so every view of
  // the frame (including the reflected player view) uses consistent detail.
  batch(limits,meshes) {
    if(!meshes.length)return;
    const root=limits.rig;
    const origin=limits.origin||root?.position;
    if(!origin)throw new Error('LOD needs a world anchor.');
    this.track(origin,limits.distances,tier=>{
      for(const [mesh,ranges] of meshes) {
        mesh.visible=tier<3;
        if(mesh.visible) {
          const [start,count]=ranges[Math.min(tier,ranges.length-1)];
          mesh.geometry.setDrawRange(start,count);
        }
      }
    },root);
  }
  update(camera) {
    const {x,z}=camera.position;
    const lens=Math.min(1.65,Math.max(.78,.7265/Math.tan(camera.fov*Math.PI/360)));
    const inverse=1/(this.scale*lens);
    for(const g of this.groups) {
      const dx=Math.max(0,Math.abs(g.origin.x-x)-(g.origin.hx||0));
      const dz=Math.max(0,Math.abs(g.origin.z-z)-(g.origin.hz||0));
      const distance=Math.hypot(dx,dz)*inverse;
      const tier=g.pinned?.fullDetail?0:chooseTier(g.tier,distance,g.limits);
      if(tier!==g.tier) {
        g.apply(tier);g.tier=tier;
      }
    }
  }
}
