import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
export async function launch(extra={}) {
  let executablePath=process.env.CHROME_PATH||chromium.executablePath();
  const cache=path.join(process.env.LOCALAPPDATA||'','ms-playwright');
  if(!fs.existsSync(executablePath)&&fs.existsSync(cache)) {
    executablePath=fs.readdirSync(cache).filter(f=>f.startsWith('chromium-')).sort().reverse()
      .map(f=>path.join(cache,f,'chrome-win64','chrome.exe')).find(p=>fs.existsSync(p));
  }
  return chromium.launch({executablePath:fs.existsSync(executablePath||'')?executablePath:undefined,
    args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream',
      '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],...extra});
}
export function watch(page) {
  const issues=[];
  page.on('pageerror',e=>{issues.push(e.message);console.error('ERROR',e.stack||e.message);});
  page.on('console',m=>{
    if(m.type()==='error') issues.push(m.text());
    if(m.type()==='error'||m.type()==='warning'||m.type()==='log') console.log(m.type(),m.text().slice(0,840));
  });
  return issues;
}
