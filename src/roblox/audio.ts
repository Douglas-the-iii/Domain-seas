/**
 * Zero-dependency Web Audio synthesizer for Infinity hum, Hollow Purple, Reversal Red,
 * Lapse Blue, Teleportation, Domain Expansion, Sukuna Cleave, cartoon oof pop, and Emotes.
 */
export class ChaseAudioEngine {
  private ctx: AudioContext | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private enabled = false;

  enable() {
    if (this.enabled) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = 56;
    filter.type = "lowpass";
    filter.frequency.value = 180;
    gain.gain.value = 0.038;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();

    this.humOsc = osc;
    this.humGain = gain;
    this.enabled = true;
  }

  disable() {
    if (!this.enabled) return;
    try {
      this.humOsc?.stop();
      this.humOsc?.disconnect();
      this.humGain?.disconnect();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.humOsc = null;
    this.humGain = null;
    this.ctx = null;
    this.enabled = false;
  }

  setTechniqueHum(mode: "infinity" | "blue" | "red" | "purple" | "domain") {
    if (!this.enabled || !this.ctx || !this.humOsc || !this.humGain) return;
    const now = this.ctx.currentTime;
    const freqMap = {
      infinity: 56,
      blue: 74,
      red: 82,
      purple: 96,
      domain: 44,
    };
    const volMap = {
      infinity: 0.038,
      blue: 0.06,
      red: 0.06,
      purple: 0.085,
      domain: 0.1,
    };
    this.humOsc.frequency.setTargetAtTime(freqMap[mode], now, 0.14);
    this.humGain.gain.setTargetAtTime(volMap[mode], now, 0.14);
  }

  playHollowPurpleBoom() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    const sweep = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sweep.type = "sawtooth";
    sweep.frequency.setValueAtTime(160, now);
    sweep.frequency.exponentialRampToValueAtTime(680, now + 0.58);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.085, now + 0.48);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sweep.connect(sGain);
    sGain.connect(this.ctx.destination);
    sweep.start(now);
    sweep.stop(now + 0.75);

    const boom = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boom.type = "sine";
    boom.frequency.setValueAtTime(150, now + 0.6);
    boom.frequency.exponentialRampToValueAtTime(26, now + 1.48);
    bGain.gain.setValueAtTime(0.001, now + 0.6);
    bGain.gain.linearRampToValueAtTime(0.24, now + 0.65);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    boom.connect(bGain);
    bGain.connect(this.ctx.destination);
    boom.start(now + 0.6);
    boom.stop(now + 1.6);
  }

  playBluePull() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.52);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playRedBlast() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.35);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  playTeleport() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playDomainExpansion() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [110, 165, 220, 330];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.96, now + 1.8);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 2.05);
    }
  }

  playSlash() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playCartoonOof() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playEmotePop() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}
