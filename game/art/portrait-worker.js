import {anatomy,complexion} from './sculpt.js';

// Transfer raw pixels so the main thread can upload them with the same colour
// space and vertical convention as the non-worker CanvasTexture path.
function paint(width,height,draw) {
  const c=new OffscreenCanvas(width,height);
  const ctx=c.getContext('2d',{willReadFrequently:true});
  draw(ctx,width,height);
  return ctx.getImageData(0,0,width,height);
}
self.onmessage=({data:{index,quality}})=>{
  try {
    const face=anatomy(index===2,index===1);
    const {map,normalMap}=complexion(face,quality,paint);
    self.postMessage({index,map,normalMap},[map.data.buffer,normalMap.data.buffer]);
  } catch {
    self.postMessage({index});
  }
};
