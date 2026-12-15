// The story car has no engine of its own. This turns its speed into the revs, throttle and gear that the race car's
// synthesised engine (src/gyms/driving/audio.ts) plays, so a ride is heard.
import type { Car } from "../drive/car";

/** Metres a second each gear covers before the next shift. */
const GEAR = 8.5;

export function rideEngine() {
  let last = 0;
  const car = { rpm: 900, speed: 0, input: { throttle: 0 }, nosActive: false, spec: { redline: 6500 }, wheels: [{ contact: false, skid: 0 }], flats: false };
  return (speed: number, dt: number): Car => {
    const accel = dt ? (speed - last) / dt : 0, gear = Math.min(5, Math.floor(speed / GEAR));
    last = speed;
    car.speed = speed;
    car.input.throttle = accel > 0.2 ? 0.6 : accel < -0.2 ? 0 : 0.25;
    const rawRpm = speed < 0.5 ? 900 : 1500 + (speed - gear * GEAR) / GEAR * 2800 + gear * 150;
    car.rpm = Math.min(car.spec.redline * 0.92, rawRpm);
    return car as unknown as Car;
  };
}
