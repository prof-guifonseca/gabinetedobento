class BentoSfxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private unlockBound = false;

  constructor() {
    try {
      this.muted =
        window.localStorage.getItem("gabinete_bento_sfx_muted") === "1";
    } catch {
      this.muted = false;
    }
    this.bindGestureUnlock();
  }

  private bindGestureUnlock(): void {
    if (this.unlockBound || typeof window === "undefined") return;
    this.unlockBound = true;

    const unlock = () => {
      if (this.muted) return;
      const ctx = this.getOrCreateContext();
      if (ctx && ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      if (ctx && ctx.state === "running") {
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
        window.removeEventListener("touchstart", unlock);
      }
    };

    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      window.localStorage.setItem(
        "gabinete_bento_sfx_muted",
        muted ? "1" : "0"
      );
    } catch {
      // ignore storage errors
    }
  }

  private getOrCreateContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private runWithContext(playFn: (ctx: AudioContext) => void): void {
    const ctx = this.getOrCreateContext();
    if (!ctx) return;

    if (ctx.state === "running") {
      try {
        playFn(ctx);
      } catch {
        // ignore audio errors
      }
      return;
    }

    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => {
          if (this.muted || ctx.state !== "running") return;
          try {
            playFn(ctx);
          } catch {
            // ignore audio errors
          }
        })
        .catch(() => {
          // autoplay blocked until next user gesture
        });
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Batida pesada de manual capa dura sobre a mesa de madeira */
  public playBookSlam(): void {
    this.runWithContext((ctx) => {
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      gain.gain.setValueAtTime(0.48, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);

      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.11);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(480, t);
      filter.Q.setValueAtTime(1.8, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.38, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(t);
    });
  }

  /** Carimbo de protocolo de Nota de Repúdio ou Requerimento de GT */
  public playStampNote(): void {
    this.runWithContext((ctx) => {
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.085);
      gain.gain.setValueAtTime(0.38, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);

      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.06);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1100, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(t);
    });
  }

  /** Ping duplo de notificação social (Thread no X / Kauã / Matcha iFood) */
  public playSocialPing(): void {
    this.runWithContext((ctx) => {
      const ping = (offset: number, freq: number, dur: number) => {
        const t = ctx.currentTime + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.01);
      };

      ping(0, 880, 0.1);
      ping(0.11, 1174.66, 0.18);
    });
  }

  /** Microfone de assembleia / obstrução regimental */
  public playMicObstruct(): void {
    this.runWithContext((ctx) => {
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1280, t);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.24);
      gain.gain.setValueAtTime(0.01, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Vinheta de plantão (Plenário / Dep. Vavá / Dólar Faria Lima) */
  public playBreakingAlert(): void {
    this.runWithContext((ctx) => {
      const notes = [440, 554.37, 659.25];
      notes.forEach((freq, idx) => {
        const t = ctx.currentTime + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.19);
      });
    });
  }

  /** Toque tátil sutil de papel ao puxar Carta na Manga ou Crachá */
  public playPaperTap(): void {
    this.runWithContext((ctx) => {
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(310, t);
      osc.frequency.exponentialRampToValueAtTime(145, t + 0.045);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);
    });
  }
}

export const bentoSfx = new BentoSfxEngine();
