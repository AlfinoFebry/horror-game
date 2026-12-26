import {language,localize} from './locale.js';
import {title,marker,icon} from './identity.js';
let logo;
export function menu(ui,options,run,{muted=false,headphones=true}={}) {
  ui.innerHTML='<section class="menu"><div class="menu-content"><h1 aria-label="Pamali — Desa Tanpa Nama"><div class="subtitle"><i></i>DESA TANPA NAMA<i></i></div></h1><nav class="menu-list" aria-label="Main menu"></nav></div><footer class="menu-foot"><span class="listen">'+(headphones?icon('headphones',19)+'Headphones recommended':'')+'</span><div class="quick"><button id="switchLanguage" data-raw lang="'+(language==='id'?'en':'id')+'">'+(language==='id'?'English':'Bahasa Indonesia')+'</button><span class="divider"></span><button class="ico" id="soundToggle" aria-label="Toggle sound">'+icon(muted?'muted':'speaker',21)+'</button><span class="divider"></span><button class="ico" id="full" aria-label="Toggle fullscreen">'+icon(document.fullscreenElement?'shrink':'expand',22)+'</button></div></footer></section>';
  if(!logo) {
    logo=document.createElement('canvas');logo.className='wordmark';logo.setAttribute('aria-hidden',true);
    title(logo);
  }
  ui.querySelector('h1').prepend(logo);
  const list=ui.querySelector('nav'),buttons=[];
  const activate=button=>buttons.forEach(b=>b.classList.toggle('active',b===button));
  options.forEach(([label,action],index)=>{
    const el=document.createElement('button');
    el.className='menu-choice'+(index===0?' active':'');
    el.dataset.menu=action;
    el.innerHTML=marker+label;
    el.addEventListener('pointerenter',()=>activate(el));
    el.addEventListener('focus',()=>activate(el));
    el.onclick=()=>run(action);
    list.append(el);buttons.push(el);
  });
  localize(ui);
  ui.querySelector('#switchLanguage').onclick=()=>run('language');
  ui.querySelector('#soundToggle').onclick=()=>run('volume');
  ui.querySelector('#full').onclick=()=>run('full');
  return event=>{
    const i=buttons.findIndex(b=>b.classList.contains('active'));
    if(event.key==='ArrowDown'||event.key==='ArrowUp') {
      event.preventDefault();buttons[(i+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
    } else if(event.key==='Enter'&&!ui.contains(document.activeElement)) {event.preventDefault();buttons[i].click();}
  };
}
