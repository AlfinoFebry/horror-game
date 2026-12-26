import { rng } from '../shared/world.js';

const rand=rng(452);
const table=Float32Array.from({length:256*256},()=>rand());
const hermite=f=>f*f*(3-2*f);
export function noise(x,y,nx=256,ny=nx) {
  const ix=Math.floor(x),iy=Math.floor(y);
  const u=hermite(x-ix),v=hermite(y-iy);
  const i0=(ix%nx+nx)%nx,i1=(i0+1)%nx,j0=(iy%ny+ny)%ny,j1=(j0+1)%ny;
  const a=(j0&255)<<8,b=(j1&255)<<8;
  return (table[a+(i0&255)]*(1-u)+table[a+(i1&255)]*u)*(1-v)+(table[b+(i0&255)]*(1-u)+table[b+(i1&255)]*u)*v;
}
export function fbm(x,y,n=5) {
  let value=0,amp=.54;
  for(let i=0;i<n;i++) {value+=amp*noise(x,y);x=x*2.03+1.8;y=y*2.03+2.3;amp*=.48;}
  return value;
}
