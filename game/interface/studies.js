import {t,localize} from './locale.js';
import {action} from './journal.js';
import {icon} from './identity.js';
import {clamp} from '../shared/world.js';

// Inspect the actual in-game rigs at the north end of the village. No
// additional scene, asset fetch, duplicate character or saved game state.
export class Studies {
  constructor(node) {
    this.woman=false;this.angle=0;this.rotation=0;this.zoom=0;this.closeup=false;
    this.node=node;
    node.innerHTML='<section role="dialog" aria-label="The spirits" class="studies">'+
      '<div class="frame" aria-hidden="true"></div>'+
      '<div class="study-name"><h2 id="entity"></h2><p id="epithet"></p></div>'+
      action(icon('close',23),'back','ico leave','aria-label="Back"')+
      '<div class="study-nav">'+action(icon('left'),'other','ico','aria-label="Previous spirit"')+
      '<span id="nextSpirit"></span>'+action(icon('right'),'other','ico','aria-label="Next spirit"')+'</div>'+
      '<div class="study-controls"><span>Drag to turn</span>'+action('Close up','zoom','zoom')+'</div></section>';
    localize(node);
    const frame=node.querySelector('.frame');
    frame.onpointerdown=e=>{frame.setPointerCapture(e.pointerId);this.drag=e.clientX;};
    frame.onpointermove=e=>{
      if(!frame.hasPointerCapture(e.pointerId)) return;
      this.angle+=(e.clientX-this.drag)*.009;
      this.drag=e.clientX;
    };
    frame.onwheel=e=>{this.closeup=e.deltaY<0;this.labels();};
    this.labels();
  }
  labels() {
    const n=this.node;
    n.querySelector('#entity').textContent=this.woman?'Kuntilanak':'Pocong';
    n.querySelector('#epithet').textContent=t(this.woman?'The voice behind the door':'The watcher at the window');
    n.querySelector('#nextSpirit').textContent=this.woman?'02 / 02':'01 / 02';
    n.querySelector('.zoom').textContent=t(this.closeup?'Full view':'Close up');
  }
  change() {this.woman=!this.woman;this.angle=this.rotation=0;this.labels();}
  focus() {this.closeup=!this.closeup;this.labels();}
  draw(app,dt,time) {
    const {view,ghosts,settings}=app,{camera}=view,{P,K}=ghosts,k=this.woman,object=k?K:P;
    this.zoom+=((this.closeup?1:0)-this.zoom)*(settings.reduced?1:1-Math.exp(-dt*6.7));
    this.rotation+=(this.angle-this.rotation)*clamp(dt*15);
    const z=this.zoom,center=.596,street=-11.93;
    const motion=settings.reduced?0:1;
    const rise=k?.35+.022*motion*Math.sin(time*1.8):.026;
    K.root.visible=k;P.root.visible=!k;
    P.root.fullDetail=K.root.fullDetail=true;
    P.grim.visible=true;P.grin.visible=false;
    P.body.position.y=0;P.body.rotation.set(0,0,0);
    const t=motion*Math.sin(time*1.337);
    object.root.position.set(center,rise,street);
    object.root.rotation.set(0,this.rotation,0);
    object.head.rotation.set(.016+t*.013,.043*t,k?.026+t*.021:-.024+t*.023);
    K.arms[1].rotation.set(-.202-.036*t,.073,.064);
    K.arms[0].rotation.set(.085+.022*t,0,-.007);
    K.feet.forEach((leg,i)=>leg.rotation.x=(i?1:-1)*t*.073);
    const narrow=clamp((1.09-camera.aspect)/.57);
    const distance=4.17+.78*narrow-(3.21+.47*narrow)*z;
    const y=(1-z)*(k?1.09:1.02)+z*(object.head.position.y+rise);
    camera.position.set(center,y,street+distance);
    camera.rotation.set(0,0,0);
    camera.fov=33;camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    app.world.update(null,null,dt,time);
    const lights=[
      {x:center-.98,y:2.47,z:street+1.29,power:5.3,color:0xf9efdf,range:4.48,weight:2.71},
      {x:center+.97,y:1.69,z:street-.74,power:3.46,color:k?0xd5e6ff:0xffbf81,range:3.92,weight:2.31},
      {x:center+.56,y:2.79,z:street-1.21,power:6.29,color:0xb0e3ff,range:4.44,weight:2.23},
      {x:-.38,y:1.44,z:street-2.74,power:2.3,color:0x89b6ae,range:3.5,weight:1.72},
      {x:1.58,y:1.36,z:street-3.46,power:2.16,color:0xd8da99,range:3.3,weight:1.72},
      ...app.world.lamps
    ];
    view.render(time,{lamps:lights,mist:.88});
  }
}
