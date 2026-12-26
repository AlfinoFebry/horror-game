import assert from 'node:assert/strict';
import {launch,watch} from './chromium.mjs';
const browser=await launch();
const page=await browser.newPage({viewport:{width:1000,height:640}});
const errors=watch(page),external=[];
page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
try {
  await page.context().setOffline(true);
  // Keep the renderer at its first paint so these button checks are independent of GPU speed.
  await page.addInitScript(()=>{
    const schedule=window.requestAnimationFrame.bind(window),queue=[];
    window.requestAnimationFrame=callback=>queue.push(callback);
    window.resumePaint=()=>{
      window.requestAnimationFrame=schedule;
      queue.forEach(fn=>schedule(fn));
    };
  });
  await page.goto(new URL('../dist/Pamali.html',import.meta.url).href);
  assert.ok(await page.locator('.menu').isVisible());
  await page.getByText('Cara Bermain',{exact:true}).dispatchEvent('click');
  assert.ok(await page.locator('#overlay').isVisible());
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#overlay').isHidden());
  await page.getByText('Pengaturan',{exact:true}).dispatchEvent('click');
  assert.equal(await page.locator('#loadText').textContent(),'Membuka pengaturan');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#loadText').textContent(),'Memasuki Desa Sukamaju');
  await page.getByText('Main Bersama',{exact:true}).dispatchEvent('click');
  assert.equal(await page.locator('#loadText').textContent(),'Membuka ruang bermain');
  await page.evaluate(()=>window.resumePaint());
  await page.waitForSelector('#loading',{state:'hidden',timeout:45000});
  await page.getByText('Kembali',{exact:true}).click();
  await page.getByText('Permainan Baru',{exact:true}).click();
  await page.selectOption('#journeyMode','4');
  await page.locator('[data-action=startHere]').click();
  await page.waitForSelector('#objective');
  assert.match(await page.locator('#sanctuary').textContent(),/Aman dari Pocong/);
  assert.match(await page.locator('#task').textContent(),/0 \/ 5/);
  await page.keyboard.press('Tab');
  await page.waitForSelector('.village-map');
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log('Standalone solo game reached the village with networking disabled.');
} finally {await browser.close();}
