// Hand-built letter contours. Thousands of small cuts break the outline and
// pull the ink vertically, like a damp woodcut. No font or image download.
import {rng,clamp} from '../shared/world.js';
import {noise,fbm} from '../art/materials.js';
const A='M0 137 Q10 134 15 120 L50 4 L56 0 91 120 Q95 132 105 136 L105 139 65 139 65 136 Q76 133 73 123 L65 96 29 96 21 124 Q19 135 34 136 L34 139 0 139Z M31 88 63 88 47 32Z';
const shapes=[
  [3,'M0 4 43 4 C69 3 88 16 87 42 C86 74 61 89 31 82 L31 119 Q31 134 47 136 L47 139 0 139 0 136 Q12 134 12 123 L12 19 Q12 9 0 7Z M31 11 31 75 C54 81 67 69 67 43 C67 23 58 9 31 11Z'],
  [77,A],
  [187,'M0 4 31 4 62 103 93 4 121 4 121 7 Q108 8 109 22 L112 121 Q112 134 126 136 L126 139 81 139 81 136 Q93 133 93 120 L90 34 56 141 53 141 19 32 17 120 Q17 133 32 136 L32 139 0 139 0 136 Q10 134 10 118 L13 22 Q13 9 0 7Z'],
  [315,A],
  [425,'M0 4 48 4 48 7 Q31 8 31 24 L31 122 Q31 132 41 132 L51 132 Q73 131 80 101 L83 101 78 139 0 139 0 136 Q12 134 12 122 L12 20 Q12 9 0 7Z'],
  [516,'M0 4 44 4 44 7 Q31 8 31 21 L31 121 Q31 134 44 136 L44 139 0 139 0 136 Q12 134 12 122 L12 21 Q12 8 0 7Z']
];
export function title(canvas) {
  const C=canvas.getContext('2d',{willReadFrequently:true});
  const W=canvas.width=1740,H=canvas.height=510,rand=rng(1062);
  C.save();C.scale(3,3);C.translate(9,13);
  C.fillStyle='#eadfcc';
  for(const [x,s] of shapes) {
    C.save();C.translate(x,0);
    C.fill(new Path2D(s),'evenodd');
    C.restore();
  }
  C.restore();
  const base=C.getImageData(0,0,W,H),d=base.data,copy=new Uint8ClampedArray(d);
  for(let x=0;x<W;x++) {
    const vertical=rand();
    for(let y=0;y<H;y++) {
      const i=(y*W+x)*4;
      const wave=noise(x*.17,y*.053)*4.2+noise(x*.047,y*.014)*5.2;
      const sx=Math.round(x+wave-4.7+rand()*2.2-1);
      const sy=Math.round(y+noise(x*.061,y*.31)*4+noise(x*.39,1)*5-5+(rand()-.5)*3.7);
      const a=copy[(sy*W+sx)*4+3];
      if(!a) {d[i+3]=0;continue;}
      const decay=fbm(x*.063,y*.036,4);
      const stain=(decay-.46)*110+(noise(x*.012,y*.012)-.45)*56+(rand()-.5)*56-vertical*15;
      d[i]=231+stain;d[i+1]=224+stain;d[i+2]=209+stain;
      d[i+3]=a*clamp((decay-.18)*7)*(.61+.39*rand());
    }
  }
  C.putImageData(base,0,0);
  for(let i=0;i<1600;i++) {
    const x=rand()*W,y=rand()*H;
    C.globalCompositeOperation=rand()<.88?'destination-out':'source-atop';
    C.strokeStyle='rgba(255,244,224,'+(.2+rand()*.77)+')';
    C.lineWidth=rand()*2.7+.2;C.beginPath();C.moveTo(x,y);
    C.lineTo(x+rand()*3-2,y+Math.pow(rand(),3)*82);C.stroke();
  }
  C.globalCompositeOperation='source-over';
}
export const icons={
  headphones:'<path d="M3 16v-4a9 9 0 0 1 18 0v4"/><path d="M3 13h3a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2zm18 0h-3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2z"/>',
  speaker:'<path d="M3 9v6h4l5 4V5L7 9H3zm13 0a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>',
  muted:'<path d="M3 9v6h4l5 4V5L7 9H3zm13 1 5 5m0-5-5 5"/>',
  expand:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  shrink:'<path d="M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6"/>',
  back:'<path d="m11 4-8 8 8 8M3 12h18"/>',
  right:'<path d="m9 4 8 8-8 8"/>',
  left:'<path d="m15 4-8 8 8 8"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/>',
  micOff:'<path d="M9 5v6a3 3 0 0 0 4 3m2-4V5a3 3 0 0 0-5-2M5 11a7 7 0 0 0 12 5m2-3v-2m-7 7v4m-4 0h8M3 3l18 18"/>',
  lamp:'<path d="M4 4v7l5 2 6 6 4-4-6-6-2-5H4Zm7 10 3-3M2 2h6M2 2v6"/>',
  book:'<path d="M2 5q6-2 10 1 4-3 10-1v15q-6-2-10 1-4-3-10-1zM12 6v15"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  hand:'<path d="M5 12v-4q1-2 3 0v4-8q1-2 3 0v8-9q2-2 3 0v9-7q2-2 3 0v9l2-3q3-2 3 1l-4 8q-4 4-10 0L3 14q-1-4 2-2Z"/>',
  run:'<circle cx="15" cy="4" r="2"/><path d="m4 12 3-5 5 1 4 5 5-1m-9-4-3 7 5 2 2 5m-7-7-3 6H2"/>',
  crouch:'<circle cx="16" cy="5" r="2.4"/><path d="m8 21 5-5-7-2 5-6 5 5h5M5 14l-1 6h5"/>',
  knock:'<path d="M8 11V6c0-2 3-2 3 0v4-6c0-2 3-2 3 0v6-4c0-2 3-2 3 0v5-3c0-2 3-2 3 0v6l-3 6h-7l-5-7q-1-4 3-2ZM2 3l3 2M1 9h3"/>',
  camera:'<path d="M2 7h5l1.7-3h6.6L17 7h5v13H2Z"/><circle cx="12" cy="13" r="4.3"/>',
  handbrake:'<circle cx="12" cy="12" r="7"/><path d="M4 5a11 11 0 0 0 0 14m16-14a11 11 0 0 1 0 14M12 8v5m0 2.4v.4"/>',
  brake:'<path d="M4 5h16v14H4zM8 8v8m4-8v8m4-8v8"/>',
  gas:'<path d="m6 12 6-6 6 6M6 18l6-6 6 6"/>',
  check:'<path d="m4 12 5 5L20 5"/>',
  lock:'<path d="M5 10h14v11H5zm3 0V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  eye:'<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  copy:'<path d="M9 8h11v13H9ZM5 16H3V3h12v2"/>',
  seal:'<path d="m12 1 9 11-9 11-9-11Z M12 4l4 8-4 8-4-8Z M5 12h14M12 1v22"/>',
  broken:'<path d="m12 1 8 10m1 2-9 10-9-11 6-8m5 2-5 7h5l-4 9"/>'
};
export const icon=(name,size=20)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">'+icons[name]+'</svg>';
export const marker='<svg class="marker" width="40" height="30" viewBox="0 0 40 30" fill="none" aria-hidden="true"><path d="M0 15h40M25 3l10 12-10 12-10-12Z" stroke="currentColor"/><path d="m25 7 6 8-6 8-6-8Z" fill="currentColor"/><path d="M25 0v30" stroke="currentColor"/></svg>';
