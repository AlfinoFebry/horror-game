import { launch,watch } from './chromium.mjs';
import { createVillageServer } from '../server.mjs';
import fs from 'node:fs/promises';
import { strict as assert } from 'node:assert';

// Reproduce the same poses on each build, using the browser's actual render
// passes including flashlight shadows, the mirror, and wet-ground reflections.
// Run sequentially on an idle machine. Timing depends on the GPU and browser.
const presets=(process.env.QUALITY || '2').split(',').map(Number);
const frames=Number(process.env.FRAMES)||94;
const target=Number(process.env.TARGET)||0;
const prefix=process.env.REPORT||'benchmark';
const server=createVillageServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await launch();
await fs.mkdir('.cache',{recursive:true});
try {
  for(const quality of presets) {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const issues=watch(page);
    await page.route('**/main.js',async r=>{
      const a=await r.fetch();
      await r.fulfill({response:a,body:await a.text()+'\nwindow.play=app;'});
    });
    await page.goto(base+'/?quality='+quality+(process.env.GL?'&webgl':''));
    await page.waitForSelector('#loading',{state:'hidden',timeout:80000});
    if(target)await page.evaluate(frameTarget=>play.applySettings({...play.settings,frameTarget}),target);
    await page.evaluate(()=>{
      play.tick=()=>{};
      window.pose=async name=>{
        if(name==='gate')return;
        if(name==='road') {
          play.startSolo();
          const {roadCenter,roadSlope}=await import('./shared/road.js');
          Object.assign(play.s.drive,{pos:17,z:-17,x:roadCenter(17),yaw:-Math.atan(roadSlope(17))});
          play.s.phaseTime=5;return;
        }
        if(name==='follow') {
          play.input.outside=true;
          Object.assign(play.s.drive,{speed:10,engine:3050,gear:2});
          return;
        }
        if(name==='walk') {
          const d=play.s.drive;
          Object.assign(d,{speed:0,damage:'barrier'});
          play.s.wreck={damage:'barrier',side:1};play.game.onFoot();play.sync(play.s,[]);
          play.s.phaseTime=5;return;
        }
        if(name==='entry') {
          play.game.arrive();
          play.sync(play.s,[]);
        }
        play.s.elapsed=181;
        if(name==='window') {
          const {HOUSE,world,face}=await import('./shared/world.js');
          const h=HOUSE.warung,at=world(h,-2.41,2.14),yaw=face(at,world(h,-2.6,3.8));
          Object.assign(play.p,at,{yaw,pitch:.015,house:'warung',light:true});
          Object.assign(play.input,{yaw,pitch:.015});
          if(!play.game.peek(play.p))throw new Error('Window encounter did not start.');
          return;
        }
        const points={
          entry:[-.12,21.94,-.05,0,null,0,4],
          square:[-.26,11.45,-.14,-.06,null,.5,3],
          chase:[-1.78,3.31,-.34,-.1,null,-.63,.27],
          room:[6.57,9.6,2.68,-.1,'warung',0,4],
          interior:[6.57,9.6,-.44,-.13,'warung',0,4]
        };
        const [x,z,yaw,pitch,house,gx,gz]=points[name];
        Object.assign(play.input,{yaw,pitch});
        Object.assign(play.p,{x,z,yaw,pitch,house,light:true});
        Object.assign(play.s.hunter,{x:gx,z:gz,walk:0,yaw:0,peek:null});
        play.fx={};
      };
    });
    const stats=[];
    for(const name of ['gate','road','follow','walk','entry','square','chase','room','interior','window']) {
      await page.evaluate(n=>window.pose(n),name);
      if(target)await page.waitForTimeout(5600);
      const result=await page.evaluate(async count=>{
        // Count actual 3D frames. The input and simulation loop can run more
        // often than the GPU when the queue is full.
        const frame=()=>new Promise(resolve=>{
          const before=play.frame;
          function check(t) {
            if(play.frame!==before)resolve(t);
            else requestAnimationFrame(check);
          }
          requestAnimationFrame(check);
        });
        const {renderer,backend}=play.view,info=renderer.info;
        for(let i=0;i<26;i++)await frame();
        const buckets={},prev=info.update;
        let t=await frame();
        const timing=[],calls=[],tri=[];
        for(let i=0;i<count;i++) {
          const stamp=await frame();
          timing.push(stamp-t);t=stamp;
          calls.push(info.render.drawCalls);
          tri.push(info.render.triangles);
        }
        info.update=function(object,n,k) {
          if(object.isMesh) {
            const key=object.name.trim()||'misc';
            buckets[key]=(buckets[key]||0)+n*k/3;
          }
          prev.call(this,object,n,k);
        };
        for(let i=0;i<10;i++)await frame();
        info.update=prev;
        const summary=a=>{
          a.sort((a,b)=>a-b);
          return [a.reduce((a,b)=>a+b,0)/a.length,a[Math.floor(.5*a.length)],a[Math.floor(.95*a.length)]].map(v=>+v.toFixed(1));
        };
        const ms=summary(timing);
        return {backend,ms,fps:Math.round(1000/ms[0]),scale:play.view.budget.scale,external:play.world.exterior.visible,
          watcher:play.ghosts.P.root.visible&&play.ghosts.P.root.fullDetail&&play.ghosts.P.grin.visible,calls:summary(calls),tri:summary(tri),
          costs:Object.fromEntries(Object.entries(buckets).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,Math.round(v/10)]))};
      },frames);
      stats.push({name,...result});
      console.log(quality,result.backend,name,'fps',result.fps,'scale',result.scale,'ms',result.ms.join('/'),'draws',result.calls[1],'tri',result.tri[1]);
      if(name==='window')assert.ok(result.external&&result.watcher);
      if(name==='interior')assert.ok(!result.external);
      if(process.env.SHOTS)await page.screenshot({path:'.cache/'+prefix+quality+'-'+name+'.png'});
    }
    await fs.writeFile('.cache/'+prefix+quality+'.json',JSON.stringify(stats,null,2));
    assert.deepEqual(issues,[]);
    await page.close();
  }
} finally {await browser.close();server.close();}
