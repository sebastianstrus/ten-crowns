// Sound synthesised with Web Audio: engine, rivals, rain, wind, tyre slip, impacts and start signals.
export class Sound {
  constructor() { this.muted = false; this.fxk = 'rain'; }
  weather(k) { this.fxk = k; if (this.c) { const t = this.c.currentTime; this.rain.g.setTargetAtTime(k === 'rain' ? .028 : 0, t, .2); this.low.g.setTargetAtTime(k === 'embers' ? .16 : 0, t, .4); } }
  start() {
    if (this.c) { this.c.resume?.(); return; }
    try {
      const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); const G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
      const comp = c.createDynamicsCompressor(); comp.connect(c.destination); this.master = G(this.muted ? 0 : .7, comp); this.fx = G(1, this.master);
      const shape = c.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) cv[i] = Math.tanh((i/256-1)*3.2); shape.curve = cv;
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 1.4; this.eng = G(0, this.master); shape.connect(this.lp); this.lp.connect(this.eng);
      this.osc = [[.5, 'sawtooth', .34], [1, 'sawtooth', .4], [1.5, 'square', .1], [2.01, 'sawtooth', .16]].map(([m, t, v]) => { const o = c.createOscillator(); o.type = t; o.connect(G(v, shape)); o.start(); return [o, m]; });
      const nb = c.createBuffer(1, c.sampleRate*3, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1; this.nb = nb;
      const noise = (type, fr, q, v) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = fr; f.Q.value = q; const g = G(v, this.master); s.connect(f); f.connect(g); s.start(); return { f, g: g.gain }; };
      this.rain = noise('highpass', 3800, .3, .028); this.wind = noise('bandpass', 700, .5, 0); this.skid = noise('bandpass', 1500, 2.5, 0); this.low = noise('lowpass', 95, .8, 0); this.weather(this.fxk);
      this.riv = c.createOscillator(); this.riv.type = 'sawtooth'; const rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 900; this.rg = G(0, this.master); this.riv.connect(rf); this.pan = c.createStereoPanner(); rf.connect(this.pan); this.pan.connect(this.rg); this.riv.start();
    } catch (e) { this.c = null; }
  }
  mute(m) { this.muted = m; if (this.c) this.master.gain.setTargetAtTime(m ? 0 : .7, this.c.currentTime, .05); }
  update({ rpm, thr, v, slip, near, side, nv, on }) {
    if (!this.c) return; const t = this.c.currentTime, S = (p, x, k = .04) => p.setTargetAtTime(x, t, k), f = rpm/60*2.2;
    for (const [o, m] of this.osc) S(o.frequency, f*m, .025);
    S(this.lp.frequency, 500 + thr*2600 + rpm*.12); S(this.eng.gain, on ? .1 + thr*.13 : 0); S(this.wind.g, on ? Math.min(.16, v*v*2.4e-5) : 0); S(this.wind.f.frequency, 400 + v*14); S(this.skid.g, on ? Math.min(.13, slip) : 0);
    S(this.riv.frequency, 150 + nv*4.2 , .08); S(this.rg.gain, on && near < 60 ? .11/(1+near*near*.012) : 0, .08); S(this.pan.pan, Math.max(-1, Math.min(1, side)), .06);
  }
  beep(fr, len = .16) { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = fr; g.gain.setValueAtTime(.09, c.currentTime); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime+len); o.connect(g); g.connect(this.fx); o.start(); o.stop(c.currentTime+len); }
  hit(p) { if (!this.c) return; const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; f.type = 'lowpass'; f.frequency.value = 300 + p*900; g.gain.setValueAtTime(Math.min(.9, .2+p), c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime+.35); s.connect(f); f.connect(g); g.connect(this.fx); s.start(0, Math.random()*2, .4); }
}
