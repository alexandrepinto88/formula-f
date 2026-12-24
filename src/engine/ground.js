// The ground: one terrain mesh, with the road, kerbs, gravel, pit lane and grid painted by its shader
// from the distance field. Version 1's method, generalised to any track file.
import * as T from 'three';
import { deckGeometry } from './crossover.js';

function noiseTex(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), d = g.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) { for (let k = 0; k < 3; k++) d.data[i * 4 + k] = rnd() * 255; d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}

// night: pools of light under the lamps (weather.js puts one every 50 m); rain: darker, shining road with wetter patches
export function makeGround(trk, rnd, { night = false, rain = false } = {}) {
  const tunnel = (trk.g.scenery || []).find(o => o.type === 'tunnel');
  const { N, SS, TL, WD, kerb, side, PIT, pu, laneD, inPit, garage, F, OX, OZ, GW, GH, C, CAP, SHIFT, hg, g } = trk;
  // per-point profile: rows 0 and 1 are the two sides (width, kerb, ground code, barrier), row 2 the pit lane
  const PT = new Float32Array(N * 3 * 4);
  for (let i = 0; i < N; i++) if (inPit(i)) PT.set([Math.max(2, laneD(pu(i * SS))), PIT.half, garage(i) ? 1 : 0, 0], (2 * N + i) * 4);
  for (const q of [0, 1]) for (let i = 0; i < N; i++) PT.set([WD[q][i], q === PIT.q && inPit(i) && laneD(pu(i * SS)) - PIT.half < WD[q][i] + 2 ? 0 : kerb[i], side[q].grav[i], side[q].has[i] ? side[q].B[i] : 70], (q * N + i) * 4);
  const dtex = (a, w, h, f) => { const t = new T.DataTexture(a, w, h, f, T.FloatType); t.needsUpdate = true; return t; };
  const noise = noiseTex(rnd);
  const f1 = x => (+x).toFixed(3);
  const boxS = (PIT.in + PIT.box) % TL, limA = trk.g.pitSigns.lim[0], limB = trk.g.pitSigns.lim[1], grid = g.grid;

  const { xs, zs, all } = hg, W = xs.length, pos = [], idx = [];
  zs.forEach((z, j) => xs.forEach((x, i) => pos.push(x, all[j * W + i], z)));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ roughness: .95, envMapIntensity: rain ? .26 : .5 });
  const uniforms = { tS: { value: dtex(F, GW, GH, T.RGFormat) }, tP: { value: dtex(PT, N, 3, T.RGBAFormat) }, tN: { value: noise } };
  // deck: a road surface off the ground (a bridge), painted the same way, but its distance from the centre line, lap
  // position and side come with each vertex (aDS) instead of from the distance field
  const paint = deck => s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = (deck ? 'attribute vec3 aDS;varying vec3 vDS;' : '') + 'varying vec2 vXZ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ=(modelMatrix*vec4(position,1.)).xz;' + (deck ? 'vDS=aDS;' : ''));
    s.fragmentShader = (deck ? 'varying vec3 vDS;' : '') + `varying vec2 vXZ;uniform highp sampler2D tS,tP;uniform sampler2D tN;
#define LAP ${f1(TL)}
#define NS ${N}
#define SHIFT ${f1(SHIFT)}
vec3 C(float r,float g,float b){return pow(vec3(r,g,b)/255.,vec3(2.2));}
float band(float x,float a,float b,float f){return clamp((x-a)/f+.5,0.,1.)*clamp((b-x)/f+.5,0.,1.);}
vec4 prof(float s,int q){float u=s/LAP*float(NS);int i=int(floor(u));return mix(texelFetch(tP,ivec2(i%NS,q),0),texelFetch(tP,ivec2((i+1)%NS,q),0),fract(u));}
float rel(float s,float a){return mod(s-a+LAP*.5,LAP)-LAP*.5;}
float sOf(vec4 t){return t.g<0.?-1.-t.g:t.g;}
` + s.fragmentShader.replace('#include <color_fragment>', `
 vec3 n1=texture2D(tN,vXZ*.035).rgb,n2=texture2D(tN,vXZ*.0021).rgb,n3=texture2D(tN,vXZ*.007).rgb;
 vec3 col=${trk.g.ground === 'city' ? 'mix(C(100.,124.,76.),C(146.,141.,129.),smoothstep(.4,.72,n2.g*.6+n3.r*.4))*(.92+.12*n1.r)' : 'mix(C(84.,146.,48.),C(112.,170.,62.),n3.r*.55+n2.g*.45)*(.86+.28*n1.r)'};
 float lit=${night ? '.42' : '1.'},wetK=0.;
 vec2 u=(vXZ-vec2(${f1(OX)},${f1(OZ)}))/${f1(C)}-.5;
 ${deck ? `{float d=vDS.x,s=vDS.y,lft=vDS.z;` : `if(u.x>1.&&u.y>1.&&u.x<${GW - 3}.&&u.y<${GH - 3}.){
  ivec2 i=ivec2(floor(u));vec2 f=fract(u);
  vec4 a=texelFetch(tS,i,0),b=texelFetch(tS,i+ivec2(1,0),0),c=texelFetch(tS,i+ivec2(0,1),0),e4=texelFetch(tS,i+ivec2(1,1),0),nn=texelFetch(tS,i+ivec2(step(.5,f.x),step(.5,f.y)),0);
  float sa=sOf(a),sb=sOf(b),sc=sOf(c),se=sOf(e4),lft=nn.g<0.?1.:0.;
  float d=mix(mix(a.r,b.r,f.x),mix(c.r,e4.r,f.x),f.y),s=mix(mix(sa,sb,f.x),mix(sc,se,f.x),f.y);
  if(max(max(sa,sb),max(sc,se))-min(min(sa,sb),min(sc,se))>20.)s=sOf(nn);
  /* where the nearest road changes with a jump in distance (Monaco's pit lane beside Rascasse), use one road's cells only:
     mixing the two distances painted a jagged ribbon of pit lane on the grass between them */
  vec4 dd=vec4(a.r,b.r,c.r,e4.r);
  if(max(max(dd.x,dd.y),max(dd.z,dd.w))-min(min(dd.x,dd.y),min(dd.z,dd.w))>5.){vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y)*step(abs(dd-nn.r),vec4(5.));d=dot(w,dd)/(w.x+w.y+w.z+w.w);}
  s=mod(s+SHIFT,LAP);`}
  // edges are softened by how much the distance (across the road) or the lap position (along it) changes per pixel,
  // not by the pixel's size on the ground: far away, looking along the road, it stays sharp instead of melting into the grass
  float px=fwidth(d)+.004,ps=fwidth(s)+.004;
  if(d<${f1(CAP - 2)}){vec4 p=prof(s,int(lft+.5));float e=d-p.x;
${trk.g.ground === 'city' ? `   /* town: a grey pavement from the road to 4.5 m past the barrier, then streets and squares with gardens, and the
      green hillside further out (above) */
   vec3 town=mix(C(150.,147.,140.),C(104.,128.,78.),smoothstep(.42,.7,n2.r*.55+n3.g*.45))*(.93+.1*n1.g);
   col=mix(col,town,clamp((${f1(CAP - 8)}-d)/5.,0.,1.));
   col=mix(col,C(186.,182.,174.)*(.92+.12*n1.r),band(e,-2.,min(p.w,${f1(CAP - 12)})-p.x+4.5,px+.6));
` : ''}   vec3 asp=C(92.,95.,102.)*(.88+.2*n1.g)*(.93+.14*n3.b);
   float wob=(n3.g-.5)*2.+(n1.b-.5)*.6;
   if(p.z>.5)col=mix(col,C(214.,190.,148.)*(.68+.6*n1.b)*(.9+.2*n3.r),band(e+wob,4.2,p.w-p.x-1.6,px+.15));
   if(p.z<-.5)col=mix(col,C(142.,146.,150.)*(.92+.14*n1.r),band(e,.0,p.w-p.x+1.5,px));
   float k=band(e,0.,min(1.5,p.w-p.x+.5),px)*step(.5,p.y); /* a kerb stops at a barrier closer than its width */
   float st=clamp(sin(s*3.14159/2.)/(3.14159/2.*ps+.02)*.5+.5,0.,1.);
   col=mix(col,mix(C(222.,24.,34.),C(246.,246.,246.),mix(st,.5,clamp(ps/3.,0.,1.))),k);
   vec4 q=prof(s,2);
   if(abs(lft-${PIT.q}.)<.5&&q.y>2.){float l=abs(d-q.x)-q.y,bs=rel(s,${f1(boxS)});
    if(q.z>.5){vec3 ap=C(176.,180.,184.)*(.92+.14*n1.r);float bx=abs(mod(bs+4.,8.)-4.);ap=mix(ap,C(245.,245.,245.),band(bx,3.92,4.08,ps));
     float ex=abs(bs),ez=abs(d-${f1(PIT.bay)});if(ex<4.&&ez<1.6)ap=mix(ap,C(255.,205.,0.),max(band(ex,3.2,3.45,ps)*step(ez,1.45),band(ez,1.22,1.42,px)*step(ex,3.45)));
     col=mix(col,ap,${PIT.back ? `band(d,${f1(PIT.bay - 3.9)},q.x-q.y+.1,px)` : `band(d,q.x+q.y-.1,${f1(PIT.bay + 3.9)},px)`});} /* the apron: beyond the lane, or (garages backing onto the track) between the garages and the lane */
    vec3 la=C(70.,73.,80.)*(.88+.2*n1.g);la=mix(la,C(245.,245.,245.),band(l,-.3,-.12,px)*min(1.,.4/px));
    for(int i=0;i<2;i++){float o=rel(s,i==0?${f1(limA)}:${f1(limB)});la=mix(la,C(245.,245.,245.),band(o,0.,.6,ps));la=mix(la,C(222.,24.,34.),band(o,.6,1.2,ps));}
    col=mix(col,la,clamp(-l/px+.5,0.,1.));}
   asp*=1.-.16*exp(-pow((d-2.4)/1.6,2.));
   asp=mix(asp,C(240.,240.,240.),band(e,-.42,-.22,px)*min(1.,.4/px));
   float sg=rel(s,${f1(grid.start)}),sf=rel(s,${f1(grid.finish)}),ld=lft>.5?-d:d;
   if(sg>-${grid.slots * 8 + 10}.&&sg<3.){
    float g=-sg-6.;float sl=floor(g/8.),lo=g-sl*8.,cx=mod(sl,2.)<.5?3.2:-3.2;
    if(g>0.&&sl<${grid.slots}.)asp=mix(asp,C(245.,245.,245.),max(band(lo,.0,.2,ps)*band(ld,cx-1.6,cx+1.6,px),band(lo,0.,1.3,ps)*(band(ld,cx-1.6,cx-1.42,px)+band(ld,cx+1.42,cx+1.6,px))));
    ${grid.start !== grid.finish ? 'if(sg>0.&&sg<.5)asp=C(245.,245.,245.);' : ''}}
   // the chequered line, filtered over each pixel's footprint: far away or at a low angle it fades to grey instead of
   // shimmering (the unfiltered squares flickered)
   if(sf>-1.&&sf<3.4){vec2 cq=vec2(sf,ld+30.)/.6,cw=vec2(ps,px)/.6,ci=2.*(abs(fract((cq-.5*cw)*.5)-.5)-abs(fract((cq+.5*cw)*.5)-.5))/cw;
    asp=mix(asp,mix(C(18.,18.,20.),C(245.,245.,245.),.5-.5*ci.x*ci.y),band(sf,0.,2.4,ps));}
   ${rain ? 'asp*=.6;wetK=clamp(-e/px+.5,0.,1.)*(.7+.3*smoothstep(.35,.7,n3.r*.6+n2.g*.4)*(1.-smoothstep(25.,140.,length(vViewPosition))));asp*=1.-.25*wetK;' : ''}
   col=mix(col,asp,clamp(-e/px+.5,0.,1.));
   ${night ? `float lz=mod(s,50.)-25.;lit+=.95*exp(-lz*lz/330.)*exp(-d*d/420.)+.22*exp(-d*d/260.);${tunnel ? `if(s>${f1(tunnel.from)}&&s<${f1(tunnel.to)})lit=1.35;` : ''}` : ''}}}
 diffuseColor.rgb=col*lit;`)
    if (rain) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.8,.27,wetK);');
  };
  m.onBeforeCompile = paint(false);
  const ground = new T.Mesh(geo, m); ground.receiveShadow = true;
  const group = new T.Group(); group.add(ground);
  // a crossover's deck and the embankment under it: same paint, pulled a hair towards the camera where it meets the ground
  if (trk.g.cross) {
    const dm = new T.MeshStandardMaterial({ roughness: .95, envMapIntensity: rain ? .26 : .5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    dm.onBeforeCompile = paint(true); dm.customProgramCacheKey = () => 'ground-deck'; // same function text as the ground's: keep the programs apart
    const deck = new T.Mesh(deckGeometry(trk), dm); deck.receiveShadow = deck.castShadow = true; group.add(deck);
  }
  for (const w of g.water || []) {
    if (w.poly) { // a harbour and the sea beyond it, out to the horizon
      const sh = new T.Shape(w.poly.map(([x, z]) => new T.Vector2(x, -z))), o = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshStandardMaterial({ color: '#1f6f9c', roughness: .1, metalness: .35 }));
      o.rotation.x = -Math.PI / 2; o.position.y = w.y; o.receiveShadow = true; group.add(o); continue;
    }
    const o = new T.Mesh(new T.CircleGeometry(1, 64), new T.MeshStandardMaterial({ color: '#2f8fc4', roughness: .12, metalness: .3 }));
    o.rotation.x = -Math.PI / 2; o.scale.set(w.a * 1.06, w.b * 1.06, 1); o.position.set(w.x, w.y - .1, w.z); o.receiveShadow = true; group.add(o);
  }
  return { group, uniforms };
}
