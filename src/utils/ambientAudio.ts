/**
 * Sons ambiente gerados 100% via Web Audio API (sem arquivos externos):
 * - "brown": ruído marrom (integração do ruído branco) + passa-baixa grave,
 *   som profundo e suave para leitura de PDF e lei seca.
 * - "rain": ruído branco filtrado (passa-alta + passa-baixa) com uma
 *   modulação lenta de volume, imitando chuva contínua e relaxante.
 *
 * O motor é um singleton preguiçoso: o AudioContext só nasce num gesto da
 * usuária (prime/start), então nada toca sozinho ao abrir a página.
 */

export type AmbientSound = "off" | "brown" | "rain";

export const AMBIENT_OPTIONS: Array<{ id: AmbientSound; label: string; hint: string }> = [
  { id: "off", label: "Desligado", hint: "Sem som ambiente" },
  { id: "brown", label: "Ruído Marrom", hint: "Foco profundo · lei seca" },
  { id: "rain", label: "Chuva Suave", hint: "Ruído filtrado relaxante" },
];

const MAX_GAIN = 0.55;

class AmbientEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private chain: AudioNode[] = [];
  private current: AmbientSound = "off";
  private playing = false;
  private volume = 0.5;
  private suspendTimer: number | null = null;
  private whiteBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;

  /** Cria/retoma o contexto dentro de um gesto (clique), desbloqueando o áudio. */
  prime(): void {
    try {
      this.ensureContext();
      if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
    } catch {
      // Sem Web Audio neste aparelho: o seletor fica inerte, sem erro na tela.
    }
  }

  start(sound: Exclude<AmbientSound, "off">, volume: number): void {
    this.volume = volume;
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.master) return;
      if (this.suspendTimer !== null) {
        window.clearTimeout(this.suspendTimer);
        this.suspendTimer = null;
      }
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      if (this.current !== sound || this.chain.length === 0) {
        this.buildChain(sound);
        this.current = sound;
      }
      this.playing = true;
      this.rampMaster(this.targetGain(), 0.9);
    } catch {
      // Falha de áudio nunca pode quebrar o cronômetro.
    }
  }

  /** Pausa suave (fade-out + suspende o contexto para não gastar bateria). */
  pause(): void {
    if (!this.ctx || !this.master || !this.playing) return;
    this.playing = false;
    this.rampMaster(0, 0.45);
    if (this.suspendTimer !== null) window.clearTimeout(this.suspendTimer);
    this.suspendTimer = window.setTimeout(() => {
      this.suspendTimer = null;
      if (!this.playing && this.ctx && this.ctx.state === "running") {
        void this.ctx.suspend().catch(() => undefined);
      }
    }, 550);
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.playing) this.rampMaster(this.targetGain(), 0.15);
  }

  dispose(): void {
    this.pause();
    this.teardownChain();
    this.current = "off";
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
    this.whiteBuffer = null;
    this.brownBuffer = null;
  }

  private targetGain(): number {
    // Curva quadrática: o slider soa linear para o ouvido.
    return Math.max(0, Math.min(1, this.volume)) ** 2 * MAX_GAIN;
  }

  private rampMaster(value: number, seconds: number): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const gain = this.master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(value, now + seconds);
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  private makeWhiteBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whiteBuffer) return this.whiteBuffer;
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.whiteBuffer = buffer;
    return buffer;
  }

  private makeBrownBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownBuffer) return this.brownBuffer;
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Integração com vazamento: energia concentrada nos graves.
      last = (last + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, last * 3.5));
    }
    this.brownBuffer = buffer;
    return buffer;
  }

  private teardownChain(): void {
    for (const node of this.chain) {
      try {
        if (node instanceof AudioBufferSourceNode || node instanceof OscillatorNode) node.stop();
      } catch {
        // fonte já parada
      }
      try {
        node.disconnect();
      } catch {
        // já desconectado
      }
    }
    this.chain = [];
  }

  private buildChain(sound: Exclude<AmbientSound, "off">): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    this.teardownChain();

    const source = ctx.createBufferSource();
    source.loop = true;
    const nodes: AudioNode[] = [source];

    if (sound === "brown") {
      source.buffer = this.makeBrownBuffer(ctx);
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 320;
      lowpass.Q.value = 0.5;
      const layer = ctx.createGain();
      layer.gain.value = 1;
      source.connect(lowpass).connect(layer).connect(master);
      nodes.push(lowpass, layer);
    } else {
      source.buffer = this.makeWhiteBuffer(ctx);
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 420;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 1900;
      lowpass.Q.value = 0.4;
      const layer = ctx.createGain();
      layer.gain.value = 0.62;
      // Ondulação lenta e discreta, como a chuva variando de intensidade.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.07;
      lfo.connect(lfoDepth).connect(layer.gain);
      source.connect(highpass).connect(lowpass).connect(layer).connect(master);
      nodes.push(highpass, lowpass, layer, lfo, lfoDepth);
      lfo.start();
    }

    source.start();
    this.chain = nodes;
  }
}

export const ambientAudio = new AmbientEngine();
