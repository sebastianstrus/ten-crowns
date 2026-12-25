// Open-wheel car built from solids: lofted bodywork, wings, suspension, wheels and cockpit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

const clean = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; };
const merge = l => mergeGeometries(l.map(clean));
// stations: [z, half width, bottom, top]
function loft(st, p = 2.8, ox = 0) {
  const R = 28, pos = [], ix = [];
  for (const [z, w, b, t] of st) for (let i = 0; i < R; i++) {
    const a = i/R*Math.PI*2, c = Math.cos(a), s = Math.sin(a), e = 2/p;
    pos.push(ox + w*Math.sign(c)*Math.abs(c)**e, (b+t)/2 + (t-b)/2*Math.sign(s)*Math.abs(s)**e, z);
  }
  for (let j = 0; j < st.length-1; j++) for (let i = 0; i < R; i++) {
    const a = j*R+i, b = j*R+(i+1)%R, c = a+R, d = b+R; ix.push(a, c, b, b, c, d);
  }
  for (const [j, f] of [[0, 0], [st.length-1, 1]]) {
    const o = pos.length/3, [z, , b, t] = st[j]; pos.push(ox, (b+t)/2, z);
    for (let i = 0; i < R; i++) f ? ix.push(o, j*R+(i+1)%R, j*R+i) : ix.push(o, j*R+i, j*R+(i+1)%R);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  g.computeVertexNormals(); return g;
}
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)));
const rod = (a, b, r = .014) => { a = V3(...a); b = V3(...b); const d = b.clone().sub(a), l = d.length(); return new THREE.CylinderGeometry(r, r, l, 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())).translate(...a.add(b).multiplyScalar(.5).toArray()); };
const tube = (pts, r, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), n, r, 8);
const both = f => [f(1), f(-1)];

let G;
function geos() {
  if (G) return G;
  const paint = merge([
    loft([[2.86,.05,.22,.31],[2.78,.09,.21,.36],[2.5,.125,.22,.43],[2,.165,.24,.52],[1.4,.215,.22,.6],[.8,.29,.16,.665],[.45,.36,.12,.685],[0,.38,.1,.6],[-.4,.38,.1,.68],[-.75,.32,.1,.76],[-1.2,.24,.1,.66],[-1.8,.13,.16,.52],[-2.15,.07,.28,.44]]),
    loft([[-.44,.12,.6,1.0],[-.55,.145,.5,1.05],[-.95,.12,.45,.96],[-1.5,.06,.4,.8],[-2.1,.015,.38,.62]], 2.4),
    ...both(s => loft([[.42,.17,.22,.53],[.3,.24,.17,.58],[0,.29,.12,.585],[-.4,.28,.1,.53],[-.9,.2,.1,.42],[-1.5,.09,.1,.28]], 3.2, s*.52)),
    ...both(s => box(.022, .27, .5, s*.94, .2, 2.68)), ...both(s => box(.022, .5, .5, s*.52, .8, -2.22)),
    ...both(s => loft([[.665,.03,.755,.785],[.655,.07,.742,.8],[.63,.088,.735,.806],[.6,.09,.734,.807]], 3.4, s*.6)),
  ]);
  const carbon = merge([
    box(1.52, .035, 3.1, 0, .075, -.35), box(1.88, .022, .3, 0, .12, 2.76, .05), box(1.86, .018, .17, 0, .19, 2.6, .42), box(1.84, .016, .13, 0, .26, 2.5, .62),
    box(1.03, .025, .3, 0, .93, -2.18, .22), box(1.03, .02, .17, 0, 1.03, -2.37, .72), box(1.0, .02, .2, 0, .45, -2.15, .2), box(.03, .5, .16, 0, .68, -2.08),
    box(.95, .2, .35, 0, .17, -2.1, -.25), ...both(s => box(.3, .24, .02, s*.52, .38, .43)), ...both(s => box(.05, .16, .7, s*.7, .17, .75)),
    ...both(s => rod([s*.3, .64, .55], [s*.56, .75, .62], .012)),
    ...both(s => [rod([s*.17,.46,1.95],[s*.68,.44,1.76]), rod([s*.2,.46,1.45],[s*.68,.44,1.74]), rod([s*.15,.27,1.98],[s*.68,.25,1.77]), rod([s*.2,.25,1.42],[s*.68,.25,1.73]), rod([s*.18,.3,1.85],[s*.68,.42,1.75]), rod([s*.17,.48,-1.35],[s*.66,.46,-1.63]), rod([s*.12,.46,-1.95],[s*.66,.46,-1.67]), rod([s*.17,.22,-1.35],[s*.66,.22,-1.63]), rod([s*.12,.24,-1.95],[s*.66,.24,-1.67]), rod([s*.05,.33,-1.65],[s*.66,.34,-1.65],.03)]).flat(),
    rod([0,1.03,-.62],[0,1.13,-.62],.015), box(.16,.045,.09,0,1.14,-.6), rod([0,.62,1.5],[0,.86,1.47],.004),
    new THREE.SphereGeometry(1, 20, 12).scale(.27, .035, .42).translate(0, .628, -.02),
    new THREE.CylinderGeometry(.09,.09,.02,16).rotateX(Math.PI/2).scale(1,1.2,1).translate(0,.92,-.435),
  ]);
  const halo = merge([tube([[.33,.7,-.42],[.32,.88,-.22],[.25,.95,.08],[.12,.95,.36],[0,.945,.43],[-.12,.95,.36],[-.25,.95,.08],[-.32,.88,-.22],[-.33,.7,-.42]], .026), tube([[0,.945,.42],[0,.84,.56],[0,.66,.72]], .02, 12)]);
  const helmet = merge([new THREE.SphereGeometry(.135, 24, 18).scale(1, 1.05, 1.15).translate(0, .83, -.2)]);
  const visor = new THREE.SphereGeometry(.139, 24, 10, Math.PI*.15, Math.PI*.7, Math.PI*.36, Math.PI*.2).scale(1, 1.05, 1.15).translate(0, .83, -.2);
  const wheel = w => {
    const r = .36, h = w/2, pr = [[.2,-h*.9],[.3,-h],[.335,-h*.97],[.354,-h*.84],[r,-h*.6]];
    for (const g of [-.42,-.14,.14,.42]) pr.push([r,(g-.035)*w],[r-.013,(g-.02)*w],[r-.013,(g+.02)*w],[r,(g+.035)*w]);
    pr.push([r,h*.6],[.354,h*.84],[.335,h*.97],[.3,h],[.2,h*.9]);
    const tyre = new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(...p)), 44).rotateZ(-Math.PI/2);
    const lugs = []; for (let i = 0; i < 0; i++) { const a = 0; for (const x of [0]) lugs.push(new THREE.BoxGeometry(w*.2,.012,.045).translate(x*w,r+.002,0).rotateX(a+(x?0:.12))); }
    const rim = [new THREE.CylinderGeometry(.2,.2,w*.7,28,1,true).rotateZ(Math.PI/2)];
    const spokes = []; for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) spokes.push(new THREE.BoxGeometry(.02,.2,.035).translate(s*w*.36,.1,0).rotateX(i/9*Math.PI*2)); spokes.push(new THREE.CylinderGeometry(.045,.05,.04,14).rotateZ(Math.PI/2).translate(s*w*.38,0,0)); }
    const ring = []; for (const s of [-1, 1]) ring.push(new THREE.RingGeometry(.255,.27,44).rotateY(s*Math.PI/2).translate(s*(h+.001),0,0));
    return { rubber: merge([tyre, ...lugs]), metal: merge([...rim, ...spokes]), ring: merge(ring) };
  };
  const glass = merge(both(s => box(.155, .056, .004, s*.6, .77, .598)));
  return G = { glass, paint, carbon, halo, helmet, visor, front: wheel(.32), rear: wheel(.41), light: box(.09,.13,.03,0,.33,-2.33) };
}

// Water drops on the surface, self-shadowing near the floor and a stripe in the helmet colour.
function wet(mat, accent, amt = 1) {
  mat.onBeforeCompile = s => {
    s.uniforms.uWet = uWet; s.uniforms.uAcc = { value: new THREE.Color(accent ?? 0) };
    s.vertexShader = 'varying vec3 vO,vON;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vON=normal;');
    s.fragmentShader = `varying vec3 vO,vON; uniform vec3 uAcc; uniform float uWet;
float hd(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float dl(vec2 p,float s){ p*=s; vec2 c=floor(p),f=fract(p); float r=hd(c); if(r<.42) return 0.; vec2 o=.28+.44*vec2(hd(c+3.1),hd(c+7.7)); float R=.10+.17*fract(r*9.7); float d=length((f-o)*vec2(1.,.86))/R; return d<1.?sqrt(1.-d*d)*R/s:0.; }
` + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (accent != null ? 'float st=smoothstep(.052,.046,abs(vO.x))*step(.25,vON.y)*step(vO.z,2.6)+step(2.62,vO.z)*step(abs(vO.x),.12); diffuseColor.rgb=mix(diffuseColor.rgb,uAcc,clamp(st,0.,1.)); diffuseColor.rgb=mix(vec3(.012),diffuseColor.rgb,smoothstep(.185,.195,vO.y+.02*vO.z*step(abs(vO.x),.4)));' : ''))
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
  { float fd=smoothstep(7.,1.5,length(vViewPosition)); if(fd*uWet>0.){ vec3 an=abs(vON); vec2 q=an.y>.55?vO.xz:(an.x>an.z?vO.zy:vO.xy); float H=dl(q,34.)+dl(q+.37,71.)+dl(q*vec2(1.,.8)+.7,120.); vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(H)*r1+dFdy(H)*r2); vec3 nn=normalize(abs(det)*normal-g*${(1.1*amt).toFixed(3)}*fd*uWet); normal=normalize(mix(normal,nn,.7));
  #ifdef USE_CLEARCOAT
  clearcoatNormal=nn;
  #endif
  } }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  { float ao=mix(.16,1.,smoothstep(.06,.62,vO.y))*(.5+.5*smoothstep(-.7,.4,vON.y)); reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao; }`);
  };
  mat.customProgramCacheKey = () => 'wet' + (accent != null) + amt; return mat;
}
// Weather on the cars: drops and wet tyres, or dry paint and a soft compound.
const uWet = { value: 1 };
export function setWeather(kind) { const m = mats(), w = kind === 'wet'; uWet.value = w ? 1 : 0; m.rubber.clearcoat = w ? .6 : .02; m.rubber.roughness = w ? .55 : .82; m.ring.color.set(w ? 0x124a9c : kind === 'snow' ? 0xc8ccd0 : 0xc81e14); m.ring.emissive.set(w ? 0x05183c : 0x000000); shadowMat().opacity = w ? .8 : .62; }
const M = {};
function mats() {
  if (M.carbon) return M;
  M.carbon = wet(new THREE.MeshPhysicalMaterial({ color: 0x0c0d0f, roughness: .42, metalness: .3, clearcoat: .7, clearcoatRoughness: .12 }), null, .45);
  M.rubber = wet(new THREE.MeshPhysicalMaterial({ color: 0x0d0d0e, roughness: .55, clearcoat: .6, clearcoatRoughness: .22 }), null, 0);
  M.metal = new THREE.MeshStandardMaterial({ color: 0x4a4e55, roughness: .3, metalness: 1, side: THREE.DoubleSide });
  M.ring = new THREE.MeshStandardMaterial({ color: 0x124a9c, emissive: 0x05183c, roughness: .6, side: THREE.DoubleSide });
  M.glass = new THREE.MeshStandardMaterial({ color: 0xcfd8e0, roughness: .04, metalness: 1 });
  M.visor = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: .08, metalness: .9, side: THREE.DoubleSide });
  return M;
}
function numberTex(num, fg) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = fg; x.font = '800 italic 100px Saira, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(num, 62, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function makeCar({ color, helmet, helm = helmet, num, fg = '#fff' }) {
  const g = geos(), m = mats(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = wet(new THREE.MeshPhysicalMaterial({ color, roughness: .36, metalness: .35, clearcoat: 1, clearcoatRoughness: .05 }), helmet);
  const add = (geo, mat, p = body) => { const o = new THREE.Mesh(geo, mat); p.add(o); return o; };
  add(g.paint, paint); add(g.carbon, m.carbon); const gm = add(g.glass, m.glass);
  const driver = new THREE.Group(); body.add(driver);
  add(g.halo, m.carbon, driver); add(g.helmet, wet(new THREE.MeshPhysicalMaterial({ color: helm, roughness: .3, clearcoat: 1 }), null, .8), driver); add(g.visor, m.visor, driver);
  const dm = new THREE.MeshStandardMaterial({ map: numberTex(num, fg), transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 });
  const nose = add(new THREE.PlaneGeometry(.24, .24), dm); nose.rotation.set(-Math.PI/2 + .125, 0, Math.PI, 'YXZ'); nose.rotation.set(-1.44, 0, 0); nose.rotateZ(Math.PI); nose.position.set(0, .572, 1.72);
  for (const s of [1, -1]) { const e = add(new THREE.PlaneGeometry(.36, .36), dm); e.rotation.y = s*Math.PI/2; e.position.set(s*.533, .8, -2.22); }
  const lm = new THREE.MeshBasicMaterial({ color: 0xff1408 }); const light = add(g.light, lm);
  const wheels = [];
  for (const [x, z, k] of [[.83,1.75,'front'],[-.83,1.75,'front'],[.8,-1.65,'rear'],[-.8,-1.65,'rear']]) {
    const piv = new THREE.Group(), sp = new THREE.Group(); piv.position.set(x, .36, z); piv.add(sp); root.add(piv);
    add(g[k].rubber, m.rubber, sp); add(g[k].metal, m.metal, sp); add(g[k].ring, m.ring, sp); wheels.push({ piv, sp, front: k === 'front' });
  }
  // contact shadow under the car
  const sh = add(new THREE.PlaneGeometry(2.5, 6), shadowMat(), root); sh.rotation.x = -Math.PI/2; sh.position.y = .012; sh.renderOrder = 1;
  root.traverse(o => { if (o.isMesh && o !== sh) { o.castShadow = o.receiveShadow = true; } });
  return { root, body, driver, wheels, lm, light, shadow: sh, gm };
}
let SM;
function shadowMat() {
  if (SM) return SM;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(13, 14, 38, 100);
  return SM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: .8, depthWrite: false });
}

// Steering wheel with display, hands and windscreen hoop: visible from the cockpit only.
export function makeCockpit() {
  const g = new THREE.Group(), wheel = new THREE.Group(); g.add(wheel);
  const m = mats(), glove = wet(new THREE.MeshPhysicalMaterial({ color: 0x0c0e10, roughness: .72, clearcoat: .15, clearcoatRoughness: .5 }), null, 0), suit = new THREE.MeshStandardMaterial({ color: 0x0a2119, roughness: .9 });
  const add = (geo, mat, p) => { const o = new THREE.Mesh(geo, mat); p.add(o); return o; };
  const sh = new THREE.Shape(); const pts = [[-.12,.095],[.12,.095],[.165,.075],[.185,.02],[.18,-.06],[.15,-.085],[.11,-.07],[.085,-.115],[-.085,-.115],[-.11,-.07],[-.15,-.085],[-.18,-.06],[-.185,.02],[-.165,.075]];
  sh.moveTo(...pts[0]); pts.slice(1).forEach(p => sh.lineTo(...p)); sh.closePath();
  add(new THREE.ExtrudeGeometry(sh, { depth: .022, bevelSize: .006, bevelThickness: .006, bevelSegments: 3 }).translate(0, 0, -.028), new THREE.MeshPhysicalMaterial({ color: 0x131518, roughness: .5, metalness: .4, clearcoat: .5, clearcoatRoughness: .3 }), wheel);
  const face = document.createElement('canvas'); face.width = 1024; face.height = 640; const x = face.getContext('2d');
  const X = u => 512 + u*2700, Y = v => 300 - v*2700;
  x.textAlign = 'center'; x.font = '700 21px Saira, Arial';
  const btn = (u, v, c, l) => { const q = x.createRadialGradient(X(u)-5, Y(v)-6, 2, X(u), Y(v), 21); q.addColorStop(0, '#fff'); q.addColorStop(.35, c); q.addColorStop(1, '#000'); x.fillStyle = '#000'; x.beginPath(); x.arc(X(u), Y(v), 25, 0, 7); x.fill(); x.fillStyle = q; x.beginPath(); x.arc(X(u), Y(v), 20, 0, 7); x.fill(); x.fillStyle = '#e8ecef'; x.fillText(l, X(u), Y(v)+47); };
  btn(-.115,.062,'#ffb000','LIMIT'); btn(-.118,.018,'#18d46a','ASSIST'); btn(.115,.062,'#e8f1ff','WIPER'); btn(.118,.018,'#ff3326','RADIO');
  [['BRAKES',-.07],['POWER',0],['DIFF',.07]].forEach(([l, u], n) => {
    for (let i = 0; i < 11; i++) { const a = -2.3 + i*.46; x.strokeStyle = n === 1 ? `hsl(${150-i*3} 80% 55%)` : `hsl(${i*32} 85% 60%)`; x.lineWidth = 5; x.beginPath(); x.moveTo(X(u)+Math.sin(a)*34, Y(-.063)-Math.cos(a)*34); x.lineTo(X(u)+Math.sin(a)*43, Y(-.063)-Math.cos(a)*43); x.stroke(); }
    x.fillStyle = '#050607'; x.beginPath(); x.arc(X(u), Y(-.063), 29, 0, 7); x.fill(); x.strokeStyle = '#59616b'; x.lineWidth = 2; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(X(u), Y(-.063)); x.lineTo(X(u)+(n-1)*12, Y(-.063)-24); x.stroke(); x.fillStyle = '#e8ecef'; x.fillText(l, X(u), Y(-.063)+64);
  });
  const ft = new THREE.CanvasTexture(face); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
  const fp = add(new THREE.PlaneGeometry(1024/2700, 640/2700), new THREE.MeshBasicMaterial({ map: ft, transparent: true, color: 0x9a9a9a, depthWrite: false }), wheel); fp.position.set(0, -20/2700, .0015); fp.renderOrder = 2;
  const scr = document.createElement('canvas'); scr.width = 512; scr.height = 336; const st = new THREE.CanvasTexture(scr); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 8; st.generateMipmaps = false; st.minFilter = THREE.LinearFilter;
  const sp = add(new THREE.PlaneGeometry(.155, .1017), new THREE.MeshBasicMaterial({ map: st, color: 0xcccccc }), wheel); sp.position.set(0, .034, .003); sp.renderOrder = 3;
  for (const s of [1, -1]) {
    add(new THREE.CapsuleGeometry(.021, .1, 6, 14), m.rubber, wheel).position.set(s*.172, -.005, -.012);
    const hand = add(new THREE.SphereGeometry(1, 18, 14).scale(.036, .058, .05), glove, wheel); hand.position.set(s*.198, -.012, -.022);
    for (let i = 0; i < 4; i++) { const f = add(new THREE.CapsuleGeometry(.0125, .034, 4, 10), glove, wheel); f.position.set(s*.176, .03-i*.026, .008); f.rotation.z = Math.PI/2 + s*.12; }
    const th = add(new THREE.CapsuleGeometry(.0135, .04, 4, 10), glove, wheel); th.position.set(s*.155, .05, .012); th.rotation.z = s*1.0;
    add(rod([s*.31, -.17, .36], [s*.205, -.03, .0], .043), suit, wheel);
    add(rod([s*.225, -.055, .06], [s*.2, -.022, -.01], .038), glove, wheel);
  }
  wheel.position.set(0, .79, .2); wheel.rotation.order = 'YXZ'; wheel.rotation.set(-.32, Math.PI, 0);
  add(tube([[.52,.63,.12],[.45,.8,.5],[.25,.9,.78],[0,.925,.88],[-.25,.9,.78],[-.45,.8,.5],[-.52,.63,.12]], .0085, 60), m.carbon, g);
  // mirrors showing a real image of what is behind the car
  const mm = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [1, -1]) { const pg = new THREE.PlaneGeometry(.158, .058, 1, 1), u = pg.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (s > 0 ? 1 : .5) - .5*u.getX(i)); const p = add(pg, mm, g); p.rotation.y = Math.PI; p.position.set(s*.6, .77, .5945); }
  // cockpit sides
  for (const s of [1, -1]) add(tube([[s*.3,.68,.75],[s*.41,.7,.35],[s*.42,.72,-.1],[s*.36,.76,-.5]], .02, 24), m.carbon, g);
  g.visible = false;
  return { root: g, mm, wheel, screen: scr, tex: st };
}
