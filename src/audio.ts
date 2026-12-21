// Procedural sound for the village: everything is synthesized with Web Audio,
// so there are no audio files to load. Nothing plays until a user gesture.
type Bed = { gain: GainNode };
const KEY = "slime-village-muted";

class VillageAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private ocean?: Bed;
  private fall?: Bed;
  private room?: Bed;
  private crackle = 0;
  private birds = 0;
  private interior = 0;
  private outside = 0;
  muted = (() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  })();

  get ready() {
    return !!this.ctx && this.ctx.state === "running";
  }

  unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Context) return;
      this.ctx = new Context();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.75;
      this.master.connect(this.ctx.destination);
      this.white = this.buffer(2, () => Math.random() * 2 - 1);
      let last = 0;
      this.brown = this.buffer(4, () => {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        return last * 3.5;
      });
      this.buildBeds();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    try {
      localStorage.setItem(KEY, muted ? "1" : "0");
    } catch {
      /* private mode */
    }
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.08);
  }

  suspend(paused: boolean) {
    if (!this.ctx) return;
    if (paused && this.ctx.state === "running") void this.ctx.suspend();
    if (!paused && this.ctx.state === "suspended") void this.ctx.resume();
  }

  private buffer(seconds: number, sample: () => number) {
    const ctx = this.ctx!;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = sample();
    return b;
  }
  private source(buffer: AudioBuffer, loop = true) {
    const s = this.ctx!.createBufferSource();
    s.buffer = buffer;
    s.loop = loop;
    return s;
  }
  private lfo(rate: number, depth: number, target: AudioParam) {
    const o = this.ctx!.createOscillator();
    o.frequency.value = rate;
    const g = this.ctx!.createGain();
    g.gain.value = depth;
    o.connect(g).connect(target);
    o.start();
  }
  private filter(type: BiquadFilterType, frequency: number, q = 0.7) {
    const f = this.ctx!.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  }

  private buildBeds() {
    const ctx = this.ctx!;
    // Ocean: brown-noise swell with a slowly breathing filter, plus a hiss of foam.
    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0;
    oceanGain.connect(this.master);
    const swell = ctx.createGain();
    swell.gain.value = 0.55;
    this.lfo(0.11, 0.4, swell.gain);
    const low = this.filter("lowpass", 520);
    this.lfo(0.07, 260, low.frequency);
    const oceanSrc = this.source(this.brown);
    oceanSrc.connect(low).connect(swell).connect(oceanGain);
    oceanSrc.start();
    const hiss = ctx.createGain();
    hiss.gain.value = 0.05;
    this.lfo(0.11, 0.045, hiss.gain);
    const s1 = this.source(this.white);
    s1.connect(this.filter("highpass", 1800)).connect(hiss).connect(oceanGain);
    s1.start();
    this.ocean = { gain: oceanGain };
    // Waterfall: steady band-limited rush.
    const fallGain = ctx.createGain();
    fallGain.gain.value = 0;
    fallGain.connect(this.master);
    const s2 = this.source(this.white);
    s2.connect(this.filter("bandpass", 1100, 0.45)).connect(this.filter("lowpass", 3400)).connect(fallGain);
    s2.start(0, 0.7);
    this.fall = { gain: fallGain };
    // Interior: warm fire rumble and a soft, slightly eerie drone.
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0;
    roomGain.connect(this.master);
    const s3 = this.source(this.brown);
    const rumble = ctx.createGain();
    rumble.gain.value = 0.35;
    s3.connect(this.filter("lowpass", 240)).connect(rumble).connect(roomGain);
    s3.start(0, 1.3);
    for (const [f, detune] of [[110, -4], [164.8, 5], [220.5, 0]]) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = 0.018;
      this.lfo(0.2 + f / 1000, 0.012, g.gain);
      o.connect(g).connect(roomGain);
      o.start();
    }
    this.room = { gain: roomGain };
  }

  // Called every frame with how loud each bed should be (0..1).
  ambience(ocean: number, fall: number, interior: number) {
    if (!this.ctx || !this.ocean || !this.fall || !this.room) return;
    const t = this.ctx.currentTime;
    this.ocean.gain.gain.setTargetAtTime(ocean * 0.5, t, 0.4);
    this.fall.gain.gain.setTargetAtTime(fall * 0.32, t, 0.3);
    this.room.gain.gain.setTargetAtTime(interior * 0.6, t, 0.5);
    this.interior = interior;
    this.outside = 1 - interior;
    const now = performance.now();
    if (interior > 0.5 && now > this.crackle) {
      this.crackle = now + 60 + Math.random() * 380;
      this.pop(0.05 + Math.random() * 0.12);
    }
    if (this.outside > 0.5 && now > this.birds) {
      if (this.birds) this.chirp();
      this.birds = now + 5000 + Math.random() * 9000;
    }
  }

  private envelope(gain: GainNode, at: number, attack: number, peak: number, decay: number) {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }
  private burst(at: number, duration: number, peak: number, filter: BiquadFilterNode, offset = Math.random()) {
    const ctx = this.ctx!;
    const s = this.source(this.white, false);
    const g = ctx.createGain();
    s.connect(filter).connect(g).connect(this.master);
    this.envelope(g, at, 0.004, peak, duration);
    s.start(at, offset, duration + 0.05);
  }
  private tone(at: number, type: OscillatorType, from: number, to: number, duration: number, peak: number, attack = 0.005) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + duration);
    const g = ctx.createGain();
    o.connect(g).connect(this.master);
    this.envelope(g, at, attack, peak, duration);
    o.start(at);
    o.stop(at + duration + attack + 0.05);
    return o;
  }

  land(strength: number) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const pitch = 0.9 + Math.random() * 0.2;
    this.tone(t, "sine", 210 * pitch, 80 * pitch, 0.12 + strength * 0.08, 0.12 + strength * 0.2);
    this.burst(t, 0.06 + strength * 0.05, 0.05 + strength * 0.1, this.filter("lowpass", 700 + strength * 500, 1.2));
  }
  jump() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const o = this.tone(t, "sine", 260, 720, 0.2, 0.16, 0.01);
    this.lfo(18, 25, o.frequency);
  }
  rustle(strength = 1) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    for (let k = 0; k < 5; k++)
      this.burst(
        t + k * 0.045 + Math.random() * 0.03,
        0.05 + Math.random() * 0.06,
        (0.04 + Math.random() * 0.05) * strength,
        this.filter("bandpass", 2600 + Math.random() * 2400, 0.9),
      );
  }
  doorOpen() {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    this.burst(t, 0.05, 0.25, this.filter("bandpass", 2800, 2));
    this.tone(t, "square", 1700, 1500, 0.02, 0.04);
    // Creak: a buzzy source pushed through a sweeping resonant filter, chopped by stick-slip.
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(62, t + 0.08);
    o.frequency.linearRampToValueAtTime(88, t + 0.5);
    o.frequency.linearRampToValueAtTime(70, t + 0.95);
    const band = this.filter("bandpass", 600, 14);
    band.frequency.setValueAtTime(520, t + 0.08);
    band.frequency.linearRampToValueAtTime(1350, t + 0.45);
    band.frequency.linearRampToValueAtTime(760, t + 0.95);
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    this.lfo(23, 0.5, chop.gain);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.2);
    g.gain.setValueAtTime(0.3, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
    o.connect(band).connect(chop).connect(g).connect(this.master);
    o.start(t + 0.08);
    o.stop(t + 1.1);
    this.tone(t + 0.95, "sine", 95, 50, 0.18, 0.2);
  }
  doorClose() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(t, "sine", 120, 42, 0.22, 0.35);
    this.burst(t, 0.12, 0.2, this.filter("lowpass", 380, 1));
    this.burst(t + 0.09, 0.025, 0.18, this.filter("highpass", 3200, 1));
    this.tone(t + 0.09, "triangle", 2100, 1900, 0.03, 0.05);
  }
  portal() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    for (let k = 0; k < 4; k++) this.tone(t + k * 0.06, "sine", 520 * (1 + k * 0.5), 1400 * (1 + k * 0.3), 0.5, 0.05);
    this.burst(t, 0.6, 0.06, this.filter("bandpass", 5000, 3));
  }
  bell() {
    if (!this.ready || this.outside < 0.5) return;
    const t = this.ctx!.currentTime;
    for (const [f, g] of [[740, 0.08], [1110, 0.05], [1665, 0.03], [2220, 0.015]])
      for (const at of [t, t + 0.55]) this.tone(at, "sine", f, f * 0.995, 1.4, g, 0.003);
  }
  click() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(t, "triangle", 900, 620, 0.06, 0.06);
  }
  private chirp() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const base = 2200 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let k = 0; k < notes; k++)
      this.tone(t + k * 0.12, "sine", base * (1 + (k % 2) * 0.18), base * 1.35, 0.07, 0.025, 0.004);
  }
  private pop(strength: number) {
    if (!this.ready || this.interior < 0.5) return;
    const t = this.ctx!.currentTime;
    this.burst(t, 0.01 + Math.random() * 0.03, strength, this.filter("highpass", 1500 + Math.random() * 2500, 0.8));
  }
}

export const sound = new VillageAudio();
