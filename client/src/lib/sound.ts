// Procedural Web Audio API sound effects (zero external audio downloads needed!)
class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.7;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainScale = 0.2,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    const vol = Math.max(0.001, this.volume * gainScale);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click() {
    this.playTone(540, 720, 0.06, 'triangle', 0.14);
  }

  jump() {
    this.playTone(260, 620, 0.14, 'triangle', 0.22);
  }

  duck() {
    this.playTone(280, 140, 0.09, 'sine', 0.15);
  }

  obstaclePass() {
    this.playTone(520, 660, 0.05, 'sine', 0.06);
  }

  coinMilestone() {
    this.playTone(660, 660, 0.09, 'triangle', 0.2, 0);
    this.playTone(880, 880, 0.11, 'triangle', 0.2, 0.07);
    this.playTone(1174, 1174, 0.18, 'triangle', 0.22, 0.14);
  }

  crash() {
    this.playTone(180, 50, 0.28, 'sawtooth', 0.26);
    this.playTone(110, 35, 0.35, 'square', 0.18, 0.04);
  }

  countdown(go = false) {
    if (go) {
      this.playTone(880, 1174, 0.22, 'triangle', 0.24);
    } else {
      this.playTone(440, 440, 0.12, 'triangle', 0.18);
    }
  }

  boxShake() {
    this.playTone(140, 220, 0.08, 'triangle', 0.16);
  }

  boxReveal(rarity: string) {
    const notes =
      rarity === 'mythic' || rarity === 'legendary'
        ? [523, 659, 784, 1046, 1318, 1568]
        : rarity === 'epic' || rarity === 'rare'
          ? [523, 659, 784, 1046]
          : [440, 554, 659];
    notes.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.28, 'triangle', 0.22, i * 0.085);
    });
  }
}

export const sfx = new SoundEngine();
