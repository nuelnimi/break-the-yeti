import * as THREE from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

/** Shared by every furry part, so one write per frame moves the whole coat. */
export const furUniforms = {
  uTime: { value: 0 },
  /** World-space push from the body's own movement. Fur trails behind it. */
  uDrag: { value: new THREE.Vector3() },
};

/** One strand: a blade that tapers to a point. Drawn once per root on the GPU. */
function blade(segments: number) {
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < segments; i++) position.push(-0.5, i / segments, 0, 0.5, i / segments, 0);
  position.push(0, 1, 0);
  for (let i = 0; i < segments - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const last = (segments - 1) * 2;
  index.push(last, last + 1, last + 2);
  return { position: new Float32Array(position), index };
}

type Coat = {
  count: number;
  /** Strand length at a root, or 0 for bare skin. */
  length: (p: THREE.Vector3, n: THREE.Vector3) => number;
};

/** Plants strands over any surface. */
export function growFur(surface: THREE.BufferGeometry, { count, length }: Coat) {
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(surface)).build();
  const root = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const comb = new Float32Array(count * 3);
  const rand = new Float32Array(count * 4);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3();
  let made = 0;
  for (let tries = 0; made < count && tries < count * 4; tries++) {
    sampler.sample(p, n);
    const len = length(p, n);
    if (len <= 0) continue;
    // Neighbouring strands lean together, which reads as tufts.
    const tuft = Math.sin(p.x * 9 + p.y * 5) * 0.5 + Math.sin(p.z * 11 - p.y * 7) * 0.5;
    d.copy(n).multiplyScalar(0.8);
    d.y -= 0.42;
    d.x += tuft * 0.2 + (Math.random() - 0.5) * 0.34;
    d.z += tuft * 0.16 + (Math.random() - 0.5) * 0.34;
    d.normalize();
    p.toArray(root, made * 3);
    n.toArray(normal, made * 3);
    d.toArray(comb, made * 3);
    rand.set([len * (0.7 + Math.random() * 0.5 + tuft * 0.12), Math.random() * 6.283, Math.random(), Math.random()], made * 4);
    made++;
  }
  const strand = blade(3);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(strand.position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(strand.position.length).fill(0.577), 3));
  g.setIndex(strand.index);
  g.setAttribute("aRoot", new THREE.InstancedBufferAttribute(root, 3));
  g.setAttribute("aNormal", new THREE.InstancedBufferAttribute(normal, 3));
  g.setAttribute("aComb", new THREE.InstancedBufferAttribute(comb, 3));
  g.setAttribute("aRand", new THREE.InstancedBufferAttribute(rand, 4));
  g.instanceCount = made;
  return g;
}

/** A standard PBR material whose vertices are bent into strands, so fur takes the scene's real lights and shadows. */
export function furMaterial(width: number) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, furUniforms, { uWidth: { value: width } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec3 aRoot, aNormal, aComb; attribute vec4 aRand;
        uniform float uTime, uWidth; uniform vec3 uDrag;
        varying float vTip, vTone, vRim, vBack;
        vec3 furPosition, furNormal;
        void growStrand() {
          float t = position.y;
          mat3 toWorld = mat3(modelMatrix);
          vec3 down = vec3(0.0, -1.0, 0.0) * toWorld;
          vec3 world = (modelMatrix * vec4(aRoot, 1.0)).xyz;
          float gust = sin(uTime * 1.1 + world.x * 1.4 + world.y * 0.9) * 0.5 + 0.5;
          float flutter = sin(uTime * 3.1 + aRand.y + world.y * 4.0);
          vec3 wind = vec3(0.16 * gust + 0.05 * flutter, 0.03 * flutter, 0.06 * gust);
          vec3 bend = down * 0.5 + (wind + uDrag) * toWorld;
          vec3 p = aRoot + aRand.x * (aComb * t + bend * t * t * 0.62);
          vec3 along = normalize(aComb + bend * 1.24 * t);
          vec3 eye = normalize((cameraPosition - world) * toWorld);
          vec3 side = normalize(cross(along, eye) + 1e-4);
          furPosition = p + side * position.x * uWidth * (0.75 + aRand.w * 0.6) * (1.0 - t * t * 0.55);
          furNormal = normalize(aNormal * 0.85 + along * 0.35 + side * (aRand.z - 0.5) * 0.7);
          vTip = t;
          vTone = aRand.z;
          // The side facing away from the key light.
          vBack = clamp(dot(toWorld * aNormal, normalize(vec3(-0.8, 0.5, -0.35))), 0.0, 1.0);
          vRim = pow(1.0 - clamp(dot(aNormal, eye), 0.0, 1.0), 2.6);
        }`)
      .replace("#include <beginnormal_vertex>", "growStrand(); vec3 objectNormal = furNormal;")
      .replace("#include <begin_vertex>", "vec3 transformed = furPosition;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTip, vTone, vRim, vBack;")
      // Blades always face the camera, so a back face is not a reason to flip the light.
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <color_fragment>", `
        vec3 root = vec3(0.44, 0.54, 0.69), tip = mix(vec3(0.92, 0.955, 0.995), vec3(1.0, 0.99, 0.97), vTone);
        diffuseColor.rgb *= mix(root, tip, smoothstep(0.0, 0.72, vTip)) * (0.84 + 0.18 * vTone);
        // White on white: the edges go cold and darker, so the outline always reads.
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.68, 0.86), clamp(vRim * 0.8 + vBack * 0.07, 0.0, 1.0));`);
  };
  return m;
}
