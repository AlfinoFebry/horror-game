import {HOUSES,CAR,TREE,bowlOrder,guests,partNames,parts,partCount,acquired,ready,difficulty,clamp} from '../shared/world.js';
import {BEGIN,GATE,ROAD_X,roadAt,exitStart,routeEnd,forksAt,section,remaining} from '../shared/road.js';
import {icon} from './identity.js';

export const escapeText=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const action=(text,id,cls='choice',extra='')=>'<button class="'+cls+'" data-action="'+id+'" '+extra+'>'+text+'</button>';
export const keys=s=>s.split(' ').map(k=>'<kbd>'+k+'</kbd>').join(' ');
export const actions=(...pairs)=>'<div class="row-actions">'+pairs.map(([text,id,cls,extra])=>action(text,id,cls,extra)).join('')+'</div>';
export function noteContent(id,s) {
  const list=(items,cls='')=>'<ul class="entries '+cls+'">'+items.map(([a,b])=>'<li><span>'+a+'</span><strong>'+b+'</strong></li>').join('')+'</ul>';
  switch(id) {
    case 'bowls': return ['The last four bowls','<p>The soup is still warm. Each place has a scrap of paper tucked underneath the bowl.</p>'+list(bowlOrder(s.seed).map(([name],i)=>['Seat '+(i+1),name]))+'<p class="ink-note">Use the seats in order. Bu Sri keeps her debt book on the opposite counter.</p>'];
    case 'book':return ['Buku Utang','<p>Bu Sri’s ledger. Six customers still owe her money.</p>'+list([['Bu Wati',9],guests[2],guests[0],['Pak Dedi',3],guests[3],guests[1]])+'<p class="ink-note">For the gasoline locker, enter the debts of the last four diners in seat order.</p>'];
    case 'notice':return ['Evacuation order','<blockquote>Jangan buka pintu jika mendengar suara dari dalam lemari.</blockquote><p>We left everything behind when we heard it hopping. Close the doors and windows. Chalk the rajah on the wood. Never open a wardrobe just because a voice inside knows your name.</p><p>One of us saw a bathroom where I saw the back door. Knock first. A wet reply belongs to her.</p><p class="signature">Pak RT</p>'];
    case 'schedule':return ['Pos Ronda','<p>Strike the kentongan for the people still out in the fields.</p>'+list([['Aman · Safe','Slow'],['Kebakaran · Fire','Fast × 3'],['Pencuri · Thief','Slow × 2, fast']])+'<p class="ink-note">Evakuasi · Evacuation</p><p>Two fast knocks. Pause once. Two slow knocks. Finish with one fast knock.</p>'];
    case 'tape':return ['Cassette 04','<blockquote>Do you hear the second set of steps?</blockquote><p>We were halfway through Sedekah Bumi when the outsiders walked across the offerings. Something in a burial shroud appeared beside the banyan. Then a woman began laughing inside the houses.</p><p>The evacuation signal releases the tool chest. Shut both doors before you strike the drum. He can hear it from the other end of the village.</p>'];
    case 'diary':return ['Pak RT’s journal','<blockquote>Para pendatang menginjak sesajen sebelum pergi.</blockquote><p>They trampled our offerings. I locked the jack away in the sacred chest. Return three gifts to the altar to open it.</p>'+list([['Seven flowers','Bathroom basin'],['Bitter coffee','Kitchen stove'],['Raw egg','Coop behind the house']])+'<p class="ink-note">The bathroom is behind a partition. The house has only two ways out.</p>'];
  }
}
export function controls() {
  const rows=[
    ['W A S D','Move'],['Mouse','Look around. Drag or use the arrow keys if needed.'],['Shift','Sprint while stamina lasts'],['C','Hold to crouch and move quietly'],
    ['E','Use, latch, collect or leave a wardrobe. Hold for timed tasks.'],['F','Toggle flashlight. Keep it on a false door to break the illusion.'],
    ['Q','Knock to test a door'],['R','Hold for 3 seconds at a closed exit to redraw a seal'],
    ['X','Call out to break nearby illusions. Pocong can hear you.'],['Tab','Open the field journal and map'],['V','Hold to speak in push-to-talk mode'],['B','Mute or restore your microphone'],['Esc','Pause or go back']
  ];
  return '<p>Find the missing parts, bring them to the van and survive the drive out.</p>'+
    '<p>Pocong stays away for the first three minutes in the village. Kuntilanak is already inside.</p>'+
    '<h3>Driving</h3><dl class="bindings">'+[
      ['A D','Steer left and right. Steer gently on wet roads.'],['W','Accelerate. Release the pedal to coast.'],['S','Brake. Keep holding at a stop to reverse.'],
      ['Space','Handbrake'],['C','Switch between cockpit and follow camera'],['H','Headlights'],['M','Check the mirror'],['R','Tune the radio'],['G','Roll the window up or down'],
      ['Mouse','Drag to look around the cabin. Release to look ahead.'],['Tab','Read the road map']
    ].map(([k,text])=>'<dt>'+keys(k)+'</dt><dd>'+text+'</dd>').join('')+'</dl>'+
    '<p>Ease off before bends. If you crash before the village, follow the arrow on foot. Everyone must reach the gate. Either branch leads there.</p>'+
    '<p>Passengers can aim a flashlight with A and D. Press F to turn it off. Call out anything the driver might have missed.</p>'+
    '<p>In route mode, wrong turns make the village more dangerous. Three safe turns earn extra chalk in any mode.</p>'+
    '<h3>On foot</h3><dl class="bindings">'+rows.map(([k,text])=>'<dt>'+keys(k)+'</dt><dd>'+text+'</dd>').join('')+
    '</dl><h3>Inside a house</h3><p>Close both doors and every window to keep Pocong outside. Hold R to restore a broken seal with chalk. Unmarked doors can open by themselves on Kliwon nights.</p>'+
    '<p>Kuntilanak can make an exit look like furniture. A wet knock gives her away. A teammate can call out or aim a light at you. Hold E by a fallen friend to revive them.</p>'+
    '<h3>Gamepad in the van</h3><p>Use the left stick to steer and the right stick to look around. RT accelerates. LT brakes and reverses. Hold A for the handbrake. Y changes the camera. Hold LB for the mirror.</p>'+
    '<p>X toggles your lights. Use RB for the radio and B for the window. As a passenger, aim with the left and right buttons on the D-pad. Use a keyboard and mouse or touch controls outside the van.</p>'+
    '<h3>Touch controls</h3><p>Slide the left control to steer. Use the two right pedals to brake or accelerate. The smaller round button is the handbrake.</p><p>Drag the left pad to walk, push to its edge to sprint and swipe the view to look around. Tap the crouching figure to sneak. Use the hand to interact, the fist to knock and the diamond to draw a seal. Hold the microphone button to speak in push-to-talk mode.</p>';
}
export function routeMap(s,driver,id) {
  const d=s.drive,walking=s.phase==='walk',player=s.players[id],start=d.escape?exitStart-9:BEGIN,end=d.escape?routeEnd(d)+6:GATE;
  const stops=['Mountain pass','Ravine','Filling station','The road home'];
  const hints=['Stay with the yellow janur. Someone tied it there for a reason.','The people at the watch post used 98.4 FM. Listen for a warning.','Look in the mirror. Healthy timber should never bleed.','Follow the road you see in the mirror. Tell the others what you see.'];
  const idx=walking?section(-player.z):d.fork;
  const sx=station=>(14+392*(station-start)/(end-start)).toFixed(1);
  const sy=x=>(79+(x-ROAD_X)*4.22).toFixed(1);
  const tracks=[-1,1].map(side=>{
    const points=[];
    for(let i=start;i<=end;i+=2) {
      const a=roadAt(i);
      points.push(sx(i)+','+sy(a.center+side*a.gap));
    }
    return '<polyline fill="none" stroke="#d9c395" stroke-width="2.1" stroke-linejoin="round" points="'+points.join(' ')+'"/>';
  }).join('');
  const station=(pos,i)=>'<g transform="translate('+sx(pos)+' 19)"><circle r="11" stroke="#d9c395" fill="'+(i===idx?'#8c402a':'#2a2c28')+'"/><text y="5" text-anchor="middle" fill="#f4e9d1">'+(i+1)+'</text></g>';
  return '<svg class="route-map" viewBox="0 0 420 151" role="img" aria-label="Road map">'+tracks+
    (d.escape?station(forksAt[2]+34,3):forksAt.map((pos,i)=>station(pos+44,i)).join(''))+
    '<g transform="translate('+sx(d.pos)+' '+sy(d.x)+') rotate('+(-d.yaw*180/Math.PI)+')"><rect x="-8" y="-5" width="16" height="10" rx="2" fill="'+(walking?'#cd5236':'#edbe76')+'" stroke="#0e191b"/><path d="M3 -4V4" stroke="#181818" stroke-width="3"/></g>'+
    (walking?Object.values(s.players).map(p=>'<circle cx="'+sx(-p.z)+'" cy="'+sy(p.x)+'" r="5.5" stroke="#151512" fill="'+(p.id===id?'#eac78a':'#9dccba')+'"/>').join(''):'')+
    '<path d="M406 51v57m0 -57h-17l5 7-5 7h17" stroke="#c3dec2" stroke-width="2" fill="none"/></svg>'+
    '<h3>'+(walking?'Desa Sukamaju · '+remaining(player)+' m':stops[idx])+'</h3><p class="ink-note">'+
    (walking?'Your position is gold. Teammates are green.':hints[idx])+'</p><p>'+
    (walking?'Walk toward the flag. Either branch leads to the village. Wait at the gate for the others.':
      driver?'W accelerates. S brakes and reverses. Steer with A and D. Slow down before the signs.':'Use A and D to aim your light. Talk the driver through the turn.')+
    '</p>'+actions(['Fold map','back']);
}
export function villageMap(s,me) {
  const xx=x=>188+x*7.3,zz=z=>147+z*7.3;
  const pos=p=>'translate('+xx(p.x)+' '+zz(p.z)+') rotate('+(-p.rot*180/Math.PI||0)+')';
  const house=h=>'<g transform="'+pos(h)+'"><rect x="'+(-h.w*3.65)+'" y="'+(-h.d*3.65)+'" width="'+(h.w*7.3)+'" height="'+(h.d*7.3)+'" class="outline"/><path d="M-5 '+(h.d*3.65)+'h10M-5 '+(-h.d*3.65)+'h10" stroke="#c89765" stroke-width="3"/></g>';
  const text=(p,t,dy=0)=>'<text text-anchor="middle" x="'+xx(p.x)+'" y="'+(zz(p.z)+dy)+'">'+t+'</text>';
  const labels=['Bu Sri','Ronda','Pak RT','Bengkel'];
  return '<svg viewBox="0 0 376 360" class="village-map" role="img" aria-label="Village map. Warung is southeast, Ronda southwest, Pak RT northwest and Bengkel northeast.">'+
    '<path d="M175 339 174 242Q177 176 151 158L86 145M202 339 203 243Q197 184 221 166L302 145M163 151Q184 111 156 39M211 150Q194 119 213 35M85 149 60 252 148 272 156 309M297 149 318 248 229 273 220 320" fill="none" stroke="#c1b497" opacity=".37" stroke-dasharray="7 4"/>'+
    '<path d="M21 87V51M14 60 21 47 28 60" stroke="currentColor" fill="none"/><text x="15" y="39">N</text>'+
    HOUSES.map(house).join('')+HOUSES.map((h,i)=>text(h,labels[i],5)).join('')+
    '<g transform="'+pos(TREE)+'"><circle r="10" fill="#425741" stroke="#899473"/><circle r="6" fill="none" stroke="#899473"/></g>'+
    '<g transform="'+pos(CAR)+'"><rect x="-7" y="-17" width="14" height="34" rx="3" fill="#786a50" stroke="#c7ad7b"/></g>'+text({x:3.5,z:23},'Van',4)+
    '<path d="M149 263h78" stroke="#aa947a" stroke-width="3"/>'+text({x:-7.46,z:16},'Gate',5)+
    Object.values(s.players).map(p=>'<g transform="translate('+xx(p.x)+' '+zz(p.z)+') rotate('+(-p.yaw*180/Math.PI)+')"><circle r="8" stroke="#141510" fill="'+(p.down?'#db523e':p.id===me?'#e6c784':'#92c3b5')+'"/><path d="M-4 -9 0 -17 4 -9Z" fill="#f7e7c9"/></g>').join('')+'</svg>';
}
export function journal(s,id,map=true) {
  const clues=[
    'Match the diners to the ledger, then open the locker.',
    'Read the schedule and sound the evacuation signal.',
    'Replace the three offerings. Check behind the house for the egg.',
    'Find two fuses, power the breaker and lower the tire.',
    'Check the crate near the garage entrance.'
  ];
  const items=parts.slice(0,partCount(s)).map((key,i)=>{
    const done=s.items[key];
    return '<li class="'+(done?'found':'')+'"><span class="tick">'+(done?icon('check',17):'')+'</span><div><strong>'+partNames[i]+'</strong><small>'+HOUSES[Math.min(3,i)].name+'</small>'+(done?'':'<p>'+clues[i]+'</p>')+'</div></li>';
  }).join('');
  const notes=Object.keys(s.read).filter(k=>s.read[k]).map(k=>action(noteContent(k,s)[0],'read:'+k,'inline')).join('');
  return '<div class="'+(map?'spread':'')+'">'+(map?'<div>'+villageMap(s,id)+'<p class="map-legend">Your position is gold. Teammates are green.</p></div>':'')+
    '<div><h3>Repairs · '+acquired(s)+' of '+partCount(s)+'</h3><ul class="inventory">'+items+'</ul>'+
    (ready(s)?'<p class="highlight">'+(s.filled?'Start the engine at the right front door.':s.repaired?'Fill the tank beside the rear wheel.':'Work on the flat tire at the right front wheel.')+'</p>':'')+
    (notes?'<h3>Notes</h3><div class="row-actions">'+notes+'</div>':'')+'</div></div>';
}
export function lockPanel() {
  const keys=[1,2,3,4,5,6,7,8,9,'Clear',0,'Open'];
  return '<p>Use the last four diners’ debts in seat order.</p><output class="digits" id="digits">– – – –</output><div class="pad">'+keys.map(n=>action(n,'pad:'+n,'tile')).join('')+'</div>';
}
export function rhythmPanel() {
  return '<p>Enter the six parts of the evacuation signal in order. The sound will carry outside.</p>'+
    '<div id="beats" class="sequence">'+Array.from({length:6},()=>'<i></i>').join('')+'</div>'+
    actions(['Fast','beat:fast','tile'],['Slow','beat:slow','tile'],['Pause','beat:pause','tile'])+
    actions(['Sound the signal','submitBeat'],['Clear','reset','inline']);
}
export function breakerPanel() {
  return '<p>Place both fuses. The arrows on the lid show which way to turn the four switches.</p><div class="breaker-guide">'+
    ['right','left','left','right'].map(k=>icon(k,27)).join('')+'</div>'+
    '<div class="switches">'+Array.from({length:4},(_,i)=>action(icon('left',26),'wire:'+i,'tile','aria-label="Toggle switch '+(i+1)+'"')).join('')+'</div>'+
    actions(['Restore power','submitWire']);
}
export function repairPanel(s) {
  return '<p>Raise the van, fit the spare and secure the wheel.</p><p class="progress-copy" id="repairStep">Completed '+s.repairStep+' of 3 steps</p>'+
    actions(['Fit spare','fix:wheel','tile'],['Tighten nuts','fix:tighten','tile'],['Use jack','fix:jack','tile']);
}
export function fuelPanel() {
  return '<p>Pour while the needle is inside the brass band.</p><div class="fuel-gauge"><i></i><b id="needle"></b></div>'+actions(['Pour gasoline','pour']);
}
