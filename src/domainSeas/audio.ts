/**
 * Procedural Web Audio synthesizer for Domain Seas RPG.
 * Zero external audio assets needed.
 */
export class DomainSeasAudio {
  private ctx: AudioContext | null = null;
  private enabled = false;

  enable() {
    if (this.enabled) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.enabled = true;
  }

  setEnabled(val: boolean) {
    if (val) this.enable();
    else this.disable();
  }

  isEnabled() {
    return this.enabled;
  }

  disable() {
    if (!this.enabled) return;
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.enabled = false;
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume = 0.08,
    delay = 0
  ) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPunch() {
    this.tone("triangle", 190, 62, 0.14, 0.11);
  }

  playSlash() {
    this.tone("sawtooth", 680, 120, 0.16, 0.075);
  }

  playTechnique(kind: "bolt" | "slash" | "aoe" | "dash" | "heal" | "domain") {
    if (kind === "domain") {
      this.tone("sine", 92, 86, 1.3, 0.12);
      this.tone("triangle", 184, 172, 1.3, 0.07);
      this.tone("triangle", 276, 260, 1.2, 0.055);
    } else if (kind === "aoe") {
      this.tone("sawtooth", 220, 48, 0.45, 0.1);
      this.tone("sine", 140, 34, 0.65, 0.14, 0.05);
    } else if (kind === "bolt") {
      this.tone("sine", 540, 180, 0.24, 0.09);
    } else if (kind === "dash") {
      this.tone("triangle", 760, 260, 0.16, 0.08);
    } else if (kind === "heal") {
      this.tone("sine", 420, 680, 0.24, 0.08);
      this.tone("sine", 580, 880, 0.26, 0.07, 0.08);
    } else {
      this.playSlash();
    }
  }

  playDouglas() {
    this.tone("sine", 660, 880, 0.1, 0.07);
    this.tone("sine", 880, 1180, 0.16, 0.07, 0.07);
  }

  playEat() {
    this.tone("triangle", 260, 420, 0.12, 0.09);
    this.tone("triangle", 320, 560, 0.14, 0.09, 0.12);
    this.tone("sine", 520, 940, 0.35, 0.11, 0.24);
  }

  playSpinTick() {
    this.tone("square", 620, 480, 0.04, 0.03);
  }

  playSpinWin(rarity: "common" | "rare" | "mythic" | "legendary") {
    if (rarity === "legendary") {
      this.tone("triangle", 440, 440, 0.16, 0.1, 0);
      this.tone("triangle", 554, 554, 0.16, 0.1, 0.12);
      this.tone("triangle", 659, 659, 0.18, 0.1, 0.24);
      this.tone("sine", 880, 920, 0.65, 0.12, 0.38);
    } else if (rarity === "mythic") {
      this.tone("triangle", 392, 588, 0.25, 0.1);
      this.tone("sine", 588, 784, 0.4, 0.1, 0.14);
    } else {
      this.tone("sine", 380, 560, 0.22, 0.08);
    }
  }

  playLevelUp() {
    this.tone("triangle", 330, 330, 0.12, 0.09, 0);
    this.tone("triangle", 440, 440, 0.12, 0.09, 0.1);
    this.tone("triangle", 554, 554, 0.14, 0.09, 0.2);
    this.tone("sine", 659, 668, 0.55, 0.12, 0.3);
  }

  playJump() {
    this.tone("sine", 210, 420, 0.12, 0.06);
  }

  playBossRoar() {
    this.tone("sawtooth", 140, 42, 0.9, 0.12);
    this.tone("triangle", 90, 34, 1.1, 0.14, 0.05);
  }

  playVictory() {
    this.tone("triangle", 392, 392, 0.2, 0.1, 0);
    this.tone("triangle", 494, 494, 0.2, 0.1, 0.16);
    this.tone("triangle", 587, 587, 0.2, 0.1, 0.32);
    this.tone("sine", 784, 790, 0.85, 0.13, 0.48);
  }
}
