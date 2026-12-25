// City and shared track elements: road surface, barriers, lamps, buildings, grandstand, gantry, sky, weather, post-processing.
import * as THREE from 'three';
import * as T from './track.js';
import { f, sm, shared, VS_ST, canvasTex, strip, instancer, makeRnd, COMMON } from './gfx.js';
import { makeNature } from './nature.js';
let NT; const noise1 = () => NT ||= noiseTex();
function noiseTex() {
  const S = 256, d = new Uint8Array(S*S*4), layer = (n, seed) => { const g = Array.from({ length: n*n }, (_, i) => { const x = Math.sin((i+1)*12.9898 + seed*78.233)*43758.5453; return x - Math.floor(x); }); return (x, y) => { x = x/S*n; y = y/S*n; const a = Math.floor(x), b = Math.floor(y); let u = x-a, v = y-b; u = u*u*(3-2*u); v = v*v*(3-2*v); const q = (i, j) => g[(i%n) + (j%n)*n]; return (q(a,b)*(1-u)+q(a+1,b)*u)*(1-v) + (q(a,b+1)*(1-u)+q(a+1,b+1)*u)*v; }; };
  const fbm = s => { const l = [4, 8, 16, 32].map((n, i) => layer(n, s+i)); return (x, y) => l[0](x,y)*.5 + l[1](x,y)*.26 + l[2](x,y)*.15 + l[3](x,y)*.09; };
  const A = fbm(1), B = layer(64, 9), C = layer(64, 21), D = layer(128, 33);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y*S+x)*4; d[i] = A(x,y)*255; d[i+1] = B(x,y)*255; d[i+2] = C(x,y)*255; d[i+3] = D(x,y)*255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function makeWorld(parent, th) {
  const { WALL, HALF, LAMP_SP, LAMPS, LEN, N, DS } = T, rnd = makeRnd(77), scene = new THREE.Group(); parent.add(scene);
  const S = shared, set = (u, a) => S[u].value.set(...a); set('uSun', th.sun); S.uSun.value.normalize(); set('uSunC', th.sunC); set('uSky', th.sky); set('uGnd', th.gnd); set('uFogC', th.fog); set('uFogS', th.fogS); set('uTop', th.top); set('uHor', th.hor);
  S.uFogD.value = th.fogD; S.uLampI.value = th.lamps ? 1 : 0; S.uCloud.value = th.cloud; S.tN.value = noise1(); S.uTun.value.set(...(T.TUN || [-9, -9])); S.uShOn.value = 0;
  const mirrorHide = []; let fx = null;
  // ---------- road
  const roadU = { tR: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uPS: { value: 0 }, uPV: { value: 0 }, uLine: { value: 1 }, uNoR: { value: 0 } };
  const col3 = a => ({ value: new THREE.Vector3(...a) }), vg = th.verge || [.030, .032, .036]; roadU.uVg = col3(vg); roadU.uVg2 = col3(th.verge2 || vg);
  const road = new THREE.Mesh(strip([-WALL, -HALF-1.4, 0, HALF+1.4, WALL].map(t => [t, 0])), sm(VS_ST, `
varying vec2 vS; varying vec3 vL; varying vec3 vW; uniform sampler2D tR; uniform vec3 uVg,uVg2; uniform vec2 uRes; uniform float uPS,uPV,uLine,uNoR;
float aaS(float e,float x){ float w=fwidth(x)+1e-4; return smoothstep(e-w,e+w,x); }
vec2 rip(vec2 p,float seed){ vec2 c=floor(p),q=fract(p)-.5; float r=h21(c+seed),t=fract(uTime*1.6+r*7.); vec2 o=(vec2(h21(c+3.+seed),h21(c+9.+seed))-.5)*.5; q-=o; float d=length(q); float w=sin((d-t*.42)*70.)*smoothstep(.07,0.,abs(d-t*.42))*(1.-t); return q/(d+.001)*w; }
void main(){
  float s=vS.x,t=vS.y,at=abs(t); vec2 p=vW.xz; vec3 V=normalize(uCam-vW); float dist=distance(uCam,vW);
  float big=texture2D(tN,p*.011).r*.6+texture2D(tN,p*.037+.3).r*.4; float grain=texture2D(tN,p*.9).a; float gr2=texture2D(tN,p*.23).g;
  float pud=${th.wet ? 'smoothstep(.47,.6,big+.06*smoothstep(5.,9.,at))' : '0.'}; 
  float rut=exp(-pow((abs(t-vL.x)-.8)*1.5,2.)); ${th.wet ? 'pud=max(pud,rut*.35);' : ''}
  vec3 alb=${th.wet ? 'vec3(.030,.032,.036)' : th.lava ? 'vec3(.050,.046,.046)' : 'vec3(.056,.056,.058)'}*(.65+grain*.5+gr2*.25); ${th.wet ? '' : 'float ld0=abs(t-vL.x); alb*=1.-.42*exp(-ld0*ld0*.42)*(.75+.5*gr2); alb*=1.-.28*step(.985,h21(vec2(floor(s/19.),floor(t/3.6))))*step(0.,1.); alb*=.62+.80*big; alb*=1.-.30*smoothstep(.016,.0,abs(fract(s/46.)-.5))*.6; alb*=1.-.35*smoothstep(.05,.0,abs(texture2D(tN,p*.021+.2).g-.5))*smoothstep(.52,.62,big); alb*=1.+.10*step(.5,h21(vec2(floor(s/62.),step(0.,t))));'} alb*=1.-.35*pud;
  // lines
  float ln=aaS(${f(HALF-.45)},at)*(1.-aaS(${f(HALF-.25)},at)); float dash=${th.city ? '1.' : '0.'}*(1.-aaS(.07,abs(abs(t)-2.75)))*step(fract(s/12.),.28);
  float worn=.55+.45*gr2; alb=mix(alb,vec3(.42)*worn,max(ln,dash*.8));
  // kerbs: on the inside of corners and at the exits
  float kb=smoothstep(.006,.009,abs(vL.z))*aaS(${f(HALF-.15)},at)*(1.-aaS(${f(HALF+1.3)},at)); float rw=step(.5,fract(s/3.));
  alb=mix(alb,mix(${th.kerb || 'vec3(.40,.028,.02),vec3(.52)'},rw)*worn,kb);
  // start line and grid slots
  float ss=s>${f(LEN/2)}?s-${f(LEN)}:s; float chk=mod(floor(ss/.7)+floor(t/.7),2.); alb=mix(alb,vec3(chk*.45+.01),step(0.,ss)*step(ss,2.1)*step(at,${f(HALF-.5)}));
  { float g=-ss-9.; float slot=floor(g/8.); float side=mod(slot,2.)*2.-1.; float gx=fract(g/8.)*8.; float inn=step(0.,g)*step(slot,7.5); float tt=t+side*-2.6; float bx=step(abs(tt),1.35); alb=mix(alb,vec3(.45)*worn,inn*bx*max(step(gx,.18),step(1.22,abs(tt))*step(gx,2.2))); }
  float vgm=0.; vec3 N=vec3(0.,1.,0.);
  ${th.city || th.town ? '' : `{ float e=${f(HALF)}+kb*1.3+(gr2-.5)*.25*(1.-kb)+(grain-.5)*.2; vgm=aaS(e,at)*(1.-kb*step(at,${f(HALF+1.3)})); float n4=texture2D(tN,p*.9).a,bl=texture2D(tN,p*.0085).r; vec3 g=mix(uVg,uVg2,smoothstep(.35,.65,bl))*(.55+.5*texture2D(tN,p*.23).b+.42*n4); ${th.snowy || th.lava ? '' : 'g*=.93+.14*step(.5,fract(s/9.));'} alb=mix(alb,g,vgm); N=normalize(vec3((gr2-.5)*.6*vgm,1.,(n4-.5)*.6*vgm)); }`}
  float E=lampE(s,t,0.); vec3 Lc=${th.lampWarm ? 'vec3(1.12,.92,.70)' : 'vec3(.80,.90,1.08)'}; float tu=tunAt(s);
  vec3 col=mix(lit(alb,N,vW+vec3(0.,.02,0.)),alb*vec3(.95,.72,.46)*(.9+.3*cos(s*1.05)),tu)+alb*Lc*E*1.25;
  ${th.mirror ? `
  // reflection: blurred vertically and disturbed by raindrops
  vec2 n=(vec2(texture2D(tN,p*.31+uTime*.013).g,texture2D(tN,p*.31-uTime*.011).b)-.5)*.34+(vec2(grain,texture2D(tN,p*1.1+.5).a)-.5)*.2*(1.-pud)*smoothstep(45.,8.,dist);
  if(dist<34.){ float near=1.-dist/34.; n+=(rip(p*2.3,0.)+rip(p*3.7+4.,5.))*near*.55*(.35+pud); }
  vec2 uv=gl_FragCoord.xy/uRes; uv.x=1.-uv.x; float rough=mix(1.,.22,pud); float inv=1./(1.+dist*.035);
  vec2 off=vec2(n.x*.026,n.y*.085)*(.35+inv); float j=h21(gl_FragCoord.xy+fract(uTime)*31.)-.5;
  vec3 R=vec3(0.); float W=0.; for(int i=0;i<10;i++){ float a=(float(i)+j*.9)/9.; float w=exp(-a*1.35); float dy=-(a*a*.6+a*.4)*.36*rough*(.4+inv*.6); 
    vec3 c=texture2D(tR,uv+off+vec2((h21(vec2(float(i),gl_FragCoord.y))-.5)*.003*rough,-dy),rough*2.3*a).rgb; R+=min(c,vec3(24.))*w; W+=w; }
  R/=W; if(uNoR>.5) R=vec3(.045,.055,.07); float cosT=max(V.y,0.); float F=.05+.95*pow(1.-cosT,4.); col+=R*F*mix(.95,1.3,pud)*(1.-kb*.5);` : th.wet ? `
  vec2 n=(vec2(texture2D(tN,p*.31+uTime*.013).g,texture2D(tN,p*.31-uTime*.011).b)-.5)*.10+(vec2(grain,texture2D(tN,p*1.1+.5).a)-.5)*.07*(1.-pud); if(dist<34.){ float near=1.-dist/34.; n+=(rip(p*2.3,0.)+rip(p*3.7+4.,5.))*near*.12*(.35+pud); }
  vec3 R=reflect(-V,normalize(vec3(n.x,1.,n.y))); R.y=abs(R.y); float cosT=max(V.y,0.),F=.04+.96*pow(1.-cosT,4.); float tl=.10+.10*texture2D(tN,vec2(atan(R.x,R.z)*.9,.3)).r; vec3 rc=mix(vec3(.035,.050,.040),uHor*1.05,smoothstep(tl-.06,tl+.10,R.y)); col+=rc*F*mix(.55,1.05,pud)*(1.-vgm)*(1.-kb*.5);` : `
  { vec3 H=normalize(V+uSun); float sp=pow(max(dot(normalize(N+vec3(grain-.5,0.,gr2-.5)*.22),H),0.),46.); float F=.04+.96*pow(1.-max(V.y,0.),5.); col+=uSunC*sp*(.03+F*.30)*shadowAt(vW)*(1.-vgm)*(1.-tu); col+=mix(uHor,uTop,.35)*F*.07*(1.-vgm)*(1.-tu)+vec3(3.4,2.5,1.5)*F*.10*tu; }`}
  // sheen under the lamps
  float k0=floor(s/SP+.5); 
  // suggested racing line
  float ld=mod(s-uPS+${f(LEN)},${f(LEN)}); if(uLine>0.&&ld<150.&&ld>5.){ float d=abs(t-vL.x); float need=uPV*uPV-2.*21.*ld; float red=smoothstep(-60.,160.,need-vL.y*vL.y); vec3 lc=mix(vec3(.05,.95,.5),vec3(1.,.12,.04),red); float ch=step(fract((ld+uPS)/4.),.42); col+=lc*(1.-smoothstep(.13,.24,d))*ch*.5*smoothstep(150.,60.,ld)*smoothstep(5.,14.,ld)*uLine; }
  gl_FragColor=vec4(fogIt(col,vW),1.); }`, roadU));
  road.frustumCulled = false; scene.add(road); mirrorHide.push(road);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1400, 48).rotateX(-Math.PI/2).translate(-20, -.06, 220), sm(`varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);} `, `varying vec3 vW; void main(){ gl_FragColor=vec4(fogIt(vec3(.008,.011,.016),vW),1.);} `));
  if (th.city) scene.add(ground); mirrorHide.push(ground);

  // ---------- barriers
  const ads = canvasTex(8192, 128, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d3d6d8'); g.addColorStop(.72, '#b4b8bb'); g.addColorStop(1, '#565a5e'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 11000; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd()*.07})`; x.fillRect(rnd()*w, rnd()*h, 2 + rnd()*30, 1 + rnd()*3); }
    for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(20,24,28,${.03 + rnd()*.13})`; x.fillRect(rnd()*w, 0, 2 + rnd()*5, 30 + rnd()*98); }
    [['TEN CROWNS', '#0c5a3c', '#f2f5f1', 520], ['VOLT+', '#b8480c', '#f4efe6', 2570], ['CITY DINER', '#e6e4dc', '#8e1c17', 4620], ['HARBOR TYRES', '#14181d', '#d7e4f2', 6670]].forEach(([t, b, c, u]) => { x.fillStyle = b; x.fillRect(u, 14, 560, 92); x.fillStyle = c; x.font = '800 italic 70px Saira, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, u + 280, 64); });
    x.fillStyle = 'rgba(0,0,0,.7)'; for (let i = 0; i < 32; i++) { x.fillRect(i*256, 0, 7, h); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(i*256+7, 0, 3, h); x.fillStyle = 'rgba(0,0,0,.7)'; }
  }, true);
  for (const sd of [1, -1]) {
    const pr = (th.wallC === 'snow' ? [[WALL-.5, 0], [WALL-.1, .5], [WALL+.1, 1.15], [WALL+.6, 1.6], [WALL+1.5, 1.7], [WALL+3, .7], [WALL+4.4, -.3]] : [[WALL, 0], [WALL, .22], [WALL+.1, .3], [WALL+.14, 1.08], [WALL+.42, 1.08], [WALL+.46, -.4]]).map(([t, y]) => [t*sd, y]);
    if (sd < 0) pr.reverse();
    const w = new THREE.Mesh(strip(pr), sm(VS_ST, `varying vec2 vS; varying vec3 vW; varying float vY; uniform sampler2D tA; uniform float uSd; void main(){ float u=vS.x/128.; if(uSd<0.) u=-u; vec3 a; vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,uCam-vW)<0.) N=-N; float top=smoothstep(1.06,1.079,vY);
 ${th.wallC === 'armco' ? `float n=texture2D(tN,vec2(vS.x*.05,vY*.4)).g; float rb=sin(vY*17.4); a=vec3(.40,.41,.42)*(.75+.4*n)*(.78+.22*rb); N=normalize(N+vec3(0.,cos(vY*17.4)*.45,0.)); a*=1.-.6*step(fract(vS.x/4.),.035); vec3 ad=texture2D(tA,vec2(u,clamp(vY/1.08,0.,1.))).rgb; float bl=step(.80,h21(vec2(floor(vS.x/32.),uSd+3.))); a=mix(a,mix(vec3(.62,.05,.035),vec3(.72),step(.5,fract(vS.x/4.))),step(.9,h21(vec2(floor(vS.x/24.),uSd+9.)))*step(.18,vY)*step(vY,1.02)); a=mix(a,ad*.8,bl*step(.12,vY));` : th.wallC === 'snow' ? `float n=texture2D(tN,vec2(vS.x*.09,vY*.6)).g,n2=texture2D(tN,vec2(vS.x*.4,vY*1.6)).b; a=vec3(.74,.80,.90)*(.8+.25*n+.12*n2); N=normalize(N+vec3(n-.5,n2-.4,n2-.5)*.8); a=mix(a,vec3(.70,.05,.03),step(fract(vS.x/12.),.012)*0.);` : `a=texture2D(tA,vec2(u,clamp(vY/1.08,0.,1.))).rgb*.62*(.72+.28*smoothstep(0.,.5,vY));`}
 float E=lampE(vS.x,vS.y,vY),tu=tunAt(vS.x); vec3 c=mix(lit(a,N,vW+N*.05),a*vec3(.95,.72,.46)*${th.wallC === 'snow' ? '.42' : '1.'},tu)+a*${th.lampWarm ? 'vec3(1.1,.92,.72)' : 'vec3(.8,.9,1.08)'}*E*mix(.42,1.3,top); gl_FragColor=vec4(fogIt(c,vW),1.);} `, { tA: { value: ads }, uSd: { value: sd } }, { side: THREE.DoubleSide })); w.castShadow = true;
    w.frustumCulled = false; scene.add(w);
    if (!th.city && !th.fence) continue;
    const fe = new THREE.Mesh(strip([[sd*(WALL+.3), 1.08], [sd*(WALL+.3), 3.5], [sd*(WALL-.25), 4.1]]), sm(VS_ST, `varying vec2 vS; varying vec3 vW; varying float vY; void main(){ vec2 q=vec2(vS.x+vY,vS.x-vY)*7.; vec2 g=abs(fract(q)-.5); vec2 fw=fwidth(q); float l=max(smoothstep(.5-.09-fw.x,.5,g.x),smoothstep(.5-.09-fw.y,.5,g.y)); float av=.26; l=mix(l,av,clamp(max(fw.x,fw.y)*1.3,0.,1.)); float hy=vY*1.6; float cab=smoothstep(.06+fwidth(hy),0.,abs(fract(hy)-.5)); l=max(l*.55,cab*.8); float E=lampE(vS.x,vS.y,vY); gl_FragColor=vec4(fogIt(vec3(.32,.36,.42)*(E*.55+.05+(uSunC+uSky)*.22),vW),l*exp(-distance(vW,uCam)*.012)*.75);} `, {}, { side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    fe.frustumCulled = false; scene.add(fe); mirrorHide.push(fe);
  }
  const inst = instancer(scene);
  const dark = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: .5, metalness: .5 });
  if (th.city || th.fence) { const l = []; for (let s = 0; s < LEN; s += 5) for (const sd of [1, -1]) { const q = T.at(s, sd*(WALL+.36)); l.push({ x: q.x, z: q.z, y: 2.3+q.y, h: q.h }); } inst(new THREE.BoxGeometry(.07, 2.6, .07), dark, l); }

  // ---------- lamps
  const lamps = [];
  for (let k = 0; k < LAMPS; k++) { const sd = k % 2 ? 1 : -1, b = T.at(k*LAMP_SP, sd*(WALL+1)), h = T.at(k*LAMP_SP, sd*(WALL-2)); lamps.push({ x: h.x, z: h.z, y: h.y, bx: b.x, bz: b.z, h: b.h, sd, s: k*LAMP_SP, warm: th.lampWarm ? .75 : k % 9 === 4 ? 1 : 0 }); }
  if (th.lamps) {
  inst(new THREE.CylinderGeometry(.06, .12, 8.7, 8), dark, lamps.map(l => ({ x: l.bx, z: l.bz, y: 4.35+l.y })));
  inst(new THREE.BoxGeometry(3.1, .07, .09), dark, lamps.map(l => ({ x: (l.x+l.bx)/2, z: (l.z+l.bz)/2, y: 8.68+l.y, h: l.h })));
  inst(new THREE.BoxGeometry(.95, .1, .34), new THREE.MeshBasicMaterial({ color: new THREE.Color(...(th.lampWarm ? [13, 10.5, 7.5] : [10, 11.5, 13.5])), fog: false }), lamps.map(l => ({ x: l.x, z: l.z, y: 8.58+l.y, h: l.h })));
  }
  const glowPts = (list, size, col, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(l => [l.x, l.y, l.z]), 3)); const p = new THREE.Points(g, sm(`uniform float uH; varying vec3 vW; void main(){ vW=position; vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(uH*${f(size)}/-v.z,420.);} `, `varying vec3 vW; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(1.-d,0.),2.6); float q=distance(vW,uCam); gl_FragColor=vec4(vec3(${col.map(f)}),a*${f(op)}*exp(-q*.0035)*smoothstep(3.,14.,q)); }`, { uH: glowH }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); p.frustumCulled = false; scene.add(p); return p; };
  const glowH = { value: 800 };
  if (th.lamps) glowPts(lamps.map(l => ({ x: l.x, y: 8.4+l.y, z: l.z })), 6, th.lampWarm ? [1, .84, .62] : [.70, .82, 1], .28);

  const inStand = (s, sd) => sd > 0 && (s > LEN-150 || s < 95);
  if (th.city) {
  // ---------- trackside pavilions: interiors computed in the shader (a ray cast into the depth of the room)
  const names = [['COFFEE', '#ffe2b0'], ['BAKERY', '#ffd9a0'], ['CINEMA', '#ff6a50'], ['FLOWERS', '#e6f0ff'], ['BOOKSHOP', '#ffe8c8'], ['DINER', '#ffffff'], ['PHARMACY', '#9dffc4'], ['NOODLES', '#ffd08a']];
  const signs = canvasTex(2048, 1024, (x, w) => names.forEach(([n, c], i) => { x.save(); x.translate(0, i*128); x.fillStyle = '#000'; x.fillRect(0, 0, w, 128); x.font = '700 74px Saira, Arial'; x.textBaseline = 'middle'; x.textAlign = 'center'; for (const u of [.2, .72]) { x.save(); x.translate(w*u, 68); x.scale(.76, 1); x.shadowColor = c; x.shadowBlur = 14; x.fillStyle = c; x.fillText(n, 0, 0); x.restore(); } x.restore(); }));
  const shopL = [], sLen = 23, sDep = 8, towers = [];
  for (const sd of [1, -1]) for (let s = 6; s < LEN-12; s += 25) {
    if (inStand(s, sd) || rnd() < .2) continue; const q = T.at(s, sd*(WALL+4.6+sDep/2)); if (!T.clearOf(q.x, q.z, WALL+sDep/2+3)) continue;
    shopL.push({ x: q.x, z: q.z, h: q.h + (sd > 0 ? -Math.PI/2 : Math.PI/2), v: Math.floor(rnd()*8) });
  }
  {
    const row = new THREE.InstancedBufferAttribute(new Float32Array(shopL.map(l => l.v + rnd()*.9)), 1);
    const g = new THREE.BoxGeometry(sLen, 5.2, sDep).translate(0, 2.6, 0); g.setAttribute('row', row);
    inst(g, sm(`attribute float row; uniform vec3 uCam; varying float vR,vF; varying vec3 vP,vC,vW; void main(){ vP=position; vR=row; vF=step(.5,normal.z); vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vC=transpose(mat3(instanceMatrix))*(uCam-instanceMatrix[3].xyz); gl_Position=projectionMatrix*viewMatrix*w; }`, `
varying float vR,vF; varying vec3 vP,vC,vW; uniform sampler2D tA;
void main(){ vec3 c=vec3(.010,.012,.015);
 if(vF>.5){ vec3 d=normalize(vP-vC); float bw=2.875; float bx=(vP.x+11.5)/bw; float id=floor(bx); float r=h21(vec2(id,floor(vR*97.))),r2=h21(vec2(id+4.,floor(vR*53.)));
  float fx=fract(bx)*bw; float fw=fwidth(vP.x)+.004; float fr=smoothstep(.09-fw,.09+fw,fx)*smoothstep(.09-fw,.09+fw,bw-fx)*smoothstep(.02,.02+fw,abs(fx-bw*.5)-.0)*step(.32,vP.y)*step(vP.y,3.25);
  vec3 lc=r2<.5?vec3(1.,.72,.40):r2<.74?vec3(1.,.86,.66):vec3(.80,.92,1.05);
  float lit=step(.36,r);
  if(vP.y<3.3){
   vec3 o=vec3(fx,vP.y,0.); vec3 q=vec3(d.x,d.y,-abs(d.z)); float D=5.; // room of bw x 3.3 x D
   float tx=((q.x>0.?bw:0.)-o.x)/(abs(q.x)<1e-4?1e-4:q.x), ty=((q.y>0.?3.3:0.)-o.y)/(abs(q.y)<1e-4?1e-4:q.y), tz=-D/min(q.z,-1e-3); float t=min(tx,min(ty,tz)); vec3 h=o+q*t;
   vec3 L=vec3(bw*.5,3.1,-2.2); float att=1./(1.+.30*dot(h-L,h-L)); vec3 al=vec3(.52,.47,.42);
   if(t==tz){ float sh=h.y/.52; vec2 k=vec2(floor(h.x/.17),floor(sh)); float it=step(fract(sh),.35+.5*h21(k+r*9.))*step(.14,fract(h.x/.17)); vec3 ic=mix(vec3(.30,.13,.07),vec3(.62,.56,.42),h21(k*1.3+r)); al=mix(vec3(.13,.09,.06),ic,it*step(h.y,2.5)); al=mix(al,vec3(.5,.45,.38),step(2.5,h.y)); }
   else if(t==ty){ al=q.y>0.?vec3(.6):vec3(.20,.14,.10); if(q.y>0.){ vec2 p=abs(h.xz-vec2(bw*.5,-2.2)); al+=step(p.x,.9)*step(p.y,.16)*14.; } }
   vec3 room=al*lc*att*1.9;
   // silhouette of a guest and a counter at the back
   float ts=(-1.2-1.6*r2)/min(q.z,-1e-3); vec3 s=o+q*ts; if(ts<t){ float cx=bw*(.25+.5*r); vec2 u=vec2(s.x-cx,s.y); float hd=length(u-vec2(0.,1.62))-.12; float bd=max(abs(u.x)-.21+.05*u.y,max(u.y-1.45,-u.y)); if(r2>.42&&min(hd,bd)<0.) room=lc*.035; else if(s.y<1.&&r>.62) room=vec3(.16,.11,.08)*lc*(.25+.3*s.y); }
   vec3 dark=vec3(.006,.008,.011); vec3 gl=mix(dark,room*1.15,lit);
   float F=.04+.96*pow(1.-abs(d.z),5.); gl=mix(gl,vec3(.035,.045,.06),F*.8); gl+=vec3(.55,.65,.8)*pow(max(0.,sin(vP.x*.37+d.x*9.+r*3.)),60.)*.05*F;
   c=mix(vec3(.012,.013,.016),gl,fr); c+=lc*lit*.02*(1.-fr);
  } else if(vP.y<4.55){ float v=(vP.y-3.42)/1.05; if(v>0.&&v<1.){ vec3 s=texture2D(tA,vec2((vP.x+11.5)/23.,(7.-floor(vR)+v)/8.)).rgb; c=vec3(.011,.013,.017)+s*s*1.6; } }
  float E=.35; c+=vec3(.010,.012,.016)*E;
 }
 gl_FragColor=vec4(fogIt(c,vW),1.);} `, { tA: { value: signs } }), shopL);
    const roofL = shopL.map(l => { const n = [Math.sin(l.h), Math.cos(l.h)]; return { x: l.x+n[0]*1.0, z: l.z+n[1]*1.0, h: l.h, y: 0 }; });
    inst(new THREE.BoxGeometry(sLen+.6, .22, sDep+2).translate(0, 5.25, 0), dark, roofL);
    const cg = new THREE.BoxGeometry(sLen+.5, .055, .06).translate(0, 5.12, sDep/2+.98), cols = [[4.5, 4.9, 5.4], [4.6, 3.2, 1.7], [4.2, .55, .3], [4.5, 4.9, 5.4]];
    const led = inst(cg, new THREE.MeshBasicMaterial({ color: 0xffffff }), roofL); shopL.forEach((l, i) => led.setColorAt(i, new THREE.Color(...cols[(l.v*7+i) % 4]))); led.instanceColor.needsUpdate = true;
    const pl = []; for (const l of shopL) for (const u of [-11, -3.7, 3.7, 11]) { const c = Math.cos(l.h), s = Math.sin(l.h), z = sDep/2+1.7; pl.push({ x: l.x + c*u + s*z, z: l.z - s*u + c*z, h: l.h, y: 2.6 }); }
    inst(new THREE.BoxGeometry(.12, 5.2, .12), dark, pl);
  }

  // ---------- arena: a large lit building beyond the start straight
  if (!th.neon) {
    const cx = 62, cz = 104, R = 68; towers.push({ x: cx, z: cz, r: R+6, skip: 1 });
    const g = new THREE.LatheGeometry([[45,0],[44,5],[46,9],[53,15],[63,21],[68,25.5],[68.5,28],[64,30.5],[48,33],[30,34]].map(p => new THREE.Vector2(...p)), 120); g.computeVertexNormals();
    const o = new THREE.Mesh(g, sm(`varying vec3 vP,vN,vW; void main(){ vP=position; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, `varying vec3 vP,vN,vW; void main(){ float a=atan(vP.z,vP.x)*57.2958; float y=vP.y; float pa=abs(fract(a/6.)-.5)*2.; float pw=fwidth(a/6.)*2.; float seam=1.-.55*smoothstep(1.-.03-pw,1.,pa); float hb=abs(fract(y/3.1)-.5)*2.; seam*=1.-.35*smoothstep(.96-fwidth(y/3.1)*2.,1.,hb); vec3 n=normalize(vN); float under=max(0.,-n.y); float up=exp(-abs(y-7.)*.13); vec3 c=vec3(.26,.29,.32)*seam*(under*up*1.25+.10+.10*max(n.y,0.)); c*=.85+.3*h21(floor(vec2(a/6.,y/3.1))); 
 c+=vec3(3.2,3.6,4.2)*smoothstep(.16,.05,abs(y-26.6))+vec3(3.4,2.4,1.3)*smoothstep(.13,.04,abs(y-6.2)); if(y<5.){ float w=step(.12,fract(a/2.))*step(.6,y); c=vec3(.012)+w*vec3(.9,.72,.5)*(.25+.75*h21(floor(vec2(a/2.,1.))))*.55; } gl_FragColor=vec4(fogIt(c,vW),1.);} `, {}, { side: THREE.DoubleSide })); o.position.set(cx, 0, cz); scene.add(o);
  }

  // ---------- apartment blocks and towers
  const tryT = (x, z, w, d, h, hd) => { const r = Math.hypot(w, d)/2; if (!T.clearOf(x, z, WALL+15+r)) return; for (const t of towers) if (Math.hypot(t.x-x, t.z-z) < (t.r + r)*.9) return; towers.push({ x, z, sx: w, sy: h, sz: d, h: hd, r }); };
  for (let s = 0; s < LEN; s += 34) for (const sd of [1, -1]) { if (rnd() < .25) continue; const w = 18+rnd()*26, d = 12+rnd()*6, q = T.at(s+rnd()*12, sd*(WALL+26+d/2+rnd()*30)); tryT(q.x, q.z, w, d, 11+rnd()**3*52, q.h+Math.PI/2); }
  for (let i = 0; i < 300; i++) { const a = rnd()*6.283, r = 290+rnd()*560, x = -30+Math.cos(a)*r*1.15, z = 220+Math.sin(a)*r; tryT(x, z, 18+rnd()*22, 16+rnd()*14, 22+rnd()**3*170, rnd()*3); }
  const tw = towers.filter(t => !t.skip);
  {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0); g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(tw.map(() => rnd())), 1));
    inst(g, sm(`attribute float seed; varying vec2 vU; varying float vS,vT,vSd; varying vec3 vW,vN; void main(){ vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vec3 p=position*sc; vU=vec2(abs(normal.x)>.5?p.z:p.x,p.y); vT=normal.y; vSd=seed; vS=seed+dot(normal,vec3(.13,.0,.37)); vN=normalize(mat3(instanceMatrix)*(normal/sc)); vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, `
varying vec2 vU; varying float vS,vT,vSd; varying vec3 vW,vN;
float bx(vec2 g,vec2 a,vec2 b,vec2 fw){ vec2 e=smoothstep(a-fw,a+fw,g)*(1.-smoothstep(b-fw,b+fw,g)); return e.x*e.y; }
void main(){ vec3 V=normalize(vW-uCam); float street=exp(-max(vU.y-3.,0.)/11.); vec3 amb=vec3(.020,.025,.033)+vec3(.075,.085,.10)*street; vec3 c;
 if(vT>.5) c=vec3(.006,.008,.010);
 else { bool flat_=vSd<.62; vec2 cell=flat_?vec2(3.3,2.9):vec2(1.6,3.5); vec2 q=vU/cell; vec2 id=floor(q),g=fract(q),fw=fwidth(q)+.001; float far=clamp(max(fw.x,fw.y)*1.6-.25,0.,1.);
  float fl=h21(vec2(id.y,floor(vS*91.))); float n=h21(id+floor(vS*317.)); float col3=mod(id.x,4.); vec3 al=flat_?mix(vec3(.62,.62,.60),vec3(.50,.53,.57),h21(vec2(floor(vSd*77.)))):vec3(.20,.23,.27);
  float win=flat_?(col3<1.?bx(g,vec2(.08,.12),vec2(.92,.80),fw):bx(g,vec2(.24,.28),vec2(.76,.80),fw)):bx(g,vec2(.05,.22),vec2(.95,.97),fw);
  float slab=flat_?step(col3,.5)*bx(g,vec2(0.,-.1),vec2(1.,.12),fw):0.; al*=1.-.18*step(.94,g.y); al=mix(al,vec3(.72),slab); al*=.82+.3*h21(floor(vU/vec2(3.3,2.9))+9.);
  c=al*amb;
  float p=flat_?.17:(fl>.82?.55:.045); float on=step(1.-p,n); float b=h21(id*1.7+3.); vec3 wc=b<.52?vec3(1.,.70,.40):b<.82?vec3(1.,.84,.62):vec3(.62,.80,1.);
  float cur=flat_?.35+.65*step(.45,fract(g.x*1.9+b))*smoothstep(.2,.8,g.y):.5+.5*smoothstep(.3,.95,g.y); float br=(.10+.75*b*b)*cur;
  float F=.05+.6*pow(1.-abs(dot(V,vN)),4.); vec3 glass=vec3(.05,.063,.085)*F+vec3(.0035,.0045,.006);
  vec3 wn=glass+wc*on*br; vec3 avg=mix(c,glass+wc*p*.20,flat_?.32:.62); c=mix(mix(c,wn,win),avg,far*.8);
 }
 ${th.neon ? `if(vT<.5){ float hs=h21(vec2(floor(vS*37.),3.)); vec3 nc=hs<.35?vec3(2.6,.18,1.5):hs<.65?vec3(.15,1.5,2.6):hs<.82?vec3(1.3,.25,2.8):vec3(2.6,1.0,.12); float ed=smoothstep(.5,.32,abs(fract(vU.x/ (6.+hs*9.))-.5)*(6.+hs*9.)); c+=nc*ed*step(.45,h21(vec2(floor(vS*19.),1.)))*(.55+.45*step(.2,fract(vU.y*.05-uTime*.15))); if(hs>.55&&vU.y>9.&&vU.y<30.){ vec2 pp=floor(vU*2.2)/2.2; float w=sin(pp.x*.5+uTime*1.1+hs*20.)+sin(pp.y*.38-uTime*.9)+sin((pp.x+pp.y)*.21+uTime*.6); vec3 sc=.5+.5*cos(w*1.4+vec3(0.,2.1,4.2)+hs*9.); c=sc*sc*1.25*(.6+.4*step(.18,fract(vU.y*2.2))*step(.18,fract(vU.x*2.2))); } }` : ''}
 gl_FragColor=vec4(fogIt(c,vW),1.);} `), tw);
    glowPts(tw.filter(t => t.sy > 70).map(t => ({ x: t.x, y: t.sy+1, z: t.z })), 5, [1, .1, .05], .7);
  }

  if (th.neon) {
    const nm = [['RAMEN', '#ff3d81'], ['ARCADE', '#35e0ff'], ['HOTEL', '#ffb13d'], ['KARAOKE', '#d25bff'], ['SUSHI', '#ff4a3d'], ['CLUB 88', '#4dffb8'], ['NOODLE', '#ffe14d'], ['SYNTH', '#5d7bff']];
    const nt = canvasTex(1024, 1024, x => nm.forEach(([n, c], i) => { const u = i*128; x.fillStyle = '#07040d'; x.fillRect(u, 0, 128, 1024); x.strokeStyle = c; x.lineWidth = 7; x.shadowColor = c; x.shadowBlur = 22; x.strokeRect(u+14, 14, 100, 996); x.fillStyle = c; x.font = '800 92px Saira, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; const L = [...n]; L.forEach((ch, j) => { x.fillText(ch, u+64, 512+(j-(L.length-1)/2)*118); }); x.shadowBlur = 0; }));
    const l = []; for (let s = 10; s < LEN; s += 17) for (const sd of [1, -1]) { if (inStand(s, sd) || rnd() < .3) continue; const q = T.at(s, sd*(WALL+3.1)); l.push({ x: q.x, y: 9.4+rnd()*3.5, z: q.z, h: q.h + Math.PI, sx: 1.7, sy: 7.5, sz: 1, v: rnd()*8|0 }); }
    const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('v', new THREE.InstancedBufferAttribute(new Float32Array(l.map(q => q.v)), 1));
    inst(g, sm(`attribute float v; varying vec2 vU; varying float vV; varying vec3 vW; void main(){ vU=vec2((v+uv.x)/8.,uv.y); vV=v; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, `varying vec2 vU; varying float vV; varying vec3 vW; uniform sampler2D tA; void main(){ vec3 c=texture2D(tA,vU).rgb; float k=step(.06,fract(sin(floor(uTime*9.)+vW.x)*43.))*.3+.7; gl_FragColor=vec4(fogIt(c*c*3.4*k+c*.2,vW),1.); }`, { tA: { value: nt } }, { side: THREE.DoubleSide }), l);
    const al = [], W = WALL+1.2; for (let i = 0; i < 26; i++) { const q = T.at((.10+i*.0085)*LEN); al.push({ x: q.x, y: -.4, z: q.z, h: q.h, c: new THREE.Color(...(i%2 ? [.2, 2.6, 4.6] : [4.6, .25, 2.5])) }); }
    const pts = []; for (let i = 0; i <= 24; i++) { const a = i/24*Math.PI; pts.push(new THREE.Vector3(Math.cos(a)*W, Math.sin(a)**.7*9.2, 0)); } const ag = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .1, 8); inst(ag, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), al); inst(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.clone().multiplyScalar(1.03))), 40, .22, 6), dark, al.map(a => ({ ...a, c: null })));
  }
  // ---------- corner boards, strings of bulbs, ground mist, spray
  {
    const bl = []; for (const sd of [1, -1]) for (let i = 0; i < Math.floor(LEN/2.1); i++) { const s = i*2.1; if (inStand(s, sd) || (sd > 0 && Math.sin(s*.011) < -.1)) continue; const f = (s/14.7) % 1, q = T.at(s, sd*(WALL+1.9)); bl.push({ x: q.x, z: q.z, y: 5.9 - 3.4*f*(1-f) }); }
    inst(new THREE.IcosahedronGeometry(.075, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 4.9, 2.5), fog: false }), bl); glowPts(bl, .85, [1, .72, .40], .42);
    const ml = []; for (let i = 0; i < 150; i++) { const q = T.at(rnd()*LEN, (rnd()-.5)*19); ml.push({ x: q.x, y: 1.5+rnd()*1.2, z: q.z, sx: 13+rnd()*14, sy: 3.6+rnd()*3.6 }); }
    const mg = new THREE.PlaneGeometry(1, 1), mi = inst(mg, sm(`varying vec2 vU; varying float vA,vR; void main(){ vU=uv; vec3 c=instanceMatrix[3].xyz; vR=fract(c.x*.137+c.z*.071); vec2 s=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz)); vec4 v=viewMatrix*vec4(c,1.); float d=-v.z; vA=smoothstep(14.,45.,d)*smoothstep(330.,140.,d); v.xy+=position.xy*s; gl_Position=projectionMatrix*v; }`, `varying vec2 vU; varying float vA,vR; void main(){ vec2 q=vU*2.-1.; float n=texture2D(tN,vU*vec2(.22,.10)+vR+vec2(uTime*.006,0.)).r; float a=smoothstep(1.,.1,length(q*vec2(1.,1.)))*smoothstep(.25,.72,n)*vA*.20; if(a<.003) discard; gl_FragColor=vec4(.17,.20,.245,a); }`, {}, { transparent: true, depthWrite: false }), ml); mi.renderOrder = 3; mirrorHide.push(mi);
    const sp = [], SN = 900; for (let i = 0; i < SN; i++) sp.push(rnd(), rnd(), rnd()); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const so = new THREE.Points(sg, sm(`uniform vec3 uCam; uniform float uTime,uH; varying float vA; void main(){ float t=uTime*3.2+position.z*20.; float f=fract(t); vec2 r=fract(position.xy+floor(t)*vec2(.754877,.569840)); vec2 B=vec2(36.); vec2 p=mod(r*B-uCam.xz,B)-B*.5+uCam.xz; vec4 v=viewMatrix*vec4(p.x,.03+.05*f,p.y,1.); gl_Position=projectionMatrix*v; float d=-v.z; vA=(1.-f)*smoothstep(18.,7.,d)*smoothstep(1.5,3.,d); gl_PointSize=uH*(.018+.05*f)/max(d,.5); }`, `varying float vA; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q*vec2(1.,1.5)); float a=smoothstep(.95,.6,r)*(.35+smoothstep(.3,.7,r)*.65)*step(-1.,q.y); gl_FragColor=vec4(.42,.50,.60,a*vA*.26); }`, { uH: glowH }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); so.frustumCulled = false; so.renderOrder = 2; scene.add(so); mirrorHide.push(so);
  }

  }
  {
    const tx = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#23282e'; x.fillRect(0, 0, w, h); x.fillStyle = '#dfe5ea'; for (const u of [20, 148]) { x.beginPath(); x.moveTo(u, 16); x.lineTo(u+34, 16); x.lineTo(u+80, 64); x.lineTo(u+34, 112); x.lineTo(u, 112); x.lineTo(u+46, 64); x.closePath(); x.fill(); } x.fillStyle = '#0b0d10'; x.fillRect(0, 0, w, 5); x.fillRect(0, h-5, w, 5); }, true);
    const pos = [], uv = [], st = [], ix = []; for (let i = 0; i < N; i++) { const k = T.K[i]; if (Math.abs(k) < (th.city ? .0065 : .012)) continue; const sd = -Math.sign(k), j = (i+1)%N; if (Math.sign(T.K[j]) !== Math.sign(k)) continue; const o = pos.length/3; for (const [q, u] of [[i, i*DS], [j, (i+1)*DS]]) for (const y of [1.2+(th.wallC==='snow'?.7:0), 2.25+(th.wallC==='snow'?.7:0)]) { const t = sd*(WALL+.22); pos.push(T.X[q]+T.TZ[q]*t, y+T.Y[q], T.Z[q]-T.TX[q]*t); uv.push(u/2.4, y < 2.1 ? 0 : 1); st.push(u, t); } ix.push(o, o+1, o+2, o+1, o+3, o+2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('st', new THREE.Float32BufferAttribute(st, 2)); g.setIndex(ix);
    const b = new THREE.Mesh(g, sm(`attribute vec2 st; varying vec2 vU,vS; varying vec3 vW; void main(){ vU=uv; vS=st; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, `varying vec2 vU,vS; varying vec3 vW; uniform sampler2D tA; void main(){ vec3 a=texture2D(tA,vU).rgb; gl_FragColor=vec4(fogIt(a*(vec3(.8,.9,1.05)*lampE(vS.x,vS.y,1.7)*.42+.05+uSunC*.3*shadowAt(vW)+uSky*.6),vW),1.); }`, { tA: { value: tx } }, { side: THREE.DoubleSide })); b.frustumCulled = false; scene.add(b);
  }
  // ---------- main grandstand
  {
    const day = !th.city && !th.lamps; const L = 215, s0 = -28, q = T.at(s0, WALL+2), g = new THREE.Group(); g.position.set(q.x, T.at(0).y, q.z); g.rotation.y = q.h + Math.PI/2; scene.add(g);
    const crowd = canvasTex(2048, 512, (x, w, h) => { x.fillStyle = '#0b0d11'; x.fillRect(0, 0, w, h); const cl = ['#d8dde2', '#e07c1c', '#1d8a5b', '#b3261e', '#2f64b8', '#e2c23c', '#59616b']; for (let r = 0; r < 12; r++) for (let i = 0; i < 230; i++) { if (rnd() < .2) continue; const px = i*8.9+rnd()*4, py = r*42+8; x.fillStyle = cl[Math.floor(rnd()*7)]; x.globalAlpha = .35+rnd()*.6; x.beginPath(); x.roundRect(px, py+11, 8, 21, 3); x.fill(); x.fillStyle = '#c99a78'; x.beginPath(); x.arc(px+4, py+7, 3.6, 0, 7); x.fill(); } x.globalAlpha = 1; }, true); crowd.repeat.x = 2.4;
    const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
    // local axes: +x along the track, +z away from the track
    const zdir = 1; const slope = Math.atan2(7, 13);
    add(new THREE.PlaneGeometry(L, 15), new THREE.MeshBasicMaterial({ map: crowd, color: new THREE.Color(...(th.city || th.lamps ? [.09, .107, .138] : [.55, .55, .55])), side: THREE.DoubleSide }), 0, 5.2, zdir*8.4, -Math.PI/2 - slope).scale.y = -1;
    add(new THREE.BoxGeometry(L, 1.8, .2), dark, 0, .95, zdir*1.6); add(new THREE.BoxGeometry(L, .25, 16), dark, 0, 12.4, zdir*8.2, .06).castShadow = true; add(new THREE.BoxGeometry(L, 9, .3), dark, 0, 4, zdir*16);
    const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(...(day ? [.9, .9, .9] : [5, 5.7, 6.6])), fog: false }); add(new THREE.BoxGeometry(L, .09, .12), led, 0, 12.0, zdir*.25); add(new THREE.BoxGeometry(L, .07, .1), led, 0, 11.9, zdir*7);
    for (let i = -7; i <= 7; i++) { add(new THREE.BoxGeometry(.22, 12.4, .22), dark, i*L/15, 6.2, zdir*3.2); add(new THREE.BoxGeometry(.1, .1, 15), dark, i*L/15, 11.6, zdir*8); }
    const flash = new THREE.Points(new THREE.BufferGeometry(), sm(`attribute float ph; uniform float uTime; varying float vA; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float t=fract(uTime*.13+ph); vA=smoothstep(.012,0.,abs(t-.5)); gl_PointSize=vA*min(900./-v.z,60.);} `, `varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(3.,3.2,3.6),pow(max(0.,1.-d),2.)*vA);} `, {}, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const fp = [], ph = []; for (let i = 0; i < 90; i++) { const r = rnd()*13; fp.push((rnd()-.5)*L, 2.4+r*.54, zdir*(2+r)); ph.push(rnd()); } flash.geometry.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); flash.geometry.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 1)); g.add(flash);
  }

  // ---------- FINISH gantry and start lights
  const startLights = [];
  {
    const q = T.at(1, 0), g = new THREE.Group(); g.position.set(q.x, q.y, q.z); g.rotation.y = q.h; scene.add(g);
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    for (const s of [1, -1]) for (const z of [-.5, .5]) add(new THREE.BoxGeometry(.16, 7.6, .16), dark, s*(WALL+.9), 3.8, z);
    for (const y of [6.2, 7.6]) for (const z of [-.5, .5]) add(new THREE.BoxGeometry(WALL*2+2, .12, .12), dark, 0, y, z);
    const bt = canvasTex(2048, 192, (x, w, h) => { x.fillStyle = '#0c2c5c'; x.fillRect(0, 0, w, h); for (const a of [0, w-420]) for (let i = 0; i < 14; i++) for (let j = 0; j < 6; j++) { x.fillStyle = (i+j)%2 ? '#0b0b0b' : '#f3f5f7'; x.fillRect(a+i*30, j*32, 30, 32); } x.fillStyle = '#fff'; x.font = '800 italic 150px Saira, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('FINISH', w/2, h/2+10); });
    const bm = new THREE.MeshBasicMaterial({ map: bt, color: new THREE.Color(.55, .57, .6) });
    const b1 = add(new THREE.PlaneGeometry(WALL*2, 1.5), bm, 0, 6.95, -.62); b1.rotation.y = Math.PI; add(new THREE.PlaneGeometry(WALL*2, 1.5), bm, 0, 6.95, .62);
    add(new THREE.BoxGeometry(4.6, .8, .2), dark, 0, 5.7, -.6);
    for (let i = 0; i < 5; i++) { const o = add(new THREE.CylinderGeometry(.29, .29, .06, 24).rotateX(Math.PI/2), new THREE.MeshBasicMaterial({ color: 0x140303, fog: false }), 1.7-i*.85, 5.7, -.73); startLights.push(o.material); }
  }

  if (!th.city) makeNature(scene, th, mirrorHide);
  if (th.skyline) {
    const l = []; for (let i = 0; i < 46; i++) l.push({ x: -700+rnd()*900, y: -10, z: 900+rnd()*500, h: rnd(), sx: 26+rnd()*26, sy: 60+rnd()**2*260, sz: 26+rnd()*20 }); l.push({ x: -190, y: -10, z: 980, h: .3, sx: 46, sy: 520, sz: 46 });
    inst(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), sm(`varying vec2 vU; varying vec3 vW; varying float vH; void main(){ vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vec3 p=position; p.xz*=1.-.55*smoothstep(.35,1.,p.y); vU=vec2((abs(normal.x)>.5?p.z:p.x)*sc.x,p.y*sc.y); vH=p.y; vec4 w=instanceMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, `varying vec2 vU; varying vec3 vW; varying float vH; void main(){ vec2 q=vU/vec2(3.4,4.2); float w=step(.62,h21(floor(q)+floor(vW.x*.002)))*step(.25,fract(q.x))*step(.35,fract(q.y)); float far=clamp(fwidth(q.y)*3.2-.3,0.,1.); vec3 c=vec3(.012,.013,.022)+vec3(1.,.72,.42)*mix(w,.15,far)*.42+vec3(.9,.45,.2)*smoothstep(.985,1.,vH)*2.; gl_FragColor=vec4(mix(c,uFogC,.35),1.); }`), l);
  }
  // ---------- sky: gradient, sun, clouds, stars, moon
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), sm(`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`, `varying vec3 vD; uniform float uEnv; void main(){ vec3 d=normalize(vD); float h=max(d.y,0.); vec3 c=mix(uHor,uTop,pow(h,${th.city ? '.34' : '.52'})); float s=max(dot(d,uSun),0.); float day=step(.02,dot(uSunC,vec3(1.)))*${th.lamps || th.wet ? '0.' : '1.'};
 c+=uSunC*(pow(s,5.)*.055+pow(s,40.)*.16+pow(s,300.)*.5);
 ${th.stars ? `{ vec3 q=d*170.; vec3 id=floor(q); float r=h21(id.xy+id.z*17.3); vec3 g=fract(q)-.5; c+=vec3(.9,.95,1.1)*step(.988,r)*smoothstep(.32,.0,length(g))*(.4+fract(r*913.)*1.4)*smoothstep(.02,.3,d.y)*(1.-uEnv); vec3 md=normalize(vec3(.35,.42,-.62)); float m=dot(d,md); c+=vec3(.9,.92,1.)*(smoothstep(.99955,.99962,m)*1.6*(.7+.5*texture2D(tN,d.xz*7.).r)*(1.-uEnv)+pow(max(m,0.),260.)*.10); }` : ''}
 vec2 p=d.xz/(h+.16); float n=texture2D(tN,p*.055+uTime*.0009).r*.62+texture2D(tN,p*.17+uTime*.0016).r*.38; { float dt=smoothstep(.05,.35,d.y); n=n*.86+mix(.5,texture2D(tN,p*.43+uTime*.002).r,dt)*.14; } float lo=.60-.32*uCloud; float cl=smoothstep(lo,lo+.15,n)*smoothstep(.0,.12,d.y); float thk=smoothstep(lo+.03,lo+.24,n); vec3 cc=mix(uHor*.95+uSunC*(.12+pow(s,6.)*.30),mix(uHor,uTop,.45)*.62+uGnd*.12,thk*.85); ${th.lava ? 'cc=mix(vec3(.030,.022,.028),vec3(.62,.13,.035),smoothstep(.30,.0,h)*(.35+.65*thk)*smoothstep(.35,.7,n+.1));' : ''} ${th.city ? 'cc=c+vec3(.030,.026,.026);' : ''} c=mix(c,cc,cl*.86);
 float disc=smoothstep(.99975,.99990,dot(d,uSun))*(1.-cl*.9)*day; c+=uSunC*disc*(1.-uEnv)*10.;
 c=mix(c,uGnd,uEnv*smoothstep(.02,-.12,d.y)); gl_FragColor=vec4(c,1.);} `, { uEnv: { value: 0 } }, { side: THREE.BackSide, depthWrite: false }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // ---------- rain
  const RN = 3400, rg = new THREE.BufferGeometry(), rp = [], re = [];
  for (let i = 0; i < RN; i++) { const a = [Math.random(), Math.random(), Math.random()]; rp.push(...a, ...a); re.push(0, 1); }
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('e', new THREE.Float32BufferAttribute(re, 1));
  const rainU = { uOff: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() } };
  const rain = new THREE.LineSegments(rg, sm(`attribute float e; uniform vec3 uOff,uVel,uCam; varying float vA; void main(){ vec3 B=vec3(26.,13.,26.); vec3 p=mod(position*B+uOff-uCam,B)-B*.5; float d=length(p); p+=uCam+uVel*e*.017; vA=(1.-e*.7)*smoothstep(13.,5.,d)*smoothstep(.6,2.5,d); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);} `, `varying float vA; void main(){ gl_FragColor=vec4(.62,.70,.82,vA*.34);} `, rainU, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  rain.frustumCulled = false; rain.renderOrder = 5; mirrorHide.push(rain); if (th.fx === 'rain') scene.add(rain);
  if (th.fx && th.fx !== 'rain') {
    const q = { snow: [2600, '.06', 'vec3(.95,.98,1.05)*.9', 1, -1.5, .9], petals: [900, '.085', 'vec3(1.05,.62,.72)', .72, -.9, 1.4], leaves: [420, '.13', 'mix(vec3(.75,.30,.05),vec3(.85,.58,.10),vR)', .55, -1.1, 1.8], embers: [900, '.05', 'vec3(7.,1.7,.22)*(.4+.6*sin(uTime*7.+vR*40.)*sin(uTime*5.+vR*9.))', 1, 1.6, 1.2] }[th.fx], a = []; for (let i = 0; i < q[0]; i++) a.push(Math.random(), Math.random(), Math.random());
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); const spin = th.fx === 'petals' || th.fx === 'leaves';
    const o = new THREE.Points(g, sm(`uniform vec3 uCam; uniform float uTime,uH; varying float vA,vR; void main(){ vec3 B=vec3(44.,20.,44.); vR=fract(position.x*91.7); vec3 q=position*B+vec3(uTime*1.6+sin(uTime*.9+vR*30.)*${f(q[5])},uTime*${f(q[4])}*(.7+vR*.6),uTime*.7+cos(uTime*.8+vR*50.)*${f(q[5])}); vec3 p=mod(q-uCam,B)-B*.5; float d=length(p); vA=smoothstep(21.,11.,d)*smoothstep(.7,2.2,d); vec4 v=viewMatrix*vec4(p+uCam,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(uH*${q[1]}*(.6+vR*.8)/max(-v.z,.2),60.); }`, `varying float vA,vR; void main(){ vec2 q=gl_PointCoord*2.-1.; ${spin ? 'float a=uTime*(1.+vR*3.)+vR*20.; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; q.y/=(.25+.6*abs(sin(uTime*(1.5+vR*2.)+vR*9.)));' : ''} float r=length(q); float m=${spin ? 'smoothstep(.8,.6,r)' : 'smoothstep(1.,.1,r)'}; if(m<.02) discard; vec3 c=${q[2]}${th.fx === 'embers' ? '' : '*(uSunC*.34+uSky*.8)'}; gl_FragColor=vec4(c,m*vA*${f(q[3])}); }`, { uH: glowH }, { transparent: true, depthWrite: false })); o.frustumCulled = false; o.renderOrder = 5; scene.add(o); mirrorHide.push(o); fx = o;
  } else if (th.fx) fx = rain;

  return { group: scene, sky, fx, rain, roadU, shared, mirrorHide, startLights, glowH, rainU, lamps };
}

// ---------- particles: mist from the wheels and sparks
export class Puffs {
  constructor(scene, n = 1100) {
    this.n = n; this.i = 0; this.p = new Float32Array(n*3); this.v = new Float32Array(n*3); this.a = new Float32Array(n*4); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.sz = new Float32Array(n); this.op = new Float32Array(n);
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('d', new THREE.BufferAttribute(this.a, 4));
    this.uH = { value: 800 }; this.dust = { value: new THREE.Vector3(.2, .235, .275) }; this.gy = new Float32Array(n);
    this.pts = new THREE.Points(g, sm(`attribute vec4 d; uniform float uH; varying vec4 vD; varying float vN; void main(){ vD=d; vec4 v=viewMatrix*vec4(position,1.); vN=smoothstep(1.2,6.,-v.z); gl_Position=projectionMatrix*v; gl_PointSize=min(uH*d.x/max(-v.z,.1),460.);} `, `varying vec4 vD; varying float vN; uniform vec3 uDust; void main(){ vec2 q=gl_PointCoord-.5; if(vD.z>.5){ float r=length(q)*2.; gl_FragColor=vec4(vec3(6.,2.6,.7)*vD.y,1.-smoothstep(.3,1.,r)); } else { float a=vD.w; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; float r=length(q*vec2(1.,1.25))*2.; float m=pow(max(1.-r,0.),1.6); gl_FragColor=vec4(uDust,m*vD.y*vN); } if(gl_FragColor.a<.004) discard; }`, { uH: this.uH, uDust: this.dust }, { transparent: true, depthWrite: false }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 4; scene.add(this.pts);
  }
  add(x, y, z, vx, vy, vz, size, op, life, spark = 0, gy = 0) {
    const i = this.i = (this.i+1) % this.n; this.p.set([x, y, z], i*3); this.v.set([vx, vy, vz], i*3); this.gy[i] = gy; this.life[i] = life; this.max[i] = life; this.sz[i] = size; this.op[i] = op; this.a[i*4+2] = spark; this.a[i*4+3] = Math.random()*6.28;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const j = i*3, k = i*4; if (this.life[i] <= 0) { this.a[k] = 0; this.a[k+1] = 0; continue; }
      this.life[i] -= dt; const f = Math.max(0, this.life[i]/this.max[i]), sp = this.a[k+2];
      const dr = Math.exp(-dt*(sp ? .8 : 1.5)); for (let q = 0; q < 3; q++) { this.v[j+q] *= dr; this.p[j+q] += this.v[j+q]*dt; }
      if (sp) { this.v[j+1] -= 12*dt; if (this.p[j+1] < this.gy[i]+.03) { this.p[j+1] = this.gy[i]+.03; this.v[j+1] *= -.4; } }
      this.a[k] = sp ? this.sz[i] : this.sz[i]*(1 + (1-f)*3.2); this.a[k+1] = sp ? f : this.op[i]*f*Math.min(1, (1-f)*9);
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.d.needsUpdate = true;
  }
}

export const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAsp: { value: 1.6 }, uSpd: { value: 0 }, uLens: { value: 1 }, uCock: { value: 0 }, uFade: { value: 0 }, uHit: { value: 0 }, uCon: { value: 0 }, uExp: { value: 1.32 }, uSat: { value: .84 }, uLo: { value: new THREE.Vector3(.9, 1, 1.12) }, uHi: { value: new THREE.Vector3(1.02, 1, .97) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.);} `,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT,uAsp,uSpd,uLens,uCock,uFade,uHit,uExp,uSat,uCon; uniform vec3 uLo,uHi;
vec3 h3(vec2 p){ vec3 q=vec3(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)),dot(p,vec2(419.2,371.9))); return fract(sin(q)*43758.5453); }
vec3 drops(vec2 uv,float sc,float th){ vec2 p=uv*vec2(uAsp,1.)*sc,id=floor(p); vec3 r0=h3(id+sc); float T=uT*.11+r0.x*9.; vec3 r=h3(id+floor(T)*17.3+sc); float f=fract(T); if(r.z<th) return vec3(0.); vec2 c=.28+.44*r.xy; c.y-=f*f*.16; vec2 d=fract(p)-c; d.x+=sin(d.y*19.+r.x*6.)*.018; d.y*=.82+.1*sin(d.x*14.); float R=.055+.115*fract(r.x*7.3); R*=smoothstep(0.,.04,f)*(1.-smoothstep(.75,1.,f)); float l=length(d); float m=smoothstep(R,R*.72,l); float rim=smoothstep(R*.45,R,l)*m; return vec3(-d/max(R,.001)*m*(.05+.13*l/max(R,.001)),rim+m*.0001); }
void main(){ vec2 uv=vUv; vec3 a=vec3(0.); if(uLens>.01) a=(drops(uv,4.6,.80)+drops(uv+.37,9.,.87))*uLens; vec2 o=a.xy; uv=clamp(uv+o,.001,.999);
 vec2 c=uv-vec2(.5,.56); float r=length(c*vec2(1.15,1.)); float am=uSpd*smoothstep(.2,.75,r)*.055*mix(1.,smoothstep(.45,.62,uv.y),uCock); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5);
 vec3 col=vec3(0.); if(am>.0008){ for(int i=0;i<7;i++) col+=texture2D(tDiffuse,uv-c*am*(float(i)+j)/7.).rgb; col/=7.; } else col=texture2D(tDiffuse,uv).rgb;
 float ca=.0022*r+uHit*.012; col.r=mix(col.r,texture2D(tDiffuse,uv+c*ca).r,.6*step(am,.0008)); col.b=mix(col.b,texture2D(tDiffuse,uv-c*ca).b,.6*step(am,.0008));
 float hl=smoothstep(0.,.05,-o.y)*step(.00005,a.z); col*=1.-a.z*.34; col+=a.z*vec3(.030,.037,.046)+hl*vec3(.035,.043,.052);
 col*=1.-.42*smoothstep(.35,.95,length((vUv-.5)*vec2(1.2,1.)));
 col*=uExp; { float l0=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l0),col,uSat); col*=mix(uLo,uHi,smoothstep(.02,.5,l0)); } col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14); col=clamp(col,0.,1.); col=mix(12.92*col,1.055*pow(col,vec3(1./2.4))-.055,step(.0031308,col));
 col=mix(col,col*col*(3.-2.*col),uCon);
 float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*100.,vec2(12.9898,78.233)))*43758.5453)-.5; col+=g*.022; col*=1.-uFade; gl_FragColor=vec4(col,1.);} `
};

// Motion blur from scene depth, and lamp glow scattered in the rain.
export const SceneShader = {
  uniforms: { tS: { value: null }, tZ: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uK: { value: 0 }, uDt: { value: .016 }, uCar: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uVel: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) }, uL: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uT: { value: 0 }, uCY: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) }, uScat: { value: 1 }, uSunP: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.);} `,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tS,tZ; uniform vec2 uCY[8]; uniform float uScat; uniform vec3 uSunP,uSunC; uniform mat4 uInv,uPrev; uniform vec3 uCam; uniform float uK,uDt,uT; uniform vec4 uCar[8]; uniform vec2 uVel[8]; uniform vec4 uL[10];
vec3 wp(vec2 u){ float z=texture2D(tZ,u).r; vec4 p=uInv*vec4(u*2.-1.,z*2.-1.,1.); return p.xyz/p.w; }
bool inCar(vec3 p,vec4 c,vec2 y){ vec2 d=p.xz-c.xy; float x=d.x*c.w-d.y*c.z,z=d.x*c.z+d.y*c.w; float h=p.y-y.x-z*y.y; return abs(x)<1.16&&abs(z)<3.05&&h>.05&&h<1.45; }
void main(){ vec3 p=wp(vUv); vec3 q=p; bool own=inCar(p,uCar[0],uCY[0]); 
 for(int i=0;i<8;i++) if(inCar(p,uCar[i],uCY[i])){ q.xz=p.xz-uVel[i]*uDt; break; }
 vec4 pc=uPrev*vec4(q,1.); vec2 v=(vUv-(pc.xy/pc.w*.5+.5))*uK; float l=length(v); if(pc.w<.05) v=vec2(0.); v*=min(1.,.075/max(l,1e-5)); if(own) v=vec2(0.);
 vec3 c=texture2D(tS,vUv).rgb; if(own) c=min(c,vec3(2.6));
 if(length(v)>.0009){ float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; float W=1.; for(int i=0;i<12;i++){ vec2 u=vUv+v*((float(i)+.5+j)/12.-.5); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) continue; if(inCar(wp(u),uCar[0],uCY[0])) continue; c+=min(texture2D(tS,u).rgb,vec3(12.)); W+=1.; } c/=W; }
 vec3 r=p-uCam; float D=min(length(r),400.); r=normalize(r); float s=0.; vec3 g=vec3(0.);
 if(uScat>.01) for(int i=0;i<10;i++){ vec3 o=uL[i].xyz-uCam; float b=dot(o,r); float h=sqrt(max(dot(o,o)-b*b,.12)); float I=(atan((D-b)/h)+atan(b/h))/h; g+=I*mix(vec3(.72,.86,1.08),vec3(1.1,.72,.38),uL[i].w)*exp(-dot(o,o)*.00009); }
 c+=g*.0185*uScat*(own?.3:1.);
 if(uSunP.z>.5){ vec2 d=(uSunP.xy-vUv); float L=length(d); float fo=smoothstep(1.1,.0,L); if(fo>.0){ d*=min(1.,.8/max(L,.01)); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5),a=0.; for(int i=0;i<18;i++){ vec2 u=vUv+d*(float(i)+j)/18.; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) continue; a+=step(.999995,texture2D(tZ,u).r); } c+=uSunC*a/18.*fo*fo*fo*.034*(own?.4:1.); } }
 gl_FragColor=vec4(c,1.); }`
};
