/* Bhaago Bike! — audio engine. Everything is synthesized with Web Audio (no sound files):
   - Snd:   sound effects, engines per bike, horns, ambience (rain, crickets, birds, thunder)
   - Music: procedural bhangra-style loop (dhol, tumbi, bass, shaker, "Hoi!")
   - Voice: spoken lines through the phone's text-to-speech (Android bridge or Web Speech),
            or a synthesized "cartoon" voice with per-character effects (radio cop, stadium
            announcer, growling Rocky Bhai). Falls back to cartoon when no real voice exists. */
'use strict';
window.HHAudio = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];

  function distCurve(k) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
    return c;
  }

  // ------------------------------------------------------------------ sound effects
  const ENGINE = {
    scooter:  { base: 72, rise: 1.5, cut: 1900, thump: 0.0, sq: 0.6 },
    commuter: { base: 50, rise: 1.6, cut: 1200, thump: 0.18, sq: 0.45 },
    thumper:  { base: 30, rise: 1.4, cut: 650, thump: 0.75, sq: 0.35 },
    racer:    { base: 64, rise: 2.2, cut: 2600, thump: 0.0, sq: 0.55 },
  };
  const HORNS = {
    scooter:  [[660, 0.12, 0], [660, 0.14, 0.17]],
    commuter: [[392, 0.32, 0], [494, 0.32, 0]],
    thumper:  [[262, 0.45, 0], [330, 0.45, 0]],
    racer:    [[523, 0.28, 0], [659, 0.28, 0]],
  };

  const Snd = {
    ac: null, master: null, bus: {}, on: { sfx: true, music: true }, noiseBuf: null,
    eng: null, sir: null, wind: null, skid: null, rain: null, ambT: 2, thunderT: 15,

    init() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return true; }
      try {
        const A = window.AudioContext || window.webkitAudioContext; const ac = this.ac = new A();
        this.master = ac.createGain(); this.master.gain.value = 0.9;
        const comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4;
        this.master.connect(comp); comp.connect(ac.destination);
        for (const k of ['sfx', 'music', 'voice']) { this.bus[k] = ac.createGain(); this.bus[k].connect(this.master); }
        const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = b;
        this._engine(); this._siren();
        this.wind = this._loop('bandpass', 900, 0.4);
        this.skid = this._loop('bandpass', 2300, 4);
        this.rain = this._loop('lowpass', 1400, 0.3);
        this.apply();
        return true;
      } catch (e) { this.ac = null; return false; }
    },
    apply() {
      if (!this.ac) return; const t = this.ac.currentTime;
      this.bus.sfx.gain.setTargetAtTime(this.on.sfx ? 1 : 0, t, 0.05);
      this.bus.music.gain.cancelScheduledValues(t);           // drop a pending "un-duck" so Music OFF sticks
      this.bus.music.gain.setTargetAtTime(this.on.music ? 0.3 : 0, t, 0.1);
      this.bus.voice.gain.setTargetAtTime(0.7, t, 0.05);
    },
    // Lower the music while someone is talking.
    duck(sec) {
      if (!this.ac || !this.on.music) return;
      const t = this.ac.currentTime, g = this.bus.music.gain;
      g.cancelScheduledValues(t); g.setTargetAtTime(0.12, t, 0.04); g.setTargetAtTime(0.3, t + sec, 0.3);
    },
    suspend() { if (this.ac && this.ac.state === 'running') this.ac.suspend(); },
    resume() { if (this.ac && this.ac.state === 'suspended') this.ac.resume(); },
    now() { return this.ac ? this.ac.currentTime : 0; },

    _loop(type, freq, q) {
      const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.bus.sfx); s.start();
      return { s, f, g };
    },
    _osc(type, f0, t, dur, vol, dest, f1, attack = 0.005) {
      const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || this.bus.sfx); o.start(t); o.stop(t + dur + 0.02);
      return o;
    },
    _nz(t, dur, vol, type, freq, q, dest, f1) {
      const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1;
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.bus.sfx); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
    },

    // --- continuous sounds
    _engine() {
      const ac = this.ac;
      const o = ac.createOscillator(); o.type = 'sawtooth';
      const o2 = ac.createOscillator(); o2.type = 'square';
      const sqG = ac.createGain(); sqG.gain.value = 0.5;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800; f.Q.value = 2.5;
      const am = ac.createGain(); am.gain.value = 1;
      const lfo = ac.createOscillator(); lfo.type = 'square'; const lfoG = ac.createGain(); lfoG.gain.value = 0;
      lfo.connect(lfoG); lfoG.connect(am.gain);
      const g = ac.createGain(); g.gain.value = 0;
      o.connect(f); o2.connect(sqG); sqG.connect(f); f.connect(am); am.connect(g); g.connect(this.bus.sfx);
      o.start(); o2.start(); lfo.start();
      this.eng = { o, o2, sqG, f, g, lfo, lfoG };
    },
    // p = 0..1 of top speed. Four "gears": revs climb inside each gear, then drop on the shift.
    engine(p, active, bikeId) {
      if (!this.eng) return; const e = this.eng, pr = ENGINE[bikeId] || ENGINE.commuter, t = this.ac.currentTime;
      const gear = Math.min(3, Math.floor(p * 4)), r = gear === 3 ? Math.min(1, (p - 0.75) * 4) : p * 4 - gear;
      const f = pr.base * (1 + gear * 0.22 + r * pr.rise * 0.55);
      e.o.frequency.setTargetAtTime(f, t, 0.04); e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.04);
      e.sqG.gain.setTargetAtTime(pr.sq, t, 0.1);
      e.f.frequency.setTargetAtTime(pr.cut * (0.55 + p * 0.8), t, 0.06);
      e.lfo.frequency.setTargetAtTime(Math.max(4, f / 4), t, 0.05);
      e.lfoG.gain.setTargetAtTime(pr.thump * 0.5, t, 0.1);
      e.g.gain.setTargetAtTime(active ? 0.05 + p * 0.045 : 0, t, 0.08);
      this.wind.g.gain.setTargetAtTime(active ? p * p * 0.05 : 0, t, 0.2);
    },
    skidding(on, p) { if (this.skid) this.skid.g.gain.setTargetAtTime(on ? 0.035 + p * 0.03 : 0, this.ac.currentTime, 0.04); },
    _siren() {
      const ac = this.ac, o = ac.createOscillator(); o.type = 'triangle';
      const o2 = ac.createOscillator(); o2.type = 'square'; const g2 = ac.createGain(); g2.gain.value = 0.25;
      const g = ac.createGain(); g.gain.value = 0;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.bus.sfx); o.start(); o2.start();
      this.sir = { o, o2, g };
    },
    siren(vol, clock) {
      if (!this.sir) return; const t = this.ac.currentTime;
      const f = 720 + 300 * (0.5 + 0.5 * Math.sin(clock * Math.PI * 2 * 0.85));
      this.sir.o.frequency.setTargetAtTime(f, t, 0.02); this.sir.o2.frequency.setTargetAtTime(f, t, 0.02);
      this.sir.g.gain.setTargetAtTime(vol, t, 0.1);
    },
    // ambience: rain loop, crickets at night, birds by day, thunder in the monsoon
    ambience(env, dt, active) {
      if (!this.ac) return;
      const rain = !!(env && env.rain), night = !!(env && env.night);
      this.rain.g.gain.setTargetAtTime(active && rain ? 0.06 : 0, this.ac.currentTime, 0.4);
      if (!active) return;
      this.ambT -= dt; this.thunderT -= dt;
      if (this.ambT <= 0) {
        if (night && !rain) { this.cricket(); this.ambT = rand(0.25, 0.8); }
        else if (!night && !rain) { this.bird(); this.ambT = rand(2.5, 7); }
        else this.ambT = 3;
      }
      if (rain && this.thunderT <= 0) { this.thunder(); this.thunderT = rand(12, 26); }
    },
    cricket() {
      const t = this.now() + 0.01, f = rand(4200, 5200);
      for (let i = 0; i < 3; i++) this._osc('sine', f, t + i * 0.045, 0.03, 0.018, null, null, 0.004);
    },
    bird() {
      const t = this.now() + 0.01, n = 2 + (Math.random() * 3 | 0), f = rand(2400, 3600);
      for (let i = 0; i < n; i++) this._osc('sine', f, t + i * 0.11, 0.09, 0.03, null, f * rand(1.2, 1.5), 0.01);
    },
    thunder() {
      if (this.onThunder) this.onThunder();
      const t = this.now() + rand(0.3, 0.9);
      this._nz(t, 2.8, 0.35, 'lowpass', 300, 0.7, null, 60);
      this._nz(t + 0.05, 0.4, 0.25, 'lowpass', 1200, 0.7);
    },

    // --- one-shots
    beep(f = 440, d = 0.15) { if (!this.ac) return; this._osc('square', f, this.now(), d, 0.09); },
    horn(bikeId) { if (!this.ac) return; const t = this.now(); for (const [f, d, at] of (HORNS[bikeId] || HORNS.commuter)) this._osc('square', f, t + at, d, 0.07, null, null, 0.01); },
    truckHorn(vol = 0.5) {
      if (!this.ac) return; const ac = this.ac, t = this.now() + rand(0.2, 0.5);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(this.bus.sfx);
      for (const f of [185, 233, 277]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * 0.94, t); o.frequency.linearRampToValueAtTime(f, t + 0.08);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06 * vol, t + 0.05); g.gain.setValueAtTime(0.06 * vol, t + 0.75); g.gain.linearRampToValueAtTime(0.0001, t + 0.95);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t + 1);
      }
    },
    autoHorn(vol = 0.5) {
      if (!this.ac) return; const t = this.now() + rand(0.15, 0.4);
      for (let i = 0; i < 2; i++) { this._osc('square', 360, t + i * 0.17, 0.12, 0.08 * vol, null, 300, 0.01); this._nz(t + i * 0.17, 0.08, 0.05 * vol, 'bandpass', 900, 2); }
    },
    kick() { if (!this.ac) return; const t = this.now(); this._nz(t, 0.12, 0.6, 'lowpass', 1000); this._osc('sine', 150, t, 0.16, 0.45, null, 55); },
    whoosh() { if (!this.ac) return; this._nz(this.now(), 0.2, 0.12, 'bandpass', 700, 1.5, null, 3200); },
    crash() {
      if (!this.ac) return; const t = this.now();
      this._nz(t, 0.7, 0.6, 'lowpass', 2200); this._osc('sine', 110, t, 0.5, 0.4, null, 40);
      for (let i = 0; i < 6; i++) this._osc('square', rand(1800, 4200), t + rand(0.02, 0.45), 0.06, 0.03);
    },
    cash() { if (!this.ac) return; const t = this.now(); this._osc('square', 988, t, 0.08, 0.06); this._osc('square', 1319, t + 0.07, 0.16, 0.06); },
    ko() { if (!this.ac) return; const t = this.now(); for (const [f, at] of [[1320, 0], [1320, 0.18]]) { this._osc('sine', f, t + at, 0.8, 0.12); this._osc('sine', f * 1.5, t + at, 0.5, 0.05); } },
    challan() {
      if (!this.ac) return; const t = this.now();
      this._nz(t, 0.15, 0.5, 'lowpass', 500); this._osc('sine', 95, t, 0.2, 0.4, null, 50);
      const ac = this.ac, lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.connect(this.bus.sfx);
      [392, 370, 349, 330].forEach((f, i) => {
        const at = t + 0.25 + i * 0.26, d = i === 3 ? 0.7 : 0.24, o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, at);
        if (i === 3) { const v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = 6; vg.gain.value = 9; v.connect(vg); vg.connect(o.frequency); v.start(at); v.stop(at + d); }
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.1, at + 0.03); g.gain.setValueAtTime(0.1, at + d - 0.08); g.gain.linearRampToValueAtTime(0.0001, at + d);
        o.connect(g); g.connect(lp); o.start(at); o.stop(at + d + 0.02);
      });
    },
    shutter() { if (!this.ac) return; const t = this.now(); this._nz(t, 0.06, 0.5, 'highpass', 3000); this._nz(t + 0.07, 0.05, 0.4, 'highpass', 3500); this._osc('sine', 2800, t, 0.25, 0.03, null, 6000); },
    thud() { if (!this.ac) return; const t = this.now(); this._osc('sine', 85, t, 0.2, 0.45, null, 40); this._nz(t, 0.12, 0.3, 'lowpass', 400); },
    breaker() { this.thud(); if (this.ac) setTimeout(() => this.thud(), 140); },
    slurp() { if (!this.ac) return; const t = this.now(); this._nz(t, 0.4, 0.2, 'bandpass', 450, 6, null, 1900); this._osc('sine', 700, t + 0.38, 0.12, 0.08, null, 400); },
    moo(vol = 0.6) {
      if (!this.ac) return; const ac = this.ac, t = this.now() + 0.05;
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(112, t); o.frequency.linearRampToValueAtTime(96, t + 1.1);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
      f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(900, t + 0.35); f.frequency.linearRampToValueAtTime(380, t + 1.15);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * vol, t + 0.1); g.gain.setValueAtTime(0.3 * vol, t + 0.9); g.gain.linearRampToValueAtTime(0.0001, t + 1.2);
      o.connect(f); f.connect(g); g.connect(this.bus.sfx); o.start(t); o.stop(t + 1.25);
    },
    radioChirp(at) { if (!this.ac) return; const t = at || this.now(); this._osc('square', 1500, t, 0.05, 0.05, this.bus.voice); this._osc('square', 2000, t + 0.05, 0.05, 0.04, this.bus.voice); },
    static(t, dur, vol) { if (this.ac) this._nz(t, dur, vol, 'bandpass', 3200, 0.8, this.bus.voice); },
    fanfare() { if (!this.ac) return; const t = this.now(); [523, 659, 784, 1047].forEach((f, i) => this._osc('square', f, t + i * 0.12, i === 3 ? 0.6 : 0.14, 0.08)); },
    cheer() {
      if (!this.ac) return; const t = this.now();
      const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 0.6;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      s.connect(f); f.connect(g); g.connect(this.bus.sfx); s.start(t); s.stop(t + 2.5);
      for (let i = 0; i < 16; i++) Voice._syll({ pitch: rand(0.8, 1.9), formant: rand(0.9, 1.2) }, 'e', 'a', 1, rand(1.2, 1.6), rand(0.25, 0.45), 0.1, 0, this.bus.sfx, t + rand(0, 1.1));
    },
    crackers(n = 6) {
      if (!this.ac) return; const t0 = this.now();
      for (let i = 0; i < n; i++) {
        const t = t0 + 0.3 + i * rand(0.18, 0.4);
        this._osc('sine', 900, t, 0.35, 0.02, null, 2600, 0.02);
        this._nz(t + 0.36, 0.25, 0.5, 'lowpass', 3500);
        for (let k = 0; k < 5; k++) this._nz(t + 0.4 + rand(0, 0.3), 0.03, 0.15, 'highpass', 4000);
      }
    },

    // --- music instruments (music bus)
    dhol(t, v) { const d = this.bus.music; this._osc('sine', 135, t, 0.32, 0.9 * v, d, 50, 0.003); this._nz(t, 0.03, 0.25 * v, 'lowpass', 1300, 1, d); },
    tilli(t, v) { const d = this.bus.music; this._osc('triangle', 430, t, 0.09, 0.22 * v, d, 380, 0.002); this._nz(t, 0.05, 0.3 * v, 'bandpass', 2600, 1.5, d); },
    shaker(t, v) { this._nz(t, 0.045, 0.12 * v, 'highpass', 6500, 1, this.bus.music); },
    chimta(t) { const d = this.bus.music; this._osc('square', 2300, t, 0.07, 0.025, d); this._osc('square', 3150, t + 0.01, 0.06, 0.02, d); },
    bassNote(t, f, dur) {
      const ac = this.ac, lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.connect(this.bus.music);
      this._osc('triangle', f, t, dur, 0.32, lp, null, 0.01);
    },
    tumbi(t, f, v) {
      const ac = this.ac, hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 7);
      hp.connect(lp); lp.connect(this.bus.music);
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square';
      o.frequency.setValueAtTime(f * 1.035, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); g.connect(hp); o.start(t); o.stop(t + 0.26);
    },
  };

  // ------------------------------------------------------------------ music
  const SCALE = [0, 2, 4, 5, 7, 9, 10, 12, 14, 16];          // mixolydian, two octaves
  const RIFF_A = [7, -1, 7, -1, 5, -1, 7, -1, 8, -1, 7, 5, 4, -1, 5, -1, 7, -1, 7, -1, 5, -1, 4, -1, 2, -1, 4, 5, 4, 2, 0, -1];
  const RIFF_B = [9, -1, 8, 7, 8, -1, 7, -1, 5, -1, 7, -1, 5, 4, 2, -1, 4, -1, 5, 7, 5, -1, 4, 2, 0, -1, 2, -1, 4, -1, 0, -1];
  const Music = {
    playing: false, bpm: 104, key: 0, mode: 'race', step: 0, next: 0, timer: null,
    start(opts) {
      if (!Snd.ac) return; Object.assign(this, opts || {});
      if (this.playing) return;
      this.playing = true; this.step = 0; this.next = Snd.ac.currentTime + 0.08;
      this.timer = setInterval(() => this._sched(), 25);
    },
    stop() { this.playing = false; clearInterval(this.timer); this.timer = null; },
    set(opts) { Object.assign(this, opts); },
    _sched() {
      const ac = Snd.ac; if (!ac || ac.state !== 'running') return;
      if (this.next < ac.currentTime - 0.5) this.next = ac.currentTime + 0.05; // resync after a pause
      const s16 = 60 / this.bpm / 4;
      while (this.next < ac.currentTime + 0.12) {
        this._play(this.step, this.next);
        this.next += s16 * (this.step % 2 ? 0.86 : 1.14);   // bhangra swing
        this.step = (this.step + 1) % 128;
      }
    },
    _play(step, t) {
      const s = step % 16, bar = (step / 16) | 0, race = this.mode === 'race';
      const root = 146.83 * Math.pow(2, this.key / 12);
      if ((race ? [0, 3, 6, 8, 11, 14] : [0, 8, 11]).includes(s)) Snd.dhol(t, s === 0 || s === 8 ? 1 : 0.6);
      if ((race ? [2, 4, 7, 10, 12, 15] : [4, 12]).includes(s)) Snd.tilli(t, s === 4 || s === 12 ? 1 : 0.55);
      if (race && s % 2 === 1) Snd.shaker(t, 0.5);
      if (race && (s === 4 || s === 12)) Snd.chimta(t);
      if (race) {
        if (s === 0 || s === 8) Snd.bassNote(t, root / 2, 0.28);
        if (s === 6) Snd.bassNote(t, root / 2 * 1.5, 0.18);
        if (s === 14) Snd.bassNote(t, root / 2 * 1.335, 0.15);
      }
      const deg = (bar % 4 < 2 ? RIFF_A : RIFF_B)[step % 32];
      if (deg >= 0 && (race || bar % 2 === 0)) Snd.tumbi(t, root * 2 * Math.pow(2, SCALE[deg] / 12), race ? 0.55 : 0.35);
      if (race && step === 112) Voice._syll({ pitch: 1.0, formant: 1 }, 'o', 'i', 1.25, 1.7, 0.28, 0.32, 0, Snd.bus.music, t);
    },
  };

  // ------------------------------------------------------------------ voices
  const VOW = { a: [800, 1150], e: [450, 1900], i: [300, 2300], o: [480, 820], u: [330, 700] };
  const vowelFor = ch => { const c = ch.toLowerCase(); return 'aeiou'.includes(c) ? c : 'aeiou'[(ch.codePointAt(0) || 0) % 5]; };
  /* Per-character voice.
     Real voices: v = which of the phone's voices for the language (wraps around), tp = TTS pitch,
                  pr = playback rate (speed + pitch, gives each rider a character), fx = effect chain.
     Cartoon:     pitch / rate / formant / fx shape the synthesized voice. */
  const PROF = {
    announcer: { v: 0, tp: 0.92, pr: 0.98, fx: 'stadium', pitch: 1.0, rate: 1.05, formant: 1.0 },
    player: { v: 1, tp: 1.0, pr: 1.05, fx: 'none', pitch: 1.05, rate: 1.1, formant: 1.0 },
    cop: { v: 2, tp: 0.8, pr: 0.96, fx: 'radio', pitch: 0.72, rate: 0.95, formant: 0.9 },
    auto: { v: 3, tp: 0.9, pr: 1.12, fx: 'none', pitch: 0.85, rate: 1.25, formant: 0.95 },
    ped: { v: 0, tp: 1.15, pr: 1.1, fx: 'none', pitch: 1.35, rate: 1.2, formant: 1.12 },
    Pappu: { v: 1, tp: 1.1, pr: 1.1, fx: 'none', pitch: 1.45, rate: 1.25, formant: 1.12 },
    Bunty: { v: 2, tp: 1.0, pr: 1.06, fx: 'none', pitch: 1.15, rate: 1.15, formant: 1.05 },
    Chintu: { v: 3, tp: 1.3, pr: 1.2, fx: 'none', pitch: 1.75, rate: 1.35, formant: 1.2 },
    Golu: { v: 0, tp: 0.85, pr: 0.92, fx: 'none', pitch: 0.88, rate: 0.85, formant: 0.95 },
    'Rocky Bhai': { v: 2, tp: 0.7, pr: 0.86, fx: 'growl', pitch: 0.55, rate: 0.85, formant: 0.82 },
    Munna: { v: 1, tp: 0.95, pr: 1.0, fx: 'none', pitch: 1.0, rate: 1.0, formant: 1.0 },
    Tinku: { v: 3, tp: 1.15, pr: 1.14, fx: 'none', pitch: 1.3, rate: 1.2, formant: 1.1 },
  };
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}"“”]/gu;
  // Short stable id for a rendered line (file name on the phone).
  function hashId(s) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'v' + (h2 >>> 0).toString(36) + '_' + (h1 >>> 0).toString(36);
  }

  const Voice = {
    mode: 'real', webVoices: [], busyUntil: 0, lastDur: 1, counts: {}, PROF,
    clips: new Map(), queue: [], inflight: null, cur: null, directUntil: 0, onChange: null,
    init() {
      if (window.speechSynthesis) {
        const load = () => { try { this.webVoices = speechSynthesis.getVoices() || []; this.counts = {}; if (this.onChange) this.onChange(); } catch (e) { } };
        load(); try { speechSynthesis.addEventListener('voiceschanged', load); } catch (e) { }
      }
    },
    native() { return window.HHNative || null; },
    /** 1 = voices ready, 0 = still starting, -1 = no speech engine on this device. */
    engineState() {
      const n = this.native();
      if (n) { try { return n.state(); } catch (e) { return -1; } }
      return window.speechSynthesis ? (this.webVoices.length ? 1 : 0) : -1;
    },
    _webFor(tag) {
      const lp = tag.split('-')[0].toLowerCase(), norm = v => (v.lang || '').replace('_', '-').toLowerCase();
      const exact = this.webVoices.filter(v => norm(v) === tag.toLowerCase());
      return exact.concat(this.webVoices.filter(v => norm(v) !== tag.toLowerCase() && norm(v).split('-')[0] === lp));
    },
    /** How many phone/browser voices can speak this BCP-47 tag. */
    voiceCount(tag) {
      const c = this.counts[tag], now = Date.now();
      if (c && (c.n > 0 || now - c.at < 2500)) return c.n;
      let n = 0; const nat = this.native();
      if (nat) { try { n = nat.state() === 1 ? nat.voices(tag) : 0; } catch (e) { n = 0; } }
      else if (window.speechSynthesis) n = this._webFor(tag).length;
      this.counts[tag] = { n, at: now };
      return n;
    },
    hasReal(tag) { return this.voiceCount(tag) > 0; },
    // Called by the Android bridge when the speech engine (re)starts.
    _engineReady() { this.counts = {}; for (const c of this.clips.values()) if (c.st === 'fail') c.st = 'new'; this._pump(); if (this.onChange) this.onChange(); },
    reset() { this.counts = {}; },
    openSettings() { const n = this.native(); if (n && n.openVoiceSettings) { try { n.openVoiceSettings(); return true; } catch (e) { } } return false; },

    stop() {
      if (this.cur) { try { this.cur.stop(); } catch (e) { } this.cur = null; }
      const n = this.native(); try { if (n) n.stop(); } catch (e) { }
      try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { }
      this.busyUntil = 0; this.directUntil = 0;
      this.lastPreset = null;                                 // a clip still loading must not play after this
    },
    clean(text) { return String(text).replace(EMOJI, '').replace(/\s+/g, ' ').trim(); },

    /* ---- rendering lines to audio clips (Android) ----
       Each line is rendered once by the phone's TTS into a WAV file, then played through Web Audio
       so it gets the character's effects. Until a clip is ready the line is spoken directly. */
    _clip(text, tag, prof) {
      const key = hashId(tag + '|' + prof.v + '|' + prof.tp + '|' + text);
      let c = this.clips.get(key);
      if (!c) { c = { key, text, tag, v: prof.v, tp: prof.tp, st: 'new', at: 0, buf: null }; this.clips.set(key, c); }
      return c;
    },
    _want(c, front) {
      if (c.st === 'fail' && Date.now() - c.at > 10000) c.st = 'new';
      if (c.st !== 'new') return;
      c.st = 'queued'; if (front) this.queue.unshift(c); else this.queue.push(c);
      this._pump();
    },
    /** Queue lines to render in the background: [{ text, who }]. */
    prewarm(items, tag) {
      if (!this.native() || this.mode !== 'real' || !this.hasReal(tag)) return;
      for (const it of items) { const s = this.clean(it.text); if (s) this._want(this._clip(s, tag, PROF[it.who] || PROF.announcer), false); }
    },
    _pump() {
      const n = this.native();
      if (this.inflight || !this.queue.length || !n) return;
      try { if (n.state() !== 1) return; } catch (e) { return; }
      const c = this.queue.shift(); this.inflight = c; c.st = 'rendering'; c.at = Date.now();
      try { n.render(c.key, c.text, c.tag, c.v, c.tp); } catch (e) { this._rendered(c.key, false); return; }
      setTimeout(() => { if (this.inflight === c) this._rendered(c.key, false); }, 8000);
    },
    _rendered(id, ok) {
      const c = this.clips.get(id);
      if (this.inflight && this.inflight.key === id) this.inflight = null;
      if (c && c.st !== 'ready') {
        if (ok) { c.st = 'file'; this._load(c); } else { c.st = 'fail'; c.at = Date.now(); }
      }
      setTimeout(() => this._pump(), 30);
    },
    _load(c) {
      if (!Snd.ac || c.st !== 'file') return;
      c.st = 'loading';
      fetch('/tts/' + c.key + '.wav').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
        .then(b => Snd.ac.decodeAudioData(b))
        .then(buf => { c.buf = buf; c.st = 'ready'; })
        .catch(() => { c.st = 'fail'; c.at = Date.now(); });
    },
    // Audio just started (first tap): decode clips rendered before that.
    audioReady() { for (const c of this.clips.values()) if (c.st === 'file') this._load(c); },
    readyCount() { let n = 0; for (const c of this.clips.values()) if (c.st === 'ready') n++; return n; },

    /* ---- voice pack: lines recorded in advance (www/voices/<id>.ogg, see tools/make_voices.py) ---- */
    hashId,
    presets: new Map(), lastPreset: null,
    hasPreset(id) { return !!(window.HH_VOICES && window.HH_VOICES.ids && window.HH_VOICES.ids[id]); },
    packSize(set) { return (window.HH_VOICES && window.HH_VOICES.sets && window.HH_VOICES.sets[set]) || 0; },
    _loadPreset(id) {
      let e = this.presets.get(id);
      if (e) { this.presets.delete(id); this.presets.set(id, e); return e.p; }      // keep recently used at the end
      e = { buf: null, p: null };
      e.p = fetch('voices/' + id + '.ogg').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
        .then(b => Snd.ac.decodeAudioData(b)).then(buf => (e.buf = buf))
        .catch(err => { this.presets.delete(id); throw err; });
      this.presets.set(id, e);
      if (this.presets.size > 90) { const old = this.presets.keys().next().value; this.presets.delete(old); }
      return e.p;
    },
    preload(ids) { if (Snd.ac) for (const id of ids) if (this.hasPreset(id)) this._loadPreset(id).catch(() => { }); },

    /** Speak a line. prio 2 interrupts; lower priorities are dropped while someone is talking.
        clip = { id, rate } of a recorded line from the voice pack, if there is one.
        Returns true when something was voiced. */
    say(text, who, tag, prio = 1, clip = null) {
      if (this.mode === 'off' || !text) return false;
      const now = performance.now();
      if (prio < 2 && now < this.busyUntil) return false;
      const clean = this.clean(text);
      if (!clean) return false;
      const prof = PROF[who] || PROF.announcer, flush = prio >= 2;
      let dur = Math.min(3.5, 0.35 + [...clean].length * 0.07 / prof.pr);
      if (this.mode === 'real' && clip && Snd.ac && this.hasPreset(clip.id)) {
        const e = this.presets.get(clip.id), rate = clip.rate || 1;
        this.lastPreset = clip.id;
        if (e && e.buf) dur = this._playBuf(e.buf, prof, rate, flush);
        else {
          this._loadPreset(clip.id).then(buf => {
            if (this.lastPreset === clip.id && performance.now() - now < 900) { const d = this._playBuf(buf, prof, rate, flush); this.busyUntil = performance.now() + d * 1000 + 150; }
          }).catch(() => { });
        }
      } else if (this.mode === 'real' && tag && this.hasReal(tag)) {
        if (this.native()) {
          const c = this._clip(clean, tag, prof);
          if (c.st === 'file') this._load(c);
          if (c.st === 'ready' && Snd.ac) dur = this._playBuf(c.buf, prof, prof.pr, flush);
          else { this._direct(clean, prof, tag, flush); this._want(c, true); }
        } else this._direct(clean, prof, tag, flush);
      } else if (Snd.ac) dur = this.babble(clean, prof) || dur;
      this.busyUntil = now + dur * 1000 + 150; this.lastDur = dur;
      return true;
    },
    _playBuf(buf, prof, rate, flush) {
      const ac = Snd.ac;
      if (flush) {
        if (this.cur) { try { this.cur.stop(); } catch (e) { } this.cur = null; }
        if (performance.now() < this.directUntil) { const n = this.native(); try { if (n) n.stop(); } catch (e) { } }
      }
      if (!flush && this.cur) { try { this.cur.stop(); } catch (e) { } }
      const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
      const t0 = ac.currentTime + 0.03, dur = buf.duration / rate;
      const g = ac.createGain(); g.gain.value = 1.3;
      src.connect(g); g.connect(this._fx(prof.fx, t0, dur, null, true));
      src.start(t0); this.cur = src;
      src.onended = () => { if (this.cur === src) this.cur = null; };
      Snd.duck(dur + 0.25);
      return dur;
    },
    // Speak straight through the TTS engine (no effects). Used until a clip is rendered, and in browsers.
    _direct(text, prof, tag, flush) {
      const pitch = clamp(prof.tp * Math.sqrt(prof.pr), 0.5, 2), rate = clamp(prof.pr, 0.6, 1.6);
      if (prof.fx === 'radio') Snd.radioChirp();
      this.directUntil = performance.now() + 2500;
      const n = this.native();
      if (n) { try { n.speak(text, tag, prof.v, pitch, rate, !!flush); } catch (e) { } return; }
      const s = window.speechSynthesis; if (!s) return;
      try {
        if (flush) s.cancel();
        const u = new SpeechSynthesisUtterance(text); u.lang = tag;
        const vs = this._webFor(tag); if (vs.length) u.voice = vs[prof.v % vs.length];
        u.pitch = pitch; u.rate = rate; u.volume = 1;
        s.speak(u);
      } catch (e) { }
    },
    // Effects chain. real = a recorded TTS clip (gentler settings so words stay clear).
    _fx(kind, t0, dur, dest, real) {
      const ac = Snd.ac, out = dest || Snd.bus.voice, inp = ac.createGain();
      if (kind === 'radio') {
        const ws = ac.createWaveShaper(); ws.curve = distCurve(real ? 5 : 30);
        const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = real ? 450 : 650;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = real ? 3400 : 2800;
        const g = ac.createGain(); g.gain.value = real ? 0.75 : 0.5;
        inp.connect(ws); ws.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
        Snd.static(t0 - 0.06, dur + 0.14, 0.03); Snd.radioChirp(t0 - 0.12); Snd.radioChirp(t0 + dur + 0.03);
      } else if (kind === 'stadium' || kind === 'echo') {
        const d = ac.createDelay(1); d.delayTime.value = kind === 'stadium' ? 0.21 : 0.14;
        const fb = ac.createGain(); fb.gain.value = kind === 'stadium' ? (real ? 0.3 : 0.38) : 0.28;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
        inp.connect(out); inp.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(out);
      } else if (kind === 'growl') {
        const ws = ac.createWaveShaper(); ws.curve = distCurve(real ? 4 : 7);
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = real ? 1800 : 2300;
        const g = ac.createGain(); g.gain.value = real ? 0.35 : 0.7;
        inp.connect(ws); ws.connect(lp); lp.connect(g); g.connect(out);
        if (real) { const dry = ac.createGain(); dry.gain.value = 0.8; inp.connect(dry); dry.connect(out); }
      } else inp.connect(out);
      return inp;
    },
    // Cartoon voice: formant-synthesized babble that follows the text's length and punctuation.
    babble(text, prof) {
      const ac = Snd.ac; if (!ac) return 0;
      const L = [...text].filter(ch => /\p{L}/u.test(ch));
      const indic = L.some(ch => ch.codePointAt(0) > 0x08ff);
      const n = clamp(Math.round(indic ? L.length * 0.75 : L.length / 2.6), 1, 10);
      const sd = 0.105 / prof.rate, t0 = ac.currentTime + 0.04, dur = n * sd, f0 = 165 * prof.pitch;
      const inp = this._fx(prof.fx, t0, dur);
      const src = ac.createOscillator(); src.type = 'sawtooth';
      const vib = ac.createOscillator(); vib.frequency.value = 5.5; const vg = ac.createGain(); vg.gain.value = f0 * 0.025;
      vib.connect(vg); vg.connect(src.frequency);
      const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6;
      const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 8;
      const mix = ac.createGain(); mix.gain.value = 2.4; const env = ac.createGain(); env.gain.value = 0.0001;
      src.connect(f1); src.connect(f2); f1.connect(mix); f2.connect(mix); mix.connect(env); env.connect(inp);
      const ns = ac.createBufferSource(); ns.buffer = Snd.noiseBuf;
      const nh = ac.createBiquadFilter(); nh.type = 'highpass'; nh.frequency.value = 2600;
      const ng = ac.createGain(); ng.gain.value = 0; ns.connect(nh); nh.connect(ng); ng.connect(inp);
      const ex = /!/.test(text), q = /\?/.test(text);
      for (let i = 0; i < n; i++) {
        const t = t0 + i * sd, ch = L[Math.floor(i * L.length / n)] || 'a', vw = VOW[vowelFor(ch)];
        f1.frequency.setValueAtTime(vw[0] * prof.formant, t); f2.frequency.setValueAtTime(vw[1] * prof.formant, t);
        let pf = f0 * (1 + 0.1 * Math.sin(i * 1.9 + f0) + rand(-0.04, 0.04));
        if (i === 0 && ex) pf *= 1.12;
        if (i === n - 1) pf *= q ? 1.3 : ex ? 1.2 : 0.85;
        src.frequency.setValueAtTime(pf, t);
        if (i === n - 1) src.frequency.linearRampToValueAtTime(pf * (q ? 1.25 : 0.82), t + sd);
        env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(0.42, t + 0.018);
        env.gain.setValueAtTime(0.42, t + sd * 0.62); env.gain.linearRampToValueAtTime(0.0001, t + sd * 0.95);
        if (i % 2 === 0 || Math.random() < 0.4) { ng.gain.setValueAtTime(0.16, t); ng.gain.linearRampToValueAtTime(0, t + 0.025); }
      }
      const end = t0 + dur + 0.1;
      for (const s of [src, vib]) { s.start(t0); s.stop(end); }
      ns.start(t0, Math.random()); ns.stop(end);
      return dur;
    },
    // One sliding vowel: used for grunts, the crowd and the music's "Hoi!".
    _syll(prof, v1, v2, p1, p2, dur, vol, breath, dest, at) {
      const ac = Snd.ac; if (!ac) return;
      const t = at || ac.currentTime + 0.02, f0 = 165 * (prof.pitch || 1), fm = prof.formant || 1;
      const out = dest || this._fx(prof.fx, t, dur);
      const src = ac.createOscillator(); src.type = 'sawtooth';
      src.frequency.setValueAtTime(f0 * p1, t); src.frequency.linearRampToValueAtTime(f0 * p2, t + dur);
      const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6;
      const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 8;
      f1.frequency.setValueAtTime(VOW[v1][0] * fm, t); f1.frequency.linearRampToValueAtTime(VOW[v2][0] * fm, t + dur);
      f2.frequency.setValueAtTime(VOW[v1][1] * fm, t); f2.frequency.linearRampToValueAtTime(VOW[v2][1] * fm, t + dur);
      const env = ac.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(vol, t + 0.02);
      env.gain.setValueAtTime(vol, t + dur * 0.6); env.gain.linearRampToValueAtTime(0.0001, t + dur);
      const mix = ac.createGain(); mix.gain.value = 2.4;
      src.connect(f1); src.connect(f2); f1.connect(mix); f2.connect(mix); mix.connect(env); env.connect(out);
      src.start(t); src.stop(t + dur + 0.05);
      if (breath) Snd._nz(t, dur, breath * vol, 'bandpass', 1300, 1, out);
    },
    // Short effort sounds for the cartoon voices (real voices speak lines instead).
    grunt(kind, who) {
      if (this.mode === 'off' || !Snd.ac) return;
      const p = PROF[who] || PROF.player;
      switch (kind) {
        case 'hup': this._syll(p, 'a', 'a', 1.05, 1.3, 0.12, 0.38); break;
        case 'oof': this._syll(p, 'o', 'u', 1.15, 0.75, 0.22, 0.42, 0.35); break;
        case 'aah': this._syll(p, 'a', 'a', 1.55, 0.7, 0.6, 0.45, 0.15); break;
        case 'uff': this._syll(p, 'u', 'u', 1.0, 0.8, 0.16, 0.38, 0.4); break;
        case 'yay': this._syll(p, 'e', 'a', 1.0, 1.5, 0.35, 0.4); break;
        case 'ahh': this._syll(p, 'a', 'a', 0.95, 0.8, 0.5, 0.3, 0.5); break;
      }
    },
  };
  Voice.init();

  return { Snd, Music, Voice };
})();
