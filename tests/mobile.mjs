import { strict as assert } from 'node:assert';
import { launch,watch } from './chromium.mjs';
import { createVillageServer } from '../server.mjs';

const server=createVillageServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await launch();
const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:1,viewport:{width:390,height:844}});
const errors=watch(page);
const tap=selector=>page.locator(selector).first().tap();
const byText=label=>page.getByText(label,{exact:true}).first().tap();
async function layout() {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const out=await page.evaluate(()=>{
    const errors=[];
    if(document.documentElement.scrollWidth>innerWidth+2) {
      const offenders=[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2);
      errors.push(['page overflow',document.documentElement.scrollWidth,innerWidth,offenders.slice(0,5).map(n=>n.id||n.className)]);
    }
    for(const el of document.querySelectorAll('.menu-choice,.study-name,.study-nav,.study-controls,.touch-top button,.touch-buttons button,#stick,.dialog,#carKeys,.touch-drive button,.grace-note,#sanctuary,#captions')) {
      if(!el.offsetWidth||!el.offsetHeight)continue;
      const rect=el.getBoundingClientRect();
      if(rect.left< -1||rect.right>innerWidth+1||rect.top< -1||rect.bottom>innerHeight+1)
        errors.push([el.id,el.className,rect.toJSON()]);
    }
    return errors;
  });
  assert.deepEqual(out,[]);
}
try {
  await page.route('**/main.js',async r=>{
    const source=await r.fetch();
    await r.fulfill({response:source,body:await source.text()+'\nwindow.play=app;'});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/?quality=0');
  await page.locator('#loading').waitFor({state:'hidden',timeout:60000});
  await layout();
  await byText('Kredit');await byText('Lihat penampakan');
  await layout();
  await page.waitForFunction(()=>play.ghosts.P.root.fullDetail&&play.ghosts.P.root.visible);
  await tap('[aria-label="Hantu berikutnya"]');
  await page.waitForFunction(()=>play.ghosts.K.root.fullDetail&&play.ghosts.K.root.visible);
  await byText('Perbesar');
  await page.waitForFunction(()=>play.panels.studies.zoom>.94);
  await byText('Tampilan penuh');
  await tap('.studies .leave');await byText('Kembali');
  await byText('Pengaturan');await layout();
  await page.selectOption('#frameTarget','60');
  await page.check('#fps');
  await byText('Terapkan');
  assert.equal(await page.evaluate(()=>play.view.budget.target),60);
  await page.waitForFunction(()=>document.querySelector('#frameRate').textContent.includes('FPS'));
  await byText('Permainan Baru');await layout();
  await tap('[data-action=depart]');
  await page.waitForSelector('#carTop');
  await tap('[data-action=camera]');await page.waitForFunction(()=>play.van.root.visible);await layout();
  await tap('[data-action=camera]');await page.waitForFunction(()=>play.drive.cabin.visible);
  await tap('[data-action=lights]');
  await page.waitForFunction(()=>!play.s.drive.lights);
  await tap('[data-action=route]');
  await page.waitForSelector('.route-map');await byText('Lipat peta');
  await layout();
  await page.setViewportSize({width:844,height:390});await layout();
  const fingers=await page.context().newCDPSession(page);
  const stick=await page.locator('#stick').boundingBox();
  const gas=await page.locator('[data-key=KeyW]').boundingBox();
  const touchPoints=[{id:1,x:stick.x+stick.width*.86,y:stick.y+stick.height/2},
    {id:2,x:gas.x+gas.width/2,y:gas.y+gas.height/2}];
  await fingers.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
  await page.waitForFunction(()=>play.s.drive.speed>1&&play.s.drive.steer>.05);
  await page.waitForFunction(()=>play.s.phase==='crash');
  await fingers.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>play.s.phase==='walk');
  await page.waitForSelector('#stick');await layout();
  assert.ok(await page.locator('#travelInfo').textContent().then(t=>t.includes('Jalan kaki')));
  await tap('[data-action=route]');await page.waitForSelector('.route-map');await byText('Lipat peta');
  await tap('[data-action=pause]');await tap('[data-action=home]');
  await byText('Lanjutkan');await page.waitForFunction(()=>play.s?.phase==='walk');
  await tap('[data-action=pause]');await tap('[data-action=home]');
  await byText('Permainan Baru');await tap('[data-action=new]');await tap('[data-action=startHere]');
  await page.waitForSelector('#sanctuary');
  assert.ok(await page.locator('#task').textContent().then(t=>t.includes('Cari perlengkapan mobil')));
  assert.ok(await page.locator('#stats').textContent().then(t=>t.includes('Kapur')));
  await tap('[data-key=KeyF]');await page.waitForFunction(()=>!play.p.light);
  await tap('[data-key=KeyC]');await page.waitForFunction(()=>play.p.crouch);
  await page.setViewportSize({width:390,height:844});await layout();
  await tap('[data-key=Tab]');await page.waitForSelector('.village-map');await layout();
  await page.setViewportSize({width:844,height:390});await layout();
  await tap('.dialog [data-action=back]');await tap('[data-key=Escape]');
  await page.waitForSelector('[data-action=home]');await tap('[data-action=home]');
  await page.waitForSelector('.menu');await layout();
  assert.deepEqual(errors,[]);
  console.log('Touch gallery, frame target, road controls, village actions and map passed in portrait and landscape.');
} finally {await browser.close();server.close();}
