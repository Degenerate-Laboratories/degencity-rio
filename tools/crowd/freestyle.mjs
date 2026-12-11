// In-place VRM-normalized front crawl, using +Z as forward and +X as the swimmer's left.
// Each arm uses the same cycle half a turn apart. Directions are in the pitched body's frame,
// expressed here as out, up and forward so the catch, pull, exit and recovery can be read directly.
const stroke = [
  //   shoulder → elbow       elbow → wrist
  [[.22,-.12,.97], [-.19,-.08,.98]], // reach
  [[.27,-.58,.77], [-.19,-.66,.73]], // catch
  [[.34,-.92,.19], [-.18,-.60,-.78]], // pull
  [[.22,-.62,-.75], [-.16,-.34,-.93]], // push past the hip
  [[.59,.20,-.76], [-.31,-.14,-.94]], // lift elbow out
  [[.91,.41,-.06], [-.18,.10,.98]], // relaxed forearm swings forward
  [[.55,.36,.75], [-.24,-.20,.95]], // reach over the surface
  [[.33,.01,.94], [-.21,-.13,.97]], // fingertips enter
];

export const freestyleFrames = 33;
export const waterDiveFrames = 19;

export function waterMotion(T, name, frame, frames) {
  const phase = (frame % (frames - 1)) / (frames - 1);
  const strokeTime = name === "waterDive" ? 0 : phase;
  const angle = strokeTime * 2 * Math.PI, roll = .28 * Math.sin(angle);
  const inhale = Math.max(0, Math.cos(angle - Math.PI * .72)) ** 5;
  const axis = (x,y,z) => new T.Vector3(x,y,z);
  const euler = (x,y,z) => new T.Quaternion().setFromEuler(new T.Euler(x,y,z,"YXZ"));
  const upright = (out, up, forward) => axis(out,forward,-up).normalize();
  const aim = (from,to) => new T.Quaternion().setFromUnitVectors(from,to);
  const pose = {
    hips: euler(1.37+.035*Math.sin(angle*2),0,0).multiply(euler(0,roll,0)),
    spine: euler(-.036,.045*Math.sin(angle),0),
    chest: euler(-.032,.085*Math.sin(angle),0),
    neck: euler(-.18,-.34*inhale,0),
    head: euler(-.15-.16*inhale,-.88*inhale,0),
  };
  for (const [side,sign,offset] of [["left",1,0],["right",-1,.5]]) {
    const u = ((strokeTime+offset)%1)*stroke.length, i = Math.floor(u), blend = u-i;
    const directions=stroke[i].map(([x,y,z],k)=>{
      const [nx,ny,nz]=stroke[(i+1)%stroke.length][k];
      return upright(sign*T.MathUtils.lerp(x,nx,blend),T.MathUtils.lerp(y,ny,blend),T.MathUtils.lerp(z,nz,blend));
    });
    const armRest = axis(sign,0,0), arm = aim(armRest,directions[0]);
    pose[side+"UpperArm"]=arm;
    pose[side+"LowerArm"]=aim(armRest,directions[1].applyQuaternion(arm.clone().invert()));
    const kick=Math.sin(angle*3+offset*2*Math.PI);
    pose[side+"UpperLeg"]=euler(.14+.15*kick,0,sign*.035);
    pose[side+"LowerLeg"]=euler(.17+.20*Math.max(0,-kick),0,0);
    pose[side+"Foot"]=euler(.34-.06*kick,0,0);
  }
  if (name === "swim") return {pose,height:.70+.018*Math.sin(angle*2)};

  // Stand at the rail, reach together, then meet frame zero of the stroke at the surface.
  const t = frame / (frames - 1), turn=T.MathUtils.smoothstep(t,.03,.83);
  const stream=Math.sin(Math.PI*T.MathUtils.smoothstep(t,.06,.90));
  const ready={
    hips:euler(.08,0,0),neck:euler(0,0,0),head:euler(0,0,0),
    leftUpperArm:euler(0,0,-1.26),rightUpperArm:euler(0,0,1.26),
  };
  const identity=new T.Quaternion();
  for (const [role,q] of Object.entries(pose)) q.copy((ready[role]??identity).clone().slerp(q,turn));
  for (const [side,sign] of [["left",1],["right",-1]]) {
    pose[side+"UpperArm"].slerp(aim(axis(sign,0,0),upright(sign*.09,.04,1)),stream);
    pose[side+"LowerArm"].slerp(identity,stream);
  }
  return {pose,height: T.MathUtils.lerp(1,.70,turn)-.10*stream};
}
