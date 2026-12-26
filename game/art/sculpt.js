import {rng,clamp} from '../shared/world.js';
import {noise,fbm} from './noise.js';
const TAU=Math.PI*2;

// Continuous cross-sections in metres. Used for the skull, the clothing
// and the knots in the burial shroud.
export function sampleProfile(knots,t,col=1) {
  let i=0;
  while(i<knots.length-2&&knots[i+1][0]<t)i++;
  const a=knots[Math.max(0,i-1)][col],b=knots[i][col],c=knots[i+1][col],d=knots[Math.min(i+2,knots.length-1)][col];
  const u=clamp((t-knots[i][0])/(knots[i+1][0]-knots[i][0]));
  return b+.5*u*((c-a)+u*((2*a-5*b+4*c-d)+u*(3*(b-c)+d-a)));
}

// Height from chin, half-width, front-to-back radius, sagittal offset.
// A broad aged jaw under the shroud and a narrower, pointed female jaw.
const male=[
  [0,0,.003,.048],[.022,.027,.037,.043],[.067,.046,.063,.028],
  [.14,.058,.076,.011],[.223,.069,.087,-.002],[.32,.074,.093,-.01],
  [.42,.083,.096,-.011],[.49,.086,.1,-.013],[.56,.083,.104,-.014],
  [.652,.084,.105,-.012],[.755,.084,.101,-.012],[.851,.077,.094,-.016],
  [.933,.058,.071,-.019],[.98,.031,.037,-.02],[1,0,0,-.023]
];
const female=[
  [0,.002,.006,.044],[.018,.02,.036,.041],[.055,.033,.058,.029],
  [.112,.046,.071,.016],[.212,.058,.081,.004],[.312,.067,.088,-.008],
  [.414,.076,.096,-.012],[.486,.08,.098,-.011],[.56,.078,.103,-.015],
  [.66,.08,.104,-.013],[.76,.078,.099,-.012],[.85,.071,.089,-.016],
  [.931,.054,.066,-.016],[.98,.03,.037,-.015],[1,.001,0,-.011]
];
export const bell=(d,w)=>Math.exp(-d*d/(w*w));
const arch=(x,woman)=>.588-.038*bell(x,.018)+.016*bell(x-.043,.019)-.06*bell(x-.075,.017)+(woman?.006:0);
export const mouthLine=(x,grin,female)=>{
  const ax=Math.abs(x);
  const u=clamp(ax/(grin?.057:female?.03:.035));
  const cupid=.003*bell(ax-.009,.0056)-.0028*bell(ax,.0057);
  return (female?.218:.216)+cupid+(grin?.091:female?-.006:-.021)*u**1.93+.0031*Math.sin(x*90)+(grin?.009*Math.sin(x*29):0);
};

export function anatomy(woman,grin) {
  const profile=woman?female:male;
  const height=woman?.252:.263,eyeX=woman?.033:.0354,eyeY=woman?.506:.509;
  function surface(t,a) {
    const x=sampleProfile(profile,t)*Math.sin(a),y=(t-.5)*height;
    const s=Math.cos(a),ax=Math.abs(x);
    let z=sampleProfile(profile,t,2)*s+sampleProfile(profile,t,3);
    if(s<=0) return [x,y,z];
    // Flatten the frontal plane, raise the zygomatic arches and then
    // hollow the temples, cheeks and orbital rims independently.
    const socket=bell(ax-eyeX,.0252),rim=arch(ax,woman);
    const dist=mouthLine(x,grin,woman);
    let r=.008*bell(ax-.052,.032)*bell(t-.428,.24);
    r-=.0128*socket*bell(t-eyeY,.068);
    r+=.0036*bell(t-.451,.023)*socket;
    r-=.0018*bell(t-.425-(ax-.039)*.39,.012)*socket;
    r+=(woman?.008:.013)*bell(t-rim,.037)*bell(ax-.034,.035);
    r+=.007*bell(t-.57,.071)*bell(ax,.012);
    r+=.012*bell(t-(.387+ax*.74),.049)*bell(ax-.055,.018);
    r-=.013*bell(t-(.216+ax*1.33),.071)*bell(ax-.057,.0175);
    r-=.0055*bell(ax-.077,.012)*bell(t-.557,.057);
    // Nasal root, narrow dorsum, tip, swelling of the nostril wings.
    const nose=woman?.95:1.03,wn=woman?.0111:.0121;
    r+=nose*(.017*bell(ax,wn)*bell(t-.456,.111)+.027*bell(ax,.012)*bell(t-.366,.043)
      +.0125*bell(ax-.014,.0082)*bell(t-.352,.027)
      -.0038*bell(ax-.0215,.0032)*bell(t-.353,.031)
      +.008*bell(ax,.0044)*bell(t-.339,.025));
    r-=.0042*bell(t-.331,.012)*bell(ax-.011,.006);
    r-=.0028*bell(ax-.014,.0058)*bell(t-.452,.073);
    // A fold from the side of the nose to the corners of the mouth.
    const line=.021+(.36-t)*.104+(grin?.011:0);
    r-=(woman?.0007:.0023)*bell(ax-line,.0047)*bell(t-.248,.083);
    r+=(woman?.0016:.0028)*bell(ax-line-.007,.007)*bell(t-.259,.087);
    r+=.0053*bell(ax,.032)*bell(t-.245,.084);
    r+=.0017*bell(ax-.0052,.0038)*bell(t-.28,.035);
    r-=.0018*bell(ax,.0039)*bell(t-.276,.041);
    r-=.0017*bell(t-dist,.009)*bell(ax,.032);
    r+=.0033*bell(t-dist+.026,.018)*bell(ax,.021);
    r-=.0036*bell(t-.14,.022)*bell(ax,.023);
    r+=.0064*bell(ax,.024)*bell(t-.074,.049);
    if(!woman) {
      // Tension folds and an asymmetric central frown.
      for(let i=0;i<3;i++) r-=.00099*bell(t-(.638+i*.038+.01*Math.cos(x*65+i)+.005*Math.sin(x*147)),.0044)*bell(ax,.058);
      r-=.0011*bell(ax-(.004+(t-.57)*.047),.0022)*bell(t-.621,.047);
      r+=.002*bell(ax-.011,.004)*bell(t-.608,.045);
      r-=.0039*bell(ax-.033,.005)*bell(t-.143,.048);
    }
    r+=.00067*Math.sin(x*103+t*3)*Math.cos(t*27)+.00042*Math.sin(t*58+x*237);
    z+=r*clamp(s*2.1);
    return [x,y,z];
  }
  function point(x,t,dz=0) {
    const rad=Math.max(.0001,sampleProfile(profile,t));
    const pt=surface(t,Math.asin(clamp(x/rad,-.999,.999)));
    pt[2]+=dz;
    return pt;
  }
  return {woman,grin,height,eyeX,eyeY,surface,point,profile};
}
// Pigment and relief share a coordinate system with the sculpt. The back
// of the head needs little texture space. Most texels describe the face.
export function complexion(A,level,canvas) {
  const {woman,grin,profile,eyeX,eyeY}=A;
  const W=[512,768,1024,1280][level],H=Math.round(W*.765625);
  const relief=new Uint8Array(W*H);
  const color=canvas(W,H,(ctx,w,h)=>{
    const random=rng(woman?702:790),image=ctx.createImageData(w,h),d=image.data;
    for(let j=0;j<h;j++) {
      const t=1-j/h,rad=sampleProfile(profile,t);
      for(let i=0;i<w;i++) {
        const u=i/w,at=j*w+i,k=at*4;
        const a=(u-.5)*TAU,x=rad*Math.sin(a),ax=Math.abs(x);
        const spot=fbm(25*u,14*t,4),grain=noise(u*169,t*125);
        const pores=noise(368*u,267*t),fine=random()-.5;
        let shade=.926,red=0,dark=0,tissue=0;
        if(Math.abs(a)<1.7) {
          const sock=bell(ax-eyeX,.026)*bell(t-eyeY,.089);
          const brow=arch(ax,woman),age=woman?.53:1;
          const pocket=bell(ax-eyeX,.029);
          const r=bell(ax-.05,.021);
          const drip=ax+.0032*spot+.0025*noise(x*33,t*13)+.00065*grain;
          const lip=bell(t-mouthLine(x,grin,woman),.043)*bell(ax,grin?.053:woman?.028:.032);
          // Bruising converges in the socket. It feathers out over bone,
          // thinly following the tear duct instead of painting parallel lines.
          shade-=.73*sock+.225*pocket*bell(t-.487,.112);
          shade-=.29*bell(t-brow,woman?.012:.019)*pocket;
          shade-=.22*bell(ax-.013,.0052)*bell(t-.461,.073);
          shade-=.11*bell(t-.561,.049)*bell(ax,.016);
          shade-=.34*bell(t-.323,.017)*bell(ax,.021);
          shade-=.26*bell(t-.274,.093)*bell(ax-.057,.022);
          shade-=.23*bell(t-.144,.018)*bell(ax,.024);
          shade-=.51*lip;
          red+=.072*lip;
          shade+=.132*bell(t-.427,.035)*r+.11*bell(t-.355,.04)*bell(ax,.012);
          const tear=bell(t-.407,.107);
          const stain=bell(drip-.026,.0027)+.72*bell(drip-.04,.0022)+.54*bell(drip-.053,.0042);
          shade-=tear*stain*(.57-.48*grain);
          red+=tear*stain*.083;
          const crease=bell(ax-(.021+(.36-t)*.104+(grin?.011:0))+.001*grain,.0025)*bell(t-.243,.096);
          dark+=crease*.166*age;
          // Short radial crow's feet, bags, transverse forehead furrows.
          for(let l=0;l<3;l++) {
            let line=.638+l*.038+.01*Math.cos(x*65+l)+.005*Math.sin(x*147);
            dark+=bell(t-line-.003*grain,.0032)*bell(ax,.056)*age*.174;
            line=.475-l*.018+.035*Math.sin(ax*79+1.286)+.009*spot;
            dark+=bell(t-line,.0043)*r*age*.198;
            line=.496+(ax-.054)*(-2.1+l*2.09)+.008*spot;
            dark+=bell(t-line,.0038)*bell(ax-.06,.019)*age*.27;
          }
          const mid=bell(ax-(.004+(t-.57)*.047)+.0007*grain,.0016)*bell(t-.621,.057);
          dark+=.216*mid*age;
          tissue+=.24*mid+.166*crease+.095*lip;
          if(!woman) shade-=.115*(1-grain)*clamp((.331-t)*14)+.039*bell(ax,.052);
          red+=.019*sock+.054*bell(t-.35,.061)*bell(ax,.024);
        }
        const blemish=clamp((.306-spot)*4.7);
        const hair=woman?1-.935*clamp((t-.846+.097*Math.abs(a))*29):1;
        const pigment=hair*(clamp(shade-dark-.173*blemish,.069,1.13)*(.714+.374*spot+.113*grain+.096*pores)+.072*fine);
        const base=woman?211:194;
        d[k]=(base+1)*pigment+red*143;
        d[k+1]=(base-5)*pigment-blemish*13-red*31;
        d[k+2]=(base-9)*pigment-blemish*18;
        d[k+3]=255;
        relief[at]=255*clamp(.464+.122*pores+.097*fine+.063*grain-dark*.74-.15*blemish-tissue);
      }
    }
    ctx.putImageData(image,0,0);
    // Branching capillaries and liver spots on damp skin.
    for(let j=0;j<181;j++) {
      let x=w*(.306+random()*.388),y=h*(.24+random()*.632),dx=(random()-.5)*4;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let k=0;k<9;k++) {x+=dx+(random()-.5)*7;y+=random()*5;ctx.lineTo(x,y);}
      ctx.strokeStyle='rgba(67,31,29,'+(.069+random()*.214)+')';ctx.lineWidth=.31+random()*.93;ctx.stroke();
    }
    for(let j=0;j<(woman?1700:2770);j++) {
      ctx.fillStyle='rgba(51,21,13,'+(.061+random()*.26)+')';
      const r=(.19+random()**3*2.21)*w/1024;
      ctx.beginPath();ctx.arc(w*(.292+random()*.416),h*(.272+random()*.677),r,0,TAU);ctx.fill();
    }
    for(const side of [-1,1]) for(let j=0;j<227;j++) {
      const x=.014+random()*.049,t=arch(x,woman)-random()*.022;
      const u=.5+side*Math.asin(x/sampleProfile(profile,t))/TAU;
      const bend=side*(.003+random()*.008)*w;
      ctx.beginPath();ctx.moveTo(u*w,(1-t)*h);
      ctx.quadraticCurveTo(u*w+bend,(1-t-.01)*h,u*w+bend*1.86,(1-t+(x-.034)*.61)*h);
      ctx.strokeStyle='rgba(25,19,19,'+(.135+random()*.49)+')';ctx.lineWidth=.46+random()*.93;ctx.stroke();
    }
  });
  const normal=canvas(W,H,(ctx,w,h)=>{
    const img=ctx.createImageData(w,h),d=img.data;
    for(let i=0;i<W*H;i++) {
      d[i*4]=128+((relief[i-1]||128)-(relief[i+1]||128))*.96;
      d[i*4+1]=128+((relief[i+W]||128)-(relief[i-W]||128))*.96;
      d[i*4+2]=250;d[i*4+3]=255;
    }
    ctx.putImageData(img,0,0);
  },false);
  return {map:color,normalMap:normal};
}

