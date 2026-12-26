import {group,Batch,V,TAU,tint} from './mesh.js';
import {clamp,dist,lerpAngle,seatOf,rng} from '../shared/world.js';
import {anatomy,sampleProfile} from './faces.js';
import {elevation} from '../shared/road.js';

// The four travellers use the facial cross-sections of the same sculpting
// system as the spirits, with unpainted skin, living eyes and individual hair.
const pigments=[0xa97957,0xc39069,0x99603f,0xae7657];
const jackets=[0x994835,0x537665,0x53617c,0xb4915b];
const trousers=[0x343839,0x2b3236,0x4b4339,0x323845];
const iron=0x60574b,boots=0x302b26;
const bell=(x,w)=>Math.exp(-x*x/(w*w));
function portrait(parent,m,index,simple) {
  const woman=!!(index%2),head=group(parent,0,.739,-.042,Math.PI);
  const b=new Batch(m),r=rng(352+index),skin=pigments[index];
  const {height,eyeX,eyeY,surface,point}=anatomy(woman,false);
  const hair=index===3?0x312523:index===1?0x241c18:0x181612;
  const shape=(t,a)=>{
    const p=surface(t,a),abs=Math.abs(p[0]);
    const weight=clamp(Math.cos(a)*1.7);
    const cheek=bell(t-.303,.134)*bell(abs-.049,.023);
    const fill=bell(t-eyeY,.062)*bell(abs-eyeX,.023);
    const shade=(1-.259*fill-.16*bell(t-.335,.023)*bell(abs,.023)
      -.176*bell(t-.58,.021)*bell(abs-.032,.028))*weight;
    p[2]+=weight*(.007*cheek+.004*fill);
    return [...p,tint(skin,.66+.345*shade+.013*Math.sin(a*61+t*11))];
  };
  b.grid('skin',simple?40:88,simple?33:64,(u,v)=>{
    const a=(u-.5)*TAU-.52*Math.sin((u-.5)*TAU);
    return [...shape(v,a),u*.6,v*.48];
  });
  for(const side of [-1,1]) {
    const xy=(x,t,dz)=>point((eyeX+x)*side,t,dz);
    b.grid('skin',22,8,(u,v)=>{
      const s=u*2-1,arc=Math.sin(Math.PI*u)**.72;
      const y=(v-.51)*arc*.011;
      const d=Math.hypot(.015*s,y);
      const col=d<.003?0x100f0c:d<.0069?0x41251a:0xbeb09b;
      return [...xy(.015*s,eyeY+y/height+.003*s,.0053+.007*arc),col];
    },side<0);
    const brow=[],lid=[];
    for(let j=0;j<=9;j++) {
      const u=j/9;
      brow.push(xy((u-.43)*.044,.582+.012*Math.sin(u*3.42)-.014*u,.0024));
      lid.push(xy((u-.5)*.031,eyeY+.004+.018*Math.sin(u*Math.PI),.0052+.0068*Math.sin(u*Math.PI)));
    }
    b.curve('dull',brow,t=>.0008+.0026*Math.sin((t+.21)*2.52),hair,6,10);
    b.curve('dull',lid,.00088,0x2b1811,5,12);
    b.ball('skin',.08*side,-.005,-.004,.0125,.031,.0165,skin,10,0,0,-side*.076);
    b.ball('skin',.089*side,-.005,.002,.0052,.019,.0102,tint(skin,.58),9,.22);
    b.ball('dull',...point(side*.011,.33,.0006),.0048,.0019,.0019,0x38231a,7);
  }
  for(const side of [-1,1]) {
    b.grid('skin',28,5,(u,v)=>{
      const h=Math.sin(u*Math.PI),x=(u-.5)*(woman?.052:.059);
      const t=.222+side*v*h*(side>0?.024:.029)-.007*Math.cos(x*152)*h;
      return [...point(x,t,.0015+.0024*h*Math.sin(v*Math.PI)),tint(woman?0x8b4d40:0x884b38,.61+.427*v)];
    },side<0);
  }
  b.grid('dull',simple?38:81,21,(u,v)=>{
    const a=(u-.5)*TAU,c=Math.cos(a),s=Math.sin(a);
    const fringe=.061+.011*Math.sin(2*a+.74*index)+.003*Math.cos(15*a);
    const base=-.063+clamp((c+.22)*1.37)**1.28*(.063+fringe);
    const y=base*(1-v)+.149*v;
    const q=Math.sqrt(clamp(1-((y-.023)/.126)**2))+.019*Math.sin(a*27+v*9);
    return [s*.098*q,y,c*.123*q-.017,tint(hair,.85+.21*Math.sin(a*41+v*5))];
  });
  for(let j=0;j<(simple?19:58);j++) {
    const a=r()*TAU,x=Math.sin(a),z=Math.cos(a);
    const t=r()*.026,h=woman?-.067:-.043;
    const end=z>.17?.046+.037*z:h+t;
    b.curve('dull',[[.019*x,.143,.031*z],[x*.072,.121,z*.079-.016],
      [x*.098,end+.029,z*.111-.015],[x*.095,end,z*.11-.015]],
      u=>(.0085+.0052*t)*(1-u*.917),tint(hair,.78+r()*.57),5,8);
  }
  if(woman) {
    b.ball('dull',0,.005,-.132,.052,.045,.048,hair,12);
    if(index===1)b.curve('dull',[[0,.018,-.124],[0,-.04,-.151],[.03,-.173,-.139],[.055,-.271,-.189]],
      u=>.042*(1-.73*u),hair,12,14);
    else b.ball('dull',0,-.034,-.124,.071,.062,.061,hair,16);
  }
  b.finish(head,{name:'Traveller'});
  return head;
}
function layer(b,material,col,sections,segments,rows,fold=.002) {
  const bottom=sections[0][0],top=sections.at(-1)[0];
  b.grid(material,segments,rows,(u,v)=>{
    const y=bottom+v*(top-bottom),a=u*TAU;
    const z=sampleProfile(sections,y,3),width=sampleProfile(sections,y),depth=sampleProfile(sections,y,2);
    const ripple=Math.sin(a*7+v*6)+.54*Math.cos(a*11+v*22)+.78*Math.sin(v*29+a+Math.cos(a*4));
    const crease=ripple*fold*Math.sin(v*Math.PI);
    return [Math.sin(a)*(width+crease),y,z+Math.cos(a)*(depth+crease),
      tint(col,.89+.089*ripple),u*(depth+width)*2.83,y*1.37];
  });
}
function jacket(parent,m,index,simple) {
  const torso=group(parent),pack=group(torso),b=new Batch(m);
  const color=jackets[index],strap=0x514633;
  const woman=!!(index%2),shape=woman?.925:1;
  layer(b,'cloth',color,[
    [-.067,.12,.087,.02],[-.034,.185,.136,.014],[.043,.187,.137,.014],[.151,.15*shape,.113,.017],
    [.23,.16*shape,.119,.012],[.375,.194*shape,.139,-.008],[.482,.21*shape,.113,-.004],
    [.528,.17*shape,.092,-.008],[.581,.062,.061,-.019]
  ],simple?20:42,simple?16:34,.0056);
  layer(b,'skin',pigments[index],[[.516,.087,.074,-.012],[.574,.064,.065,-.023],[.694,.064,.062,-.046]],21,8,.0015);
  const zip=[[0,-.016,-.127],[0,.145,-.105],[0,.246,-.114],[0,.375,-.155],[0,.51,-.114]];
  b.curve('cloth',zip,.008,tint(color,.47),6,12);
  b.box('metal',0,.441,-.147,.012,.031,.009,iron,-.28);
  for(const d of [-1,1]) {
    b.curve('cloth',[[.014*d,.466,-.144],[.101*d,.553,-.072],[.07*d,.571,.02],[0,.571,.056]],
      u=>.021-.006*u,tint(color,.65),8,15);
    b.box('cloth',d*.088,.159,-.095,.09,.037,.026,tint(color,.78),-.32,d*-.34,d*.47);
    b.curve('cloth',[[.123*d,.057,.133],[.161*d,.166,-.027],[.14*d,.358,-.121],[.15*d,.488,-.092],
      [.145*d,.548,-.009],[.129*d,.494,.094],[.123*d,.407,.123]],.023,strap,8,19);
    b.box('metal',.147*d,.325,-.139,.046,.034,.011,iron,.01,d*-.43);
    b.box('cloth',.147*d,.324,-.146,.026,.018,.009,strap,0,d*-.43);
  }
  b.finish(torso,{name:'Jacket'});
  layer(b,'cloth',0x665741,[[.056,.068,.048,.198],[.084,.147,.11,.201],[.177,.174,.111,.201],
    [.398,.16,.114,.186],[.486,.143,.093,.166],[.529,.02,.023,.146]],24,21);
  b.box('cloth',0,.211,.319,.255,.193,.055,0x514434);
  b.box('cloth',0,.297,.342,.269,.053,.04,0x5f503c,.083);
  for(const d of [-1,1]) {
    b.box('cloth',.095*d,.218,.353,.028,.236,.016,0x352d22);
    b.box('dull',.095*d,.211,.367,.041,.049,.018,0x211e18);
    b.curve('cloth',[[.139*d,.143,.272],[.128*d,.357,.258],[.096*d,.484,.24],[0,.521,.187]],
      .004,0x2f271c,4,10);
  }
  b.finish(pack,{name:'Rucksack'});
  return {torso,pack,head:portrait(torso,m,index,simple)};
}

function legPair(root,m,index,simple) {
  const trousersColor=trousers[index];
  return [-1,1].map(side=>{
    const thigh=group(root,side*.091,0,0),shin=group(thigh,0,-.407,0),foot=group(shin,0,-.38,0);
    const cut=simple?13:21,rows=simple?11:21,b=new Batch(m);
    layer(b,'cloth',trousersColor,[[-.481,.03,.034,0],[-.404,.077,.081,-.004],
      [-.249,.09,.103,.012],[-.089,.094,.123,.023],[.04,.097,.114,.016]],cut,rows,.004);
    b.box('cloth',side*.08,-.2,.006,.028,.161,.124,tint(trousersColor,1.22));
    b.box('cloth',side*.09,-.119,.007,.024,.059,.137,tint(trousersColor,1.09));
    b.finish(thigh,{name:'Trousers'});
    layer(b,'cloth',trousersColor,[[-.381,.049,.052,0],[-.348,.067,.071,.001],
      [-.19,.072,.085,.011],[-.103,.079,.085,.006],[-.017,.072,.082,-.009],[.034,.062,.063,0]],cut,rows,.0041);
    b.finish(shin,{name:'Trousers'});
    b.ball('dull',0,-.028,-.061,.069,.057,.138,boots,12,-.141);
    b.ball('dull',0,-.068,-.063,.072,.021,.143,0x201c18,12);
    b.pipe('dull',[0,-.053,0],[0,.043,0],.071,.065,boots,12);
    for(let j=0;j<4;j++)b.beam('cloth',[-.038,.032-j*.012,-.05-j*.018],[.038,.033-j*.012,-.061-j*.018],.006,.006,0x5c5143);
    b.finish(foot,{name:'Boot'});
    return {side,thigh,shin,foot};
  });
}

function armPair(root,m,index,simple) {
  return [-1,1].map(side=>{
    const arm=group(root,side*.198,.469,0),fore=group(arm,0,-.304,0),hand=group(fore,0,-.271,0);
    const b=new Batch(m),color=jackets[index],skin=pigments[index];
    const cut=simple?12:19;
    layer(b,'cloth',color,[[-.349,.04,.042,0],[-.286,.07,.07,.002],[-.131,.075,.084,0],
      [0,.081,.095,0],[.051,.056,.076,0],[.072,0,0,0]],cut,16,.004);
    b.finish(arm,{name:'Sleeve'});
    layer(b,'cloth',color,[[-.167,.051,.052,0],[-.143,.07,.067,0],[-.052,.069,.067,0],
      [.012,.062,.063,0],[.035,.021,.025,0]],cut,14,.005);
    layer(b,'cloth',tint(color,1.25),[[-.165,.057,.063,0],[-.152,.066,.068,0],[-.127,.067,.072,0],[-.103,.052,.06,0]],cut,7,.002);
    b.pipe('skin',[0,-.296,0],[0,-.131,0],.031,.052,skin,cut);
    b.finish(fore,{name:'Cuff'});
    b.ball('skin',0,-.048,0,.04,.071,.042,skin,11);
    for(let j=0;j<4;j++) {
      const z=(j-1.5)*.018;
      b.curve('skin',[[0,-.06,z],[side*.014,-.102,z],[-side*.017,-.121,z],[-side*.041,-.088,z]],
        t=>.012-.003*t,tint(skin,.92-j*.031),6,8);
    }
    b.curve('skin',[[0,-.019,-.011],[-side*.031,-.049,-.03],[-side*.046,-.084,-.014]],.015,skin,7,7);
    b.finish(hand,{name:'Grip'});
    let torch,bulb;
    if(side>0) {
      torch=group(hand,-.02,-.074,0);bulb=group(torch);
      b.pipe('metal',[0,0,.098],[0,0,-.081],.026,.028,0x45413b,12);
      b.pipe('metal',[0,0,-.074],[0,0,-.151],.03,.051,0x252929,14);
      b.pipe('metal',[0,0,-.121],[0,0,-.133],.047,.048,0x96844c,14);
      b.finish(torch,{name:'Torch'});
      b.pipe('bulb',[0,0,-.151],[0,0,-.154],.046,.046,0xffdd9f,14);
      b.finish(bulb,{name:'Beam',shadow:false});
    }
    return {side,arm,fore,hand,torch,bulb};
  });
}

function friend(parent,m,index,level) {
  const node=group(parent),hips=group(node),simple=level===0;
  node.detail={rig:node,distances:[3.7,8.4]};
  const body=jacket(hips,m,index,simple);
  const legs=legPair(hips,m,index,simple),arms=armPair(body.torso,m,index,simple);
  return {node,hips,...body,legs,arms,crouch:0,walking:0,pointing:0,fall:0};
}

function pose(a,u,time,dt,seated,driver) {
  const {node,hips,torso,head,pack,legs,arms}=a;
  const motion=1-Math.exp(-dt*14);
  const light=!!(seated?u.handLamp:u.light&&!u.down);
  a.crouch+=((!seated&&u.crouch?1:0)-a.crouch)*motion;
  a.walking+=((u.moving&&!seated&&!u.down?1:0)-a.walking)*motion;
  a.pointing+=((light?1:0)-a.pointing)*motion;
  a.fall+=((u.down&&!seated?1:0)-a.fall)*motion;
  const duck=a.crouch,fall=a.fall;
  const phase=time*(u.running?11.72:7.6)+u.index;
  const gait=a.walking*Math.sin(phase),step=a.walking*Math.cos(phase);
  const breath=Math.sin(time*2.2+u.index)*.0082;
  // A crouch plants the supporting foot. The body drops by the vertical
  // component lost as the knee and hip fold, without scaling limbs.
  const bend=duck*1.037;
  const heel=.794*Math.cos(bend)+.077;
  hips.position.y=seated?0:(heel+.028*step**2)*(1-fall)+.163*fall;
  hips.position.z=seated?0:.09*duck;
  hips.rotation.z=seated?0:fall*1.535;
  torso.rotation.set(seated?-.061:breath-.39*duck-.13*a.walking-.32*fall,-gait*.087,-gait*.037);
  head.rotation.set(seated?.052+breath:clamp(u.pitch,-.69,.72)-torso.rotation.x,Math.PI+.082*gait,.022*Math.sin(time*.76+u.index));
  pack.visible=!seated;
  for(const {side,thigh,shin,foot} of legs) {
    const travel=gait*side*(u.running?.72:.47)*(1-.51*duck);
    const knee=Math.max(0,step*side)*(u.running?.81:.49);
    thigh.rotation.set(seated?1.45:bend+travel+knee*.54+.38*fall,0,side*(seated?.04:.034+.146*duck));
    shin.rotation.x=seated?-1.49:-2*bend-knee-.59*fall;
    foot.rotation.x=seated?.04:clamp(-thigh.rotation.x-shin.rotation.x,-.54,.68);
  }
  for(const {side,arm,fore,hand,torch,bulb} of arms) {
    const holding=side>0?a.pointing:0;
    const lift=seated?(driver?.94:.17):-.19-gait*side*(u.running?.66:.395)+.13*duck;
    const aim=seated?.37:clamp(u.pitch,-.71,.64)+.53+.36*duck;
    arm.rotation.set(lift*(1-holding)+aim*holding,0,side*(.115+duck*.09+holding*.023));
    fore.rotation.x=(seated?(driver?.61:.81):.39+.23*a.walking)*(1-holding)+1.17*holding;
    hand.rotation.x=-holding*.052;
    if(torch) {
      bulb.visible=light;torch.visible=!seated||!driver;
      torch.rotation.x=-(fore.rotation.x+arm.rotation.x+hand.rotation.x)+holding*(seated?.02:clamp(u.pitch,-1.12,1.06));
      torch.rotation.y=seated?-u.handLamp*.37:0;
    }
  }
}

export function avatars(parent,m,level,dynamic=[]) {
  const friends=new Map();
  return (s,p,time,dt,cabin=null,trail=null,includeSelf=false)=>{
    const lights=[];
    for(const a of friends.values())a.node.visible=false;
    if(!s)return lights;
    for(const u of Object.values(s.players)) {
      if((u.id===p.id&&!includeSelf)||u.hidden)continue;
      if(!friends.has(u.index)) {
        const rig=friend(parent,m,u.index,level);
        friends.set(u.index,rig);dynamic.push(rig.node);
      }
      const a=friends.get(u.index),{node}=a;
      const stage=cabin||trail||parent;
      if(node.parent!==stage)stage.add(node);
      node.visible=true;node.fullDetail=!!cabin;
      if(cabin) {
        const seat=seatOf(s,u.id);
        node.position.set(seat.x,seat.y-.772,seat.z+.05);
        node.rotation.y=u.handLamp?-.23*u.handLamp:0;
      } else {
        node.position.lerp(V(u.x,trail?elevation(-u.z)+.015:u.house?.073:.015,u.z),dist(u,node.position)>2?1:clamp(dt*16));
        node.rotation.y=lerpAngle(node.rotation.y,u.yaw,clamp(dt*12));
      }
      pose(a,u,time,dt,!!cabin,u.id===s.host);
      if(!cabin&&u.light&&!u.down)lights.push({
        x:u.x-Math.sin(u.yaw)*1.37,z:u.z-Math.cos(u.yaw)*1.37,y:(trail?elevation(-u.z):0)+(u.crouch?.91:1.25),power:2.7,color:0xffeac2,range:4.4,weight:.95
      });
    }
    return lights;
  };
}
