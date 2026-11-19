import {unlockAudio} from "./audio-context";
import {createCoastSound} from "./coast-sound";
export class Ambience {
  private context?: AudioContext;
  private coast?:ReturnType<typeof createCoastSound>;
  private gain?: GainNode;
  private wind?: BiquadFilterNode;
  private motor?: OscillatorNode;
  private engineLevel?: GainNode;
  enabled = true;

  start() {
    if (!this.context) {
      const context = unlockAudio();
      this.context = context;
      const volume = context.createGain();
      volume.gain.value = 0;
      volume.connect(context.destination);
      this.gain = volume;
      this.coast=createCoastSound(context,volume);
      const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
      const channel = buffer.getChannelData(0);
      let sample = 0;
      for (let i = 0; i < channel.length; i++) channel[i] = sample = (sample + (Math.random() - .5) * .09) / 1.02;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      this.wind = context.createBiquadFilter(); this.wind.type = "lowpass";
      noise.connect(this.wind).connect(volume); noise.start();
      this.motor = context.createOscillator(); this.motor.type = "triangle";
      this.engineLevel = context.createGain(); this.engineLevel.gain.value = 0;
      this.motor.connect(this.engineLevel).connect(volume); this.motor.start();
    }
    void this.context.resume().catch(() => {});
  }

  update(active: boolean, distance: number, harbor: boolean, driving: boolean, speed: number) {
    if (!this.context || !this.gain || !this.motor || !this.engineLevel || !this.wind) return;
    const now = this.context.currentTime;
    this.gain.gain.setTargetAtTime(active && this.enabled ? .2 : 0, now, .1);
    this.coast?.update(active&&this.enabled?distance:Infinity,harbor);
    this.wind.frequency.setTargetAtTime(distance<220 ? 1200 + 480 * Math.sin(now * .48) : 540, now, .3);
    this.engineLevel.gain.setTargetAtTime(driving ? .15 : 0, now, .09);
    this.motor.frequency.setTargetAtTime(38 + Math.min(34,speed * 1.6) + (speed % 27) * 1.3, now, .07);
  }
  dispose() { this.coast?.dispose();void this.context?.close().catch(() => {}); }
}
