/**
 * Procedural Web Audio API fireplace synthesizer.
 * Generates layered brown/pink noise hearth rumble, organic flame flutter,
 * stereo-panned randomized wood crackles & sap pops, and woody log-drop FX.
 */

import { StickToolKind } from './progression';

export class FireplaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private rumbleGain: GainNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;

  private flameGain: GainNode | null = null;
  private flameFilter: BiquadFilterNode | null = null;

  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;

  private crackleTimer: number | null = null;
  private flutterTimer: number | null = null;
  private logThemeTimer: number | null = null;
  private lastDragSoundTs = 0;
  private lastScrapeSoundTs = 0;
  private lastBurnSoundTs = 0;
  private lastSizzleTs = 0;
  private lastMagicFxTs = 0;

  private enabled = false;
  private volume = 0.72;
  private intensity = 0.6;
  private speed = 1.0;
  private crackleMult = 1.0;
  private fireLit = true;
  private disposed = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isInitialized(): boolean {
    return this.ctx !== null;
  }

  private createNoiseBuffers(ctx: AudioContext): void {
    const sampleRate = ctx.sampleRate;

    // 4s white noise buffer for crisp crackles & snaps
    const whiteLen = sampleRate * 4;
    const whiteBuf = ctx.createBuffer(1, whiteLen, sampleRate);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = whiteBuf;

    // 8s pink noise buffer (Voss-McCartney / Paul Kellet approximation) for flame whoosh
    const pinkLen = sampleRate * 8;
    const pinkBuf = ctx.createBuffer(1, pinkLen, sampleRate);
    const pinkData = pinkBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < pinkLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    this.applyLoopCrossfade(pinkData, Math.floor(sampleRate * 0.15));
    this.pinkNoiseBuffer = pinkBuf;

    // 8s brown noise buffer for deep hearth chimney rumble
    const brownLen = sampleRate * 8;
    const brownBuf = ctx.createBuffer(1, brownLen, sampleRate);
    const brownData = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < brownLen; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.022 * white) / 1.022;
      brownData[i] = lastOut * 3.1;
    }
    this.applyLoopCrossfade(brownData, Math.floor(sampleRate * 0.2));
    this.brownNoiseBuffer = brownBuf;
  }

  private applyLoopCrossfade(data: Float32Array, fadeSamples: number): void {
    const len = data.length;
    const safeFade = Math.min(fadeSamples, Math.floor(len / 4));
    for (let i = 0; i < safeFade; i++) {
      const t = i / safeFade;
      const tailIdx = len - safeFade + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
  }

  private initGraph(): void {
    if (this.ctx || this.disposed) return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;
    this.createNoiseBuffers(ctx);

    // Master chain with gentle dynamics compressor to prevent clipping during bursts
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.compressor = compressor;
    this.masterGain = masterGain;

    // Layer 1: Deep hearth rumble (brown noise -> lowpass -> gain)
    if (this.brownNoiseBuffer) {
      const rumbleSource = ctx.createBufferSource();
      rumbleSource.buffer = this.brownNoiseBuffer;
      rumbleSource.loop = true;

      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 115;
      rumbleFilter.Q.value = 0.7;

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.34;

      rumbleSource.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(compressor);
      rumbleSource.start();

      this.rumbleFilter = rumbleFilter;
      this.rumbleGain = rumbleGain;
    }

    // Layer 2: Soft flame flutter / lapping air (pink noise -> bandpass -> gain)
    if (this.pinkNoiseBuffer) {
      const flameSource = ctx.createBufferSource();
      flameSource.buffer = this.pinkNoiseBuffer;
      flameSource.loop = true;

      const flameFilter = ctx.createBiquadFilter();
      flameFilter.type = 'bandpass';
      flameFilter.frequency.value = 380;
      flameFilter.Q.value = 0.75;

      const flameGain = ctx.createGain();
      flameGain.gain.value = 0.14;

      flameSource.connect(flameFilter);
      flameFilter.connect(flameGain);
      flameGain.connect(compressor);
      flameSource.start();

      this.flameFilter = flameFilter;
      this.flameGain = flameGain;
    }

    this.startFlutterLoop();
    this.scheduleNextCrackle();
    this.scheduleNextLogTheme(true);
  }

  public async setEnabled(nextEnabled: boolean): Promise<boolean> {
    if (this.disposed) return false;
    this.enabled = nextEnabled;

    if (nextEnabled) {
      if (!this.ctx) {
        this.initGraph();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          this.enabled = false;
          return false;
        }
      }
    }

    this.syncMasterGain();
    return this.enabled;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  public setParameters(intensity: number, speed: number, crackleMult = 1.0, fireLit = true): void {
    this.intensity = Math.max(0, Math.min(1, intensity));
    this.speed = Math.max(0.25, Math.min(2.5, speed));
    this.crackleMult = Math.max(0.35, Math.min(2.2, crackleMult));
    this.fireLit = fireLit;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled ? this.volume * 0.95 : 0;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  private startFlutterLoop(): void {
    if (this.flutterTimer !== null) return;
    let phaseA = Math.random() * Math.PI * 2;
    let phaseB = Math.random() * Math.PI * 2;

    const tick = () => {
      if (this.disposed) return;
      if (this.ctx && this.enabled && this.rumbleGain && this.rumbleFilter && this.flameGain && this.flameFilter) {
        const now = this.ctx.currentTime;
        const speedFactor = 0.55 + this.speed * 0.45;
        phaseA += 0.14 * speedFactor;
        phaseB += 0.37 * speedFactor;

        const organicWave =
          0.5 +
          0.28 * Math.sin(phaseA) +
          0.16 * Math.sin(phaseB * 1.3 + 1.1) +
          (Math.random() - 0.5) * 0.18;

        const heat = this.fireLit ? this.intensity : 0;
        const targetRumbleGain = this.fireLit ? (0.16 + heat * 0.34) * (0.82 + organicWave * 0.34) : 0.0001;
        const targetRumbleFreq = 82 + heat * 78 + organicWave * 28;

        const targetFlameGain = this.fireLit ? (0.04 + heat * heat * 0.22) * (0.65 + organicWave * 0.65) : 0.0001;
        const targetFlameFreq = 260 + heat * 240 + organicWave * 150;

        this.rumbleGain.gain.setTargetAtTime(targetRumbleGain, now, 0.14);
        this.rumbleFilter.frequency.setTargetAtTime(targetRumbleFreq, now, 0.18);
        this.flameGain.gain.setTargetAtTime(targetFlameGain, now, 0.09);
        this.flameFilter.frequency.setTargetAtTime(targetFlameFreq, now, 0.12);
      }
      this.flutterTimer = window.setTimeout(tick, 95);
    };

    this.flutterTimer = window.setTimeout(tick, 95);
  }

  private scheduleNextCrackle(): void {
    if (this.disposed) return;
    if (this.crackleTimer !== null) {
      window.clearTimeout(this.crackleTimer);
    }

    // Inter-arrival time scales inversely with fire intensity, wood crackle rate & speed
    const rate = Math.max(0.4, (1.6 + this.intensity * 6.5) * this.crackleMult * (0.45 + this.speed * 0.55));
    const meanMs = 1000 / rate;
    // Exponential distribution for authentic natural random crackle cadence
    const delayMs = Math.max(24, Math.min(1400, -Math.log(Math.max(0.01, Math.random())) * meanMs));

    this.crackleTimer = window.setTimeout(() => {
      if (this.disposed) return;
      if (this.enabled && this.fireLit && this.intensity > 0.1 && this.ctx && this.ctx.state === 'running') {
        const roll = Math.random();
        const pan = (Math.random() * 2 - 1) * 0.65;

        if (roll < 0.62) {
          // Crisp dry wood crackle
          this.triggerCrackleSnap(0, pan, 0.25 + Math.random() * 0.55, false);
        } else if (roll < 0.82) {
          // Meaty sap pocket pop
          this.triggerSapPop(0, pan, 0.35 + Math.random() * 0.65);
        } else if (roll < 0.94) {
          // Clustered bark split (2-4 micro crackles in quick succession)
          const count = 2 + Math.floor(Math.random() * 3);
          let offset = 0;
          for (let i = 0; i < count; i++) {
            this.triggerCrackleSnap(offset, pan + (Math.random() - 0.5) * 0.12, 0.22 + Math.random() * 0.52, i === 0);
            offset += 0.014 + Math.random() * 0.048;
          }
        } else {
          // Soft high ember sizzle
          this.triggerEmberHiss(pan);
        }
      }
      this.scheduleNextCrackle();
    }, delayMs);
  }

  private triggerCrackleSnap(delaySec: number, pan: number, strength: number, sharp: boolean): void {
    if (!this.ctx || !this.compressor || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime + delaySec;

    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const startOffset = Math.random() * Math.max(0.1, this.whiteNoiseBuffer.duration - 0.1);

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = sharp ? 2100 + Math.random() * 1400 : 1200 + Math.random() * 1200;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 4800;
    bp.Q.value = sharp ? 2.4 + Math.random() * 2.8 : 1.1 + Math.random() * 2.0;

    const gain = this.ctx.createGain();
    const peak = strength * (0.28 + this.intensity * 0.45);
    const dur = sharp ? 0.004 + Math.random() * 0.008 : 0.006 + Math.random() * 0.016;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.0006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      gain.connect(panner);
      panner.connect(this.compressor);
    } else {
      gain.connect(this.compressor);
    }

    src.start(now, startOffset, dur + 0.01);
  }

  private triggerSapPop(delaySec: number, pan: number, strength: number): void {
    if (!this.ctx || !this.compressor || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime + delaySec;

    // Short resonant woody transient + crisp snap
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = 580 + Math.random() * 680;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.35, now + 0.014);

    const oscGain = this.ctx.createGain();
    const popGain = strength * (0.16 + this.intensity * 0.24);
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(popGain, now + 0.0012);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    const popFilter = this.ctx.createBiquadFilter();
    popFilter.type = 'bandpass';
    popFilter.frequency.value = baseFreq * 1.4;
    popFilter.Q.value = 1.6;

    osc.connect(popFilter);
    popFilter.connect(oscGain);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      oscGain.connect(panner);
      panner.connect(this.compressor);
    } else {
      oscGain.connect(this.compressor);
    }

    osc.start(now);
    osc.stop(now + 0.02);

    // Layer a crisp snap directly on top
    this.triggerCrackleSnap(delaySec, pan, strength * 0.9, true);
  }

  private triggerEmberHiss(pan: number): void {
    if (!this.ctx || !this.compressor || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = 0.07 + Math.random() * 0.13;

    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const startOffset = Math.random() * Math.max(0.2, this.whiteNoiseBuffer.duration - 0.3);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3600 + Math.random() * 2600;
    bp.Q.value = 1.4;

    const gain = this.ctx.createGain();
    const peak = (0.025 + this.intensity * 0.04) * (0.6 + Math.random() * 0.6);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + dur * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(gain);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = pan;
      gain.connect(panner);
      panner.connect(this.compressor);
    } else {
      gain.connect(this.compressor);
    }

    src.start(now, startOffset, dur + 0.02);
  }

  /**
   * Plays a realistic hollow woody log-drop thud followed by a crackling ember burst & flame flare.
   */
  public playLogDrop(): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pan = (Math.random() - 0.5) * 0.4;

    // 1. Hollow oak thud body (two warm damped resonances)
    const freqs = [118 + Math.random() * 24, 245 + Math.random() * 45];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.compressor) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.52, now + (idx === 0 ? 0.13 : 0.075));

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = idx === 0 ? 320 : 620;

      const gain = this.ctx.createGain();
      const peak = idx === 0 ? 0.34 : 0.18;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 0.15 : 0.09));

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.compressor);

      osc.start(now);
      osc.stop(now + 0.18);
    });

    // 2. Bark impact crunch (filtered noise burst)
    if (this.pinkNoiseBuffer) {
      const impact = this.ctx.createBufferSource();
      impact.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520 + Math.random() * 220;
      bp.Q.value = 0.9;

      const ig = this.ctx.createGain();
      ig.gain.setValueAtTime(0.0001, now);
      ig.gain.linearRampToValueAtTime(0.32, now + 0.005);
      ig.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      impact.connect(bp);
      bp.connect(ig);
      ig.connect(this.compressor);
      impact.start(now, Math.random() * 3, 0.16);
    }

    // 3. Soft flare-up whoosh as oxygen & sparks ignite fresh wood
    if (this.pinkNoiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.pinkNoiseBuffer;
      const wf = this.ctx.createBiquadFilter();
      wf.type = 'bandpass';
      wf.frequency.setValueAtTime(220, now + 0.04);
      wf.frequency.exponentialRampToValueAtTime(580, now + 0.24);
      wf.frequency.exponentialRampToValueAtTime(240, now + 0.72);
      wf.Q.value = 0.85;

      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.0001, now + 0.04);
      wg.gain.linearRampToValueAtTime(0.24, now + 0.22);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

      whoosh.connect(wf);
      wf.connect(wg);
      wg.connect(this.compressor);
      whoosh.start(now + 0.04, Math.random() * 4, 0.8);
    }

    // 4. Eager cascade of settling ember crackles
    const crackleCount = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < crackleCount; i++) {
      const delay = 0.03 + i * 0.042 + Math.random() * 0.05;
      const p = pan + (Math.random() - 0.5) * 0.5;
      if (i % 2 === 0) {
        this.triggerSapPop(delay, p, 0.42 + Math.random() * 0.35);
      } else {
        this.triggerCrackleSnap(delay, p, 0.4 + Math.random() * 0.45, true);
      }
    }
  }

  /**
   * Plays an iron-poker stoke nudge (muted wrought-iron tap + wood bump + ember scatter).
   */
  public playStoke(pan = 0, hitWood = false): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Subtle muted wrought-iron tap
    const ironOsc = this.ctx.createOscillator();
    ironOsc.type = 'triangle';
    const ironFreq = hitWood ? 410 + Math.random() * 90 : 540 + Math.random() * 140;
    ironOsc.frequency.setValueAtTime(ironFreq, now);
    ironOsc.frequency.exponentialRampToValueAtTime(ironFreq * 0.65, now + 0.045);

    const ironGain = this.ctx.createGain();
    ironGain.gain.setValueAtTime(0.0001, now);
    ironGain.gain.linearRampToValueAtTime(hitWood ? 0.09 : 0.055, now + 0.002);
    ironGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    ironOsc.connect(ironGain);
    ironGain.connect(this.compressor);
    ironOsc.start(now);
    ironOsc.stop(now + 0.06);

    if (hitWood) {
      // Hollow wooden nudge thump
      const woodOsc = this.ctx.createOscillator();
      woodOsc.type = 'sine';
      woodOsc.frequency.setValueAtTime(148 + Math.random() * 32, now);
      woodOsc.frequency.exponentialRampToValueAtTime(78, now + 0.085);

      const woodGain = this.ctx.createGain();
      woodGain.gain.setValueAtTime(0.0001, now);
      woodGain.gain.linearRampToValueAtTime(0.22, now + 0.003);
      woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      woodOsc.connect(woodGain);
      woodGain.connect(this.compressor);
      woodOsc.start(now);
      woodOsc.stop(now + 0.1);
    }

    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      this.triggerCrackleSnap(i * 0.025 + Math.random() * 0.03, pan + (Math.random() - 0.5) * 0.3, 0.45 + Math.random() * 0.4, true);
    }
    this.triggerSapPop(0.015, pan, 0.5);
  }

  /**
   * Plays a crisp woody split/crack when a charred log breaks into smaller movable parts.
   */
  public playWoodCrack(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    this.triggerSapPop(0, pan, 0.85);
    this.triggerCrackleSnap(0.018, pan + 0.08, 0.72, true);
    this.triggerCrackleSnap(0.042, pan - 0.08, 0.58, true);
  }

  /**
   * Throttled soft coal/ember rustle while dragging a log or log part with the fire poker.
   */
  public playDragRustle(pan = 0): void {
    this.playDrag(pan, 'wood');
  }

  /**
   * Simple crisp poke sound (iron jab + optional hollow woody thump & ember snap).
   */
  public playPoke(pan = 0, hitWood = false): void {
    this.playStoke(pan, hitWood);
  }

  /**
   * Gritty wrought-iron scrape across hearth stone, grate, or ash bed.
   */
  public playScrape(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || !this.whiteNoiseBuffer || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastScrapeSoundTs < 135) return;
    this.lastScrapeSoundTs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.085 + Math.random() * 0.045;

    // 1. Gritty ash/stone friction noise sweep
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const startFreq = 1350 + Math.random() * 650;
    bp.frequency.setValueAtTime(startFreq, now);
    bp.frequency.linearRampToValueAtTime(startFreq * 0.62, now + dur);
    bp.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.095, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);

    // 2. Subtle metallic iron grate overtone
    const metal = ctx.createOscillator();
    metal.type = 'triangle';
    const mFreq = 760 + Math.random() * 240;
    metal.frequency.setValueAtTime(mFreq, now);
    metal.frequency.linearRampToValueAtTime(mFreq * 0.88, now + dur);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, now);
    mg.gain.linearRampToValueAtTime(0.022, now + 0.008);
    mg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    metal.connect(mg);

    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g.connect(p);
      mg.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
      mg.connect(this.compressor);
    }

    src.start(now, Math.random() * 2, dur + 0.02);
    metal.start(now);
    metal.stop(now + dur + 0.01);
  }

  /**
   * Simple flame-burn / scorch sear sound when scorching food, decor, or visitors in the fire.
   */
  public playBurn(pan = 0, intensity = 0.75): void {
    if (!this.enabled || !this.ctx || !this.compressor || !this.whiteNoiseBuffer || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastBurnSoundTs < 210) return;
    this.lastBurnSoundTs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.14 + Math.random() * 0.09;
    const level = Math.max(0.25, Math.min(1.2, intensity));

    // Scorching flame-lick bandpass sear
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400 + Math.random() * 1400, now);
    bp.frequency.exponentialRampToValueAtTime(950, now + dur);
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11 * level, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    src.start(now, Math.random() * 2, dur + 0.02);

    // Quick char crackle right inside the sear
    this.triggerCrackleSnap(0.015, pan, 0.34 * level, true);
  }

  /**
   * Tactile throttled drag sound tailored to wood logs, hearth decorations, or caught visitors.
   */
  public playDrag(pan = 0, kind: 'wood' | 'decor' | 'visitor' = 'wood'): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastDragSoundTs < 115) return;
    this.lastDragSoundTs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (kind === 'wood') {
      this.triggerCrackleSnap(0, pan, 0.24 + Math.random() * 0.2, false);
      if (this.pinkNoiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.pinkNoiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 620 + Math.random() * 260;
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.095, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
        src.connect(bp);
        bp.connect(g);
        if (typeof ctx.createStereoPanner === 'function') {
          const p = ctx.createStereoPanner();
          p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
          g.connect(p);
          p.connect(this.compressor);
        } else {
          g.connect(this.compressor);
        }
        src.start(now, Math.random() * 3, 0.1);
      }
      if (Math.random() < 0.4) {
        this.triggerEmberHiss(pan);
      }
      return;
    }

    if (kind === 'decor') {
      // Soft cloth/stone sliding brush for Monkey Hand moving decorations
      if (this.pinkNoiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.pinkNoiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(980 + Math.random() * 350, now);
        bp.frequency.linearRampToValueAtTime(520, now + 0.075);
        bp.Q.value = 1.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        src.connect(bp);
        bp.connect(g);
        if (typeof ctx.createStereoPanner === 'function') {
          const p = ctx.createStereoPanner();
          p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
          g.connect(p);
          p.connect(this.compressor);
        } else {
          g.connect(this.compressor);
        }
        src.start(now, Math.random() * 3, 0.09);
      }
      return;
    }

    // Wriggling tiny rustle + chirp when dragging a caught chimney visitor
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const f = 540 + Math.random() * 260;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Simple woody/skewer "stick" sound: jabbing a stick in, pinning to the hearth, or placing decor.
   */
  public playStick(pan = 0, kind: 'jab' | 'pin' | 'place' = 'jab'): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    if (kind === 'pin') {
      // Sharp iron-nail pin thwack into brick/hearth
      osc.type = 'square';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.065);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    } else if (kind === 'place') {
      // Soft wooden/ceramic settle tap when sticking decor onto wall
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.055);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.095, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    } else {
      // Crisp wooden roasting-stick poke/skewer tap
      osc.type = 'triangle';
      const base = 460 + Math.random() * 110;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + 0.042);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    }

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = kind === 'pin' ? 2200 : 1400;

    osc.connect(lp);
    lp.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * Simple signature sound when equipping any tool from the side Tool Rack or Tool Rack menu.
   */
  public playToolEquip(tool: StickToolKind): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (tool === 'poker') {
      // Metallic wrought-iron poker clink (poke/scrape tool)
      const freqs = [620, 1290];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.11);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.075 : 0.04, now + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        osc.connect(g);
        g.connect(this.compressor!);
        osc.start(now);
        osc.stop(now + 0.13);
      });
      return;
    }

    if (tool === 'pointy_stick') {
      // Crisp sharpened wooden stick tap (pickup/skewer tool)
      this.playStick(0.55, 'jab');
      return;
    }

    if (tool === 'petting_hand') {
      // Soft cozy palm pat
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 0.095);
      return;
    }

    if (tool === 'cat_wand') {
      this.playWandBell(0.45);
      return;
    }

    if (tool === 'monkey_hand') {
      // Dry grabbing paw rustle + stick tap (drag/burn tool)
      this.lastDragSoundTs = 0;
      this.playDrag(0.55, 'decor');
      this.playStick(0.55, 'place');
      return;
    }

    if (tool === 'one_ring') {
      // Golden ring shimmer + subtle ember burn puff
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.linearRampToValueAtTime(892, now + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 0.28);
      this.triggerEmberHiss(0.45);
      return;
    }

    if (tool === 'voodoo') {
      // Stick click + tiny mystical pin twang
      this.playStick(0.5, 'jab');
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(390, now + 0.03);
      osc.frequency.linearRampToValueAtTime(510, now + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.03);
      g.gain.linearRampToValueAtTime(0.045, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now + 0.03);
      osc.stop(now + 0.16);
      return;
    }

    // Marshmallow, Wiener, S'mores, Rat on a stick: crisp wooden stick tap + soft roast hiss
    this.playStick(0.5, 'jab');
    this.triggerEmberHiss(0.45);
  }

  /**
   * Metallic wrought-iron slide & basket clatter when rolling the Tool Rack open or closed.
   */
  public playRackSlide(opening: boolean): void {
    if (!this.enabled || !this.ctx || !this.compressor || !this.whiteNoiseBuffer || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Metallic rail glide noise
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(opening ? 900 : 1650, now);
    bp.frequency.exponentialRampToValueAtTime(opening ? 1800 : 820, now + 0.14);
    bp.Q.value = 3.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 2, 0.18);

    // 2. Iron latch clink at end of travel
    const clink = ctx.createOscillator();
    clink.type = 'triangle';
    const f = opening ? 820 : 540;
    clink.frequency.setValueAtTime(f, now + 0.08);
    clink.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.17);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now + 0.08);
    cg.gain.linearRampToValueAtTime(0.07, now + 0.085);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    clink.connect(cg);
    cg.connect(this.compressor);
    clink.start(now + 0.08);
    clink.stop(now + 0.19);
  }

  /**
   * Gentle bounce thud (or golden chime for The ONE Ring) when a falling item lands on the hearth.
   */
  public playDropLand(pan = 0, isOneRing = false): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (isOneRing) {
      const notes = [659.25, 987.77, 1318.5, 1975.53];
      notes.forEach((f, idx) => {
        const t0 = now + idx * 0.06;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.075, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
        osc.connect(g);
        if (typeof ctx.createStereoPanner === 'function') {
          const p = ctx.createStereoPanner();
          p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
          g.connect(p);
          p.connect(this.compressor!);
        } else {
          g.connect(this.compressor!);
        }
        osc.start(t0);
        osc.stop(t0 + 0.38);
      });
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.07);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.095, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.095);

    // Subtle crisp rescue cue chime so player reacts before the cat zooms in!
    const ping = ctx.createOscillator();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1180, now + 0.025);
    ping.frequency.exponentialRampToValueAtTime(1560, now + 0.13);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, now + 0.025);
    pg.gain.linearRampToValueAtTime(0.036, now + 0.038);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    ping.connect(pg);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      pg.connect(p);
      p.connect(this.compressor);
    } else {
      pg.connect(this.compressor);
    }
    ping.start(now + 0.025);
    ping.stop(now + 0.21);
  }

  /**
   * Soft burlap/stocking cloth rustle + cozy tuck pop when storing or pulling an item from a sack/stocking.
   */
  public playSackStash(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (this.pinkNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.11);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.compressor);
      src.start(now, Math.random() * 2, 0.14);
    }

    const pop = ctx.createOscillator();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(340, now + 0.03);
    pop.frequency.exponentialRampToValueAtTime(640, now + 0.095);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, now + 0.03);
    pg.gain.linearRampToValueAtTime(0.07, now + 0.042);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    pop.connect(pg);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      pg.connect(p);
      p.connect(this.compressor);
    } else {
      pg.connect(this.compressor);
    }
    pop.start(now + 0.03);
    pop.stop(now + 0.12);
  }

  /**
   * Schedules periodic 8-bit playback of the first six notes of the "Blammo - LOG" theme.
   */
  private scheduleNextLogTheme(isFirst = false): void {
    if (this.disposed) return;
    if (this.logThemeTimer !== null) {
      window.clearTimeout(this.logThemeTimer);
    }

    // Play first snippet ~16-24s after enabling sound, then periodically every ~38-62s
    const delayMs = isFirst
      ? 16000 + Math.random() * 8000
      : 38000 + Math.random() * 24000;

    this.logThemeTimer = window.setTimeout(() => {
      if (this.disposed) return;
      if (this.enabled && this.ctx && this.ctx.state === 'running') {
        this.playLogThemeSnippet();
      }
      this.scheduleNextLogTheme(false);
    }, delayMs);
  }

  /**
   * Plays the first 6 notes of the "Blammo - LOG" commercial theme ("What rolls down stairs, a-lone...")
   * in crisp retro 8-bit chiptune square + triangle tones.
   */
  public playLogThemeSnippet(): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const start = ctx.currentTime + 0.04;

    // First 6 notes in C major: C5 - E5 - G5 - C6 - B5 - A5 (bouncy commercial rhythm)
    const notes: Array<{ freq: number; offset: number; dur: number }> = [
      { freq: 523.25, offset: 0.00, dur: 0.14 }, // C5  ("What")
      { freq: 659.25, offset: 0.18, dur: 0.16 }, // E5  ("rolls")
      { freq: 783.99, offset: 0.37, dur: 0.16 }, // G5  ("down")
      { freq: 1046.5, offset: 0.56, dur: 0.24 }, // C6  ("stairs,")
      { freq: 987.77, offset: 0.88, dur: 0.15 }, // B5  ("a-")
      { freq: 880.00, offset: 1.07, dur: 0.30 }, // A5  ("lone")
    ];

    // Gentle lowpass filter keeps 8-bit square wave warm & charming over cozy fireplace ambiance
    const chipFilter = ctx.createBiquadFilter();
    chipFilter.type = 'lowpass';
    chipFilter.frequency.value = 2500;
    chipFilter.Q.value = 0.8;
    chipFilter.connect(this.compressor);

    for (const n of notes) {
      const t0 = start + n.offset;
      const tEnd = t0 + n.dur;

      // 8-bit square lead voice
      const lead = ctx.createOscillator();
      lead.type = 'square';
      lead.frequency.setValueAtTime(n.freq, t0);

      const leadGain = ctx.createGain();
      leadGain.gain.setValueAtTime(0.0001, t0);
      leadGain.gain.linearRampToValueAtTime(0.068, t0 + 0.008);
      leadGain.gain.exponentialRampToValueAtTime(0.032, t0 + n.dur * 0.65);
      leadGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      lead.connect(leadGain);
      leadGain.connect(chipFilter);
      lead.start(t0);
      lead.stop(tEnd + 0.02);

      // Subtle NES-style triangle octave-below harmonic voice
      const bass = ctx.createOscillator();
      bass.type = 'triangle';
      bass.frequency.setValueAtTime(n.freq * 0.5, t0);

      const bassGain = ctx.createGain();
      bassGain.gain.setValueAtTime(0.0001, t0);
      bassGain.gain.linearRampToValueAtTime(0.055, t0 + 0.01);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      bass.connect(bassGain);
      bassGain.connect(chipFilter);
      bass.start(t0);
      bass.stop(tEnd + 0.02);
    }
  }

  /**
   * Crisp subtle Amiga Workbench mechanical UI click.
   */
  public playUiTick(): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  /**
   * Bright retro 8-bit arpeggio chime when a new fire-care milestone unlocks.
   */
  public playUnlockFanfare(): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const start = ctx.currentTime + 0.02;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2800;
    lp.connect(this.compressor);

    notes.forEach((freq, i) => {
      const t0 = start + i * 0.075;
      const dur = i === notes.length - 1 ? 0.26 : 0.08;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.052, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(g);
      g.connect(lp);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    });
  }

  /**
   * Crisp paper crinkle & rapid combustion whoosh for newspapers, flyers, and overdue bills.
   */
  public playPaperBurn(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || !this.whiteNoiseBuffer || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Dry paper crinkle cluster
    for (let i = 0; i < 4; i++) {
      const t0 = now + i * 0.032 + Math.random() * 0.02;
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2800 + Math.random() * 2400;
      bp.Q.value = 1.8;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.14 + Math.random() * 0.08, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.compressor);
      src.start(t0, Math.random() * 2, 0.06);
    }

    // 2. Quick airy paper-flare whoosh
    if (this.pinkNoiseBuffer) {
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = this.pinkNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, now + 0.08);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 0.28);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.72);
      bp.Q.value = 0.9;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.08);
      g.gain.linearRampToValueAtTime(0.24, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);

      whoosh.connect(bp);
      bp.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-0.8, Math.min(0.8, pan));
        g.connect(panner);
        panner.connect(this.compressor);
      } else {
        g.connect(this.compressor);
      }
      whoosh.start(now + 0.08, Math.random() * 4, 0.8);
    }
  }

  /**
   * Throttled sizzling crackle while roasting marshmallows, wieners, s'mores, or rat on a stick.
   */
  public playRoastSizzle(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastSizzleTs < 240) return;
    this.lastSizzleTs = nowMs;
    this.triggerEmberHiss(pan);
    if (Math.random() < 0.45) {
      this.triggerCrackleSnap(0.02, pan, 0.18, true);
    }
  }

  /**
   * Throttled eerie retro warble when the Voodoo Doll heats up over the flames.
   */
  public playVoodooSpark(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastMagicFxTs < 650) return;
    this.lastMagicFxTs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const base = 360 + Math.random() * 140;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.24, now + 0.09);
    osc.frequency.linearRampToValueAtTime(base * 0.78, now + 0.22);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

    osc.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.27);
  }

  /**
   * Throttled mysterious golden shimmer chime when The ONE Ring heats in the fire.
   */
  public playOneRingHum(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastMagicFxTs < 850) return;
    this.lastMagicFxTs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = [293.66, 440.0, 659.25]; // Mysterious open D5-A5-E6 fifth shimmer
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 1.01, now + 0.45);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.036 : 0.022, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

      osc.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
        g.connect(p);
        p.connect(this.compressor!);
      } else {
        g.connect(this.compressor!);
      }
      osc.start(now);
      osc.stop(now + 0.58);
    });
  }

  /**
   * Comical retro 8-bit fart + fiery flare poof when Santa tries coming down a lit chimney!
   */
  public playSantaFart(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Buzzy modulated downward raspberry sawtooth
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.18);
    osc.frequency.linearRampToValueAtTime(98, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.52);

    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 34;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 28;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + 0.52);
    lp.Q.value = 4.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.03);
    g.gain.setValueAtTime(0.22, now + 0.34);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

    osc.connect(lp);
    lp.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.58);
    lfo.stop(now + 0.58);

    // 2. Comedic gas-flare whoosh right after
    if (this.pinkNoiseBuffer) {
      const poof = ctx.createBufferSource();
      poof.buffer = this.pinkNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(280, now + 0.12);
      bp.frequency.exponentialRampToValueAtTime(920, now + 0.35);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.0001, now + 0.12);
      pg.gain.linearRampToValueAtTime(0.22, now + 0.22);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      poof.connect(bp);
      bp.connect(pg);
      pg.connect(this.compressor);
      poof.start(now + 0.12, Math.random() * 2, 0.55);
    }
  }

  /**
   * Jolly retro 8-bit "HO-HO-HO!" laugh followed by a magical twinkling nose-tap chime when fire is OFF!
   */
  public playSantaLaugh(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Three hearty bouncing "Ho - Ho - Ho!" notes
    const hos = [
      { freq: 293.66, offset: 0.00 },
      { freq: 246.94, offset: 0.28 },
      { freq: 196.00, offset: 0.56 },
    ];
    hos.forEach((h) => {
      const t0 = now + h.offset;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(h.freq * 1.15, t0);
      osc.frequency.exponentialRampToValueAtTime(h.freq * 0.85, t0 + 0.20);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);

      osc.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
        g.connect(p);
        p.connect(this.compressor!);
      } else {
        g.connect(this.compressor!);
      }
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });

    // Magical twinkle chime right as Santa taps the side of his nose (~1.55s into visit)
    const chimeNotes = [1046.5, 1318.5, 1567.98, 2093.0];
    chimeNotes.forEach((f, idx) => {
      const t0 = now + 1.42 + idx * 0.08;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.055, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);

      osc.connect(g);
      g.connect(this.compressor!);
      osc.start(t0);
      osc.stop(t0 + 0.28);
    });
  }

  /**
   * Crispy char-poof + eerie descending Monkey Paw curse sting when a decoration burns to zero.
   */
  public playDecorBurnComplete(): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this.triggerSapPop(0, 0, 0.85);
    const notes = [392.0, 369.99, 311.13, 261.63];
    notes.forEach((f, i) => {
      const t0 = now + i * 0.095;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t0);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.055, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.compressor!);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    });
  }

  /**
   * Match-ignite whoosh or steamy water-douse hiss when toggling the fireplace ON / OFF.
   */
  public playFireToggle(lit: boolean): void {
    if (!this.enabled || !this.ctx || !this.compressor || !this.whiteNoiseBuffer || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    if (lit) {
      bp.frequency.setValueAtTime(240, now);
      bp.frequency.exponentialRampToValueAtTime(980, now + 0.18);
      bp.frequency.exponentialRampToValueAtTime(320, now + 0.55);
    } else {
      // Steamy sizzle hiss as fire is doused
      bp.frequency.setValueAtTime(3600, now);
      bp.frequency.exponentialRampToValueAtTime(1100, now + 0.65);
    }
    bp.Q.value = lit ? 0.9 : 1.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(lit ? 0.28 : 0.20, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 2, 0.7);
  }

  /**
   * Mischievous 8-bit chimney rustle + chirp when an ordinary-day visitor drops in.
   */
  public playVisitorArrival(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [330, 440, 392, 523.25];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.065, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      osc.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
        g.connect(p);
        p.connect(this.compressor!);
      } else {
        g.connect(this.compressor!);
      }
      osc.start(t0);
      osc.stop(t0 + 0.09);
    });
  }

  /**
   * Playful retro "nope!" boing when poking a visitor with the wrong stick.
   */
  public playVisitorDodge(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.16);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(lp);
    lp.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /**
   * Snappy retro catch / iron-pin thwack when snagging or pinning a visitor to the hearth.
   */
  public playVisitorCatch(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Punchy 8-bit explosive boom + fiery blast when Sizzle the exploding cockroach detonates!
   */
  public playCockroachExplode(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Sub-bass 8-bit drop boom
    const boom = ctx.createOscillator();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(195, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.45);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(0.36, now + 0.01);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    boom.connect(lp);
    lp.connect(bg);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      bg.connect(p);
      p.connect(this.compressor);
    } else {
      bg.connect(this.compressor);
    }
    boom.start(now);
    boom.stop(now + 0.5);

    // 2. Fiery noise blast
    if (this.whiteNoiseBuffer) {
      const blast = ctx.createBufferSource();
      blast.buffer = this.whiteNoiseBuffer;
      const nlp = ctx.createBiquadFilter();
      nlp.type = 'lowpass';
      nlp.frequency.setValueAtTime(2800, now);
      nlp.frequency.exponentialRampToValueAtTime(260, now + 0.55);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.32, now + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
      blast.connect(nlp);
      nlp.connect(ng);
      ng.connect(this.compressor);
      blast.start(now, Math.random() * 2, 0.6);
    }

    // 3. Cascading ember crackles
    for (let i = 0; i < 6; i++) {
      this.triggerCrackleSnap(0.05 + i * 0.045, pan + (Math.random() - 0.5) * 0.5, 0.72, true);
    }
  }

  /**
   * Eerie 8-bit spectral wail & shimmer as a voodoo ghost floats up the chimney!
   */
  public playVoodooGhost(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Warbling theremin-like retro ghost wail rising up the flue
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.36);
    osc.frequency.exponentialRampToValueAtTime(510, now + 0.68);
    osc.frequency.exponentialRampToValueAtTime(980, now + 1.05);

    const vibrato = ctx.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.value = 9.5;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 28;
    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.065, now + 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.12);

    osc.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }

    osc.start(now);
    vibrato.start(now);
    osc.stop(now + 1.15);
    vibrato.stop(now + 1.15);

    // 2. Spooky descending minor sparkle chime
    const notes = [880, 740, 622.25, 987.77];
    notes.forEach((f, idx) => {
      const t0 = now + 0.08 + idx * 0.09;
      const chime = ctx.createOscillator();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(f, t0);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t0);
      cg.gain.linearRampToValueAtTime(0.045, t0 + 0.01);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      chime.connect(cg);
      cg.connect(this.compressor!);
      chime.start(t0);
      chime.stop(t0 + 0.26);
    });
  }

  /**
   * Cheerful retro "mm-YUM!" double-chirp & bright happy chime when pulling back perfectly cooked food!
   */
  public playYumSound(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      lp.connect(p);
      p.connect(this.compressor);
    } else {
      lp.connect(this.compressor);
    }

    // Playful "mm-" warm hum + "YUM!" happy rising major triad arpeggio
    const melody = [
      { freq: 440.0, offset: 0.0, dur: 0.085, type: 'triangle' as OscillatorType, amp: 0.095 },
      { freq: 554.37, offset: 0.075, dur: 0.085, type: 'square' as OscillatorType, amp: 0.068 },
      { freq: 659.25, offset: 0.15, dur: 0.095, type: 'square' as OscillatorType, amp: 0.072 },
      { freq: 880.0, offset: 0.23, dur: 0.24, type: 'square' as OscillatorType, amp: 0.078 },
    ];

    for (const m of melody) {
      const t0 = now + m.offset;
      const osc = ctx.createOscillator();
      osc.type = m.type;
      osc.frequency.setValueAtTime(m.freq, t0);
      if (m.offset === 0) {
        osc.frequency.linearRampToValueAtTime(m.freq * 1.12, t0 + m.dur);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(m.amp, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + m.dur);
      osc.connect(g);
      g.connect(lp);
      osc.start(t0);
      osc.stop(t0 + m.dur + 0.02);
    }
  }

  /**
   * Cozy peg-hook tap + burlap rustle when hanging an extra bag/stocking dropped by Dubbi.
   */
  public playBagHang(pan = 0): void {
    this.playSackStash(pan);
    this.playStick(pan, 'place');
  }

  /**
   * Warm rhythmic feline purr rumble (~27 Hz AM-modulated low resonance) while stroking the fat cat!
   */
  public playCatPurr(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(54 + Math.random() * 5, now);
    osc.frequency.linearRampToValueAtTime(50, now + 0.44);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(25.5, now);

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0.045, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.075, now + 0.08);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(210, now);
    lp.Q.value = 2.6;

    lfo.connect(lfoGain);
    lfoGain.connect(amp.gain);
    osc.connect(lp);
    lp.connect(amp);

    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      amp.connect(p);
      p.connect(this.compressor);
    } else {
      amp.connect(this.compressor);
    }

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.48);
    lfo.stop(now + 0.48);
  }

  /**
   * Fast furry paw swipe + double chomp crunch when the fat cat steals a fallen mouse or treat.
   */
  public playCatSnatch(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || !this.whiteNoiseBuffer || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Quick swipe whoosh
    const swipe = ctx.createBufferSource();
    swipe.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    bp.Q.value = 1.6;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.11, now + 0.02);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    swipe.connect(bp);
    bp.connect(sg);
    sg.connect(this.compressor);
    swipe.start(now, Math.random() * 1.2, 0.18);

    // Playful double chomp crunch
    [0.11, 0.21].forEach((off) => {
      const t0 = now + off;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, t0);
      osc.frequency.exponentialRampToValueAtTime(75, t0 + 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
      osc.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
        g.connect(p);
        p.connect(this.compressor!);
      } else {
        g.connect(this.compressor!);
      }
      osc.start(t0);
      osc.stop(t0 + 0.08);
    });
  }

  /**
   * Dramatic feline hiss + heavy shadow swat thud when the cat shadow behind the fire scares a goblin/visitor!
   */
  public playCatHiss(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || !this.whiteNoiseBuffer || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Sharp sibilant feline hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.whiteNoiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3400, now);
    hp.frequency.exponentialRampToValueAtTime(1900, now + 0.34);
    hp.Q.value = 1.9;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, now);
    hg.gain.linearRampToValueAtTime(0.15, now + 0.025);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    hiss.connect(hp);
    hp.connect(hg);

    // Heavy booming shadow swat thud
    const thud = ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(145, now + 0.08);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now + 0.08);
    tg.gain.linearRampToValueAtTime(0.14, now + 0.095);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    thud.connect(tg);

    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      hg.connect(p);
      tg.connect(p);
      p.connect(this.compressor);
    } else {
      hg.connect(this.compressor);
      tg.connect(this.compressor);
    }

    hiss.start(now, Math.random() * 1.2, 0.38);
    thud.start(now + 0.08);
    thud.stop(now + 0.32);
  }

  /**
   * Soft short feline chirp ("mrrp!") when grabbed for petting or gentle sigh when leaving.
   */
  public playCatMeow(pan = 0, happy = true): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    if (happy) {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(590, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.19);
    } else {
      osc.frequency.setValueAtTime(430, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.18);
    }

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    osc.connect(lp);
    lp.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.23);
  }

  /**
   * Bouncy coiled-spring "boing!" when tossing or when the cat bats the Spring Toy.
   */
  public playSpringBoing(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.085);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.17);
    osc.frequency.exponentialRampToValueAtTime(510, now + 0.24);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);

    osc.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      g.connect(p);
      p.connect(this.compressor);
    } else {
      g.connect(this.compressor);
    }
    osc.start(now);
    osc.stop(now + 0.29);
  }

  /**
   * Tiny tinkling brass jingle bell on the Cat Wand toy.
   */
  public playWandBell(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = [2093, 2793.8];

    freqs.forEach((f, idx) => {
      const t0 = now + idx * 0.025;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f + Math.random() * 60, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.04, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      osc.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
        g.connect(p);
        p.connect(this.compressor!);
      } else {
        g.connect(this.compressor!);
      }
      osc.start(t0);
      osc.stop(t0 + 0.18);
    });
  }

  /**
   * Sparkling 4-note hearth chime when the fat cat gifts a rare treasure!
   */
  public playGiftChime(pan = 0): void {
    if (!this.enabled || !this.ctx || !this.compressor || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66, 1567.98];

    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.075, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      osc.connect(g);
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
        g.connect(p);
        p.connect(this.compressor!);
      } else {
        g.connect(this.compressor!);
      }
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.crackleTimer !== null) {
      window.clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.flutterTimer !== null) {
      window.clearTimeout(this.flutterTimer);
      this.flutterTimer = null;
    }
    if (this.logThemeTimer !== null) {
      window.clearTimeout(this.logThemeTimer);
      this.logThemeTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
