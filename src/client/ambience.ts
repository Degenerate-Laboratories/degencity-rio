import {cityOutput,unlockAudio} from "./audio-context";
/** Car engine tone. Coast, wind and wildlife come from the recorded soundscape. */
export class Ambience {
  private context?: AudioContext;
  private gain?: GainNode;
  private motor?: OscillatorNode;
  private engineLevel?: GainNode;
  enabled = true;

  start() {
    if (!this.context) {
      const context = unlockAudio();
      this.context = context;
      const volume = context.createGain();
      volume.gain.value = 0;
      volume.connect(cityOutput());
      this.gain = volume;
      this.motor = context.createOscillator(); this.motor.type = "triangle";
      this.engineLevel = context.createGain(); this.engineLevel.gain.value = 0;
      this.motor.connect(this.engineLevel).connect(volume); this.motor.start();
    }
    void this.context.resume().catch(() => {});
  }

  update(active: boolean, driving: boolean, speed: number) {
    if (!this.context || !this.gain || !this.motor || !this.engineLevel) return;
    const now = this.context.currentTime;
    this.gain.gain.setTargetAtTime(active && this.enabled ? .2 : 0, now, .1);
    this.engineLevel.gain.setTargetAtTime(driving ? .15 : 0, now, .09);
    this.motor.frequency.setTargetAtTime(38 + Math.min(34,speed * 1.6) + (speed % 27) * 1.3, now, .07);
  }
  dispose() { void this.context?.close().catch(() => {}); }
}
