// Shared graphics tools: GLSL lighting and fog, textures, strips along the track, instancing.
import * as THREE from 'three';
import * as T from './track.js';
export const f = x => Number(x).toFixed(5);
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
const v3 = () => ({ value: new THREE.Vector3() });
export const shared = { uCam: v3(), uTime: { value: 0 }, uSun: v3(), uSunC: v3(), uSky: v3(), uGnd: v3(), uFogC: v3(), uFogS: v3(), uTop: v3(), uHor: v3(), uFogD: { value: .001 }, uLampI: { value: 1 }, tSh: { value: white }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 }, uTun: { value: new THREE.Vector2(-9, -9) }, uCloud: { value: .3 }, tN: { value: null } };
export const noShadow = white;
export const COMMON = () => `
uniform vec3 uCam,uSun,uSunC,uSky,uGnd,uFogC,uFogS,uTop,uHor; uniform float uTime,uFogD,uLampI,uShOn,uCloud; uniform sampler2D tSh,tN; uniform mat4 uShM; uniform vec2 uTun;
const float SP=${f(T.LAMP_SP)};
vec3 fogIt(vec3 c, vec3 w){ vec3 r=w-uCam; float d=length(r),q=d*uFogD; float a=exp(-q*q); float sa=pow(max(dot(r/max(d,.01),uSun),0.),7.); return mix(mix(uFogC,uFogS,sa),c,a); }
float lampE(float s,float t,float y){ if(uLampI<.01) return 0.; float k0=floor(s/SP+.5),e=0.; for(int i=-1;i<=1;i++){ float k=k0+float(i),sd=mod(k,2.)*2.-1.; vec3 d=vec3(s-k*SP,t-sd*${f(T.WALL-2)},max(8.5-y,1.)); float r=dot(d,d); e+=58./(r+8.);} return e*uLampI; }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float sh1(vec2 u,float z){ return step(z,dot(texture2D(tSh,u),(255./256.)/vec4(16777216.,65536.,256.,1.))); }
float shadowAt(vec3 w){ if(uShOn<.5) return 1.; vec4 p=uShM*vec4(w,1.); vec3 q=p.xyz/p.w; vec2 e=min(q.xy,1.-q.xy); float m=min(e.x,e.y); if(m<=0.||q.z>=1.) return 1.; float z=q.z-.0016,s=0.; const float o=.75/2048.; for(int i=0;i<8;i++){ float a=float(i)*2.4; s+=sh1(q.xy+vec2(cos(a),sin(a))*o*(.5+float(i)*.32),z); } return mix(1.,s/8.,smoothstep(0.,.06,m)); }
float tunAt(float s){ return clamp(min(s-uTun.x,uTun.y-s)/10.,0.,1.); }
vec3 lit(vec3 al,vec3 n,vec3 w){ float nl=max(dot(n,uSun),0.); return al*(uSunC*nl*(nl>0.?shadowAt(w):0.)+mix(uGnd,uSky,n.y*.5+.5)); }
vec3 skyRef(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uHor,uTop,pow(h,.42)); float s=max(dot(d,uSun),0.); return c+uSunC*(pow(s,8.)*.10+pow(s,90.)*.5); }`;
export const sm = (vs, fs, u = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: COMMON() + fs, uniforms: { ...shared, ...u }, ...o });
export const VS_ST = `attribute vec2 st; attribute vec3 lv; attribute float ry; varying vec2 vS; varying vec3 vL; varying vec3 vW; varying float vY; void main(){ vS=st; vL=lv; vW=position; vY=ry; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const VS_I = `varying vec3 vP,vN,vW,vT; varying vec2 vU; void main(){ vP=position; vU=uv; vT=vec3(1.); mat4 M=modelMatrix;
#ifdef USE_INSTANCING
M=modelMatrix*instanceMatrix;
#endif
#ifdef USE_INSTANCING_COLOR
vT=instanceColor;
#endif
vec4 w=M*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(M)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
export const HV = `varying vec3 vP,vN,vW,vT; varying vec2 vU;`;
export const canvasTex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = THREE.RepeatWrapping; return t; };
export const makeRnd = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
// strip along the track: cross-section [[t, y], ...], optionally only part of the lap
export function strip(profile, from = 0, to = T.N) {
  const pos = [], st = [], ix = [], lv = [], ry = [], n = profile.length, { N, DS } = T;
  for (let i = from; i <= to; i++) { const q = i % N; for (const [t, y] of profile) { pos.push(T.X[q] + T.TZ[q]*t, y + T.Y[q], T.Z[q] - T.TX[q]*t); st.push(i*DS, t); lv.push(T.LINE[q], T.V[q], T.K[q]); ry.push(y); } }
  for (let i = 0; i < to-from; i++) for (let j = 0; j < n-1; j++) { const a = i*n+j, b = a+1, c = a+n, d = c+1; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('st', new THREE.Float32BufferAttribute(st, 2)); g.setAttribute('lv', new THREE.Float32BufferAttribute(lv, 3)); g.setAttribute('ry', new THREE.Float32BufferAttribute(ry, 1)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
const D = new THREE.Object3D();
export const instancer = scene => (g, m, l) => { const o = new THREE.InstancedMesh(g, m, Math.max(1, l.length)); o.count = l.length; l.forEach((q, i) => { D.position.set(q.x, q.y || 0, q.z); D.rotation.set(q.rx || 0, q.h || 0, q.rz || 0, 'YXZ'); D.scale.set(q.sx || 1, q.sy || 1, q.sz || 1); D.updateMatrix(); o.setMatrixAt(i, D.matrix); if (q.c) o.setColorAt(i, q.c); }); o.frustumCulled = false; scene.add(o); return o; };
