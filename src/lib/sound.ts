/**
 * Procedural Web Audio API sound engine for TV Host display.
 * Zero external MP3 dependencies — crisp, studio-grade cues with Mute toggle.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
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

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Subtle studio countdown tick */
  public tick(urgent = false): void {
    this.playTone(urgent ? 980 : 660, urgent ? 0.09 : 0.06, 'triangle', urgent ? 0.14 : 0.07);
  }

  /** Crisp dot-drop pop on number line */
  public dotPop(pitchIndex = 0): void {
    const base = 360 + Math.min(pitchIndex, 10) * 42;
    this.playTone(base, 0.11, 'sine', 0.14, 0, base * 1.25);
  }

  /** Player joined or locked in */
  public lockChime(): void {
    this.playTone(587.33, 0.09, 'sine', 0.09, 0);
    this.playTone(880, 0.12, 'sine', 0.09, 0.05);
  }

  /** Phase transition whoosh-chime */
  public phaseShift(): void {
    this.playTone(329.63, 0.14, 'triangle', 0.11, 0);
    this.playTone(493.88, 0.18, 'triangle', 0.11, 0.07);
  }

  /** Wiretap radar ping */
  public wiretapAlert(): void {
    this.playTone(1046.5, 0.12, 'sine', 0.14, 0);
    this.playTone(1046.5, 0.12, 'sine', 0.14, 0.18);
    this.playTone(1318.5, 0.25, 'sine', 0.16, 0.36);
  }

  /** Rigger BUSTED buzzer */
  public bustBuzzer(): void {
    this.playTone(170, 0.38, 'sawtooth', 0.14, 0, 125);
    this.playTone(145, 0.42, 'square', 0.1, 0.04, 110);
  }

  /** Heist succeeded brass fanfare */
  public heistFanfare(): void {
    this.playTone(392.0, 0.16, 'triangle', 0.15, 0);
    this.playTone(493.88, 0.16, 'triangle', 0.15, 0.12);
    this.playTone(587.33, 0.18, 'triangle', 0.16, 0.24);
    this.playTone(783.99, 0.45, 'triangle', 0.18, 0.36);
  }

  /** Crowd Held the Line clean major chord */
  public crowdWin(): void {
    this.playTone(523.25, 0.28, 'sine', 0.13, 0);
    this.playTone(659.25, 0.28, 'sine', 0.13, 0.08);
    this.playTone(783.99, 0.36, 'sine', 0.14, 0.16);
  }

  /** Dramatic suspense beat reveal */
  public revealSting(): void {
    this.playTone(220, 0.22, 'triangle', 0.13, 0, 260);
    this.playTone(440, 0.28, 'sine', 0.1, 0.08);
  }
}

export const sound = new SoundEngine();
