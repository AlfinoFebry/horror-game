import { canvas } from './mesh.js';

// Begin baking all three faces during renderer startup. The standalone HTML
// contains the same worker source bundled as code, without file:// imports.
export async function paintPortraits(quality) {
  if(!globalThis.Worker||!globalThis.OffscreenCanvas||navigator.hardwareConcurrency<3)return [];
  const embedded=typeof PORTRAIT_SOURCE==='string';
  const url=embedded?URL.createObjectURL(new Blob([PORTRAIT_SOURCE],{type:'text/javascript'})):
    new URL('./portrait-worker.js',import.meta.url);
  const pending=[0,1,2],result=[];
  function work() {
    return new Promise(resolve=>{
      let worker;
      try {worker=new Worker(url,{type:'module'});} catch {resolve();return;}
      const timer=setTimeout(stop,14000);
      function stop() {clearTimeout(timer);worker.terminate();resolve();}
      function next() {
        if(!pending.length)return stop();
        worker.postMessage({index:pending.shift(),quality});
      }
      worker.onerror=e=>{e.preventDefault();stop();};
      worker.onmessageerror=stop;
      worker.onmessage=({data})=>{
        if(data.map)result[data.index]=data;
        next();
      };
      next();
    });
  }
  try {
    await Promise.all(Array.from({length:Math.min(3,navigator.hardwareConcurrency-1)},work));
  } finally {
    if(embedded)URL.revokeObjectURL(url);
  }
  // Any unsupported worker path falls back per portrait inside makeFace.
  const upload=(image,srgb)=>canvas(image.width,image.height,c=>c.putImageData(image,0,0),srgb);
  return result.map(({map,normalMap})=>({map:upload(map,true),normalMap:upload(normalMap,false)}));
}
