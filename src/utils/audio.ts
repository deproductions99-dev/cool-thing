// Procedural Web Audio API racing sound synthesizer (zero external audio files)

class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private driftSource: AudioBufferSourceNode | null = null;
  private nitroGain: GainNode | null = null;
  private nitroSource: AudioBufferSourceNode | null = null;
  private volume = 0.65;
  private enabled = true;
  private isEngineRunning = false;

  public configure(volume: number, enabled: boolean): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.04);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? this.volume : 0;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playUiClick(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.055);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playEngineRevSweep(durationSec = 2.4): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + durationSec * 0.52);
    filter.frequency.exponentialRampToValueAtTime(360, now + durationSec);

    osc1.frequency.setValueAtTime(52, now);
    osc1.frequency.exponentialRampToValueAtTime(195, now + durationSec * 0.45);
    osc1.frequency.exponentialRampToValueAtTime(95, now + durationSec * 0.65);
    osc1.frequency.exponentialRampToValueAtTime(240, now + durationSec * 0.85);
    osc1.frequency.exponentialRampToValueAtTime(64, now + durationSec);

    osc2.frequency.setValueAtTime(104, now);
    osc2.frequency.exponentialRampToValueAtTime(390, now + durationSec * 0.45);
    osc2.frequency.exponentialRampToValueAtTime(190, now + durationSec * 0.65);
    osc2.frequency.exponentialRampToValueAtTime(480, now + durationSec * 0.85);
    osc2.frequency.exponentialRampToValueAtTime(128, now + durationSec);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.05);
    osc2.stop(now + durationSec + 0.05);
  }

  public startRaceEngine(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.isEngineRunning) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 58;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 116;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start();
    osc2.start();

    // Drift screech noise loop
    const noiseBuf = this.createNoiseBuffer(ctx);
    const driftSrc = ctx.createBufferSource();
    driftSrc.buffer = noiseBuf;
    driftSrc.loop = true;
    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1350;
    driftFilter.Q.value = 4.5;
    const driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    driftSrc.connect(driftFilter);
    driftFilter.connect(driftGain);
    driftGain.connect(this.masterGain);
    driftSrc.start();

    // Nitro turbine noise loop
    const nitroSrc = ctx.createBufferSource();
    nitroSrc.buffer = noiseBuf;
    nitroSrc.loop = true;
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 620;
    nitroFilter.Q.value = 1.6;
    const nitroGain = ctx.createGain();
    nitroGain.gain.value = 0;
    nitroSrc.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(this.masterGain);
    nitroSrc.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineFilter = filter;
    this.engineGain = gain;
    this.driftSource = driftSrc;
    this.driftGain = driftGain;
    this.nitroSource = nitroSrc;
    this.nitroGain = nitroGain;
    this.isEngineRunning = true;
  }

  public updateRaceEngine(rpm: number, speedMph: number, isDrifting: boolean, isNitro: boolean): void {
    if (!this.isEngineRunning || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const rpmNorm = Math.min(1, Math.max(0, rpm / 10000));
    const baseFreq = 48 + rpmNorm * 165 + (isNitro ? 35 : 0);

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(260 + rpmNorm * 1500 + (isNitro ? 650 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(this.enabled ? 0.08 + rpmNorm * 0.09 : 0, now, 0.05);

    if (this.driftGain) {
      const targetDrift = this.enabled && isDrifting && speedMph > 25 ? Math.min(0.11, (speedMph / 180) * 0.11) : 0;
      this.driftGain.gain.setTargetAtTime(targetDrift, now, 0.06);
    }

    if (this.nitroGain) {
      const targetNitro = this.enabled && isNitro ? 0.18 : 0;
      this.nitroGain.gain.setTargetAtTime(targetNitro, now, 0.06);
    }
  }

  public stopRaceEngine(): void {
    if (!this.isEngineRunning) return;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.driftSource?.stop();
      this.nitroSource?.stop();
      this.engineOsc1?.disconnect();
      this.engineOsc2?.disconnect();
      this.driftSource?.disconnect();
      this.nitroSource?.disconnect();
      this.engineGain?.disconnect();
      this.driftGain?.disconnect();
      this.nitroGain?.disconnect();
    } catch {
      // safe cleanup
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.driftSource = null;
    this.driftGain = null;
    this.nitroSource = null;
    this.nitroGain = null;
    this.isEngineRunning = false;
  }

  public playCollision(intensity = 0.6): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    g.gain.setValueAtTime(Math.min(0.22, 0.08 + intensity * 0.14), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playCountdownBeep(isGo = false): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isGo ? 'square' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) osc.frequency.exponentialRampToValueAtTime(1174, now + 0.18);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.35 : 0.16));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.38 : 0.18));
  }

  public playPurchase(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playFinishFanfare(won: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const chord = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 493.88, 587.33];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }
}

export const racingAudio = new RacingAudioEngine();
