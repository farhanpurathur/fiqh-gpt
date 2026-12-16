/**
 * Microphone dictation: captures PCM audio with the Web Audio API and encodes
 * a complete 16 kHz mono WAV, which every transcription model can decode on
 * any browser (unlike raw MediaRecorder fragments).
 */
export class DictationRecorder {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private node: ScriptProcessorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timeData: Float32Array | null = null;
  private chunks: Float32Array[] = [];

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.ctx = new AudioContext();
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.node = this.ctx.createScriptProcessor(4096, 1, 1);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.6;
    this.timeData = new Float32Array(this.analyser.fftSize);
    source.connect(this.analyser);
    this.chunks = [];
    this.node.onaudioprocess = (e) => {
      this.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    };
    source.connect(this.node);
    this.node.connect(this.ctx.destination);
  }

  /**
   * Current microphone loudness split into `bars` slices (0..1 each), read
   * straight from the live audio so the on-screen wave matches what is heard.
   */
  levels(bars: number): number[] {
    const analyser = this.analyser;
    const data = this.timeData;
    if (!analyser || !data) return new Array(bars).fill(0);
    analyser.getFloatTimeDomainData(data as Float32Array<ArrayBuffer>);
    const out = new Array<number>(bars);
    const size = Math.floor(data.length / bars);
    for (let b = 0; b < bars; b++) {
      let peak = 0;
      for (let i = b * size; i < (b + 1) * size; i++) {
        const v = Math.abs(data[i] ?? 0);
        if (v > peak) peak = v;
      }
      // Perceptual curve so quiet speech is still visible.
      out[b] = Math.min(1, Math.pow(peak, 0.6) * 2.2);
    }
    return out;
  }

  /** Stops recording and returns a complete WAV blob (16 kHz mono). */
  async stop(): Promise<Blob> {
    const ctx = this.ctx;
    const chunks = this.chunks;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node?.disconnect();
    this.stream = null;
    this.node = null;
    this.chunks = [];
    if (ctx) await ctx.close().catch(() => {});
    this.ctx = null;
    const sampleRate = ctx?.sampleRate ?? 44100;
    const blob = encodeWav(chunks, sampleRate, 16000);
    return blob;
  }

  discard(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node?.disconnect();
    void this.ctx?.close().catch(() => {});
    this.stream = null;
    this.node = null;
    this.ctx = null;
    this.chunks = [];
  }
}

function encodeWav(chunks: Float32Array[], inRate: number, outRate: number): Blob {
  let length = 0;
  for (const c of chunks) length += c.length;
  const pcm = new Float32Array(length);
  let offset = 0;
  for (const c of chunks) {
    pcm.set(c, offset);
    offset += c.length;
  }
  // Downsample to outRate.
  const ratio = inRate / outRate;
  const outLength = Math.max(1, Math.round(pcm.length / ratio));
  const samples = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const s = pcm[Math.min(pcm.length - 1, Math.round(i * ratio))] ?? 0;
    samples[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
  }
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(pos + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, outRate, true);
  view.setUint32(28, outRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  new Int16Array(buffer, 44).set(samples);
  return new Blob([buffer], { type: "audio/wav" });
}
