// Runs on the audio thread: hands microphone samples to the page in 40 ms pieces.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.b = new Float32Array(Math.round(sampleRate * 0.04)); }
  process(inputs) {
    const ch = inputs[0];
    if (!ch || !ch[0]) return true;
    for (let i = 0; i < ch[0].length; i++) {
      let v = 0;
      for (let c = 0; c < ch.length; c++) v += ch[c][i];
      this.b[this.n++] = v / ch.length;
      if (this.n === this.b.length) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(this.n); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
