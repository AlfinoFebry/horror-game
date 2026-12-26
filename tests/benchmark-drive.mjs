// Follow the same wet road at each preset with keyboard-equivalent control
// signals. Measure wall-clock intervals between real 3D frames, including
// the cost of streaming vegetation, mirrors and changing camera views.
import {strict as assert} from 'node:assert';
import fs from 'node:fs/promises';
import {launch,watch} from './chromium.mjs';
import {createVillageServer} from '../server.mjs';
import {exits} from '../game/shared/world.js';

const presets=(process.env.QUALITY||'2').split(',').map(Number);
const gl=!!process.env.GL,target=Number(process.env.TARGET)||0;
const server=createVillageServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await launch();

function timings(ms) {
  const sorted=ms.slice().sort((a,b)=>a-b);
  const quantile=p=>+sorted[Math.floor(ms.length*p)].toFixed(1);
  return {
    frames:ms.length,fps:+(1000*ms.length/ms.reduce((sum,t)=>sum+t,0)).toFixed(1),
    median:quantile(.5),p95:quantile(.95),p99:quantile(.99),
    over100:sorted.filter(t=>t>100).length
  };
}

try {
  await fs.mkdir('.cache',{recursive:true});
  const pilot=(await fs.readFile(new URL('pilot.mjs',import.meta.url),'utf8')).replaceAll('../game/shared/','./shared/');
  for(const quality of presets) {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=watch(page);
    await page.route('**/main.js',async route=>{
      const r=await route.fetch();
      await route.fulfill({response:r,body:await r.text()+'\nwindow.play=app;'});
    });
    await page.route('**/pilot-test.mjs',route=>route.fulfill({contentType:'text/javascript',body:pilot}));
    await page.goto(base+'/?quality='+quality+(gl?'&webgl':''));
    await page.waitForSelector('#loading',{state:'hidden',timeout:90000});
    if(target)await page.evaluate(frameTarget=>play.applySettings({...play.settings,frameTarget}),target);
    await page.locator('[data-menu=play]').click();await page.locator('[data-action=depart]').click();
    await page.waitForFunction(()=>play.s?.phaseTime>2,null,{timeout:60000});
    await page.evaluate(async()=>{
      const {steer}=await import('./pilot-test.mjs');
      const read=play.input.read.bind(play.input),render=play.render.bind(play);
      let t0;
      window.samples={cabin:[],follow:[],slow:[]};
      play.render=dt=>{
        const start=performance.now(),d=play.s.drive;
        const eye=play.input.outside?'follow':'cabin';
        if(t0&&play.s.phase==='drive') {
          const delta=start-t0;
          samples[eye].push(delta);
          if(delta>100)samples.slow.push({eye,at:Math.round(d.pos),ms:Math.round(delta)});
        }
        t0=start;
        render(dt);
      };
      play.input.read=dt=>{
        const u=read(dt);
        if(play.s.phase!=='drive')return u;
        const d=play.s.drive;
        const follow=d.pos>=130&&d.pos<260||d.pos>365;
        if(follow!==play.input.outside)play.input.switchCamera();
        return {...u,...steer(d,undefined,10)};
      };
    });
    await page.waitForFunction(()=>['walk','village'].includes(play.s?.phase),null,{timeout:140000});
    const data=await page.evaluate(()=>({
      samples,quality:play.view.level,route:play.s.route,phase:play.s.phase,
      backend:play.view.backend,scale:play.view.budget.scale
    }));
    assert.deepEqual(errors,[]);assert.equal(data.phase,'village');
    assert.deepEqual(data.route,exits.slice(0,3));
    const summary={};
    for(const view of ['cabin','follow']) {
      summary[view]=timings(data.samples[view]);
      console.log(quality,data.backend,view,JSON.stringify(summary[view]));
    }
    await fs.writeFile('.cache/drive'+quality+(gl?'gl':'')+(target?'-'+target:'')+'.json',
      JSON.stringify({...data,target,summary},null,2));
    await page.close();
  }
} finally {await browser.close();server.close();}
