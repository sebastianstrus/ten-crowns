// Geometry of the selected track: samples about every 1.5 m, elevation, racing line and speed profile. build() replaces everything at once.
export let HALF = 8.4, WALL = 11, GRIP0 = 16, LEN = 1, N = 1, DS = 1, LAMPS = 2, LAMP_SP = 1, X, Z, Y, TX, TZ, K, SL, LINE, V, TUN = null, DEF = null;
export const GRIPV = 0.0042, VMAX = 86;
const m = i => ((i % N) + N) % N;
const angDiff = (a, b) => Math.atan2(Math.sin(a-b), Math.cos(a-b));
const curv = (px, pz, step) => {
  const n = px.length, o = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i-step+n)%n, b = (i+step)%n, h1 = Math.atan2(px[i]-px[a], pz[i]-pz[a]), h2 = Math.atan2(px[b]-px[i], pz[b]-pz[i]);
    o[i] = angDiff(h2, h1) / (.5*(Math.hypot(px[i]-px[a], pz[i]-pz[a]) + Math.hypot(px[b]-px[i], pz[b]-pz[i])));
  }
  return o;
};
const smooth = (a, r) => { const n = a.length, o = new Float32Array(n); let s = 0; for (let k = -r; k <= r; k++) s += a[(k+n)%n]; for (let i = 0; i < n; i++) { o[i] = s/(2*r+1); s += a[(i+r+1)%n] - a[(i-r+n)%n]; } return o; };
const resample = pts => {
  const cum = [0], n = pts.length; for (let i = 1; i <= n; i++) { const a = pts[i-1], b = pts[i%n]; cum.push(cum[i-1] + Math.hypot(b[0]-a[0], b[1]-a[1])); }
  const L = cum[n], c = Math.round(L/1.5), d = L/c, o = []; for (let i = 0, j = 0; i < c; i++) { const s = i*d; while (cum[j+1] < s) j++; const f = (s-cum[j])/(cum[j+1]-cum[j]||1), a = pts[j], b = pts[(j+1)%n]; o.push([0, 1, 2].map(q => a[q] + (b[q]-a[q])*f)); }
  return [o, L];
};
export function outline(def) { const P = def.p, n = P.length, o = []; for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) o.push(cat(P, i, j/8)); return o; }
function cat(P, i, t) { const n = P.length, [a, b, c, d] = [-1, 0, 1, 2].map(k => P[(i+k+n)%n]); return [0, 1, 2].map(q => { const A = a[q]||0, B = b[q]||0, C = c[q]||0, D = d[q]||0; return .5*(2*B + (C-A)*t + (2*A-5*B+4*C-D)*t*t + (3*B-A-3*C+D)*t*t*t); }); }
export function build(def) {
  DEF = def; HALF = def.half; WALL = def.wall; GRIP0 = def.grip;
  let d = []; for (let i = 0; i < def.p.length; i++) for (let j = 0; j < 60; j++) d.push(cat(def.p, i, j/60));
  let L; [d, L] = resample(d);
  // corners that are too tight are smoothed until the radius is at least 36 m
  for (let it = 0; it < 60; it++) {
    const n = d.length, k = curv(d.map(p => p[0]), d.map(p => p[1]), 5), w = new Float32Array(n); let bad = false;
    for (let i = 0; i < n; i++) if (Math.abs(k[i]) > 1/36) { bad = true; for (let q = -22; q <= 22; q++) { const j = (i+q+n)%n; w[j] = Math.max(w[j], 1-Math.abs(q)/23); } }
    if (!bad) break;
    for (let r = 0; r < 12; r++) d = d.map((p, i) => { const f = w[i]*.5; if (!f) return p; const a = d[(i-3+n)%n], b = d[(i+3)%n]; return [p[0]*(1-f) + (a[0]+b[0])*.5*f, p[1]*(1-f) + (a[1]+b[1])*.5*f, p[2]]; });
    [d, L] = resample(d);
  }
  // start in the middle of the first straight
  let s0 = 0, bd = 1e9; d.forEach((p, i) => { const q = p[0]**2 + p[1]**2; if (q < bd) { bd = q; s0 = i; } }); d = [...d.slice(s0), ...d.slice(0, s0)];
  N = d.length; LEN = L; DS = L/N; LAMPS = 2*Math.round(L/60); LAMP_SP = L/LAMPS;
  X = Float32Array.from(d, p => p[0]); Z = Float32Array.from(d, p => p[1]); Y = smooth(smooth(Float32Array.from(d, p => p[2]), 9), 9);
  TX = new Float32Array(N); TZ = new Float32Array(N); SL = new Float32Array(N);
  for (let i = 0; i < N; i++) { const dx = X[m(i+2)]-X[m(i-2)], dz = Z[m(i+2)]-Z[m(i-2)], l = Math.hypot(dx, dz); TX[i] = dx/l; TZ[i] = dz/l; SL[i] = (Y[m(i+3)]-Y[m(i-3)])/(6*DS); }
  K = smooth(curv(X, Z, 4), 4); TUN = def.tunnel ? def.tunnel.map(f => f*L) : null;
  LINE = new Float32Array(N); V = new Float32Array(N);
  const M = Math.round(L/9), o = new Float32Array(M), px = new Float32Array(M), pz = new Float32Array(M), nx = new Float32Array(M), nz = new Float32Array(M), cx = [], cz = [], lim = HALF-1.7;
  for (let i = 0; i < M; i++) { const q = Math.round(i*N/M)%N; cx[i] = X[q]; cz[i] = Z[q]; nx[i] = TZ[q]; nz[i] = -TX[q]; }
  for (let it = 0; it < 4000; it++) {
    for (let i = 0; i < M; i++) { px[i] = cx[i] + nx[i]*o[i]; pz[i] = cz[i] + nz[i]*o[i]; }
    for (let i = 0; i < M; i++) { const a = (i-2+M)%M, b = (i-1+M)%M, c = (i+1)%M, e = (i+2)%M, gx = px[a]-4*px[b]+6*px[i]-4*px[c]+px[e], gz = pz[a]-4*pz[b]+6*pz[i]-4*pz[c]+pz[e]; o[i] = Math.max(-lim, Math.min(lim, o[i] - .055*(gx*nx[i] + gz*nz[i]))); }
  }
  for (let i = 0; i < N; i++) { const f = i*M/N, a = Math.floor(f), t = f-a; LINE[i] = o[a%M]*(1-t) + o[(a+1)%M]*t; }
  LINE = smooth(LINE, 5);
  const k = smooth(curv(X.map((x, i) => x + TZ[i]*LINE[i]), Z.map((z, i) => z - TX[i]*LINE[i]), 6), 5);
  for (let i = 0; i < N; i++) { const c = Math.abs(k[i]); V[i] = c > GRIPV*1.02 ? Math.min(VMAX, Math.sqrt(GRIP0*.92/(c-GRIPV))) : VMAX; }
  for (let i = 2*N; i >= 0; i--) { const a = i%N, b = (i+1)%N; V[a] = Math.min(V[a], Math.sqrt(V[b]*V[b] + 2*(24 + 8*SL[a])*DS)); }
}
export const lerpAt = (arr, s) => { const f = ((s % LEN) + LEN) % LEN / DS, a = Math.floor(f) % N, t = f - Math.floor(f); return arr[a]*(1-t) + arr[(a+1)%N]*t; };
export const inTun = s => { if (!TUN) return 0; s = ((s % LEN) + LEN) % LEN; return Math.max(0, Math.min(1, Math.min(s-TUN[0], TUN[1]-s)/14)); };
// Point on the track: s along it, t sideways (positive = left).
export const at = (s, t = 0) => { const x = lerpAt(X, s), z = lerpAt(Z, s); let tx = lerpAt(TX, s), tz = lerpAt(TZ, s); const l = Math.hypot(tx, tz); tx /= l; tz /= l; return { x: x + tz*t, z: z - tx*t, y: lerpAt(Y, s), tx, tz, h: Math.atan2(tx, tz) }; };
export const project = (x, z, hint) => {
  let best = 0, bd = 1e9; const test = i => { i = m(i); const d = (x-X[i])**2 + (z-Z[i])**2; if (d < bd) { bd = d; best = i; } };
  if (hint == null) for (let i = 0; i < N; i++) test(i); else for (let k = -14; k <= 14; k++) test(hint + k);
  const dx = x-X[best], dz = z-Z[best]; return { i: best, s: best*DS + dx*TX[best] + dz*TZ[best], t: dx*TZ[best] - dz*TX[best] };
};
export const clearOf = (x, z, r) => { for (let i = 0; i < N; i += 3) if ((x-X[i])**2 + (z-Z[i])**2 < r*r) return false; return true; };
