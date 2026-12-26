import * as T from 'three/webgpu';
import {finishPaint} from './clearcoat.js';
import {Batch,group,V,TAU,tint,plaque,canvas,grain} from './mesh.js';
import {glow} from './materials.js';
import {bottleJack} from './containers.js';
import {CAR,world,clamp,rng} from '../shared/world.js';
import {elevation,grade} from '../shared/road.js';

const paint=0x577c7b,garnish=0x9caa9e,rubber=0x1f2222,brass=0xbaa16e;
const archZ=[-1.326,1.515];
const lowerBounds=new T.Vector3(),corner=new T.Vector3(),point=new T.Vector3(),size=new T.Vector3(),pix=new T.Vector3();
const matrix=new T.Matrix4(),euler=new T.Euler(),q=new T.Quaternion();
// Form radiused sheet metal, moulded ABS, trim and cushions by projecting
// the outer rows of each face onto the fillets of a smaller solid core.
export function rounded(b,k,x,y,z,w,h,d,r,c,rx=0,ry=0,rz=0,steps=2) {
  r=Math.min(r,Math.min(w,h,d)*.498);
  const seg=2*steps+1;
  const geom=new T.BoxGeometry(1,1,1,seg,seg,seg);
  const p=geom.attributes.position,n=geom.attributes.normal;
  size.set(w*.5,h*.5,d*.5).addScalar(-r);
  lowerBounds.copy(size).negate();
  const coord=(v,h)=>{
    const edge=(.5-Math.abs(v))*seg/steps;
    return (v<0?-1:1)*(h+r*clamp(1-edge));
  };
  for(let i=0;i<p.count;i++) {
    pix.fromBufferAttribute(p,i);
    point.set(coord(pix.x,size.x),coord(pix.y,size.y),coord(pix.z,size.z));
    corner.copy(point).clamp(lowerBounds,size);
    point.sub(corner).normalize();
    n.setXYZ(i,point.x,point.y,point.z);
    point.multiplyScalar(r).add(corner);
    p.setXYZ(i,point.x,point.y,point.z);
  }
  q.setFromEuler(euler.set(rx,ry,rz,'YXZ'));
  matrix.compose(point.set(x,y,z),q,pix.set(1,1,1));
  b.add(k,geom,matrix,c,Math.max(w,d),h);geom.dispose();
}
const sideWidth=(z,t)=>.964+.033*Math.sin(Math.PI*t*.97)-.058*clamp((Math.abs(z)-2.04)/.2)**2;
function trimPanel(b,side) {
  const T=1.119;
  const base=z=>{
    const dz=Math.min(...archZ.map(a=>Math.abs(z-a)));
    return .363+Math.sqrt(Math.max(0,.455*.455-dz*dz));
  };
  const spot=(z,v)=>{
    const low=base(z),y=low+v*(T-low),t=(y-.363)/(T-.363);
    const x=sideWidth(z,t)+.009*Math.sin(t*Math.PI*2)+.008*Math.exp(-((y-1.027)**2)/.0019);
    const tone=.68+.32*t+.09*Math.sin(t*3.18)-.089*Math.sin(z*4+t);
    return [side*x,y,z,tint(paint,tone),z*.6,y*.6];
  };
  b.grid('lacquer',144,15,(u,v)=>spot(-2.24+u*4.48,v),side===1);
  for(const z0 of archZ) {
    const arc=(u,r)=>{
      const a=Math.PI*u;return [side*(.979+.016*Math.sin(a)),.369+r*Math.sin(a),z0+r*Math.cos(a)];
    };
    b.grid('lacquer',36,7,(u,v)=>{
      const [x,y,z]=arc(u,.443+.067*v);
      return [x+side*.046*Math.sin(v*Math.PI),y,z,tint(paint,.73+.24*v),u,v*.15];
    },side<0);
    const edge=Array.from({length:24},(_,i)=>arc(i/23,.439));
    b.curve('dull',edge,.016,rubber,6,35);
    b.grid('dull',30,3,(u,v)=>[...arc(u,.439).map((k,i)=>i===0?k*(1-.38*v):k),0x191817],side<0);
    b.box('dull',side*.903,.268,z0+.443,.223,.289,.025,0x22231e,-.122);
  }
  for(const z of [-1.145,.043,1.198,2.12]) {
    const low=base(z);
    const line=[];
    for(let i=0;i<15;i++) {
      const v=i/14,pt=spot(z+(v<.12?.052*(1-v/.12):0),v);
      line.push([pt[0]+side*.005,pt[1],pt[2]]);
    }
    b.curve('dull',line,.0055,rubber,5,20);
  }
  for(const z of [-.133,1.012]) {
    rounded(b,'dull',side*.995,.989,z,.026,.081,.247,.012,0x252926);
    rounded(b,'metal',side*1.012,1.001,z,.031,.038,.193,.014,garnish);
    b.pipe('metal',[side*.993,.914,z+.05],[side*1.012,.914,z+.05],.019,.017,0x92a398,14);
  }
  for(const [a,z] of [[-2.17,-1.819],[-.84,1.023],[2.003,2.16]]) {
    const length=z-a;
    rounded(b,'dull',side*.997,.558,(a+z)*.5,.043,.092,length,.016,0x313531);
    b.box('metal',side*1.019,.58,(a+z)*.5,.004,.012,length-.027,garnish);
  }
  for(const [y,h,c] of [[.865,.011,0xb7a470],[.846,.006,0x242e28],[.828,.021,0x274341]]) {
    b.box('dull',side*1.002,y,0,.005,h,4.27,c);
  }
  rounded(b,'metal',side*.991,.349,.089,.164,.049,1.84,.019,0x686859);
  for(let i=0;i<29;i++)b.box('dull',side*1.033,.374,-.747+i*.059,.079,.007,.027,rubber);
  const r=rng(side>0?859:782);
  for(let j=0;j<160;j++) {
    const z=r()*4.22-2.11;
    const t=r()**1.73*.45,pt=spot(z,t);
    b.ball('dull',pt[0]+side*.003,pt[1],z,.003,r()**3*.017+.002,.004+r()*.009,
      tint(0x8b6442,.53+.5*r()),4,r()*.92);
  }
}
function windows(b,side) {
  // Tapered waistline, sloping A-pillars and individual quarter lights.
  const height=.791;
  const panePt=(y,z,out=.0)=>[side*(.947-.096*y+out),1.105+y*height,z];
  for(const [a,t,e] of [[-1.614,-1.048,-.025],[.072,.078,1.06],[1.155,1.165,2.038]]) {
    const w=(u,v)=>a+(t-a)*v+u*(e-(a+(t-a)*v));
    b.grid('windshield',11,7,(u,v)=>{
      const p=panePt(v,w(u,v),.006+.009*Math.sin(Math.PI*u));
      return [...p,tint(0x486265,.49+.3*v),u,v];
    },side>0);
    for(const [v0,u0,v1,u1] of [[0,0,1,0],[0,1,1,1],[1,0,1,1],[0,0,0,1]]) {
      b.beam('dull',panePt(v0,w(u0,v0),.009),panePt(v1,w(u1,v1),.009),.044,.041,rubber);
    }
    b.beam('metal',panePt(.008,a,.035),panePt(.008,e,.035),.025,.021,0x85877b);
  }
  for(const [a,c,w] of [[-1.68,-1.092,.102],[.019,.018,.086],[1.106,1.114,.096],[2.116,2.075,.177]]) {
    const i0=panePt(-.039,a),i1=panePt(1.022,c);
    b.beam('lacquer',i0,i1,.105,w,paint);
  }
  b.box('lacquer',side*.955,1.093,.272,.087,.049,3.859,paint);
  b.box('metal',side*.905,1.906,.495,.056,.036,3.49,garnish);
  b.beam('dull',[side*.94,1.207,-1.32],[side*1.162,1.295,-1.41],.069,.071,rubber);
  rounded(b,'dull',side*1.16,1.343,-1.44,.263,.184,.124,.045,0x252622,0,-.24*side);
  rounded(b,'metal',side*1.154,1.344,-1.382,.217,.14,.018,.009,0x77949a,0,-.24*side);
}
export function bonnet(b,x=0,y=0,z=0) {
  const point=(u,v)=>{
    const t=2*u-1;
    const ridge=.019*Math.exp(-((Math.abs(t)-.68)**2)*200);
    return [x+t*(.899+.034*v),y+1.03+.094*v+.048*(1-t*t)+ridge-.044*Math.abs(t)**12,
      z-2.298+.65*v+.043*t*t,tint(paint,.8+.13*v+.081*Math.sin(u*11)),u*1.88,v*.66];
  };
  b.grid(z?'bonnet':'lacquer',56,15,point,true);
  for(const side of [-1,1]) {
    b.curve('dull',Array.from({length:12},(_,i)=>point(side<0?.063:.937,i/11).slice(0,3)),.0047,0x142128,4,12);
    for(let i=0;i<7;i++)b.box('dull',x+.553*side,y+1.147+i*.0017,z-1.774+.013*i,.343,.004,.006,0x1f241e);
  }
}
function fascia(b,indicators) {
  rounded(b,'lacquer',0,.827,-2.145,1.897,.471,.328,.091,paint);
  rounded(b,'dull',0,.829,-2.302,1.133,.363,.087,.042,0x151818);
  for(let i=0;i<7;i++)b.box('metal',0,.704+.043*i,-2.35,1.016,.019,.032,i===0||i===6?0x969589:0x4b4f48,.086);
  for(let i=0;i<11;i++)b.box('dull',-.474+i*.095,.83,-2.345,.022,.303,.022,rubber);
  b.ball('metal',0,.847,-2.367,.089,.064,.019,0xbdb9aa,22);
  b.ball('dull',0,.846,-2.379,.076,.053,.012,0x17252b,19);
  for(const side of [-1,1]) b.beam('metal',[0,.811,-2.398],[side*.044,.872,-2.398],.019,.014,garnish);
  for(const side of [-1,1]) {
    const z=side*2.288;
    rounded(b,'dull',0,.47,z,2.015,.254,.228,.078,0x393c38);
    rounded(b,'metal',0,.525,z+side*.11,1.927,.056,.021,.009,0x8a8e87);
    for(const i of [-1,1])rounded(b,'dull',.61*i,.47,z+side*.09,.153,.265,.096,.046,rubber);
    const x=side*.731;
    rounded(b,'metal',x,.853,-2.3,.381,.293,.089,.034,garnish);
    rounded(b,'dull',x,.85,-2.326,.345,.252,.059,.021,0x999885);
    for(let j=-1;j<2;j+=2)b.ball('metal',x+.081*j,.851,-2.35,.084,.101,.033,0xc8d0bd,17);
    for(let j=0;j<=23;j++)b.pipe('glass',[x-.154+j*.0134,.742,-2.381],[x-.154+j*.0134,.961,-2.381],.006,.005,0xbcc9c9,5);
    rounded(b,'glass',x,.85,-2.366,.334,.229,.041,.019,0xe3dbc4);
    rounded(b,'car',side*.945,.856,-2.191,.098,.249,.239,.044,0xe68b32);
    rounded(b,'car',side*.852,.485,-2.389,.192,.095,.024,.01,0x9e9f8c);
    rounded(b,'dull',side*.874,.827,2.232,.22,.493,.112,.047,rubber);
    for(const [i,c] of [0x9a2116,0x9e9f88,0xe99932,0x9d1f10].entries()) {
      const y=.658+.111*i;
      rounded(b,'car',side*.874,y,2.278,.185,.105,.077,.027,c);
      for(let j=-3;j<=3;j++)b.box('glass',side*.874,y+.011*j,2.317,.157,.004,.003,0x989a86);
    }
    for(const [dx,y,dz] of [[side*.938,.86,-2.314],[side*.874,.88,2.32]]) {
      indicators.box('hot',dx,y,dz,.111,.081,.01,0xff7221);
    }
  }
  b.pipe('dull',[-.612,.254,2.04],[-.612,.254,2.391],.062,.062,0x32332d,14);
  rounded(b,'lacquer',0,.797,2.12,1.763,.646,.289,.098,paint);
  rounded(b,'dull',0,.779,2.258,.819,.237,.046,.021,0x333e3d);
  rounded(b,'metal',0,.993,2.264,1.499,.06,.036,.014,garnish);
  rounded(b,'dull',0,.965,2.288,.238,.077,.038,.012,0x191a17);
  b.box('metal',0,.962,2.309,.167,.038,.012,0x828380);
}
function tyres(b,flat=false) {
  // Surround the steel rim with sidewalls. A puncture crushes only the
  // contact patch and bulges the sidewalls. The six-lug hub stays round.
  const bottom=flat?.264:.372;
  const point=(angle,r,z)=>{
    const x=r*Math.cos(angle),y=r*Math.sin(angle),foot=clamp((-y-.124)/.255);
    const spread=(flat?.029:.003)*foot**2;
    const drop=flat?Math.min(.114,.123*foot**3.4):0;
    return [x*(1+spread*.47),Math.max(-bottom,y+drop),z+Math.sign(z)*spread];
  };
  const ribs=[[.213,.096],[.235,.125],[.25,.132],[.259,.127],[.305,.131],[.324,.128],[.348,.109],[.367,.083],[.37,.048],[.37,0]];
  for(const side of [-1,1]) {
    b.grid('dull',64,ribs.length-1,(u,v)=>{
      const [radius,width]=ribs[Math.round(v*(ribs.length-1))];
      return [...point(TAU*u,radius,side*width),tint(0x282925,.69+.35*v+.068*Math.sin(u*39)),u*2.2,v*.26];
    },side>0);
    for(const r of [.247,.265,.315]) {
      const edge=Array.from({length:64},(_,i)=>point(TAU*i/64,r,side*.131));
      b.curve('dull',edge,.0023,0x323431,4,64,true);
    }
    for(let i=0;i<61;i++) {
      const a=TAU*i/61;
      for(const k of [0,1]) {
        const start=a+.034*k;
        const pt=(t,v)=>point(start+.088*t+.037*v,.375,side*(k*.051+.005+.044*v));
        const shade=tint(0x21221f,.85+.21*Math.sin(a*16));
        b.quad('dull',pt(0,0),pt(1,0),pt(1,1),pt(0,1),shade);
        b.quad('dull',pt(0,1),pt(1,1),point(start+.125,.356,side*(k*.051+.051)),point(start+.037,.356,side*(k*.051+.051)),0x151514);
      }
    }
  }
  b.pipe('dull',[0,0,-.114],[0,0,.117],.221,.221,0x111513,40);
  b.pipe('metal',[0,0,.088],[0,0,.133],.22,.22,0x737574,48);
  b.ring('metal',0,0,.124,.216,.019,garnish,0,0,0,40);
  b.ring('dull',0,0,.134,.199,.004,0x4d4c41,0,0,0,39);
  b.pipe('metal',[0,0,.128],[0,0,.176],.15,.094,0x797971,36);
  b.pipe('metal',[0,0,.161],[0,0,.187],.067,.066,garnish,24);
  b.ring('metal',0,0,.186,.062,.004,0x8e9083,0,0,0,25);
  b.ball('dull',0,0,.187,.048,.047,.006,0x373b3a,14);
  for(const side of [-1,1])b.beam('metal',[0,-.019,.194],[side*.023,.017,.194],.007,.008,0xaaa894);
  for(let j=0;j<12;j++) {
    const a=TAU*j/12,c=Math.cos(a),s=Math.sin(a);
    b.ball('dull',.177*c,.177*s,.135,.019,.026,.009,rubber,10,0,0,a);
    if(!(j%2)) {
      b.pipe('dull',[.089*c,.089*s,.155],[.089*c,.089*s,.17],.025,.022,0x393934,11);
      b.pipe('metal',[.089*c,.089*s,.168],[.089*c,.089*s,.186],.017,.019,0xb1afa4,6);
    }
  }
  b.pipe('dull',[.14,-.157,.136],[.138,-.156,.17],.007,.006,0x191a1b,8);
}
function plateArt() {
  return canvas(840,229,(ctx,w,h)=>{
    ctx.fillStyle='#111817';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#c2c1b8';ctx.lineWidth=8;ctx.strokeRect(9,9,w-18,h-18);
    ctx.fillStyle='#ede7d2';ctx.font='bold 154px Arial';ctx.textAlign='center';ctx.fillText('B 1937 RK',420,144,745);
    ctx.font='bold 47px Arial';ctx.fillText('07  •  97',420,205);
    grain(ctx,w,h,27);
  });
}
function vanBody(m,parent) {
  const root=group(parent),b=new Batch(m),indicators=new Batch(m);
  rounded(b,'dull',0,.476,0,1.573,.398,4.213,.122,0x252726);
  b.box('dull',0,.685,.061,1.748,.56,4.23,0x363b36);
  rounded(b,'lacquer',0,1.935,.488,1.841,.173,3.386,.078,paint);
  for(const s of [-1,1]) {
    trimPanel(b,s);windows(b,s);
    b.box('dull',s*.873,2.067,.519,.035,.047,2.96,0x4e5048);
    for(const z of [-.741,1.753])b.box('dull',s*.855,2.041,z,.106,.077,.156,0x2a2e2a);
    for(const z of [-.39,.687,1.61]) {
      rounded(b,'cloth',s*.407,1.19,z,.65,.651,.181,.082,0x524739,-.184);
      rounded(b,'cloth',s*.407,1.623,z+.075,.352,.209,.145,.063,0x68584b,-.186);
      for(const i of [-1,1])b.pipe('metal',[s*.407+i*.095,1.46,z+.052],[s*.407+i*.095,1.61,z+.063],.012,.012,garnish,7);
    }
  }
  bonnet(b);
  b.grid('windshield',29,11,(u,v)=>{
    const a=2*u-1;
    return [a*(.931-.093*v),1.093+v*.813,-1.69+.594*v+.033*a*a,tint(0x48696d,.5+.37*v),u,v];
  });
  b.grid('windshield',20,8,(u,v)=>[(.929-.083*v)*(2*u-1),1.048+.843*v,2.178-.119*v,0x3d5b59,u,v],true);
  for(let i=0;i<10;i++)b.box('dull',0,1.168+i*.065,2.162-i*.0092,1.71,.006,.007,0x343832);
  for(const a of [-.39,.39])b.beam('dull',[a+.26,1.142,-1.68],[a-.32,1.206,-1.631],.027,.026,rubber);
  b.beam('dull',[-.53,1.141,2.181],[.28,1.246,2.173],.023,.023,rubber);
  b.ring('dull',.397,1.245,-.928,.201,.021,0x322e24,-.464,0,0,34);
  rounded(b,'dull',0,1.029,-1.343,1.784,.351,.381,.067,0x262826,-.117);
  b.box('car',.999,.934,1.716,.021,.193,.235,0x485f58);
  b.pipe('metal',[1.011,.933,1.726],[1.04,.933,1.726],.063,.062,garnish,22);
  b.box('ink',0,1.783,-.27,.391,.039,.221,0xffc374);
  fascia(b,indicators);b.finish(root,{name:'Minivan'});
  const flash=group(root);flash.name='Hazards';indicators.finish(flash,{shadow:false,name:'Amber signals'});
  const plate=plateArt();
  plaque(root,0,.461,-2.414,.589,.153,plate,Math.PI,false,false);
  plaque(root,0,.785,2.29,.589,.153,plate,0,false,false);
  const wheel=group(parent),model=new Batch(m);tyres(model);model.finish(wheel,{name:'Road wheel'});
  const wheels=[];
  let intact=null;
  for(const sign of [1,-1])for(const z of archZ) {
    const tire=intact?wheel.clone(true):wheel;
    if(!intact)intact=tire;
    parent.add(tire);tire.rotation.y=sign*Math.PI/2;tire.position.set(sign*.896,.374,z);
    wheels.push({tire,sign,front:z<0});
  }
  const flat=group(parent,.896,.265,archZ[0],Math.PI/2);
  const puncture=new Batch(m);tyres(puncture,true);puncture.finish(flat,{name:'Punctured tyre'});
  const damage=group(root),scrapes=new Batch(m);damage.name='Dent';
  const r=rng(8809);
  for(let j=0;j<23;j++) {
    const x=.59+r()*.27,y=.65+r()*.342;
    scrapes.curve('dull',[[x,y,-2.397],[x+.072,y-.011,-2.396],[x+.088+r()*.067,y+.012,-2.391]],.0012+r()*.0036,j%3?0x28211b:0x9b9986,4,4);
  }
  for(let j=0;j<11;j++)scrapes.beam('metal',[.778,.603,-2.375],[1.013,.521-.033*j,-2.493],.026,.04,0x3f3f36);
  scrapes.finish(damage,{name:'Impact damage'});
  return {body:root,flat,intact,wheels};
}
export function parkedVan(parent,view) {
  const {m}=view;
  const root=group(parent,CAR.x,0,CAR.z,CAR.rot);
  root.detail={origin:root.position,distances:[7,15,44]};
  const finish=finishPaint(view,root);
  const {body,flat,intact,wheels}=vanBody(m,root);
  const shade=new Batch(m);
  shade.quad('shadow',[-1.59,.027,3.22],[1.59,.027,3.22],[1.59,.027,-3.22],[-1.59,.027,-3.22],0x010202);
  shade.finish(root,{shadow:false,name:'Chassis occlusion'});
  const danger=body.getObjectByName('Hazards'),dent=body.getObjectByName('Dent');
  const lamp={...world(CAR,0,-.34),y:1.616,power:3.4,range:4.4,color:0xffae5a};
  const flare=glow(root,m,.913,.859,-2.429,.65,0xff7029,.75);
  const lift=group(root,1.019,0,-.813),pump=new Batch(m);
  bottleJack(pump,0,0,0);pump.finish(lift);
  lift.scale.setScalar(.78);
  const stopLamp=group(body),reverseLamp=group(body),tails=group(body),heads=group(body);
  const stops=new Batch(m),reverse=new Batch(m),lenses=new Batch(m),beams=new Batch(m);
  for(const side of [-1,1]) {
    const x=side*.874;
    for(const y of [.653,.992]) {
      stops.box('hot',x,y,2.322,.163,.083,.011,0xff2c0a);
      lenses.box('ink',x,y,2.32,.164,.084,.01,0xdf240c);
    }
    reverse.box('hot',x,.763,2.323,.152,.074,.011,0xe5e8db);
    beams.box('hot',side*.73,.85,-2.39,.311,.196,.012,0xffe0a6);
    glow(heads,m,side*.73,.85,-2.424,1.42,0xffe6ae,.63);
    glow(stopLamp,m,x,.946,2.36,.941,0xff3719,.81);
    glow(tails,m,x,.71,2.36,.51,0xff2c11,.52);
    glow(reverseLamp,m,x,.764,2.37,.79,0xffecd1,.64);
  }
  stops.box('hot',0,1.792,2.137,.492,.034,.021,0xf82812);
  stops.finish(stopLamp,{shadow:false,name:'Brake filaments'});
  reverse.finish(reverseLamp,{shadow:false,name:'Reversing lights'});
  lenses.finish(tails,{shadow:false,name:'Rear running lights'});
  beams.finish(heads,{shadow:false,name:'Headlights'});
  let last=0,spin=0;
  const update=(s,menu,time=0,road=null,moving=null)=>{
    // One vehicle, one set of shared vertex streams. Anchor it to the
    // active scene so its LOD always follows the actual wreck location.
    if(root.parent!==(road||parent)) {
      (road||parent).add(root);
      root.position.set(CAR.x,0,CAR.z);root.rotation.set(0,CAR.rot,0,'YXZ');
    }
    root.visible=!menu;root.moving=!!moving;
    if(menu||!s)return;
    const d=moving||s.drive;
    if(road) {
      root.position.set(d.x,elevation(-d.z)+.015,d.z);
      const pitch=Math.atan(grade(-d.z));
      root.rotation.set(pitch*Math.cos(d.yaw),d.yaw,pitch*Math.sin(d.yaw),'YXZ');
      root.visible=!!moving||Object.values(s.players).some(p=>Math.hypot(d.x-p.x,d.z-p.z)<44);
    }
    const damage=moving&&s.phase==='crash'&&d.damage!=='strip'?d:s.wreck;
    const crashed=s.phase==='crash';
    stopLamp.visible=!!moving&&(d.brake||crashed);
    reverseLamp.visible=!!moving&&d.gear<0&&!crashed;
    heads.visible=tails.visible=!!moving&&d.lights&&!crashed;
    dent.visible=!!damage;
    dent.scale.set(damage?.side||1,1,damage?.rear?-1:1);
    danger.visible=flare.visible=(moving?crashed:!s.repaired)&&time%1.17<.39;
    lamp.power=danger.visible?2.87:1.04;
    lift.visible=s.repairStep>=1&&!s.repaired;
    const spare=s.repairStep>=2||!!moving&&!(crashed&&d.damage==='strip');
    flat.visible=!spare;intact.visible=spare;
    flat.position.y=lift.visible?.402:.265;
    const steering=road?d.steer:0;
    flat.rotation.y=Math.PI/2-steering;
    if(moving)spin=(spin-d.speed*Math.min(.1,time-last)/.374)%TAU;
    last=time;
    for(const {tire,sign,front} of wheels) {
      tire.rotation.set(0,sign*Math.PI*.5-(front?steering:0),sign*spin,'YXZ');
    }
    body.rotation.z=moving?d.roll:lift.visible?.027:spare?0:-.032;
    body.rotation.x=moving?d.pitch:lift.visible?.018:spare?0:-.022;
    body.position.y=moving?.002+.0042*Math.sin(time*14.9)*clamp(Math.abs(d.speed)/13):lift.visible?.044:spare?0:-.031;
  };
  return {root,body,update,lamp,...finish};
}
