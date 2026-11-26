// Bind-space blood on the covered daemon's skin. Nearby spatter and running
// streaks follow the same skinned triangles as the tear during a reaction.
import * as THREE from 'three';

const LIMIT = 20;
const vectors = () => Array.from({ length: LIMIT }, () => new THREE.Vector4());
export function createSkinBlood(rig) {
  const sites = [];
  const centers = { value: vectors() }, axes = { value: vectors() }, runs = { value: vectors() };
  const count = { value: 0 }, clock = { value: 0 };
  const materials = new Set();
  rig.root.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.geometry.hasAttribute('dqBind') || materials.has(mesh.material)) return;
    const material = mesh.material;
    materials.add(material);
    const before = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '/surface-blood';
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      Object.assign(shader.uniforms, { dqWetCount: count, dqWetSites: centers, dqWetAxes: axes, dqWetRuns: runs, dqWetTime: clock });
      shader.fragmentShader = `
        uniform int dqWetCount;
        uniform vec4 dqWetSites[${LIMIT}], dqWetAxes[${LIMIT}], dqWetRuns[${LIMIT}];
        uniform float dqWetTime;
        vec3 dqSkinBlood(vec3 p) {
          vec3 blood = vec3(0.);
          for (int i=0; i<${LIMIT}; i++) {
            if (i >= dqWetCount) break;
            vec3 d = (p - dqWetSites[i].xyz) / dqWetSites[i].w;
            if (dot(d,d) > 4.5 || abs(dot(d,dqWetAxes[i].xyz)) > .64) continue;
            vec3 down = dqWetRuns[i].xyz;
            vec2 uv = vec2(dot(d,cross(down,dqWetAxes[i].xyz)), dot(d,down));
            float age = clamp((dqWetTime-dqWetRuns[i].w)*1.45,0.,1.);
            float freshness = exp(-.14*max(0.,dqWetTime-dqWetAxes[i].w));
            float seed = abs(dot(dqWetSites[i].xyz,vec3(51.,0.,37.)));
            float angle = atan(uv.y,uv.x+.0001);
            float rim = length(uv) + .09*sin(7.*angle+seed) + .06*sin(13.*angle);
            float mask = 1.-smoothstep(.20,.48,rim);
            // Three rivulets grow from the wet rim with unequal lengths and rounded tips.
            for (int k=0; k<3; k++) {
              float f = float(k);
              float end = .24 + age*(.9 + .55*cos(seed+f*3.));
              float y = clamp(uv.y, .04, end);
              float x = (f-1.)*.42 + .042*sin(6.*y+f+seed) + .026*sin(13.*y+seed+f) + .045*y*sin(seed);
              float width = .010 + .033*pow(.5+.5*cos(5.*y+f+seed),2.) + .018*smoothstep(end-.08,end,y);
              mask = max(mask,1.-smoothstep(width,width+.026,length(uv-vec2(x,y))));
            }
            vec2 grid = uv*9.;
            vec2 cell = floor(grid);
            float h = fract(sin(dot(cell,vec2(17.17,91.31))+seed)*1483.23);
            float speck = length(fract(grid)-vec2(.2+.59*h,.5+.26*sin(h*16.)));
            mask = max(mask,step(.54,h)*(1.-smoothstep(.05,.11+.23*h,speck))*(1.-smoothstep(.56,1.48,rim)));
            float thick = 1.-smoothstep(.08,.53,rim);
            blood = max(blood,vec3(mask,mask*freshness,mask*thick));
          }
          return blood;
        }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 dqCoat = dqSkinBlood(dqPos);
        float dqGrain = .5+.5*sin(156.*dqPos.y+4.*sin(dqPos.x*78.)+6.*sin(dqPos.z*26.));
        vec3 dqRed = mix(vec3(.37,.012,.029),vec3(.065,.002,.011),clamp(dqCoat.z+.23*dqGrain,0.,1.));
        dqRed = mix(vec3(.086,.012,.010),dqRed,dqCoat.y);
        diffuseColor.rgb = mix(diffuseColor.rgb,dqRed,.93*dqCoat.x);`)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor,mix(.66,.18,dqCoat.y),dqCoat.x);`);
    };
    material.needsUpdate = true;
  });
  function deposit(id, seg, point, normal, size) {
    const p = rig.toBind(seg, point);
    const axis = rig.toBind(seg, point.clone().add(normal)).sub(p).normalize();
    const down = rig.toBind(seg, point.clone().add(new THREE.Vector3(0,-1,0))).sub(p);
    down.addScaledVector(axis,-down.dot(axis));
    if (down.lengthSq() < .03) {
      down.set(1,0,0);
      if (Math.abs(axis.x) > .8) down.set(0,0,1);
      down.addScaledVector(axis,-down.dot(axis));
    }
    let i = sites.indexOf(id);
    if (i < 0) {
      if (sites.length === LIMIT) {
        sites.shift();
        for (const uniforms of [centers,axes,runs]) uniforms.value.push(uniforms.value.shift());
      }
      i = sites.push(id) - 1;
      down.normalize();
      runs.value[i].set(down.x,down.y,down.z,clock.value);
      axes.value[i].set(axis.x,axis.y,axis.z,clock.value);
      centers.value[i].set(p.x,p.y,p.z,size);
    } else {
      axes.value[i].w = clock.value;
      centers.value[i].w = Math.max(centers.value[i].w,size);
    }
    count.value = sites.length;
  }
  return {
    deposit,
    update(dt) { clock.value += dt; },
    clear() { sites.length = count.value = clock.value = 0; },
    get count() { return count.value; },
  };
}
