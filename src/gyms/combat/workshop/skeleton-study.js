// Lighting and materials for the bone-only workshop camera.
import * as THREE from 'three';

export const SKELETON_LAYER = 1;
export const ANATOMY_LAYER = 2;

export function includeInAnatomy(object) {
  object.traverse(child => child.layers.enable(ANATOMY_LAYER));
  return object;
}

export function studyBoneMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: 0xe0ceb2, roughness: 0.73 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 bonePosition;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n bonePosition = position;');
    shader.fragmentShader = `
      varying vec3 bonePosition;
      float boneHash(vec3 p) {
        p = fract(p * .1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float boneNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f*f*(3.0 - 2.0*f);
        return mix(
          mix(mix(boneHash(i),boneHash(i+vec3(1,0,0)),f.x),
              mix(boneHash(i+vec3(0,1,0)),boneHash(i+vec3(1,1,0)),f.x), f.y),
          mix(mix(boneHash(i+vec3(0,0,1)),boneHash(i+vec3(1,0,1)),f.x),
              mix(boneHash(i+vec3(0,1,1)),boneHash(i+vec3(1,1,1)),f.x), f.y), f.z);
      }\n` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float fleck = boneNoise(bonePosition * 125.0);
        float grain = boneNoise(bonePosition * vec3(41., 38., 12.));
        float pores = smoothstep(.71, .89, fleck) * smoothstep(.30, .74, grain);
        diffuseColor.rgb *= mix(vec3(.71,.61,.53), vec3(1.04), grain);
        diffuseColor.rgb *= 1.0 - .38 * pores;
      `);
  };
  return material;
}

export function createSkeletonStudio(scene, ragdoll) {
  const lighting = [
    new THREE.HemisphereLight(0xf1f2ff, 0x7e6657, 0.95),
    new THREE.DirectionalLight(0xffebd6, 2.55),
    new THREE.DirectionalLight(0xb2cdff, 1.85),
  ];
  lighting[1].position.set(-3, 5, 3);
  lighting[2].position.set(2, 3, -3);
  for (const light of lighting) {
    light.layers.set(SKELETON_LAYER);
    light.layers.enable(ANATOMY_LAYER);
    scene.add(light);
  }

  const feet = ['footL', 'footR'].map((seg) => ({
    frame: ragdoll.frames[seg], length: ragdoll.segs.get(seg).len, position: new THREE.Vector3(),
  }));
  // Draw the studio backdrop first. Small differences between the physical
  // foot collider and the toe tips should never crop a bone in inspection.
  const material = new THREE.MeshStandardMaterial({ color: 0x3f4753, roughness: 1, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.leftFoot = { value: feet[0].position };
    shader.uniforms.rightFoot = { value: feet[1].position };
    shader.uniforms.footLength = { value: feet[0].length };
    shader.vertexShader = 'varying vec2 ground;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n ground = (modelMatrix * vec4(position, 1.)).xz;');
    shader.fragmentShader = `
      varying vec2 ground;
      uniform vec3 leftFoot, rightFoot;
      uniform float footLength;
      float contact(vec3 foot) {
        float height = max(0., foot.y);
        vec2 delta = (ground - foot.xz) / (footLength + .35 * height);
        return exp(-dot(delta,delta)*1.3) * exp(-height);
      }\n` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        diffuseColor.rgb *= 1.0 - .68 * max(contact(leftFoot), contact(rightFoot));
      `);
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), material);
  floor.name = 'Skeleton study floor';
  floor.renderOrder = -1;
  floor.rotation.x = -Math.PI / 2;
  floor.layers.set(SKELETON_LAYER);
  floor.layers.enable(ANATOMY_LAYER);
  scene.add(floor);
  // Update only when the skeleton camera actually draws the study floor.
  floor.onBeforeRender = () => {
    for (const foot of feet) foot.position.setFromMatrixPosition(foot.frame.matrixWorld);
  };
}
