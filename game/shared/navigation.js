import {blocked, canWalk, clamp, dist, LIMITS} from './world.js';

// A single hunter uses a lazily sampled, eight-neighbour A* grid. Cache only
// for the current set of open doors. Never let a diagonal cut a door jamb.
const cell=.37, nx=Math.ceil(2*LIMITS.x/cell), nz=Math.ceil((LIMITS.south-LIMITS.north)/cell), n=nx*nz;
const positions=Array.from({length:n},(_,i)=>({x:(i%nx+.5)*cell-LIMITS.x,z:(Math.floor(i/nx)+.5)*cell+LIMITS.north}));
const ix=p=>clamp(Math.floor((p.x+LIMITS.x)/cell),0,nx-1)+clamp(Math.floor((p.z-LIMITS.north)/cell),0,nz-1)*nx;
const strides=[1,-1,nx,-nx,nx+1,nx-1,-nx+1,-nx-1];
const cost = new Float32Array(n), parent=new Int32Array(n), visited=new Uint8Array(n);
const size=.238;
export class Navigator {
  constructor() {
    this.mask=new Int8Array(n);
    this.key=null;
  }
  path(a,b,open) {
    if(canWalk(a,b,open,size)) return [b];
    const key=Object.keys(open).filter(k=>open[k]).sort().join(',');
    if(key!==this.key) {this.mask.fill(0);this.key=key;}
    const valid=i=>{
      if(i<0||i>=n) return false;
      if(!this.mask[i]) {
        const p=positions[i];
        this.mask[i]=blocked(p.x,p.z,open,size)?-1:1;
      }
      return this.mask[i]>0;
    };
    const nearest=p=>{
      const idx=ix(p);
      if(valid(idx)) return idx;
      let slot=-1,best=Infinity;
      for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++) {
        const i=idx+j*nx+k;
        if(valid(i)&&dist(p,positions[i])<best&&canWalk(p,positions[i],open,.16)) {slot=i;best=dist(p,positions[i]);}
      }
      return slot;
    };
    const start=nearest(a), end=nearest(b);
    if(start<0||end<0) return [];
    const heap=[];
    const offer=(i,w)=>{
      let j=heap.length;
      while(j>0) {
        const up=(j-1)>>1;
        if(heap[up].w<=w) break;
        heap[j]=heap[up]; j=up;
      }
      heap[j]={i,w};
    };
    const take=()=>{
      const value=heap[0],last=heap.pop();
      if(heap.length) {
        let j=0;
        while(j*2+1<heap.length) {
          let k=j*2+1;
          if(k+1<heap.length && heap[k+1].w<heap[k].w) k++;
          if(last.w<=heap[k].w) break;
          heap[j]=heap[k]; j=k;
        }
        heap[j]=last;
      }
      return value.i;
    };
    cost.fill(Infinity);visited.fill(0);cost[start]=0;parent[start]=-1;
    offer(start,0);
    let closest=start,closestDist=dist(a,b);
    while(heap.length) {
      const i=take();
      if(visited[i]) continue;
      visited[i]=1;
      const d=dist(positions[i],b);
      if(d<closestDist) {closest=i;closestDist=d;}
      if(i===end) {closest=i;break;}
      for(const s of strides) {
        const next=i+s;
        if(visited[next]||!valid(next)) continue;
        const diag=Math.abs(s)!==1&&Math.abs(s)!==nx;
        if(diag&&(!valid(i+Math.sign(s)*nx)||!valid(i+s-Math.sign(s)*nx))) continue;
        const c=cost[i]+(diag?1.41421356:1);
        if(c>=cost[next]-.0001) continue;
        cost[next]=c;
        parent[next]=i;
        offer(next,c+1.05*dist(positions[next],positions[end])/cell);
      }
    }
    const path=[];
    for(let i=closest;i!==start&&i>=0;i=parent[i]) path.push(positions[i]);
    if(closest===end&&canWalk(positions[end],b,open,.2)) path.unshift(b);
    while(path.length>1&&canWalk(a,path[path.length-2],open,size)) path.pop();
    return path.reverse();
  }
}
