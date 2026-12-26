import * as T from 'three/webgpu';
import {V,Batch,group,plaque,mesh,canvas,grain,tint,TAU} from './mesh.js';
import {driverGrip} from './grip.js';
import {pivots,windshieldTilt,sweepAt} from './windshield.js';
import {bonnet,rounded} from './coachwork.js';
import {rng,clamp} from '../shared/world.js';

const leather=0x3d3930,ebony=0x171917,metal=0x938b70,vinyl=0x42443e;
export const mirrorHeight=.262;
export const sideMirror=side=>({x:side<0?-1.398:.704,y:-.06,z:-.831,yaw:-side*(side<0?.38:.259)});
const arc=.736*Math.PI,range=1.53*Math.PI;
const dialData=[[-.126,.053,8,'×1000 r/min'],[0,.067,160,'km/h'],[.122,.042,1,'E       F']];
function dialArt(max,label) {
  return canvas(512,512,(c,w,h)=>{
    c.translate(256,256);
    const bg=c.createRadialGradient(-38,-59,10,0,0,255);
    bg.addColorStop(0,'#162320');bg.addColorStop(.76,'#0f1b19');bg.addColorStop(1,'#040a0a');
    c.fillStyle=bg;c.fillRect(-256,-256,w,h);
    c.lineWidth=3;c.strokeStyle='#566458';c.beginPath();c.arc(0,0,236,arc,arc+range);c.stroke();
    const ticks=max===1?12:40;
    c.textAlign='center';c.textBaseline='middle';
    for(let i=0;i<=ticks;i++) {
      const angle=arc+range*i/ticks,x=Math.cos(angle),y=Math.sin(angle),large=i%(ticks===12?3:5)===0;
      c.lineWidth=large?6:3;c.strokeStyle=i>ticks*.77&&max===8||i<3&&max===1?'#ee754a':'#d9dfba';
      c.beginPath();c.moveTo(224*x,224*y);c.lineTo((large?195:211)*x,(large?195:211)*y);c.stroke();
      if(large&&max!==1) {
        c.fillStyle='#e2e8c1';c.font='bold 32px Arial';c.fillText(Math.round(i*max/ticks),x*163,y*163);
      }
    }
    c.fillStyle='#9abf9f';c.font='bold 24px Arial';
    c.fillText(label,0,max===1?115:89);
    c.fillStyle='#c4ceab';c.font='bold 20px Arial';
    if(max===160) {
      c.fillText('K A R Y A',0,-102);
      for(let i=0;i<6;i++) {
        c.fillStyle=i===5?'#cabba1':'#171912';c.fillRect(-88+30*i,124,28,38);
        c.fillStyle=i===5?'#2e271d':'#cac7ae';c.font='bold 27px monospace';c.fillText('083147'[i],-74+30*i,144);
      }
    }
    if(max===1){c.font='bold 34px Arial';c.fillText('FUEL',0,-112);}
    if(max===8){c.font='bold 23px Arial';c.fillText('DIESEL',0,-111);}
    grain(c,w,h,12);
  });
}
function gauges(parent,m) {
  const panel=group(parent,0,-.241,-.515);panel.rotation.x=-.275;
  const casing=new Batch(m);
  rounded(casing,'blackVinyl',0,.019,-.072,.453,.181,.125,.03,0x282a28);
  rounded(casing,'dull',0,.008,.001,.449,.171,.027,.012,0x080a09);
  const needles=dialData.map(([x,r,max,label],idx)=>{
    const y=idx===2?.014:.005;
    casing.ring('metal',x,y,.018,r+.001,.0041,0x686862,0,0,0,54);
    casing.ring('dull',x,y,.021,r-.001,.002,0x121b19,0,0,0,53);
    const tex=dialArt(max,label);
    mesh(panel,new T.CircleGeometry(r,64),new T.MeshBasicMaterial({map:tex,color:0xbccdb0,fog:false}),x,y,.019,false);
    const pivot=group(panel,x,y,.022),pointer=new Batch(m);
    pointer.quad('ink',[-.18*r,-.002,0],[.9*r,-.00056,0],[.9*r,.00056,0],[-.18*r,.002,0],0xff6c2a);
    pointer.pipe('dull',[0,0,.0001],[0,0,.004],.007,.006,0x353733,14);
    pointer.ball('metal',0,0,.004,.003,.003,.001,0x958873,10);
    pointer.finish(pivot,{shadow:false,name:'Instrument needle'});
    return pivot;
  });
  for(let i=0;i<3;i++)rounded(casing,'dull',.076+i*.033,-.049,.016,.026,.014,.008,.003,0x202b21);
  casing.finish(panel,{shadow:false,name:'Instrument cluster'});
  const legend=canvas(820,111,(c,w,h)=>{
    c.fillStyle='#0a1312';c.fillRect(0,0,w,h);c.font='bold 85px monospace';c.textAlign='center';c.fillStyle='#d9e6b9';
    c.fillText('P   R   N   D   2   L',410,84,801);
  });
  plaque(panel,.124,-.049,.022,.13,.019,legend,0,true,false);
  const pointer=group(panel),mark=new Batch(m);
  mark.box('ink',0,-.064,.026,.014,.003,.001,0xff984a);mark.finish(pointer,{shadow:false});
  const head=group(panel),low=new Batch(m);
  for(let i=0;i<3;i++)low.box('ink',-.145,-.052+i*.003,.025,.012,.001,.001,0x86cbbb,.046);
  low.ball('ink',-.132,-.049,.025,.005,.005,.0012,0x79c3ce,8);low.finish(head,{shadow:false});
  const values=[0,0,.61];
  return (d,dt)=>{
    const k=1-Math.exp(-dt*12);
    const targets=[d.engine/8000,Math.abs(d.speed)*3.6/160,d.damage==='strip'?.035:d.escape?.83:.61-d.pos*.00019];
    for(let i=0;i<3;i++) {
      values[i]+=(targets[i]-values[i])*k;
      needles[i].rotation.z=-arc-range*clamp(values[i]);
    }
    pointer.position.x=d.gear<0?.083:.135;
    head.visible=d.lights;
  };
}
function steering(parent,m,level) {
  const column=group(parent,0,-.319,-.409);
  column.rotation.x=-.481;
  const wheel=group(column),hands=group(column),b=new Batch(m),grip=new Batch(m);
  b.ring('blackVinyl',0,0,0,.177,.0182,0x2b2c27,0,0,0,level?74:48);
  b.ring('dull',0,0,.011,.163,.0024,0x171b17,0,0,0,57);
  const count=level?112:62;
  for(let i=0;i<count;i++) {
    const a=TAU*i/count,pt=t=>[.165*Math.cos(t),.165*Math.sin(t),.0137];
    b.pipe('cloth',pt(a),pt(a+.029),.00072,.00068,0x785f42,4);
  }
  for(const side of [-1,1]) {
    rounded(b,'blackVinyl',side*.118,.009,-.009,.121,.043,.034,.014,leather,0,0,.224*side);
    b.beam('blackVinyl',[side*.039,-.017,-.016],[side*.098,-.151,-.006],.036,.029,leather);
  }
  const arms=driverGrip(hands,grip,m,level);
  rounded(b,'blackVinyl',0,-.013,.002,.186,.108,.047,.022,0x4a4437);
  rounded(b,'blackVinyl',0,-.012,.021,.162,.077,.026,.012,0x353630);
  b.ball('metal',0,0,.034,.023,.012,.004,metal,16);
  for(const s of [-1,1])b.beam('metal',[0,-.008,.038],[s*.014,.007,.038],.003,.004,0xc8c2a3);
  b.finish(wheel,{shadow:false,name:'Steering wheel'});grip.finish(hands,{shadow:false,name:'Driver grip'});
  return (d,driver)=>{
    wheel.rotation.z=-d.steer*11.51;
    // Hands feed the rim through their palms on large turns.
    hands.rotation.z=-.69*Math.tanh(d.steer*8.9);
    hands.visible=driver;arms(driver);
  };
}
function lettering(text,fg='#c5c1a5',bg='#171e1b') {
  return canvas(648,137,(c,w,h)=>{
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.fillStyle=fg;c.font='bold 77px monospace';c.textBaseline='middle';c.textAlign='center';
    c.fillText(text,w/2,h*.51,w*.93);grain(c,w,h,17);
  });
}
function consoleDetails(root,b,m) {
  const x=-.372;
  rounded(b,'blackVinyl',x,-.422,-.541,.337,.326,.139,.027,0x2c2a24,-.112);
  for(const xx of [-.463,-.282,.314,-.972]) {
    rounded(b,'dull',xx,-.266,-.582,.151,.088,.047,.014,0x181b17);
    for(let i=0;i<6;i++)b.box('blackVinyl',xx,-.297+i*.012,-.556,.139,.006,.014,0x444638,.29);
    rounded(b,'metal',xx,-.263,-.542,.029,.016,.012,.004,0x706e58);
  }
  rounded(b,'dull',x,-.382,-.453,.296,.118,.051,.009,0x191a18);
  const radio=['96.7','98.4','102.1'].map(t=>plaque(root,x,-.357,-.424,.177,.039,lettering('FM  '+t,'#9ad588','#162817'),0,true,false));
  for(const i of [-1,1]) {
    b.pipe('metal',[x+.117*i,-.364,-.437],[x+.117*i,-.364,-.401],.026,.023,0x636354,18);
    b.pipe('dull',[x+.117*i,-.364,-.402],[x+.117*i,-.364,-.398],.021,.02,0x20251e,18);
    b.box('ink',x+.117*i,-.352,-.395,.0017,.012,.002,0xc2ca98);
  }
  for(let j=0;j<6;j++) {
    const xx=x-.103+j*.0415;
    rounded(b,'dull',xx,-.413,-.424,.037,.023,.018,.006,0x3d4035,0,0,0,1);
    b.box('ink',xx,-.412,-.413,.011,.002,.002,0xa2b085);
  }
  for(const s of [-1,1]) {
    b.pipe('blackVinyl',[s*.059,-.315,-.527],[s*.253,-.25,-.46],.011,.008,0x222421,9);
    b.pipe('blackVinyl',[s*.191,-.27,-.483],[s*.252,-.25,-.459],.019,.016,0x393931,12);
    for(let i=0;i<4;i++)b.ring('dull',s*(.201+.009*i),-.266+i*.002,-.477+i*.003,.019,.0014,0x131513,0,Math.PI*.5,.23,12);
  }
  rounded(b,'blackVinyl',-.739,-.428,-.561,.385,.177,.072,.019,0x393730);
  rounded(b,'dull',-.739,-.388,-.518,.111,.033,.017,.008,rubber);
  b.finish(root,{shadow:false,name:'Radio and switches'});
  return d=>radio.forEach((a,i)=>a.visible=i===d.radio);
}
const rubber=0x1f211e;
// Close the shell underneath every seat. The right foot rolls between the
// two pedals and the selector responds to the same transmission as the dials.
function footwell(root,b,m) {
  b.box('cloth',-.354,-1.174,.64,1.948,.079,3.46,0x292922);
  b.box('blackVinyl',-.354,-.876,-.91,1.948,.627,.123,0x242421,.16);
  b.box('cloth',-.354,-.86,2.178,1.94,.727,.147,leather);
  for(const x of [-1.264,.55]) {
    const side=x>0?1:-1;
    b.box('cloth',x,-.919,.628,.123,.518,3.416,0x3f3e36);
    for(const z of [-.18,1.069]) {
      rounded(b,'blackVinyl',x-side*.076,-.481,z,.11,.054,.439,.022,0x282823);
      rounded(b,'dull',x-side*.056,-.338,z-.1,.021,.071,.153,.01,rubber);
      b.pipe('metal',[x-side*.074,-.34,z-.14],[x-side*.074,-.34,z-.048],.009,.013,0x767462,8);
      b.pipe('blackVinyl',[x-side*.057,-.585,z-.242],[x-side*.11,-.585,z-.242],.033,.028,rubber,12);
      b.beam('dull',[x-side*.114,-.585,z-.242],[x-side*.114,-.672,z-.163],.014,.026,0x4d5044);
      b.pipe('blackVinyl',[x-side*.114,-.672,z-.163],[x-side*.164,-.672,z-.163],.019,.021,0x35342e,12);
    }
  }
  for(const x of [0,-.726]) {
    rounded(b,'cloth',x,-.777,.022,.577,.171,.534,.047,0x685443);
    rounded(b,'blackVinyl',x,-.989,.038,.485,.326,.416,.042,0x373530);
    rounded(b,'blackVinyl',x,-1.122,-.488,.584,.036,.746,.024,0x292a24);
    for(let j=0;j<23;j++)b.box('dull',x,-1.102,-.827+j*.029,.521,.011,.006,0x171916);
    for(const dx of [-.226,.226])b.pipe('metal',[x+dx,-1.133,-.3],[x+dx,-1.133,.391],.019,.019,metal,8);
  }
  rounded(b,'cloth',-.35,-.775,1.026,1.66,.175,.543,.052,0x655441);
  rounded(b,'blackVinyl',-.35,-.977,1.081,1.57,.264,.404,.012,0x373530);
  b.pipe('blackVinyl',[0,-.321,-.42],[0,-.544,-.795],.068,.105,0x25251d,18);
  for(let i=0;i<6;i++) {
    const y=-.38-i*.018,z=-.521-i*.03;
    b.pipe('dull',[0,y,z],[0,y-.006,z-.01],.088,.09,rubber,18);
  }
  rounded(b,'blackVinyl',-.372,-1.003,-.076,.245,.291,.654,.061,0x333530);
  rounded(b,'dull',-.372,-.864,-.139,.17,.044,.328,.019,rubber);
  rounded(b,'dull',-.372,-.839,-.139,.052,.009,.26,.004,0x101312);
  const stick=group(root,-.372,-.873,-.135),shifter=new Batch(m);
  shifter.pipe('metal',[0,0,0],[0,.334,0],.012,.012,metal,12);
  rounded(shifter,'blackVinyl',0,.34,0,.111,.061,.075,.024,0x454439);
  shifter.pipe('dull',[.046,.34,0],[.063,.34,0],.016,.014,0x25251d,9);
  shifter.finish(stick,{shadow:false,name:'Selector'});
  const pedals=[-.014,.122].map((x,index)=>{
    const pivot=group(root,x,-.741,-.78),piece=new Batch(m);
    const width=index?.067:.111;
    piece.beam('metal',[0,0,0],[0,-.272,.09],.021,.018,0x464b4b);
    rounded(piece,'blackVinyl',0,-.272,.121,width,.12,.04,.011,0x292a28,-.28);
    for(let i=-3;i<4;i++)piece.box('dull',0,-.274+i*.014,.142-i*.004,width-.009,.006,.007,0x141615,-.28);
    piece.finish(pivot,{shadow:false,name:index?'Accelerator':'Brake pedal'});
    return pivot;
  });
  const legs=group(root),lap=new Batch(m);
  let foot;
  for(const side of [-1,1]) {
    const x=.136*side,z=side<0?-.304:-.353;
    const knee=group(legs,x,-.614,z),shin=new Batch(m);
    if(side>0)foot=knee;
    const denim=0x3c484a;
    lap.pipe('cloth',[x,-.65,.055],[x,-.61,z],.095,.077,denim,16);
    lap.ball('cloth',x,-.612,z,.076,.081,.078,denim,15);
    for(let j=0;j<5;j++){
      const dz=z+.031+j*.042;
      lap.pipe('cloth',[x,-.613-j*.004,dz],[x,-.614-j*.004,dz+.013],.081+j*.0034,.078+j*.0034,tint(denim,.81+.16*Math.sin(j)),14);
    }
    shin.pipe('cloth',[0,0,0],[0,-.396,-.152],.076,.062,denim,16);
    shin.ball('blackVinyl',0,-.441,-.182,.06,.063,.137,rubber,14,-.231);
    shin.ball('dull',0,-.478,-.179,.063,.023,.137,0x49453d,14,-.231);
    for(let j=0;j<4;j++)shin.beam('cloth',[-.037,-.386-j*.002,-.168-j*.018],
      [.037,-.386-j*.002,-.192-j*.018],.008,.006,0x807763);
    shin.finish(knee,{shadow:false,name:'Foot on floor'});
  }
  lap.finish(legs,{shadow:false,name:'Driver trousers'});
  let braking=0,throttle=0;
  return (d,dt,driver)=>{
    legs.visible=driver;
    const k=1-Math.exp(-12*dt);
    braking+=((d.brake&&!d.handbrake?1:0)-braking)*k;
    throttle+=(d.load-throttle)*k;
    pedals[0].rotation.x=.19*braking;pedals[1].rotation.x=.22*throttle;
    foot.rotation.z=-.31*braking;
    foot.rotation.x=.091*(braking+throttle);
    stick.rotation.x+=((d.gear<0?-.44:-.132)-stick.rotation.x)*k;
  };
}

export function dashboard(root,m,level) {
  const b=new Batch(m);
  rounded(b,'blackVinyl',-.34,-.468,-.747,1.89,.446,.419,.089,vinyl,-.133);
  rounded(b,'blackVinyl',-.34,-.259,-.771,1.893,.106,.473,.046,vinyl,-.085);
  b.box('blackVinyl',-.34,-.311,-.529,1.751,.025,.038,0x23251f);
  rounded(b,'blackVinyl',0,-.152,-.611,.469,.033,.236,.027,0x363931,.187);
  for(let j=0;j<61;j++) {
    const x=-1.094+.026*j;
    b.box('dull',x,-.221,-.919,.014,.016,.067,0x141814,.043);
  }
  for(const x of [-1.264,.55]) {
    const side=x>0?1:-1;
    b.beam('blackVinyl',[x,-.303,-.972],[x-side*.075,.393,-.45],.092,.111,0x5e6156);
    b.beam('dull',[x-side*.053,-.315,-.963],[x-side*.132,.398,-.454],.027,.036,0x1d221d);
    rounded(b,'cloth',x,-.475,.566,.099,.491,2.899,.039,0x433e34);
    rounded(b,'blackVinyl',x,.041,.462,.084,.868,.117,.028,leather);
    rounded(b,'blackVinyl',x,-.225,.474,.144,.068,2.681,.023,ebony);
    b.box('metal',x-side*.071,-.247,.494,.016,.014,2.45,0x716754);
    // The near side mirror and its rubber boot are visible through the side glass.
    const wing=sideMirror(side);
    b.beam('dull',[x,-.164,-.79],[wing.x,wing.y-.079,wing.z-.032],.068,.055,rubber);
    rounded(b,'dull',x,-.173,-.765,.127,.138,.214,.035,0x212323,0,0,-side*.23);
    rounded(b,'blackVinyl',wing.x,wing.y,wing.z-.041,.24,.156,.092,.031,0x202423,0,wing.yaw);
    rounded(b,'metal',wing.x,wing.y,wing.z-.004,.215,.136,.02,.009,0x555f5d,0,wing.yaw);
    rounded(b,'dull',wing.x,wing.y,wing.z+.003,.209,.131,.019,.009,0x141616,0,wing.yaw);
  }
  for(const x of [-.726,0]) {
    rounded(b,'cloth',x,-.399,.276,.578,.562,.166,.079,0x73614c,-.148);
    for(const side of [-1,1]) {
      b.pipe('metal',[x+side*.075,-.14,.307],[x+side*.075,-.014,.326],.013,.013,metal,10);
      b.curve('cloth',[[x+side*.214,-.659,.201],[x+side*.215,-.367,.257],[x+side*.209,-.168,.276]],.013,0x4a3d2e,6,9);
    }
    rounded(b,'cloth',x,-.028,.342,.323,.182,.143,.067,0x74614a,-.153);
  }
  rounded(b,'cloth',-.348,.474,-.375,1.847,.151,.651,.063,0x605846);
  for(const x of [-.746,.071])rounded(b,'cloth',x,.364,-.46,.519,.143,.032,.015,0x645b48,-.263);
  rounded(b,'dull',-.302,mirrorHeight,-.625,.327,.104,.044,.019,0x252622,0,0,0,3);
  b.pipe('dull',[-.3,mirrorHeight+.041,-.635],[-.316,mirrorHeight+.139,-.646],.01,.013,0x241f18,10);
  const charm=group(root,-.305,mirrorHeight-.05,-.61),string=new Batch(m);
  string.pipe('cloth',[0,0,0],[0,-.156,0],.0017,.0017,0xab7d53,5);
  for(let i=0;i<7;i++)string.ball('wood',0,-.028-i*.0125,.002,.005,.0055,.005,0x8b5837,8);
  string.box('wood',0,-.148,0,.028,.028,.006,0x8a5a3c,0,0,Math.PI*.25);
  const token=group(charm,0,-.148,.005),gold=new Batch(m);
  gold.box('ink',0,0,0,.021,.021,.008,0xe29e49,0,0,Math.PI*.25);
  for(let i=-2;i<=2;i++)gold.curve('cloth',[[0,-.015,.001],[i*.004,-.045,.002],[i*.006,-.07+.004*i,.002]],.002,0xa6251b,4,5);
  gold.finish(token,{shadow:false});string.finish(charm,{shadow:false});
  const pedals=footwell(root,b,m);
  bonnet(b,-.355,-1.5,.52);
  b.finish(root,{shadow:false,name:'Dashboard vinyl and trim'});
  const instruments=gauges(root,m),wheel=steering(root,m,level);
  const updateRadio=consoleDetails(root,new Batch(m),m);
  const wipers=[];
  for(const x of pivots) {
    const pivot=group(root,x,-.262,-.968);
    pivot.rotation.x=windshieldTilt;
    const joint=group(pivot),arm=new Batch(m);
    arm.beam('metal',[0,0,0],[-.473,.026,0],.011,.012,0x373a39);
    arm.beam('dull',[-.199,.024,0],[-.736,.068,0],.014,.019,0x101413);
    arm.beam('dull',[-.29,.027,.008],[-.55,.054,.008],.008,.017,0x272b26);
    arm.pipe('metal',[0,0,-.01],[0,0,.027],.026,.021,0x202422,12);
    arm.finish(joint,{shadow:false,name:'Windshield wiper'});wipers.push(joint);
  }
  return (d,time,dt,driver,reduced)=>{
    instruments(d,dt);wheel(d,driver);pedals(d,dt,driver);updateRadio(d);
    token.visible=d.amulet;
    charm.rotation.z=reduced?0:clamp(-d.angular*d.speed*.063+Math.sin(time*3.14)*.024,-.46,.46);
    charm.rotation.x=reduced?0:d.pitch*6;
    const sweep=sweepAt(time);
    for(const w of wipers)w.rotation.z=-sweep;
  };
}
