/** Local metres, seconds, and a clockwise heading measured from north (-Z). */
export interface WorldPose {
  x: number;
  z: number;
  yaw: number;
}

export interface DrivingSurface {
  /** Height of the surface underfoot. Where roads are stacked, `from` picks the level nearest that height. */
  groundHeight(x: number, z: number, from?: number): number;
  canMove(x: number, z: number, radius: number, driving?: boolean): boolean;
}

export interface Pedals {
  forward: boolean;
  reverse: boolean;
  steer: number;
  handbrake: boolean;
}

export interface CarMotion extends WorldPose {
  vx: number;
  vz: number;
  yawRate: number;
  steerAngle: number;
  forwardSpeed: number;
  distance: number;
  lateralAcceleration: number;
  longitudinalAcceleration: number;
}

const frontAxle = 1.08;
const rearAxle = 1.30;
const wheelbase = frontAxle + rearAxle;
const approach = (current: number, target: number, amount: number) =>
  current + Math.max(-amount, Math.min(amount, target - current));

export function parkedCar(pose: WorldPose): CarMotion {
  return { ...pose, vx: 0, vz: 0, yawRate: 0, steerAngle: 0, forwardSpeed: 0,
    distance: 0, lateralAcceleration: 0, longitudinalAcceleration: 0 };
}

function fits(surface: DrivingSurface, x: number, z: number, yaw: number) {
  const dx = Math.sin(yaw) * 1.03;
  const dz = -Math.cos(yaw) * 1.03;
  return surface.canMove(x + dx, z + dz, 0.87, true) &&
    surface.canMove(x - dx, z - dz, 0.87, true) && surface.canMove(x, z, 0.87, true);
}

/** Two-axle planar bicycle model. Forces are expressed per unit vehicle mass. */
export function stepCar(car: CarMotion, input: Pedals, surface: DrivingSurface, dt: number) {
  const fx = Math.sin(car.yaw), fz = -Math.cos(car.yaw);
  const rx = -fz, rz = fx;
  const forward = car.vx * fx + car.vz * fz;
  const sideways = car.vx * rx + car.vz * rz;
  const speed = Math.abs(forward);
  const steerLimit = 0.55 / (1 + speed * 0.079);
  car.steerAngle = approach(car.steerAngle, input.steer * steerLimit, dt * (input.steer ? 1.9 : 2.5));

  // The opposing pedal uses the service brakes before engaging the opposite direction.
  const pedal = Number(input.forward) - Number(input.reverse);
  const braking = pedal * forward < -0.16 || (input.forward && input.reverse);
  let acceleration = 0;
  if (!braking && pedal > 0) acceleration = 7.4 * Math.max(0, 1 - speed / 38);
  if (!braking && pedal < 0) acceleration = -4.1 * Math.max(0, 1 - speed / 8.5);
  const noseHeight = surface.groundHeight(car.x + fx, car.z + fz);
  const tailHeight = surface.groundHeight(car.x - fx, car.z - fz);
  const grade = Math.max(-0.35, Math.min(0.35, (noseHeight - tailHeight) / 2));
  acceleration -= grade * 9.81;
  const friction = 0.28 + 0.0024 * speed * speed + (braking ? 11 : 0) + (input.handbrake ? 5.2 : 0);
  const nextForward = approach(forward + acceleration * dt, 0, friction * dt);
  const longitudinal = (nextForward - forward) / dt;

  // At walking pace the axles track their rolling direction. Above this, slip
  // at the front and rear contact patches sets the cornering forces and yaw.
  const virtualSpeed = Math.max(3, speed);
  const yawAtGrip = nextForward * Math.tan(car.steerAngle) / wheelbase;
  const frontSlip = Math.atan2(sideways + frontAxle * car.yawRate, virtualSpeed)
    - car.steerAngle * Math.sign(nextForward);
  const rearSlip = Math.atan2(sideways - rearAxle * car.yawRate, virtualSpeed);
  const frontGrip = 5.55 * (braking ? 1.05 : 1);
  const rearGrip = input.handbrake ? 1.5 : braking ? 3.85 : 4.85;
  const frontForce = -frontGrip * Math.tanh(frontSlip * 10);
  const rearForce = -rearGrip * Math.tanh(rearSlip * 12);
  const dynamicYaw = car.yawRate + (frontForce * frontAxle - rearForce * rearAxle) * dt / 1.42;
  const mix = Math.min(1, Math.max(0, (speed - 2.4) / 3));
  const slowYaw = approach(car.yawRate, yawAtGrip, 7 * dt);
  const yawRate = slowYaw + (dynamicYaw - slowYaw) * mix;
  const lateral = frontForce + rearForce;
  const constrainedSide = rearAxle * yawAtGrip;
  const slowSide = approach(sideways, constrainedSide, 18 * dt);
  const sideVelocity = slowSide + (sideways + lateral * dt - slowSide) * mix;

  let vx = fx * nextForward + rx * sideVelocity;
  let vz = fz * nextForward + rz * sideVelocity;
  const yaw = car.yaw + yawRate * dt;
  const x = car.x + vx * dt, z = car.z + vz * dt;
  if (Math.abs(vx) + Math.abs(vz) + Math.abs(yawRate) > 0.0001 && !fits(surface, x, z, yaw)) {
    // Keep the tangential component on a glancing contact. A parked car can
    // reverse away from the same wall on the next simulation tick.
    if (Math.abs(vx) > 0.001 && fits(surface, x, car.z, car.yaw)) vz = 0;
    else if (Math.abs(vz) > 0.001 && fits(surface, car.x, z, car.yaw)) vx = 0;
    else { vx = 0; vz = 0; }
    const scrape = Math.exp(-2.3 * dt);
    vx *= scrape;
    vz *= scrape;
    car.yawRate = 0;
  } else {
    car.yaw = yaw;
    car.yawRate = yawRate;
  }
  car.x += vx * dt;
  car.z += vz * dt;
  car.vx = vx;
  car.vz = vz;
  car.forwardSpeed = vx * Math.sin(car.yaw) - vz * Math.cos(car.yaw);
  car.distance += car.forwardSpeed * dt;
  car.lateralAcceleration = lateral;
  car.longitudinalAcceleration = longitudinal;
}
