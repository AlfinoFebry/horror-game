// Simulation and network state stay language-independent. Only local, authored
// strings pass through this module. Names and room codes are marked data-raw.
import {messages,formatIndonesian} from './messages.js';
export let language='id';
export function setLanguage(code) {
  language=code==='en'?'en':'id';
  document.documentElement.lang=language;
}
export function t(source) {
  if(!source||language==='en'||typeof source!=='string')return source;
  const key=source.trim();
  if(!key)return source;
  const localized=messages.get(key)??formatIndonesian(key,t);
  return localized===undefined?source:source.replace(key,()=>localized);
}
// Translate a freshly rendered subtree once. Preserve SVG geometry, input
// values, keyboard shortcuts and whitespace at inline element boundaries.
export function localize(root) {
  if(language==='en'||!root)return;
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let node;
  while(node=walk.nextNode()) {
    const value=node.data;
    if(!value.trim()||node.parentElement?.closest('kbd,[data-raw],script,style,textarea'))continue;
    const translation=t(value);
    if(translation!==value)node.data=translation;
  }
  for(const el of root.querySelectorAll('[aria-label],[title],[placeholder],[aria-description]')) {
    if(el.closest('[data-raw]'))continue;
    for(const attr of ['aria-label','title','placeholder','aria-description']) {
      if(el.hasAttribute(attr))el.setAttribute(attr,t(el.getAttribute(attr)));
    }
  }
}
