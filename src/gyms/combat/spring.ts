// Keep the tuned 60 Hz response and subdivide stalls before integrating a stiff spring.
export class Spring {
  x = 0;
  v = 0;
  private readonly damping: number;

  constructor(private readonly stiffness: number, ratio: number, private readonly minSteps = 1) {
    this.damping = 2 * ratio * Math.sqrt(stiffness);
  }

  step(dt: number, target = 0) {
    if (dt <= 0) return this.x;
    const steps = Math.max(this.minSteps, Math.ceil(dt * 60 - 1e-8));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.v += (-this.stiffness * (this.x - target) - this.damping * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
