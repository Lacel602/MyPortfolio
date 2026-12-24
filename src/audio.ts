// Decoded effects and continuous ambience share one mute control.
// Lazy data URLs keep the samples out of the initial bundle and avoid
// browser download handlers intercepting individual MP3 requests.
const sampleUrls = import.meta.glob<string>("../assets/sfx/*.mp3", { query: "?inline", import: "default" });
const clips = [
  "SlimeMove2", "WalkInBush", "WalkInBush2", "ShipBell",
  "WoodDoorOpen", "MagicOpenDoor", "UIClick",
  "SoftWoosh", "BookHover", "BookPlace", "PageChange",
] as const;
type Clip = typeof clips[number];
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
  private samples = new Map<Clip, Promise<AudioBuffer | null>>();
  private secondBush = false;
  private nextRustle = 0;
  private nextBookHover = 0;
  private birds = 0;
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
      for (const clip of clips) this.load(clip);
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

  private load(clip: Clip) {
    const cached = this.samples.get(clip);
    if (cached) return cached;
    const ctx = this.ctx!;
    const sample = sampleUrls["../assets/sfx/" + clip + ".mp3"]()
      .then((url) => fetch(url))
      .then((response) => response.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .catch((error) => {
        this.samples.delete(clip);
        console.warn("Could not load sound", clip, error);
        return null;
      });
    this.samples.set(clip, sample);
    return sample;
  }

  private play(clip: Clip, volume: number, offset = 0, rate = 1) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const requested = performance.now();
    void this.load(clip).then((buffer) => {
      if (!buffer || this.muted || document.hidden || performance.now() - requested > 500) return;
      const src = this.source(buffer, false);
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.playbackRate.value = rate;
      src.connect(gain).connect(this.master);
      src.start(0, offset);
    });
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
    // Soft indoor drone.
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0;
    roomGain.connect(this.master);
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
    this.outside = 1 - interior;
    const now = performance.now();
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

  move(strength: number) {
    this.play("SlimeMove2", 0.22 + strength * 0.12, 0.055, 0.95 + Math.random() * 0.1);
  }
  rustle(strength = 1) {
    const now = performance.now();
    if (now < this.nextRustle) return;
    this.nextRustle = now + 330;
    this.play(this.secondBush ? "WalkInBush2" : "WalkInBush", 0.64 * strength, 0.26);
    this.secondBush = !this.secondBush;
  }
  doorOpen() {
    this.play("WoodDoorOpen", 0.72);
    this.play("MagicOpenDoor", 0.43);
  }
  exitDoor() {
    this.play("MagicOpenDoor", 0.58);
  }
  doorClose() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.tone(t, "sine", 120, 42, 0.22, 0.35);
    this.burst(t, 0.12, 0.2, this.filter("lowpass", 380, 1));
    this.burst(t + 0.09, 0.025, 0.18, this.filter("highpass", 3200, 1));
    this.tone(t + 0.09, "triangle", 2100, 1900, 0.03, 0.05);
  }
  bell() {
    this.play("ShipBell", 0.55);
  }
  click() {
    this.play("UIClick", 0.3);
  }
  zoom() {
    this.play("SoftWoosh", 0.8, 0.075);
  }
  bookHover() {
    const now = performance.now();
    if (!this.ready || this.muted || now < this.nextBookHover) return;
    this.nextBookHover = now + 140;
    this.play("BookHover", 1.1, 0.145);
  }
  bookPlace() {
    this.play("BookPlace", 2.2, 0.12);
  }
  pageChange() {
    this.play("PageChange", 2.1, 0.15);
  }
  private chirp() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    const base = 2200 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let k = 0; k < notes; k++)
      this.tone(t + k * 0.12, "sine", base * (1 + (k % 2) * 0.18), base * 1.35, 0.07, 0.025, 0.004);
  }
}

export const sound = new VillageAudio();
