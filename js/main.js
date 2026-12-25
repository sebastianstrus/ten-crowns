import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import * as T from './track.js';
const { outline } = T;
import { TRACKS } from './tracks.js';
import { noShadow } from './gfx.js';
import { makeCar, makeCockpit, setWeather } from './car.js';
import { makeWorld, Puffs, FinalShader, SceneShader } from './world.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b-a)*t;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a, b, k, dt) => mix(b, a, Math.exp(-k*dt));
const fmt = t => { const m = Math.floor(t/60), s = t - m*60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('mokranoc.'+k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('mokranoc.'+k, JSON.stringify(v)); } catch {} } };
await Promise.race([Promise.all(['500 20px Saira', '700 20px Saira', '800 20px Saira', 'italic 800 20px Saira'].map(f => document.fonts.load(f, 'Night Rain').catch(() => 0))), new Promise(r => setTimeout(r, 2500))]);

const opt = { laps: 3, level: 1, cam: 0, help: 0, ...store.get('opt', {}), help: 0, ...store.get('opt2', {}) };
const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0, .004);
const cam = new THREE.PerspectiveCamera(70, 1.6, .07, 5000), mcam = new THREE.PerspectiveCamera(); mcam.matrixAutoUpdate = false;
let world = null, th = TRACKS[0]; const puffs = new Puffs(scene), snd = new Sound();
// environment for paint reflections: city lights at night, the real sky of the track by day
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
function makeEnv() {
  const e = new THREE.Scene(); let rt;
  if (th.lamps) {
    const b = (w, h, d, x, y, z, c, k) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); o.position.set(x, y, z); e.add(o); };
    e.background = new THREE.Color(.012, .018, .028); if (th.stars) e.background.setRGB(.05, .045, .08);
    for (let i = -3; i <= 3; i++) b(1.6, .3, .6, i%2 ? 5 : -5, 7, i*6, th.lampWarm ? 0xffe2b8 : 0xcfe2ff, 30);
    for (const s of [1, -1]) { b(.3, 1.5, 34, s*11, 1.8, 0, th.neon ? (s > 0 ? 0xff3aa8 : 0x2ad4ff) : th.lampWarm ? 0xa06a38 : 0xffa550, th.lampWarm ? .5 : 1.6); b(.3, .12, 34, s*11, 3.2, 0, 0xe6f0ff, 7); }
    b(60, .1, 60, 0, -3, 0, th.lampWarm ? 0x3a2a18 : 0x0a0f16, 1);
    rt = pmrem.fromScene(e, .015); e.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  } else { const { sky } = world, p = sky.parent; e.add(sky); sky.material.uniforms.uEnv.value = 1; rt = pmrem.fromScene(e, .006, .1, 3000); sky.material.uniforms.uEnv.value = 0; p.add(sky); }
  scene.environment = rt.texture; envRT?.dispose(); envRT = rt;
}
const hemi = new THREE.HemisphereLight(0x9fb8dd, 0x1c1e22, .85); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 0), SR = 78; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 1, far: 620 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .02; scene.add(sun, sun.target);
const spot = () => { const l = new THREE.SpotLight(0xd5e4ff, 0, 70, 1.05, .7, 2); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 2; l.shadow.camera.far = 42; l.shadow.bias = -.0012; l.shadow.normalBias = .012; l.shadow.radius = 3; scene.add(l, l.target); return l; };
const key = spot(), key2 = spot(); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const DRIVERS = [['You', 0x0a5a3e, 0xe9efe9, '7', '#ffffff'], ['Carter', 0xe85e06, 0x15181c, '11', '#111111'], ['Hayes', 0xf06a08, 0x222222, '12', '#111111'], ['Sterling', 0x12347e, 0xffd21f, '24', '#ffffff'], ['Fox', 0xc4c9ce, 0xb3201a, '5', '#b3201a'], ['Reid', 0x9e1512, 0xffffff, '33', '#ffffff'], ['Brooks', 0x0e7f96, 0xf06a08, '48', '#ffffff'], ['Finch', 0xd9a909, 0x101010, '9', '#111111']];
const cars = DRIVERS.map(([name, color, helmet, num, fg], i) => { const m = makeCar({ color, helmet, num, fg, helm: i ? helmet : 0x0c5e43 }); scene.add(m.root); return { id: i, name, css: '#'+color.toString(16).padStart(6, '0'), m, spin: 0, steerV: 0, y: 0, sl: 0 }; });
const me = cars[0], cockpit = makeCockpit(); me.m.body.add(cockpit.root);

// ---------- state
let state = 'menu', auto = true, time = 0, raceT = 0, lightT = 0, holdT = 0, camMode = opt.cam, menuA = 0, msgT = 0, shake = 0, hit = 0, order = [...cars], finished = [], fade = 1;
const keys = {}, touch = { l: 0, r: 0, b: 0, e: 0, on: false };

function place(c, s, t, v = 0) {
  const q = T.at(s, t); Object.assign(c, { s, t, tT: t, v, x: q.x, z: q.z, y: q.y, sl: T.lerpAt(T.SL, s), h: q.h, vx: q.tx*v, vz: q.tz*v, yaw: 0, steer: 0, thr: 0, brk: 0, ers: 1, boost: false, lap: 0, lapStart: 0, last: 0, best: 0, done: 0, hint: T.project(q.x, q.z).i, slipV: 0, roll: 0, pitch: 0, av: v, hitT: 0, wrong: 0, lat: 0 });
}
function setup(race) {
  finished = []; raceT = 0; me.isAuto = !race;
  const lv = [[.74, .82], [.83, .92], [.93, 1.0]][opt.level];
  cars.forEach((c, i) => {
    const slot = race ? (i === 0 ? 7 : i-1) : i; // the player starts last
    place(c, race ? -11.4 - slot*8 : 40 + (7-i)*15 + (i ? 0 : 6), race ? (slot % 2 ? 2.6 : -2.6) : T.lerpAt(T.LINE, 40+(7-i)*15), race ? 0 : 45);
    c.skill = i ? mix(lv[1], lv[0], (i-1)/6) : .9; c.phase = i*1.7;
  });
  updateOrder();
}
const vMaxTurn = v => Math.min(v*.17, 1.05, (T.GRIP0 + T.GRIPV*v*v)/Math.max(v, 5)); // maximum yaw rate
const gearOf = v => { const k = v*3.6, g = [0, 75, 115, 155, 195, 235, 272, 300]; let i = 7; while (k < g[i]) i--; return i+1; };
const rpmOf = c => { const g = [0, 75, 115, 155, 195, 235, 272, 300, 330], k = c.v*3.6, i = gearOf(c.v)-1; return state === 'grid' && c === me ? 5200 + (keys.up || touch.on ? 4300 : 0) + Math.random()*250 : 5600 + 6200*clamp((k-g[i])/(g[i+1]-g[i]), 0, 1); };

// ---------- player physics
function drivePlayer(c, dt) {
  const V = s => T.lerpAt(T.V, s); let st, th, br, bo;
  const K = T.lerpAt(T.K, c.s + c.v*.12);
  if (c.isAuto) {
    const L = 9 + c.v*.42, q = T.at(c.s + L, T.lerpAt(T.LINE, c.s + L)), al = wrapA(Math.atan2(q.x-c.x, q.z-c.z) - c.h);
    st = clamp(2*Math.sin(al)/L*c.v/Math.max(vMaxTurn(c.v), .01), -1, 1); const vt = V(c.s + 6)*.93; th = c.v < vt ? 1 : 0; br = c.v > vt + 1.5 ? 1 : 0; bo = false;
    if (state === 'done') { th *= c.v < 45 ? 1 : 0; }
  } else {
    st = (keys.left ? 1 : 0) - (keys.right ? 1 : 0) + touch.l - touch.r; th = keys.up || (touch.on && !touch.b) ? 1 : 0; br = keys.down || touch.b ? 1 : 0; bo = !!(keys.boost || touch.e);
    st = clamp(st, -1, 1);
    if (opt.help) {
      const vt = V(c.s + c.v*.1)*1.03; if (c.v > vt) { th = 0; br = Math.max(br, clamp((c.v-vt)/3, 0, 1)); bo = false; }
      // the key sets an angle relative to the track; the car holds the corner by itself, straightens up and eases off near the barrier
      const err = wrapA(T.at(c.s+3).h - c.h);
      if (Math.abs(err) < 1.7 && c.v > 3) { const room = clamp((Math.min(T.WALL - 1.25, T.HALF + 1.35) - c.t*Math.sign(st || 1))/2.2, 0, 1), A = clamp(9.5/c.v, .1, .42)*room; st = clamp((K*c.v + (err + st*A)*3.6)/Math.max(vMaxTurn(c.v), .05), -1, 1); }
    }
  }
  if (state === 'grid') { th = br = 0; bo = false; }
  c.steer = damp(c.steer, st, Math.abs(st) > Math.abs(c.steer) ? 7 : 11, dt); c.thr = damp(c.thr, th, 12, dt); c.brk = damp(c.brk, br, 16, dt);
  c.boost = bo && c.ers > .02 && c.thr > .5; c.ers = clamp(c.ers + (c.boost ? -.17 : c.brk*.09 + .012)*dt, 0, 1);
  const fx = Math.sin(c.h), fz = Math.cos(c.h); let vf = c.vx*fx + c.vz*fz, vl = c.vx*fz - c.vz*fx;
  // slides: throttle in a corner and hard braking loosen the rear, more so in the wet
  const load = Math.abs(c.steer)*(c.thr*.5 + c.brk*.7 + (c.boost ? .6 : 0)); const off = Math.abs(c.t) > T.HALF + 1.1 && T.WALL > T.HALF + 3.5 ? 1 : 0; c.off = off; const grip = mix(9, opt.help || c.isAuto ? 6 : th.wet ? 3.4 : 4.6, clamp(load, 0, 1))*(off ? .55 : 1);
  c.yaw = damp(c.yaw, c.steer*vMaxTurn(Math.abs(vf))*(vf < -.5 ? -1 : 1)*(off ? .72 : 1), 8, dt); c.h += c.yaw*dt;
  let draft = 0; for (const o of cars) if (o !== c) { const d = gap(o.s, c.s); if (d > 5 && d < 34 && Math.abs(o.t-c.t) < 2) draft = Math.max(draft, 1-d/34); }
  const acc = c.thr*Math.min(12.5, 540/Math.max(vf, 12)) * (1 + (c.boost ? .42 : 0)) - vf*Math.abs(vf)*(.00083 - draft*.00025) - .25*Math.sign(vf) - 8*c.sl - (off ? vf*.16 : 0);
  vf += acc*dt; if (c.brk > .02) { if (vf > .4) vf = Math.max(0, vf - c.brk*(17 + .0032*vf*vf)*dt); else if (!c.isAuto && keys.down) vf = Math.max(-7, vf - 6*dt); }
  vf -= Math.abs(c.yaw)*Math.abs(vf)*.035*dt; if (Math.abs(vf) < .25 && !c.thr) vf = 0;
  const nfx = Math.sin(c.h), nfz = Math.cos(c.h), px = fx*vf + fz*vl, pz = fz*vf - fx*vl; // vector from before the rotation
  vf = (px*nfx + pz*nfz); vl = (px*nfz - pz*nfx)*Math.exp(-grip*dt); c.slipV = Math.abs(vl);
  vf = Math.sign(vf)*Math.hypot(vf, 0);
  c.vx = nfx*vf + nfz*vl; c.vz = nfz*vf - nfx*vl; c.x += c.vx*dt; c.z += c.vz*dt; c.av = acc - c.brk*20; c.v = Math.max(0, vf);
  const p = T.project(c.x, c.z, c.hint); c.hint = p.i; const base = c.s; let ns = Math.round((base - p.s)/T.LEN)*T.LEN + p.s; c.s = ns; c.t = p.t; c.y = T.lerpAt(T.Y, ns); c.sl = T.lerpAt(T.SL, ns);
  // walls
  const lim = T.WALL - 1.0;
  if (Math.abs(c.t) > lim) {
    const sg = Math.sign(c.t), q = T.at(c.s, sg*lim), vt = c.vx*q.tx + c.vz*q.tz, vn = (c.vx*q.tz - c.vz*q.tx)*sg; c.x = q.x; c.z = q.z; c.t = sg*lim;
    if (vn > 0) { const im = vn/14, keep = 1 - clamp(im*.5, .004, .55), nv = -vn*.28*sg; c.vx = q.tx*vt*keep + q.tz*nv; c.vz = q.tz*vt*keep - q.tx*nv; const dh = wrapA(q.h - c.h); if (Math.abs(dh) < 1.5) c.h += dh*clamp(.12 + im*.5, 0, .7);
      if (vn > 1.2 && time - c.hitT > .15) { c.hitT = time; bump(c, im, sg); } if (Math.random() < .5 && vt > 12) spark(c, sg, 2); }
  }
  c.wrong = Math.cos(wrapA(c.h - T.at(c.s).h)) < -.2 && c.v > 3 ? c.wrong + dt : 0;
}
function spark(c, sg, n) { const q = T.at(c.s, sg*(T.WALL-.1)); for (let i = 0; i < n; i++) puffs.add(q.x, q.y + .3 + Math.random()*.4, q.z, c.vx*.6 + (Math.random()-.5)*8, Math.random()*5, c.vz*.6 + (Math.random()-.5)*8, .035 + Math.random()*.03, 1, .3 + Math.random()*.5, 1, q.y); }
function bump(c, p, sg) { if (c !== me || state === 'menu') return; shake = Math.min(1, shake + p*.9 + .15); hit = Math.min(1, hit + p); snd.hit(clamp(p, 0, .8)); spark(c, sg, 14); }
const gap = (a, b) => { let d = (a-b) % T.LEN; if (d > T.LEN/2) d -= T.LEN; if (d < -T.LEN/2) d += T.LEN; return d; };

function driveAI(c, dt) {
  const line = T.lerpAt(T.LINE, c.s + 10), rubber = state === 'race' && !me.done ? clamp((me.s - c.s)/450, -.13, .04) : 0;
  let vt = T.lerpAt(T.V, c.s + 5)*(c.skill + rubber + .012*Math.sin(time*.4 + c.phase)), want = line;
  if (c.done) vt = Math.min(vt, 40);
  for (const o of cars) if (o !== c) {
    const d = gap(o.s, c.s), dv = c.v - o.v, lat = o.t - c.t;
    if (d > 0 && d < 10 + Math.max(dv, 0)*1.6 && Math.abs(o.t - want) < 2.4) { const L = o.t + 2.7, R = o.t - 2.7; want = L > T.HALF-.8 ? R : R < .8-T.HALF ? L : Math.abs(L-c.t) < Math.abs(R-c.t) ? L : R; }
    if (d > 0 && d < 7.5 && Math.abs(lat) < 2.0) vt = Math.min(vt, o.v - (6.5-d)*1.2);
    if (Math.abs(d) < 6 && Math.abs(lat) < 2.6 && Math.abs(lat) > .01) want = c.t - Math.sign(lat)*(2.8 - Math.abs(lat));
  }
  if (state === 'grid') { vt = 0; want = c.t; }
  const a = clamp((vt-c.v)*3, -24, Math.min(11.6, 540/Math.max(c.v, 12) - c.v*c.v*.00075 - 8*c.sl)); c.v = Math.max(0, c.v + a*dt); c.av = a; c.brk = a < -4 ? 1 : 0; c.thr = a > 1 ? 1 : 0;
  c.tT = damp(c.tT, clamp(want, .7-T.HALF, T.HALF-.7), 2.2, dt); const ml = Math.min(5, c.v*.12)*dt, dtv = clamp((c.tT-c.t)*4*dt, -ml, ml); c.t += dtv; c.lat = damp(c.lat, dtv/dt, 6, dt);
  c.s += c.v*dt/(1 - clamp(c.t*T.lerpAt(T.K, c.s), -.3, .3));
  const q = T.at(c.s, c.t); c.x = q.x; c.z = q.z; c.y = q.y; c.sl = T.lerpAt(T.SL, c.s); const h = q.h + Math.atan2(c.lat, Math.max(c.v, 6)); c.yaw = damp(c.yaw, wrapA(h-c.h)/dt, 10, dt); c.h = h; c.vx = Math.sin(h)*c.v; c.vz = Math.cos(h)*c.v; c.slipV = 0;
  c.steer = clamp(c.yaw/Math.max(vMaxTurn(c.v), .1), -1, 1);
}
function collide() {
  for (let i = 0; i < cars.length; i++) for (let j = i+1; j < cars.length; j++) {
    const a = cars[i], b = cars[j], ds = gap(b.s, a.s), dl = b.t - a.t; if (Math.abs(ds) > 5.3 || Math.abs(dl) > 1.95) continue;
    const pl = 1.95 - Math.abs(dl), ps = 5.3 - Math.abs(ds), sg = Math.sign(dl) || 1;
    if (pl < ps*.6) { move(a, 0, -sg*pl*.5); move(b, 0, sg*pl*.5); if (a === me) { const q = T.at(a.s), rel = 2.2; a.vx -= q.tz*sg*rel*.5; a.vz += q.tx*sg*rel*.5; if (time - a.hitT > .5) { a.hitT = time; bump(a, .16, sg); } } }
    else { const sf = Math.sign(ds) || 1, f = sf > 0 ? b : a, r = sf > 0 ? a : b, dv = r.v - f.v; move(a, -sf*ps*.5, 0); move(b, sf*ps*.5, 0); if (dv > 0) { setV(r, r.v - dv*.75); setV(f, f.v + dv*.45); if ((a === me) && time - a.hitT > .25) { a.hitT = time; bump(a, dv/18, 1); } } }
  }
}
function move(c, ds, dt) { if (c === me) { const q = T.at(c.s); c.x += q.tx*ds + q.tz*dt; c.z += q.tz*ds - q.tx*dt; } else { c.t = clamp(c.t+dt, 1.2-T.WALL, T.WALL-1.2); } c.s += ds; if (c === me) c.t += dt; }
function setV(c, v) { v = Math.max(0, v); if (c === me && c.v > .5) { c.vx *= v/c.v; c.vz *= v/c.v; } else if (c === me) { c.vx = Math.sin(c.h)*v; c.vz = Math.cos(c.h)*v; } c.v = v; }

function updateOrder() { order = [...cars].sort((a, b) => (a.done && b.done) ? a.done-b.done : a.done ? -1 : b.done ? 1 : b.s-a.s); }
function laps(c) {
  if (state !== 'race' && state !== 'done') return; const l = Math.floor(c.s/T.LEN) + 1;
  if (l > c.lap) {
    if (c.lap > 0 && !c.done) { c.last = raceT - c.lapStart; if (!c.best || c.last < c.best) c.best = c.last;
      if (c === me && l <= opt.laps) { const rec = bestOf(th.id); if (!rec || c.last < rec) { setBest(th.id, c.last); say('Track record ' + fmt(c.last)); } else say(l === opt.laps ? 'Final lap' : fmt(c.last)); }
    }
    c.lap = l; c.lapStart = raceT; if (l > opt.laps && !c.done) { c.done = raceT; finished.push(c); if (c === me) finish(); }
  }
}
function finish() { state = 'done'; me.isAuto = true; updateOrder(); const rec = bestOf(th.id); if (!rec || me.best < rec) setBest(th.id, me.best); const p = finished.length; if (p === 1) winTrack(); snd.beep(880, .5); say(p === 1 ? 'You win!' : 'Finish!'); setTimeout(() => { if (state === 'done') showEnd(p); }, 2600); }
// ---------- championship: winning on every track completes the game
const career = { won: {}, crowned: false, ...store.get('career', {}) }, bests = store.get('bests', {}); if (!bests.nightrain && store.get('best2', 0)) bests.nightrain = store.get('best2', 0);
const bestOf = id => bests[id] || 0, setBest = (id, t) => { bests[id] = t; store.set('bests', bests); }, wins = () => TRACKS.filter(t => career.won[t.id] != null).length, LEVELS = ['Relaxed', 'Fast', 'Ruthless'];
let crownNow = false;
function winTrack() { career.won[th.id] = Math.max(career.won[th.id] ?? 0, opt.level); if (wins() === TRACKS.length && !career.crowned) { career.crowned = true; crownNow = true; } store.set('career', career); }
const nextTrack = () => { const i = TRACKS.indexOf(th); for (let k = 1; k <= TRACKS.length; k++) { const t = TRACKS[(i+k) % TRACKS.length]; if (career.won[t.id] == null) return t; } return TRACKS[(i+1) % TRACKS.length]; };
function showEnd(p) {
  $('eT').textContent = p === 1 ? 'You won ' + th.name : `You finished ${p}${['', 'st', 'nd', 'rd'][p] || 'th'}`; $('eS').textContent = (p === 1 ? `${wins()} of ${TRACKS.length} races won. ` : 'Win this race to complete the track. ') + `Best lap ${fmt(me.best)}, record ${fmt(bestOf(th.id) || me.best)}.`;
  const nx = p === 1 ? nextTrack() : null; $('next').hidden = !nx; if (nx) $('next').textContent = crownNow ? 'Collect the trophy' : 'Next: ' + nx.name; $('again2').className = nx ? '' : 'big';
  $('eB').replaceChildren(...order.map((c, i) => { const r = document.createElement('tr'); if (c === me) r.className = 'me'; [i+1, c.name, c.done ? (i ? '+' + (c.done - order[0].done).toFixed(2) + ' s' : fmt(c.done)) : 'on track'].forEach(x => r.insertCell().textContent = x); return r; }));
  $('end').hidden = false; $('hud').hidden = true; $('touch').hidden = true; (nx ? $('next') : $('again2')).focus();
}

// ---------- simulation step
function step(dt) {
  time += dt;
  if (state === 'grid') {
    const b = Math.floor(lightT/.85); lightT += dt; const a = Math.min(5, Math.floor(lightT/.85)); if (a > b && a <= 5) { lights(a); snd.beep(440); }
    if (lightT > 5*.85 + holdT) { state = 'race'; lights(0); snd.beep(880, .45); say('Go!'); }
  } else if (state === 'race' || state === 'done') raceT += dt;
  for (const c of cars) c === me ? drivePlayer(c, dt) : driveAI(c, dt);
  collide(); cars.forEach(laps); updateOrder();
  for (const c of cars) {
    c.spin += c.v/.36*dt; c.roll = damp(c.roll, clamp(-c.yaw*c.v*.0011, -.04, .04), 7, dt); c.pitch = damp(c.pitch, clamp(-c.av*.0011, -.02, .028), 7, dt); c.steerV = damp(c.steerV, c.steer*clamp(.36 - c.v*.0032, .07, .36), 14, dt);
    // spray from the wheels
    const dx = c.x-cam.position.x, dz = c.z-cam.position.z; if (c.v > 9 && dx*dx+dz*dz < 170*170) {
      const own = c === me && state !== 'menu' && camMode < 2, loose = Math.abs(c.t) > T.HALF+.9 && T.WALL > T.HALF+3.5 ? 1 : 0, k = th.wet ? 1 : loose ? .8 : th.snowy ? .28 : c.slipV > 2.2 ? .5 : 0; if (!k) continue; const rate = c.v*k*(own ? .25 : c === me ? .75 : 1.15)*dt; let n = Math.floor(rate + Math.random()); const fx = Math.sin(c.h), fz = Math.cos(c.h);
      while (n-- > 0) { const sd = Math.random() < .5 ? .8 : -.8, r = Math.random; puffs.add(c.x - fx*2.2 + fz*sd, c.y + .35 + r()*.35, c.z - fz*2.2 - fx*sd, c.vx*.42 + (r()-.5)*4, 1.2 + r()*c.v*.045, c.vz*.42 + (r()-.5)*4, .55 + r()*.5, clamp(c.v/75, .12, 1)*(c === me ? .15 : .24)*(th.wet ? (th.city ? 1 : .55) : 1.2), .5 + r()*.75); }
    }
  }
  puffs.update(dt); shake = damp(shake, 0, 5, dt); hit = damp(hit, 0, 5, dt); if (msgT > 0 && (msgT -= dt) <= 0) $('msg').className = '';
  world.rainU.uOff.value.addScaledVector(RAINV, dt);
}
const RAINV = new THREE.Vector3(2.2, -15, 1.2);
function lights(n) { world.startLights.forEach((m, i) => i < n ? m.color.setRGB(9, .35, .12) : m.color.setRGB(.05, .008, .008)); }
function say(t) { $('msg').textContent = t; $('msg').className = 'on'; msgT = 2.2; }

// ---------- rendering
const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
const srt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
const rear = new THREE.WebGLRenderTarget(640, 118, { type: THREE.HalfFloatType, samples: 4 }), rcam = new THREE.PerspectiveCamera(15, 640/118, .2, 900); cockpit.mm.map = rear.texture;
const sp = new ShaderPass(SceneShader), U = sp.uniforms; U.tS.value = srt.texture; U.tZ.value = srt.depthTexture; comp.addPass(sp); const PV = new THREE.Matrix4(), prevPV = new THREE.Matrix4();
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .5, .7, .95); comp.addPass(bloom); const fin = new ShaderPass(FinalShader); comp.addPass(fin);
const mrt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); 
let qual = 1, W = 0, H = 0;
function resize() {
  W = innerWidth || 1; H = innerHeight || 1; const pr = Math.min(devicePixelRatio || 1, 2, 1900/Math.max(W, 1) * 1.0 > 1 ? 2 : 1.25)*qual; const pw = Math.min(pr, Math.sqrt(2.6e6*qual/(W*H)));
  renderer.setPixelRatio(pw); renderer.setSize(W, H, false); comp.setPixelRatio(pw); comp.setSize(W, H); const a = Math.floor(W*pw), b = Math.floor(H*pw); srt.setSize(a, b);
  const mr = th.mirror ? 1 : 0; mrt.setSize(mr ? Math.max(2, a >> 1) : 2, mr ? Math.max(2, b >> 1) : 2); puffs.uH.value = b*.8; if (world) { world.roadU.uRes.value.set(a, b); world.glowH.value = b*.8; } fin.uniforms.uAsp.value = W/H;
}
addEventListener('resize', resize);
const fxOn = v => { if (!world.fx) return false; const o = world.fx.visible; world.fx.visible = v; return o; };
const FLIP = new THREE.Matrix4().makeScale(1, -1, 1), FX = new THREE.Matrix4().makeScale(-1, 1, 1);
function mirror() {
  const vis = world.mirrorHide.map(o => o.visible); world.mirrorHide.forEach(o => o.visible = false); const ck = cockpit.root.visible; cockpit.root.visible = false; if (ck) me.m.driver.visible = true; cars.forEach(c => c.m.shadow.visible = false);
  mcam.matrixWorld.copy(FLIP).multiply(cam.matrixWorld).multiply(FX); mcam.matrix.copy(mcam.matrixWorld); mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert(); mcam.matrixWorldAutoUpdate = false; mcam.projectionMatrix.copy(cam.projectionMatrix); mcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
  world.shared.uCam.value.set(cam.position.x, -cam.position.y, cam.position.z); renderer.setRenderTarget(mrt); renderer.clear(); renderer.render(scene, mcam); renderer.setRenderTarget(null);
  world.mirrorHide.forEach((o, i) => o.visible = vis[i]); cockpit.root.visible = ck; if (ck) me.m.driver.visible = false; cars.forEach(c => c.m.shadow.visible = true); world.shared.uCam.value.copy(cam.position);
}
function rearView() {
  const fx = Math.sin(me.h), fz = Math.cos(me.h); rcam.position.set(me.x - fx*.6, me.y + 1.0, me.z - fz*.6); rcam.lookAt(me.x - fx*20, mix(me.y - me.sl*20, T.lerpAt(T.Y, me.s-20), .5) + .75, me.z - fz*20); rcam.updateMatrixWorld();
  me.m.root.visible = false; world.roadU.uNoR.value = 1; world.shared.uCam.value.copy(rcam.position); const ra = fxOn(false); renderer.setRenderTarget(rear); renderer.clear(); renderer.render(scene, rcam); renderer.setRenderTarget(null); fxOn(ra); me.m.root.visible = true; world.roadU.uNoR.value = 0; world.shared.uCam.value.copy(cam.position);
}
let fr = 0, pDt = 1/60, fresh = true;
function draw(dt) {
  for (const c of cars) { const n = c === me || (c.x-me.x)**2 + (c.z-me.z)**2 < (sun.castShadow ? 8000 : 200); if (c.near !== n) { c.near = n; c.m.root.traverse(o => { if (o.isMesh && o !== c.m.shadow) o.castShadow = n; }); } }
  world.shared.uCam.value.copy(cam.position); if (th.mirror) mirror(); renderer.shadowMap.autoUpdate = false; if (cockpit.root.visible && fr++ % 2 === 0) rearView(); if (!th.mirror) renderer.shadowMap.autoUpdate = true; if (sun.castShadow && sun.shadow.map) { const s = world.shared; s.tSh.value = sun.shadow.map.texture; s.uShM.value.copy(sun.shadow.matrix); s.uShOn.value = 1; }
  renderer.setRenderTarget(srt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = true;
  PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (fresh) { prevPV.copy(PV); fresh = false; } U.uInv.value.copy(PV).invert(); U.uPrev.value.copy(prevPV); if (!paused) prevPV.copy(PV);
  U.uCam.value.copy(cam.position); U.uDt.value = dt; U.uK.value = paused || dt <= 0 ? 0 : Math.min(1, .015/dt)*(state === 'menu' ? .3 : 1); cars.forEach((c, i) => { U.uCar.value[i].set(c.x, c.z, Math.sin(c.h), Math.cos(c.h)); U.uVel.value[i].set(c.vx, c.vz); U.uCY.value[i].set(c.y, c.sl); });
  { const s = world.shared.uSun.value; tmp.copy(cam.position).addScaledVector(s, 1000).applyMatrix4(PV); const front = camF.set(0, 0, -1).applyQuaternion(cam.quaternion).dot(s) > .1; U.uSunP.value.set(tmp.x*.5+.5, tmp.y*.5+.5, front && !th.wet && !th.lamps ? 1 : 0); U.uSunC.value.copy(world.shared.uSunC.value); }
  const d = l => (l.x-cam.position.x)**2 + (l.z-cam.position.z)**2; if (th.lamps) [...world.lamps].sort((a, b) => d(a)-d(b)).slice(0, 10).forEach((l, i) => U.uL.value[i].set(l.x, 8.5+l.y, l.z, l.warm));
  comp.render();
}
const shR = new THREE.Vector3(), shU = new THREE.Vector3(), cp = new THREE.Vector3(), cl = new THREE.Vector3(), tmp = new THREE.Vector3(), lastCam = new THREE.Vector3(), camV = new THREE.Vector3(), camF = new THREE.Vector3(); let snap = true, camH = 0, lastShot = -1;
function pose(dt) {
  for (const c of cars) {
    const r = c.m.root; r.position.set(c.x, c.y, c.z); r.rotation.set(-Math.atan(c.sl)*Math.cos(wrapA(c.h - T.at(c.s).h)), c.h, 0, 'YXZ'); const sl = Math.sin(time*61 + c.phase*9)*.0016*clamp(c.v/50, 0, 1); c.m.body.position.y = sl; c.m.body.rotation.set(c.pitch, 0, c.roll);
    for (const w of c.m.wheels) { if (w.front) w.piv.rotation.y = c.steerV; w.sp.rotation.x = c.spin; }
    const bl = c.brk > .3 ? 1 : (Math.floor(time*4 + c.phase) % 2 ? .75 : .06); c.m.lm.color.setRGB(9*bl, .5*bl, .22*bl);
  }
  const racing = state !== 'menu', cm = racing ? (state === 'done' ? 3 : camMode) : 4; cockpit.root.visible = cm === 0; me.m.driver.visible = cm !== 0;
  const fx = Math.sin(me.h), fz = Math.cos(me.h), L = (x, y, z) => { me.m.root.updateMatrixWorld(); return tmp.set(x, y, z).applyMatrix4(me.m.root.matrixWorld); }, port = W/H < 1; let fov = 68;
  if (cm === 0 || cm === 1) {
    camH = snap ? me.h : me.h; const e = me.yaw*(cm ? .1 : .16); cam.position.copy(L(0, cm ? 1.24 : .985, cm ? -.52 : -.27)); const j = (Math.sin(time*47)*.6 + Math.sin(time*71))*.0011*me.v/60; cam.position.y += j;
    cl.set(cam.position.x + Math.sin(me.h+e)*20, cam.position.y - (cm ? 3.9 : 1.75) + me.pitch*20 + me.sl*20, cam.position.z + Math.cos(me.h+e)*20); fov = (cm ? 70 : 68) + me.v*.11 + (me.boost ? 3 : 0); if (port) fov = 88;
  } else if (cm === 2) {
    camH = snap ? me.h : camH + wrapA(Math.atan2(me.vx, me.vz)*(me.v > 4 ? 1 : 0) + (me.v > 4 ? 0 : me.h) - camH)*(1-Math.exp(-7*dt)); const d = 5.9 + me.v*.012; cam.position.set(me.x - Math.sin(camH)*d, mix(me.y - me.sl*d, T.lerpAt(T.Y, me.s-d), .5) + 1.95, me.z - Math.cos(camH)*d); cl.set(me.x + Math.sin(camH)*7, me.y + me.sl*7 + .95, me.z + Math.cos(camH)*7); fov = 58 + me.v*.17 + (me.boost ? 4 : 0); if (port) fov += 14;
  } else {
    // showcase camera: a run ahead of the cars, alternating with a flight over the track in the menu
    const f = cm === 4 ? cars[0] : me, W1 = Math.min(T.HALF-.9, 7.5); menuA += dt; const shot = cm === 4 ? Math.floor(menuA/9) % 2 : 1; if (shot !== lastShot) { lastShot = shot; snap = true; }
    if (shot === 0) { const u = (menuA % 9)/9, q = T.at(f.s - 30 + u*14, Math.sin(menuA*.12)*T.HALF*.7); cam.position.set(q.x, q.y + (T.inTun(q.s ?? f.s-24) || T.inTun(f.s) ? 3.6 : 10 + 5*Math.sin(menuA*.2)), q.z); const a = T.at(f.s + 42, 0); cl.set(a.x, a.y + 2.5, a.z); fov = port ? 74 : 58; }
    else { const q = T.at(f.s + 9 + Math.sin(menuA*.21)*4, clamp(f.t + (cm === 4 ? (port ? 0 : -1) : 1)*3.1, -W1, W1)); cam.position.set(q.x, q.y + .75 + .35*Math.sin(menuA*.3), q.z); const a = T.at(f.s - 3, f.t + (cm === 4 && !port ? 2.3 : 0)); cl.set(a.x, a.y + .75, a.z); fov = port ? 62 : 46; }
  }
  const n = me.v/86; if (cm < 3) { cam.position.x += (Math.random()-.5)*shake*.09; cam.position.y += (Math.random()-.5)*shake*.09; cl.y += (Math.random()-.5)*(shake*1.1); }
  cam.fov = snap ? fov : damp(cam.fov, fov, 5, dt); cam.aspect = W/H; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(cl); if (cm === 0) cam.rotateZ(clamp(me.yaw*.02, -.03, .03)); cam.updateMatrixWorld();
  if (snap || dt <= 0) { camV.set(0, 0, 0); fresh = true; } else camV.copy(cam.position).sub(lastCam).divideScalar(dt).clampLength(0, 90); lastCam.copy(cam.position); snap = false;
  world.rainU.uVel.value.copy(RAINV).sub(camV); world.roadU.uPS.value = ((me.s % T.LEN)+T.LEN)%T.LEN; world.roadU.uPV.value = me.v; world.roadU.uLine.value = racing && state !== 'done' && opt.help ? 1 : 0;
  // light from the nearest lamps slides across the paint
  const k = me.s/T.LAMP_SP, k0 = Math.floor(k), g = i => world.lamps[((i%T.LAMPS)+T.LAMPS)%T.LAMPS], w = k-k0; [[key, g(k0 + (k0%2 ? 1 : 0)), k0%2 ? w : 1], [key2, g(k0 + (k0%2 ? 0 : 1)), k0%2 ? 1 : w]].forEach(([l, p]) => { l.position.set(p.x, 8.4+p.y, p.z); l.target.position.set(me.x, me.y+.4, me.z); l.target.updateMatrixWorld(); l.intensity = th.lamps ? 300 : 0; });
  if (sun.castShadow) { const s = world.shared.uSun.value, st = 2*SR/2048, a = camF.set(0, 0, -1).applyQuaternion(cam.quaternion); a.y = 0; a.normalize(); cp.copy(cam.position).addScaledVector(a, 48); cp.y = me.y;
    // the shadow map centre moves in whole pixels so that shadow edges do not shimmer
    shR.set(0, 1, 0).cross(s).normalize(); shU.copy(s).cross(shR); const u = cp.dot(shR), v = cp.dot(shU); cp.addScaledVector(shR, Math.round(u/st)*st - u).addScaledVector(shU, Math.round(v/st)*st - v); sun.position.copy(cp).addScaledVector(s, 300); sun.target.position.copy(cp); sun.target.updateMatrixWorld(); sun.updateMatrixWorld(); }
  const F = fin.uniforms; F.uT.value = time; F.uSpd.value = racing ? me.boost ? .22 : 0 : 0; F.uCock.value = cm === 0 || cm === 1 ? 1 : 0; const tn = T.inTun(me.s); tunE = damp(tunE, tn, 2.5, dt); F.uExp.value = th.exp*(1 + .35*tunE); if (world.fx) world.fx.visible = tn < .5; F.uLens.value = !th.wet ? 0 : cm === 4 ? .5 : 1; F.uHit.value = hit; fade = damp(fade, 0, 3, dt); F.uFade.value = fade; world.shared.uTime.value = time % 1000;
  if (cm === 0) { cockpit.wheel.rotation.set(-.32, Math.PI, 0); cockpit.wheel.rotateZ(clamp(me.steerV*3.6 + me.steer*.22, -.62, .62)); }
}
let scrT = 0, tunE = 0;
function drawScreen() {
  const x = cockpit.screen.getContext('2d'), R = (a, b, c, d, f) => { x.fillStyle = f; x.fillRect(a, b, c, d); }, t = (s, a, b, z, f = '#fff', al = 'center') => { x.fillStyle = f; x.font = `800 ${z}px Saira, Arial`; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(s, a, b); };
  R(0, 0, 512, 336, '#020403'); const r = (rpmOf(me)-6500)/5000; for (let i = 0; i < 12; i++) { x.fillStyle = r*12 > i ? (i < 5 ? '#1dff6a' : i < 9 ? '#ff3020' : '#7db4ff') : '#1a2024'; x.beginPath(); x.arc(50 + i*37.5, 22, 12, 0, 7); x.fill(); }
  t('ENERGY', 14, 62, 19, '#b9c5c9', 'left'); R(112, 53, 320, 18, '#17211d'); R(112, 53, 320*me.ers, 18, me.boost ? '#ffb020' : '#18d46a'); t(Math.round(me.ers*100)+'%', 498, 62, 20, '#fff', 'right');
  t(Math.round(me.v*3.6), 92, 140, 76); t('km/h', 92, 190, 22, '#b9c5c9'); t(me.v < .5 ? 'N' : gearOf(me.v), 246, 146, 142);
  const h = me.v*.25 + me.brk*9; [[330, 86, 71], [418, 86, 73], [330, 146, 79], [418, 146, 82]].forEach(([a, b, v], i) => { const q = Math.round(v + h*.6 + Math.sin(time*.3 + i)*2); R(a, b, 82, 54, q > 93 ? '#f0a020' : '#159c50'); t(q+'°', a+41, b+29, 32, q > 93 ? '#1a0f00' : '#fff'); });
  t('BRK 58%', 14, 236, 24, '#fff', 'left'); t('PWR ' + (me.boost ? '9' : '5'), 246, 236, 24); t('DIFF 3', 498, 236, 24, '#fff', 'right');
  R(10, 262, 150, 62, '#12305c'); t(th.wet ? 'WET' : th.snowy ? 'COLD' : 'DRY', 85, 294, 28, '#bfe0ff'); R(172, 262, 158, 62, '#20262b'); t(`P${order.indexOf(me)+1}  ${clamp(me.lap, 1, opt.laps)}/${opt.laps}`, 251, 294, 30); R(342, 262, 160, 62, opt.help ? '#18d46a' : '#2a1512'); t('ASSIST', 422, 294, 30, opt.help ? '#02140a' : '#7e5a55'); cockpit.tex.needsUpdate = true;
}

// ---------- interface
const rows = cars.map(() => { const l = document.createElement('li'); l.innerHTML = '<b></b><i style="font-style:normal"></i><span></span>'; $('board').append(l); return l; });
const map = $('map').getContext('2d'); let bx = [0, 1, 0, 1], ms = 1; const mx = x => 12 + (x-bx[0])*ms, mz = z => 12 + (z-bx[2])*ms;
let hudT = 0, wasSlow = 0;
function hud() {
  const p = order.indexOf(me); $('pPos').textContent = p+1; $('pLap').textContent = `${clamp(me.lap, 1, opt.laps)}/${opt.laps}`; $('pTime').textContent = fmt(state === 'grid' ? 0 : raceT - me.lapStart); $('pBest').textContent = me.best ? 'Best ' + fmt(me.best) : '';
  $('pSpd').textContent = Math.round(me.v*3.6); $('pGear').textContent = me.v < .5 ? 'N' : gearOf(me.v); $('ersF').style.transform = `scaleX(${me.ers})`; $('ersF').style.background = me.boost ? '#ff8a1f' : '';
  order.forEach((c, i) => { const l = rows[i], g = (c.s - me.s)/Math.max(me.v, 20); l.className = c === me ? 'me' : ''; l.style.setProperty('--c', c.css); l.children[0].textContent = i+1; l.children[1].textContent = c.name; l.children[2].textContent = c === me ? '' : (g > 0 ? '−' : '+') + Math.abs(g).toFixed(1); });
  map.clearRect(0, 0, 300, 260); map.lineJoin = 'round'; for (const [w, s] of [[11, '#000a'], [5, '#dfe8e6']]) { map.lineWidth = w; map.strokeStyle = s; map.beginPath(); for (let i = 0; i < T.N; i += 6) map.lineTo(mx(T.X[i]), mz(T.Z[i])); map.closePath(); map.stroke(); }
  for (const c of [...order].reverse().filter(c => c !== me).concat(me)) { map.fillStyle = c === me ? '#17d693' : c.css; map.strokeStyle = '#000'; map.lineWidth = 2; map.beginPath(); map.arc(mx(c.x), mz(c.z), c === me ? 10 : 7, 0, 7); map.fill(); map.stroke(); }
  if (me.wrong > 1 && state === 'race') say('Wrong way! Press R to reset'); wasSlow = state === 'race' && raceT > 6 && me.v < 1 ? wasSlow + .1 : 0; if (wasSlow > 4) { say('Press R to get back on track'); wasSlow = 0; }
}
// ---------- track loading: geometry, surroundings, light, weather
function dropWorld() {
  const tex = new Set(), keep = new Set([mrt.texture, noShadow, world.shared.tN.value, world.shared.tSh.value]); scene.remove(world.group);
  world.group.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) { if (m.map) tex.add(m.map); for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture) tex.add(u.value); m.dispose(); } }); world.rain.geometry.dispose(); world.rain.material.dispose(); tex.forEach(t => keep.has(t) || t.dispose()); renderer.renderLists.dispose();
}
function loadTrack(def) {
  if (world) dropWorld(); th = def; T.build(def); world = makeWorld(scene, def); world.roadU.tR.value = mrt.texture; world.shared.tSh.value = noShadow;
  const c3 = (c, a) => c.setRGB(a[0], a[1], a[2]), day = !def.lamps && Math.max(...def.sunC) > .5; scene.fog.density = def.fogD; c3(scene.fog.color, def.fog);
  sun.castShadow = day; sun.intensity = day ? Math.PI : 0; c3(sun.color, def.sunC); if (def.lamps) { hemi.color.set(def.lampWarm ? 0xe0c8b0 : 0x9fb8dd); hemi.groundColor.set(0x1c1e22); hemi.intensity = .85; } else hemi.intensity = 0;
  for (const l of [key, key2]) { l.castShadow = l.visible = !!def.lamps; l.color.set(def.lampWarm ? 0xffe6c4 : 0xd5e4ff); }
  setWeather(def.wet ? 'wet' : def.snowy ? 'snow' : 'dry'); puffs.dust.value.set(...(def.dust || [.2, .235, .275])); snd.weather(def.fx); makeEnv();
  const F = fin.uniforms; F.uExp.value = def.exp; F.uSat.value = def.sat; F.uCon.value = def.con ?? (def.city ? 0 : .38); F.uLo.value.set(...def.lo); F.uHi.value.set(...def.hi); U.uScat.value = def.lamps ? (def.wet ? 1 : .32) : 0; bloom.strength = def.lamps ? .5 : .28; bloom.threshold = def.lamps ? .95 : 1.35;
  bx = [Math.min(...T.X), Math.max(...T.X), Math.min(...T.Z), Math.max(...T.Z)]; ms = Math.min(276/(bx[1]-bx[0]), 236/(bx[3]-bx[2])); tunE = 0; lastShot = -1; resize(); snap = true;
}
const setCam = m => { camMode = opt.cam = (m+3)%3; store.set('opt2', opt); snap = true; document.body.classList.toggle('cockpit', camMode === 0 && W > 700); syncOpt(); };
function syncOpt() { document.querySelectorAll('fieldset').forEach(f => f.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(opt[f.dataset.k]) === b.dataset.v))); }
document.querySelectorAll('fieldset button').forEach(b => b.onclick = () => { const k = b.parentElement.dataset.k; opt[k] = +b.dataset.v; store.set('opt2', opt); if (k === 'cam') setCam(opt.cam); syncOpt(); });
// ---------- menu: track selection over a live view of the track
let sel = TRACKS.find(t => t.id === store.get('track', '')) || TRACKS.find(t => career.won[t.id] == null) || TRACKS[0], loadTimer = 0;
const WX = { rain: 'Rain', snow: 'Light snow', petals: 'Falling blossom', leaves: 'Autumn haze', embers: 'Ash and embers' };
const svg = def => { const p = outline(def), a = p.map(q => q[0]), b = p.map(q => q[1]), x0 = Math.min(...a), x1 = Math.max(...a), z0 = Math.min(...b), z1 = Math.max(...b), k = Math.min(100/(x1-x0), 56/(z1-z0)), ox = (112-(x1-x0)*k)/2, oz = (68-(z1-z0)*k)/2; return `<svg viewBox="0 0 112 68" aria-hidden="true"><path d="M${p.map(q => ((q[0]-x0)*k+ox).toFixed(1)+' '+((q[1]-z0)*k+oz).toFixed(1)).join('L')}Z"/></svg>`; };
const cards = TRACKS.map((d, i) => { const b = document.createElement('button'); b.className = 'card'; b.style.setProperty('--a', d.tag[0]); b.style.setProperty('--d', d.tag[1]); b.innerHTML = `${svg(d)}<i>${i+1}</i><b>${d.name}</b><small></small>`; b.onclick = () => pick(d); $('cards').append(b); return b; });
function info() {
  const i = TRACKS.indexOf(sel), w = wins(), climb = sel.p.map(p => p[2] || 0), hi = Math.max(...climb)-Math.min(...climb), b = bestOf(sel.id), wl = career.won[sel.id];
  document.documentElement.style.setProperty('--a', sel.tag[0]); $('tN').textContent = sel.name; $('tP').textContent = `${sel.place}. ${sel.note}.`;
  $('tF').replaceChildren(...[['Length', sel === th ? (T.LEN/1000).toFixed(2)+' km' : '…'], ['Climb', hi > 1 ? Math.round(hi)+' m' : 'Flat'], ['Weather', sel.wet ? 'Rain' : WX[sel.fx] || (sel.lamps ? 'Clear night' : 'Clear')], ['Best lap', b ? fmt(b) : 'None yet'], ['Won on', wl != null ? LEVELS[wl] : 'Not yet']].map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), q = document.createElement('dd'); t.textContent = k; q.textContent = v; d.append(t, q); return d; }));
  $('prog').textContent = w === TRACKS.length ? 'Champion: all 10 races won' : `${w} of ${TRACKS.length} races won. Win all ten to become champion.`; $('bar').style.transform = `scaleX(${w/TRACKS.length})`; $('trophy').hidden = !career.crowned;
  cards.forEach((c, k) => { const d = TRACKS[k], on = d === sel; c.setAttribute('aria-pressed', on); c.classList.toggle('won', career.won[d.id] != null); c.lastChild.textContent = career.won[d.id] != null ? 'Won, ' + LEVELS[career.won[d.id]] : d.wet ? 'Rain' : d.snowy ? 'Snow' : d.lamps ? 'Dry night' : 'Dry'; });
}
const reveal = () => { const c = cards[TRACKS.indexOf(sel)], q = $('cards'); q.scrollTo({ left: c.offsetLeft - (q.clientWidth-c.clientWidth)/2, behavior: 'smooth' }); };
function ensure(then) { // loads the selected track once the screen has been repainted
  clearTimeout(loadTimer); if (sel === th && world) { then?.(); return; } $('go').disabled = true; $('go').textContent = 'Loading…'; $('load').className = 'on'; busy = true;
  loadTimer = setTimeout(() => { try { loadTrack(sel); setup(false); } finally { busy = false; $('load').className = ''; $('go').disabled = false; $('go').textContent = 'Race'; } fade = 1; last = performance.now(); info(); then?.(); }, 220);
}
function pick(d) { sel = d; store.set('track', d.id); info(); reveal(); ensure(); }
function start() { ['menu', 'pause', 'end'].forEach(i => $(i).hidden = true); $('hud').hidden = false; $('touch').hidden = !touch.on; paused = false; snd.start(); snd.weather(th.fx); state = 'grid'; lightT = -.7; holdT = .5 + Math.random()*1.1; lights(0); setup(true); setCam(opt.cam); fade = 1; $('msg').className = ''; document.activeElement?.blur?.(); canvas.focus(); }
function menu() { state = 'menu'; paused = false; setup(false); snap = true; fade = 1; ['hud', 'pause', 'end', 'touch', 'crown'].forEach(i => $(i).hidden = true); $('menu').hidden = false; document.body.classList.remove('cockpit'); info(); reveal(); }
function next() { if (crownNow) { crownNow = false; showCrown(); return; } const d = nextTrack(); menu(); pick(d); }
// ---------- finale: trophy, times for every track and confetti
function showCrown() {
  ['end', 'hud', 'touch', 'menu'].forEach(i => $(i).hidden = true); $('crown').hidden = false; const tot = TRACKS.reduce((a, t) => a + bestOf(t.id), 0); $('cS').textContent = `You won all ten races. Your best laps add up to ${fmt(tot)}.`;
  $('cB').replaceChildren(...TRACKS.map(t => { const r = document.createElement('tr'); [t.name, LEVELS[career.won[t.id]] || '', bestOf(t.id) ? fmt(bestOf(t.id)) : ''].forEach(x => r.insertCell().textContent = x); return r; })); $('cM').focus();
  const cv = $('conf'), x = cv.getContext('2d'), P = Array.from({ length: 170 }, () => ({ x: Math.random(), y: -Math.random()*1.2, v: .10+Math.random()*.16, a: Math.random()*6, s: 5+Math.random()*8, c: TRACKS[Math.random()*10|0].tag[0] })); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  let t0 = performance.now(); (function go(t) { if ($('crown').hidden) return; requestAnimationFrame(go); const dt = Math.min(.05, (t-t0)/1000 || 0); t0 = t; if (cv.width !== innerWidth) cv.width = innerWidth; if (cv.height !== innerHeight) cv.height = innerHeight; x.clearRect(0, 0, cv.width, cv.height); for (const p of P) { p.y += p.v*dt; p.a += dt*3; if (p.y > 1.05) p.y = -.05; x.save(); x.translate((p.x+Math.sin(p.a*.5)*.012)*cv.width, p.y*cv.height); x.rotate(p.a); x.scale(1, Math.cos(p.a*1.7)); x.fillStyle = p.c; x.fillRect(-p.s/2, -p.s/4, p.s, p.s/2); x.restore(); } })(t0);
}
let paused = false; const pause = p => { if (state === 'menu' || !$('end').hidden) return; paused = p; $('pause').hidden = !p; if (p) $('res').focus(); else canvas.focus(); };
function reset() { if (state !== 'race') return; const { s } = me, q = T.at(s, 0); Object.assign(me, { x: q.x, z: q.z, h: q.h, vx: q.tx*8, vz: q.tz*8, v: 8, yaw: 0, steer: 0, t: 0, wrong: 0 }); me.hint = T.project(q.x, q.z).i; snap = true; }
const mute = () => { snd.mute(!snd.muted); $('bSnd').textContent = snd.muted ? 'Muted' : 'Sound'; };
$('go').onclick = $('again').onclick = $('again2').onclick = start; $('quit').onclick = menu; $('quit2').onclick = () => crownNow ? next() : menu(); $('res').onclick = () => pause(false); $('next').onclick = next; $('cM').onclick = menu; $('trophy').onclick = showCrown; $('bPause').onclick = () => pause(!paused); $('bCam').onclick = () => { setCam(camMode+1); canvas.focus(); }; $('bSnd').onclick = () => { mute(); canvas.focus(); };
const MAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'boost' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return; if (state === 'menu' && !$('menu').hidden && /^Arrow(Left|Right)$/.test(e.code)) { const n = TRACKS.length; pick(TRACKS[(TRACKS.indexOf(sel) + (e.code === 'ArrowRight' ? 1 : n-1)) % n]); $('go').focus({ preventScroll: true }); e.preventDefault(); return; } if (state === 'menu' || !$('end').hidden || paused) { if (paused && (e.code === 'Escape' || e.code === 'KeyP')) pause(false); return; }
  if (MAP[e.code]) { keys[MAP[e.code]] = true; e.preventDefault(); } if (e.repeat) return;
  ({ KeyC: () => setCam(camMode+1), KeyM: mute, KeyR: reset, KeyP: () => pause(true), Escape: () => pause(true) })[e.code]?.();
});
addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; }); document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'race') pause(true); });
if (matchMedia('(pointer:coarse)').matches) { touch.on = true; document.body.classList.add('touching'); }
for (const [id, k] of [['tL', 'l'], ['tR', 'r'], ['tB', 'b'], ['tE', 'e']]) { const b = $(id); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); touch[k] = 1; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => touch[k] = 0; b.oncontextmenu = e => e.preventDefault(); }

// ---------- main loop
let last = performance.now(), acc = 0, fT = 0, fN = 0; const STEP = 1/120; let busy = false;
function render(dt) {
  if (!paused) pose(dt); draw(dt);
  if ((scrT += dt) > .05 && cockpit.root.visible) { scrT = 0; drawScreen(); } if ((hudT += dt) > .08 && state !== 'menu') { hudT = 0; hud(); }
  let near = 1e9, side = 0, nv = 0; for (const c of cars) if (c !== me) { const dx = c.x-me.x, dz = c.z-me.z, d = Math.hypot(dx, dz); if (d < near) { near = d; side = -(dx*Math.cos(me.h) - dz*Math.sin(me.h))/8; nv = c.v; } }
  snd.update({ rpm: rpmOf(me), thr: state === 'grid' ? (keys.up ? .7 : 0) : me.thr, v: me.v, slip: Math.max(0, me.slipV-.9)*.05, near, side, nv, on: !paused && state !== 'menu' });
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now-last)/1000; last = now; const dt = Math.min(raw, .1); if (busy) return;
  if (!paused) { acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; } } render(dt);
  // match the resolution to the speed of the computer
  if (raw < .25 && !document.hidden) { fT += raw; if (++fN >= 90) { const a = fT/fN; if (a > .024 && qual > .4) { qual *= .82; resize(); } else if (a < .0125 && qual < 1) { qual = Math.min(1, qual*1.06); resize(); } fT = fN = 0; } }
}
syncOpt(); loadTrack(sel); menu(); $('go').disabled = false; $('go').textContent = 'Race'; $('go').focus({ preventScroll: true });
window.game = { cars, me, T, keys, opt, step, render, start, menu, TRACKS, career, scene, cam, loadTrack, setup, showCrown, winTrack, get world() { return world; }, pick, view(m) { menuA = m; }, setCam, pause, renderer, get state() { return state; }, get raceT() { return raceT; }, get order() { return order.map(c => c.name); }, get qual() { return qual; } };
requestAnimationFrame(frame);
