// Reversible deformation of a supported workshop organ. The rendered surface
// and Three's CPU ray intersections use the same mesh-local displacement.
import * as THREE from 'three';

export function installOrganPress(part) {
  const center = { value: new THREE.Vector3() }, axis = { value: new THREE.Vector3() };
  const width = { value: part.radius * .55 }, depth = { value: 0 };
  for (const mesh of [part.mesh, part.study]) {
    const material = mesh.material, original = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '/supported-organ-press';
    material.onBeforeCompile = (shader, renderer) => {
      original(shader, renderer);
      Object.assign(shader.uniforms, { dqPressCenter:center, dqPressAxis:axis, dqPressWidth:width, dqPressDepth:depth });
      shader.vertexShader = `
        uniform vec3 dqPressCenter, dqPressAxis;
        uniform float dqPressWidth, dqPressDepth;
        float dqIndent(vec3 p) {
          vec3 d=(p-dqPressCenter)/dqPressWidth;
          return max(0.,1.-dot(d,d));
        }
      ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        float w=dqIndent(position);
        vec3 slope=-4.*dqPressDepth*w*(position-dqPressCenter)/(dqPressWidth*dqPressWidth);
        objectNormal-=slope*dot(dqPressAxis,objectNormal)/max(.4,1.+dot(slope,dqPressAxis));
      `).replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float dw=dqIndent(position);
        transformed+=dqPressAxis*dqPressDepth*dw*dw;
      `);
    };
    const vertex = mesh.getVertexPosition.bind(mesh);
    mesh.getVertexPosition = (i, p) => {
      vertex(i,p);
      const w=Math.max(0,1-p.distanceToSquared(center.value)/(width.value*width.value));
      return p.addScaledVector(axis.value,depth.value*w*w);
    };
  }
  return {
    center:center.value, axis:axis.value, depth,
    begin(point,normal) {
      center.value.copy(part.mesh.worldToLocal(point.clone()));
      axis.value.copy(normal).transformDirection(part.mesh.matrixWorld.clone().invert()).negate();
    },
  };
}
