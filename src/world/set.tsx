"use client";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { world } from "./store";

/** Where the two test vaults stand, well away from the Yeti. */
export const TWINS = { x: 24, gap: 2.75 };

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Nothing but a soft shadow and a faint planar reflection, so the page's own white is the studio. */
export function Studio({ mirror }: { mirror: boolean }) {
  const glass = useMemo(() => {
    const m = new Reflector(new THREE.PlaneGeometry(60, 14), {
      textureWidth: 640, textureHeight: 640, clipBias: 0.002, multisample: 0,
      shader: {
        name: "StudioFloor",
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying float vNear;
          void main() { vUv = textureMatrix * vec4(position, 1.0); vNear = (modelMatrix * vec4(position, 1.0)).z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        // The further from the feet, the softer and fainter.
        fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; varying float vNear;
          void main() {
            vec2 uv = vUv.xy / vUv.w; float soft = 0.0012 + max(0.0, vNear) * 0.0032; vec4 sum = vec4(0.0);
            for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) sum += texture2D(tDiffuse, uv + vec2(float(x), float(y)) * soft * 1.7);
            sum /= 9.0;
            float fade = 0.2 * smoothstep(3.6, 0.4, vNear);
            gl_FragColor = vec4(sum.rgb / max(sum.a, 0.001), sum.a * fade);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    const mat = m.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    m.rotation.x = -Math.PI / 2;
    m.position.set(12, 0, 0);
    m.renderOrder = -2;
    return m;
  }, []);
  useEffect(() => () => glass.dispose(), [glass]);
  return (
    <>
      {mirror && <primitive object={glass} />}
      <mesh rotation-x={-Math.PI / 2} position={[12, 0.004, 0]} receiveShadow renderOrder={-1}>
        <planeGeometry args={[70, 24]} />
        <shadowMaterial color="#24344f" opacity={0.15} depthWrite={false} />
      </mesh>
    </>
  );
}

const coinGeometry = new THREE.CylinderGeometry(0.15, 0.15, 0.035, 28);
const coinMaterial = new THREE.MeshStandardMaterial({ color: "#ffad1f", metalness: 0.45, roughness: 0.28, emissive: "#d97800", emissiveIntensity: 0.34 });

function FrozenCoins({ size, count, seed }: { size: number; count: number; seed: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null!);
  useEffect(() => {
    const r = seeded(seed), o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      o.position.set((r() - 0.5) * size * 0.72, (r() ** 1.35 - 0.46) * size * 0.78, (r() - 0.5) * size * 0.72);
      o.rotation.set(r() * 6, r() * 6, r() * 6);
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  }, [count, seed, size]);
  return <instancedMesh ref={mesh} args={[coinGeometry, coinMaterial, count]} />;
}

/** Hairline fractures that catch light inside the block. */
let fracture: THREE.CanvasTexture | undefined;
function fractureTexture() {
  if (fracture) return fracture;
  const c = document.createElement("canvas"), r = seeded(41);
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 16; i++) {
    let x = 256 + (r() - 0.5) * 120, y = 256 + (r() - 0.5) * 120, a = r() * 6.28;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 16; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 17; y += Math.sin(a) * 17; g.lineTo(x, y); }
    g.strokeStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; g.lineWidth = 0.6 + r() * 2.2; g.stroke();
  }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(220,238,255,${r() * 0.5})`; g.beginPath(); g.arc(r() * 512, r() * 512, 0.8 + r() * 3, 0, 7); g.fill(); }
  return (fracture = new THREE.CanvasTexture(c));
}

/** Thick, cold edges: bright where the surface turns away from you. */
const rimMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: `varying vec3 vN, vV, vP; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying vec3 vN, vV, vP;
    void main() {
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
      vec3 q = abs(vP) / max(max(abs(vP.x), abs(vP.y)), abs(vP.z));
      float second = q.x + q.y + q.z - 1.0 - min(min(q.x, q.y), q.z);
      float frost = smoothstep(0.78, 1.0, second) * 0.55;
      gl_FragColor = vec4(mix(vec3(0.62, 0.80, 0.98), vec3(0.30, 0.60, 0.95), rim), min(0.9, rim * 0.55 + frost * 0.45));
    }`,
});

/** Money frozen in a block of ice. */
export function IceVault({ position, size = 1.7, seed = 7, count = 80 }: { position: THREE.Vector3; size?: number; seed?: number; count?: number }) {
  const cracks = useMemo(fractureTexture, []);
  return (
    <group position={position}>
      <group position-y={size / 2 + 0.04} rotation-y={-0.42}>
        <FrozenCoins size={size} count={count} seed={seed} />
        {[[0.2, 0.5, 0.28], [-0.3, 1.9, -0.1], [0.1, -0.7, 0.36]].map(([x, ry, z], i) => (
          <mesh key={i} position={[x * size * 0.4, 0, z * size]} rotation={[0.2 * i, ry * 0.5, i * 2]} renderOrder={1}>
            <planeGeometry args={[size * 0.82, size * 0.82]} />
            <meshBasicMaterial map={cracks} transparent depthWrite={false} side={THREE.DoubleSide} opacity={0.75} />
          </mesh>
        ))}
        <RoundedBox args={[size, size, size]} radius={0.13} smoothness={5} castShadow renderOrder={2}>
          <meshPhysicalMaterial color="#a9d2fb" transparent opacity={0.14} roughness={0.05} clearcoat={1} clearcoatRoughness={0.04} envMapIntensity={1.2} depthWrite={false} />
        </RoundedBox>
        <RoundedBox args={[size, size, size]} radius={0.13} smoothness={5} renderOrder={3} material={rimMaterial} />
      </group>
    </group>
  );
}

/**
 * The leash: a rope of point masses, solved each frame between the post and the
 * collar, then skinned as a glowing tube.
 */
export function Leash({ post, anchor, reach, still }: { post: THREE.Vector3; anchor: React.RefObject<THREE.Object3D | null>; reach: number; still: boolean }) {
  const N = 34, RING = 8;
  const mesh = useRef<THREE.Mesh>(null!), halo = useRef<THREE.Mesh>(null!);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < RING; j++) {
      const a = i * RING + j, b = i * RING + ((j + 1) % RING);
      index.push(a, b, a + RING, b, b + RING, a + RING);
    }
    g.setIndex(index);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((N + 1) * RING * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((N + 1) * RING * 3), 3));
    return g;
  }, []);
  const rope = useRef<{ p: THREE.Vector3; o: THREE.Vector3 }[]>([]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ff6a13", emissive: "#ff5a00", emissiveIntensity: 0.35, roughness: 0.42 }), []);
  const light = useRef<THREE.PointLight>(null!);
  const v = useMemo(() => ({ end: new THREE.Vector3(), d: new THREE.Vector3(), t: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), up: new THREE.Vector3(0, 0, 1) }), []);

  useFrame((state, raw) => {
    if (!anchor.current) return;
    const dt = Math.min(raw, 1 / 30), r = rope.current;
    anchor.current.getWorldPosition(v.end);
    if (!r.length) for (let i = 0; i <= N; i++) { const p = new THREE.Vector3().lerpVectors(post, v.end, i / N); p.y -= Math.sin((i / N) * Math.PI) * 0.7; r.push({ p, o: p.clone() }); }
    const gap = v.end.distanceTo(post);
    const full = Math.hypot(post.x - reach + 0.72, post.y - 1.7) + 0.02;
    const link = Math.max(full, gap) / N;
    const g = 9.8 * dt * dt * (still ? 0.6 : 1);
    for (const k of r) {
      v.d.subVectors(k.p, k.o).multiplyScalar(0.965);
      k.o.copy(k.p);
      k.p.add(v.d);
      k.p.y -= g;
    }
    for (let n = 0; n < 36; n++) {
      r[0].p.copy(post); r[N].p.copy(v.end);
      for (let i = 0; i < N; i++) {
        const a = r[i].p, b = r[i + 1].p;
        v.d.subVectors(b, a);
        const dist = v.d.length() || 1;
        if (dist <= link) continue;
        v.d.multiplyScalar((dist - link) / dist / 2);
        a.add(v.d); b.sub(v.d);
      }
      for (const k of r) if (k.p.y < 0.05) k.p.y = 0.05;
    }
    r[0].p.copy(post); r[N].p.copy(v.end);
    // At full stretch it is a straight line, whatever the solver still thinks.
    const taut = world.tension ** 3;
    if (taut > 0.02) for (let i = 1; i < N; i++) r[i].p.lerp(v.d.lerpVectors(post, v.end, i / N), taut * 0.5);

    const pos = geometry.attributes.position as THREE.BufferAttribute, nor = geometry.attributes.normal as THREE.BufferAttribute;
    const width = 0.05 - world.tension * 0.014;
    for (let i = 0; i <= N; i++) {
      v.t.subVectors(r[Math.min(N, i + 1)].p, r[Math.max(0, i - 1)].p).normalize();
      v.a.crossVectors(v.t, v.up).normalize();
      v.b.crossVectors(v.t, v.a);
      for (let j = 0; j < RING; j++) {
        const w = (j / RING) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), k = i * RING + j;
        const nx = v.a.x * c + v.b.x * s, ny = v.a.y * c + v.b.y * s, nz = v.a.z * c + v.b.z * s;
        nor.setXYZ(k, nx, ny, nz);
        pos.setXYZ(k, r[i].p.x + nx * width, r[i].p.y + ny * width, r[i].p.z + nz * width);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
    material.emissiveIntensity = 0.35 + world.tension * 0.5;
    // One warm light does two jobs: the leash here, the strapped vault over there.
    if (state.camera.position.x > 13) light.current.position.set(TWINS.x + TWINS.gap - 0.2, 1, 1.9);
    else light.current.position.copy(r[Math.round(N * 0.6)].p).y += 0.25;
    light.current.intensity = state.camera.position.x > 13 ? 2 + world.jolt * 16 : 1.6 + world.tension * 5;
    (halo.current.material as THREE.ShaderMaterial).uniforms.uGlow.value = 0.08 + world.tension * 0.4;
  });
  return (
    <>
      <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} castShadow />
      <mesh ref={halo} geometry={geometry} frustumCulled={false}>
        <shaderMaterial transparent depthWrite={false} uniforms={{ uGlow: { value: 0.25 } }}
          vertexShader={`varying vec3 vN, vV; void main() { vec4 mv = modelViewMatrix * vec4(position + normal * 0.13, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`}
          fragmentShader={`uniform float uGlow; varying vec3 vN, vV; void main() { gl_FragColor = vec4(1.0, 0.36, 0.05, pow(max(0.0, dot(normalize(vN), normalize(vV))), 2.2) * uGlow); }`} />
      </mesh>
      <pointLight ref={light} color="#ff7a2a" intensity={3} distance={6} decay={2} />
    </>
  );
}

/** Coins crossing from the vault to the Yeti's hands, and back again if the trade is undone. */
export function CoinFlight({ from, count = 26 }: { from: THREE.Vector3; count?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null!);
  const o = useMemo(() => new THREE.Object3D(), []);
  const lots = useMemo(() => { const r = seeded(21); return Array.from({ length: count }, () => [r(), r(), r(), r()]); }, [count]);
  useFrame(({ clock }) => {
    const p = world.coins, t = clock.elapsedTime;
    mesh.current.visible = p > 0.002;
    if (!mesh.current.visible) return;
    lots.forEach(([a, b, c, d], i) => {
      const k = THREE.MathUtils.clamp((p * 1.6 - a * 0.6), 0, 1), e = k * k * (3 - 2 * k);
      const ring = b * 6.28 + t * 0.5, rad = 0.2 + c * 0.42;
      o.position.set(
        THREE.MathUtils.lerp(from.x + (b - 0.5), Math.cos(ring) * rad, e),
        THREE.MathUtils.lerp(from.y + 0.7 + (c - 0.5) * 0.7, 1.28 + (d - 0.5) * 0.5 + Math.sin(t * 1.4 + a * 6) * 0.05, e) + Math.sin(e * Math.PI) * (0.9 + d),
        THREE.MathUtils.lerp(from.z, 1.45 + Math.sin(ring) * rad * 0.5, e) + Math.sin(e * Math.PI) * 0.5,
      );
      o.rotation.set(t * (0.6 + a) + a * 6, t * 0.8 + b * 6, c * 6);
      o.scale.setScalar(Math.min(1, k * 14));
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[coinGeometry, coinMaterial, count]} frustumCulled={false} castShadow />;
}

function receiptTexture() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 720;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ff6a13"; g.fillRect(0, 0, 512, 720);
  g.fillStyle = "#1a0700";
  const face = getComputedStyle(document.body).fontFamily;
  g.font = `600 84px ${face}`; g.fillText("Receipt", 40, 120);
  g.font = `600 34px ${face}`;
  [["Taken", "100 YUSD"], ["Owed", "48 SNOW"], ["Due", "Now"]].forEach(([a, b], i) => {
    const y = 232 + i * 82;
    g.textAlign = "left"; g.fillText(a, 40, y); g.textAlign = "right"; g.fillText(b, 472, y);
    g.fillRect(40, y + 24, 432, 3);
  });
  g.textAlign = "left";
  const r = seeded(9);
  for (let x = 40; x < 470;) { const w = 3 + r() * 10; g.fillRect(x, 540, w, 130); x += w + 4 + r() * 9; }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The receipt the vault hands over. It hangs beside the Yeti until it is given back. */
export function Receipt() {
  const g = useRef<THREE.Group>(null!);
  const map = useMemo(receiptTexture, []);
  useFrame(({ clock }) => {
    const p = world.receipt, t = clock.elapsedTime;
    g.current.visible = p > 0.01;
    g.current.position.set(1.95, 1.75 + Math.sin(t * 1.3) * 0.05 + (1 - p) * -0.6, 1.25);
    g.current.rotation.set(Math.sin(t) * 0.05, -0.36 + Math.sin(t * 0.7) * 0.12 + (1 - p) * -3, 0.06);
    g.current.scale.setScalar(p);
  });
  return (
    <group ref={g}>
      <RoundedBox args={[1.02, 1.43, 0.045]} radius={0.02} castShadow><meshStandardMaterial color="#ff6a13" emissive="#ff5a00" emissiveIntensity={0.25} roughness={0.5} /></RoundedBox>
      <mesh position-z={0.026}><planeGeometry args={[1, 1.41]} /><meshStandardMaterial map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={0.3} roughness={0.6} /></mesh>
    </group>
  );
}

/** Two identical vaults. The one without a leash bursts; `world.shatter` runs it either way. */
export function Twins() {
  const whole = useRef<THREE.Group>(null!), bits = useRef<THREE.InstancedMesh>(null!), loot = useRef<THREE.InstancedMesh>(null!);
  const all = useRef<THREE.Group>(null!), safe = useRef<THREE.Group>(null!), rings = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const o = useMemo(() => new THREE.Object3D(), []);
  const lots = useMemo(() => { const r = seeded(31); return Array.from({ length: 130 }, () => Array.from({ length: 7 }, r)); }, []);
  const SIZE = 2, at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, camera }, dt) => {
    all.current.visible = camera.position.x > 8;
    const p = world.shatter, t = clock.elapsedTime, broken = p > 0.03;
    whole.current.visible = !broken;
    bits.current.visible = loot.current.visible = broken;
    if (broken) {
      const time = p * 2.1;
      lots.forEach((l, i) => {
        const dx = l[0] - 0.5, dy = l[1] - 0.5, dz = l[2] - 0.5;
        const y = 1.04 + dy * SIZE * 0.9 + (1.4 + l[3] * 3.4) * time - 3.6 * time * time;
        o.position.set(dx * SIZE * 0.9 + dx * 2.3 * time * (0.5 + l[4]), Math.max(0.06, y), dz * SIZE * 0.9 + dz * 2.4 * time);
        o.rotation.set(l[4] * 6 + time * 4 * l[3], l[5] * 6 + time * 3, l[6] * 6);
        // Then it melts, and there is nothing left to look at.
        o.scale.set(0.1 + l[3] * 0.24, 0.1 + l[4] * 0.26, 0.08 + l[5] * 0.2).multiplyScalar(1 - THREE.MathUtils.smoothstep(p, 0.5, 1));
        o.updateMatrix();
        bits.current.setMatrixAt(i, o.matrix);
        if (i < 60) {
          // The money leaves for good.
          const k = Math.max(0, time - 0.15) * 0.9;
          o.position.set(dx * SIZE * 0.7 - k * (2.4 + l[5] * 3), 0.9 + dy * SIZE * 0.7 + k * (1.2 + l[6] * 2.6), dz * SIZE * 0.7 + k * (1 + l[4] * 2));
          o.scale.setScalar(Math.max(0.001, 1 - k * 0.42));
          o.updateMatrix();
          loot.current.setMatrixAt(i, o.matrix);
        }
      });
      bits.current.instanceMatrix.needsUpdate = loot.current.instanceMatrix.needsUpdate = true;
    }
    world.jolt = Math.max(0, world.jolt - dt * 1.1);
    safe.current.position.x = TWINS.gap + Math.sin(t * 60) * 0.05 * world.jolt;
    safe.current.rotation.z = Math.sin(t * 47) * 0.012 * world.jolt;
    rings.current.forEach((m) => m && (m.emissiveIntensity = 0.35 + world.jolt * 0.9));
  });
  return (
    <group ref={all} position={[TWINS.x, 0, 0]}>
      <group position-x={-TWINS.gap}>
        <group ref={whole}><IceVault position={at} size={SIZE} seed={13} count={70} /></group>
        <instancedMesh ref={bits} args={[undefined, undefined, 130]} frustumCulled={false} castShadow>
          <icosahedronGeometry args={[1, 0]} />
          <meshPhysicalMaterial color="#a5cff8" roughness={0.08} clearcoat={1} flatShading transparent opacity={0.8} />
        </instancedMesh>
        <instancedMesh ref={loot} args={[coinGeometry, coinMaterial, 60]} frustumCulled={false} />
      </group>
      <group ref={safe} position-x={TWINS.gap}>
        <IceVault position={at} size={SIZE} seed={17} count={70} />
        {[0.62, 1.42].map((y, i) => (
          <group key={y} position-y={y} rotation-y={-0.42}>
            <mesh rotation-x={Math.PI / 2}>
              <Strap half={SIZE / 2 + 0.05} />
              <meshStandardMaterial ref={(m) => { rings.current[i] = m; }} color="#ff6a13" emissive="#ff5a00" emissiveIntensity={0.35} roughness={0.42} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/** A strap that hugs a square block. */
function Strap({ half }: { half: number }) {
  const g = useMemo(() => {
    const r = 0.16, path = new THREE.CurvePath<THREE.Vector3>(), k = half - r;
    const corner = (x: number, y: number, a: number) => new THREE.CatmullRomCurve3(Array.from({ length: 5 }, (_, i) => new THREE.Vector3(x + Math.cos(a + (i / 4) * Math.PI / 2) * r, y + Math.sin(a + (i / 4) * Math.PI / 2) * r, 0)));
    const cs = [corner(k, k, 0), corner(-k, k, Math.PI / 2), corner(-k, -k, Math.PI), corner(k, -k, Math.PI * 1.5)];
    cs.forEach((c, i) => { path.add(c); path.add(new THREE.LineCurve3(c.getPoint(1), cs[(i + 1) % 4].getPoint(0))); });
    return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 160, 0.06, 10, true);
  }, [half]);
  return <primitive object={g} attach="geometry" />;
}
