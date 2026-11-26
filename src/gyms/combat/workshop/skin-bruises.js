// Closed contusions use the posed donor's existing bind coordinates. A dark
// centre and mottled rim follow the skin, including skin on a separated piece.
import * as THREE from 'three';

const LIMIT = 20;

export function createSkinBruises(ragdoll) {
  const sites = [];
  const count = { value: 0 };
  const bounds = { value: Array.from({length:LIMIT}, () => new THREE.Vector4()) };
  const normals = { value: Array.from({length:LIMIT}, () => new THREE.Vector4()) };
  const patched = new Set();
  ragdoll.root.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.geometry.hasAttribute('dqBind') || patched.has(mesh.material)) return;
    const material = mesh.material;
    patched.add(material);
    const key = material.customProgramCacheKey();
    const earlier = material.onBeforeCompile.bind(material);
    material.customProgramCacheKey = () => key + '/closed-contusion';
    material.onBeforeCompile = (shader, renderer) => {
      earlier(shader,renderer);
      Object.assign(shader.uniforms, {dqBruiseCount:count, dqBruises:bounds, dqBruiseAxes:normals});
      shader.fragmentShader = `
        uniform int dqBruiseCount;
        uniform vec4 dqBruises[${LIMIT}], dqBruiseAxes[${LIMIT}];
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        for(int i=0; i<${LIMIT}; i++) {
          if(i >= dqBruiseCount) break;
          vec3 offset = (dqPos - dqBruises[i].xyz) / dqBruises[i].w;
          float along = dot(offset, dqBruiseAxes[i].xyz);
          if(abs(along) > .46) continue;
          float radial = length(offset - along * dqBruiseAxes[i].xyz);
          float mottle = .5 + .5*sin(dot(offset,vec3(23.,11.,17.)) + 1.6*sin(offset.x*15.));
          float edge = radial + .095*mottle;
          float weight = (1.-smoothstep(.18,1.,edge)) * dqBruiseAxes[i].w;
          vec3 stain = mix(vec3(.059,.022,.082), vec3(.20,.053,.085), smoothstep(.1,.85,edge));
          diffuseColor.rgb = mix(diffuseColor.rgb, stain * (.81+.27*mottle), weight);
        }
      `);
    };
    material.needsUpdate = true;
  });

  function deposit(seg, surface, normal, size, strength) {
    const center = ragdoll.toBind(seg,surface);
    const axis = ragdoll.toBind(seg,surface.clone().add(normal)).sub(center).normalize();
    const radius = THREE.MathUtils.clamp(size*.60, .035, ragdoll.segs.get(seg).r*.95);
    let i = sites.findIndex((s,j) => s.seg===seg && s.center.distanceTo(center) < bounds.value[j].w*.72 &&
      s.axis.dot(axis) > .45);
    const weight = THREE.MathUtils.clamp(.38 + strength*.14, .39, .82);
    if (i < 0) {
      if (sites.length === LIMIT) {
        sites.shift();
        bounds.value.push(bounds.value.shift());
        normals.value.push(normals.value.shift());
      }
      i = sites.push({seg,center,axis}) - 1;
      bounds.value[i].set(center.x,center.y,center.z,radius);
      normals.value[i].set(axis.x,axis.y,axis.z,weight);
    } else {
      const stored = bounds.value[i];
      stored.w = Math.min(ragdoll.segs.get(seg).r, Math.max(stored.w, radius) * 1.08);
      const ink = normals.value[i];
      ink.w = Math.min(.96, ink.w + weight*.2);
    }
    count.value = sites.length;
  }
  return { deposit, get count() { return count.value; }, clear() { sites.length = count.value = 0; } };
}
