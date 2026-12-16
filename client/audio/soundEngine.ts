export type SfxKind = 'waiting' | 'success' | 'failure' | 'pet';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainNode: AudioNode | null = null;
  private rainGain: GainNode | null = null;
  private lofiTimer: number | null = null;
  private lofiStep = 0;

  private sfxEnabled = true;
  private lofiEnabled = false;
  private rainEnabled = false;
  private volume = 0.65;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.rainEnabled && !this.rainNode) {
      this.startRain();
    }
    if (this.lofiEnabled && this.lofiTimer === null) {
      this.startLofi();
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public setLofiEnabled(enabled: boolean): void {
    this.lofiEnabled = enabled;
    if (enabled) {
      this.ensureContext();
      this.startLofi();
    } else {
      this.stopLofi();
    }
  }

  public setRainEnabled(enabled: boolean): void {
    this.rainEnabled = enabled;
    if (enabled) {
      this.ensureContext();
      this.startRain();
    } else {
      this.stopRain();
    }
  }

  public playSfx(kind: SfxKind, force = false): void {
    if (!force && !this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const playTone = (
      freq: number,
      startOffset: number,
      dur: number,
      type: OscillatorType,
      peak: number,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(peak, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (kind === 'waiting') {
      // Crisp RPG attention two-tone chime (C5 -> E5)
      playTone(523.25, 0, 0.14, 'square', 0.13);
      playTone(659.25, 0.1, 0.22, 'square', 0.14);
    } else if (kind === 'success') {
      // Bright 8-bit victory triad (C5 -> E5 -> G5 -> C6)
      playTone(523.25, 0, 0.11, 'square', 0.12);
      playTone(659.25, 0.08, 0.11, 'square', 0.12);
      playTone(783.99, 0.16, 0.13, 'square', 0.13);
      playTone(1046.5, 0.25, 0.24, 'triangle', 0.16);
    } else if (kind === 'failure') {
      // Soft descending low bonk (A3 -> E3)
      playTone(220, 0, 0.14, 'triangle', 0.2);
      playTone(164.81, 0.11, 0.24, 'triangle', 0.18);
    } else if (kind === 'pet') {
      // Adorable rising purr/chirp blip
      playTone(698.46, 0, 0.07, 'sine', 0.14);
      playTone(880, 0.06, 0.12, 'sine', 0.12);
    }
  }

  private startRain(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.rainNode) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-ish filtered noise for cozy rain drizzle
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.45;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.14;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.rainNode = src;
    this.rainGain = gain;
  }

  private stopRain(): void {
    if (this.rainNode) {
      try {
        (this.rainNode as AudioBufferSourceNode).stop();
      } catch {
        // Ignore already stopped source
      }
      this.rainNode.disconnect();
      this.rainNode = null;
    }
    if (this.rainGain) {
      this.rainGain.disconnect();
      this.rainGain = null;
    }
  }

  private startLofi(): void {
    if (this.lofiTimer !== null) return;
    // Warm cozy lo-fi jazz chord progression (Cmaj7 -> Am7 -> Dm7 -> G7)
    const chords: ReadonlyArray<ReadonlyArray<number>> = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [293.66, 349.23, 440.0, 523.25],
      [246.94, 293.66, 349.23, 440.0],
    ];

    const triggerChord = () => {
      if (!this.lofiEnabled || !this.ctx || !this.masterGain) return;
      if (this.ctx.state === 'suspended') return;
      const notes = chords[this.lofiStep % chords.length]!;
      this.lofiStep += 1;

      const now = this.ctx.currentTime;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 820;
      filter.connect(this.masterGain);

      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * 0.5, now + idx * 0.04);
        g.gain.setValueAtTime(0.0001, now + idx * 0.04);
        g.gain.linearRampToValueAtTime(0.036, now + idx * 0.04 + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
        osc.connect(g);
        g.connect(filter);
        osc.start(now + idx * 0.04);
        osc.stop(now + 2.45);
      });
    };

    triggerChord();
    this.lofiTimer = window.setInterval(triggerChord, 2500);
  }

  private stopLofi(): void {
    if (this.lofiTimer !== null) {
      window.clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
  }

  public destroy(): void {
    this.stopRain();
    this.stopLofi();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
