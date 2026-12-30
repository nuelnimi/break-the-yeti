"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { furMaterial, furUniforms, growFur } from "./fur";
import { world, type Mood } from "./store";

const FACE = { y: 2.2, w: 0.56, h: 0.43 };
const COLLAR = 1.7;
const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;

/** A smooth solid of revolution through a hand-placed outline. */
function turned(outline: [r: number, y: number][], depth = 1, segments = 48) {
  const curve = new THREE.SplineCurve(outline.map(([r, y]) => new THREE.Vector2(r, y)));
  const points = curve.getPoints(48).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const g = new THREE.LatheGeometry(points, segments);
  g.scale(1, 1, depth);
  g.computeVertexNormals();
  return g;
}

/** A horn that curls up and thins to a point. */
function horn(side: number) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2 * side, 0.06, 0),
    new THREE.Vector3(0.34 * side, 0.22, 0.02), new THREE.Vector3(0.33 * side, 0.46, 0.08),
  ]);
  const rings = 24, around = 14;
  const g = new THREE.TubeGeometry(curve, rings, 1, around);
  const at = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    curve.getPointAt(i / rings, c);
    const ridge = 1 + 0.07 * Math.sin(i * 2.1);
    const r = (0.125 * (1 - i / rings) ** 0.8 + 0.006) * ridge;
    for (let j = 0; j <= around; j++) {
      const k = i * (around + 1) + j;
      v.fromBufferAttribute(at, k).sub(c).multiplyScalar(r).add(c);
      at.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

function useModel(density: number) {
  return useMemo(() => {
    const body = turned([[0, 0.2], [0.78, 0.24], [1.06, 0.55], [1.1, 0.95], [1.0, 1.4], [0.87, 1.75], [0.83, 2.1], [0.77, 2.42], [0.56, 2.76], [0.26, 2.95], [0, 3]], 0.86);
    const arm = turned([[0, -1.08], [0.27, -1.0], [0.3, -0.8], [0.25, -0.45], [0.27, -0.15], [0.2, 0.06], [0, 0.12]], 0.95, 28);
    const foot = new THREE.SphereGeometry(1, 28, 18);
    foot.scale(0.42, 0.24, 0.56);
    foot.translate(0, 0.2, 0.18);

    const inFace = (p: THREE.Vector3, grow: number) =>
      p.z > 0 ? (p.x / (FACE.w + grow)) ** 2 + ((p.y - FACE.y) / (FACE.h + grow)) ** 2 : 9;
    const n = (count: number) => Math.round(count * density);
    const fur = {
      body: growFur(body, {
        count: n(34000),
        length: (p) => {
          const face = inFace(p, 0);
          if (face < 1) return 0;
          if (Math.abs(p.y - COLLAR) < 0.05) return 0.07;
          const collar = Math.min(1, Math.abs(p.y - COLLAR) / 0.26);
          const mane = p.y > COLLAR ? 0.2 : 0.27;
          return mane * (0.5 + 0.5 * collar) * (face < 1.5 ? 0.62 : 1);
        },
      }),
      armL: growFur(arm, { count: n(7500), length: (p) => (p.y < -0.98 ? 0.1 : 0.21) }),
      armR: growFur(arm, { count: n(7500), length: (p) => (p.y < -0.98 ? 0.1 : 0.21) }),
      foot: growFur(foot, { count: n(3400), length: (p) => (p.y < 0.08 || p.z > 0.6 ? 0 : 0.13) }),
    };
    return {
      body, arm, foot, fur,
      horns: [horn(-1), horn(1)],
      coat: furMaterial(0.0245 / Math.sqrt(density)),
      under: new THREE.MeshStandardMaterial({ color: "#8ea4c6", roughness: 1 }),
      skin: new THREE.MeshPhysicalMaterial({ color: "#3d5f94", roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.45 }),
      bone: new THREE.MeshPhysicalMaterial({ color: "#efe3cc", roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
      sclera: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.08, clearcoat: 1, emissive: "#ffffff", emissiveIntensity: 0.12 }),
      iris: new THREE.MeshPhysicalMaterial({ color: "#1b7dff", roughness: 0.12, clearcoat: 1, emissive: "#2f8dff", emissiveIntensity: 0.35 }),
      pupil: new THREE.MeshPhysicalMaterial({ color: "#02040a", roughness: 0.05, clearcoat: 1 }),
      brow: new THREE.MeshStandardMaterial({ color: "#0c1626", roughness: 0.9 }),
      glint: new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      mouth: new THREE.MeshStandardMaterial({ color: "#1a0a12", roughness: 0.6 }),
      collar: new THREE.MeshStandardMaterial({ color: "#ff6a13", emissive: "#ff5a00", emissiveIntensity: 0.35, roughness: 0.45 }),
      steel: new THREE.MeshStandardMaterial({ color: "#f3e2c4", metalness: 0.55, roughness: 0.3, emissive: "#6b5330", emissiveIntensity: 0.5 }),
    };
  }, [density]);
}

/** The lake shows a blurred copy, so it gets a fraction of the strands. */
function thinInReflection(this: THREE.Object3D, _r: unknown, _s: unknown, camera: THREE.Camera, geometry: THREE.BufferGeometry) {
  const g = geometry as THREE.InstancedBufferGeometry;
  g.userData.full ??= g.instanceCount;
  g.instanceCount = camera.userData.main ? g.userData.full : Math.round(g.userData.full * 0.3);
}

const cap = (r: number, angle: number) => <sphereGeometry args={[r, 28, 14, 0, Math.PI * 2, 0, angle]} />;

/**
 * The Yeti. A small spring simulation owns its position, so an attack can interrupt
 * anything it is doing. `anchor` is where the leash ties on.
 */
export function Yeti({ density, reach, vault, anchor, still }: { density: number; reach: number; vault: THREE.Vector3; anchor: React.RefObject<THREE.Object3D | null>; still: boolean }) {
  const m = useModel(density);
  const root = useRef<THREE.Group>(null!), bodyRef = useRef<THREE.Group>(null!);
  const armL = useRef<THREE.Group>(null!), armR = useRef<THREE.Group>(null!);
  const eyes = useRef<(THREE.Group | null)[]>([]), lids = useRef<(THREE.Mesh | null)[]>([]), brows = useRef<(THREE.Mesh | null)[]>([]);
  const mouth = useRef<THREE.Group>(null!), feet = useRef<(THREE.Group | null)[]>([]);
  const s = useRef({ x: 0, v: 0, seen: "idle" as Mood, since: 0, pulled: false, blink: 2, shut: 0, yaw: 0, pitch: 0, roll: 0, squash: 0, squashV: 0, lx: 0, ly: 0, open: 0, brow: 0, aL: [0, 0, 0], aR: [0, 0, 0], drag: new THREE.Vector3() });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30), t = state.clock.elapsedTime, a = s.current, mood = world.mood;
    if (mood !== a.seen) {
      a.seen = mood; a.since = t;
      if (mood === "held") { a.pulled = true; a.v = -7.5; a.squashV = -5; }
      if (mood === "traded") a.squashV = 4;
    }
    const age = t - a.since, lunging = mood === "lunge", held = mood === "held";

    // Position: a spring toward the vault while attacking, home otherwise. The leash is a hard stop.
    const target = lunging ? reach + 0.35 : 0;
    a.v += ((target - a.x) * (lunging ? 34 : a.pulled ? 26 : 30) - a.v * (lunging ? 5.2 : a.pulled ? 4.4 : 9)) * dt;
    a.x += a.v * dt;
    if (a.x > reach) { a.x = reach; if (a.v > 1.2) a.squashV = 3.4; a.v = Math.min(0, a.v) - 1.1; }
    if (still) { a.x = lunging ? reach : 0; a.v = 0; }
    if (a.pulled && Math.abs(a.x) < 0.03 && Math.abs(a.v) < 0.1) a.pulled = false;
    world.tension = damp(world.tension, THREE.MathUtils.clamp(a.x / reach, 0, 1) ** 2, 14, dt);

    a.squashV += (-a.squash * 140 - a.squashV * 9) * dt;
    a.squash += a.squashV * dt;
    const motion = still ? 0 : 1;
    const breath = Math.sin(t * 1.7) * 0.012 * motion;
    const run = lunging || Math.abs(a.v) > 1 ? Math.abs(Math.sin(t * 11)) * 0.16 * motion : 0;
    const cheer = mood === "traded" && age < 1.2 ? Math.abs(Math.sin(age * 8)) * 0.24 * motion : 0;
    root.current.position.set(a.x, run + cheer, 0);
    root.current.visible = state.camera.position.x < 13;

    // Looking: at the visitor's pointer, or at the money when it wants it.
    const px = THREE.MathUtils.clamp(world.pointer.x, -1, 1), py = THREE.MathUtils.clamp(world.pointer.y, -1, 1);
    const wants = lunging ? 1 : mood === "thinking" ? 0.42 : 0;
    const money = Math.atan2(vault.x - a.x, vault.z + 2.2);
    const no = mood === "refused" && age < 1.5 ? Math.sin(age * 11) * 0.42 * (1 - age / 1.5) : 0;
    a.yaw = damp(a.yaw, lerp(px * 0.5, money, wants) + (held ? -0.25 : 0), 7, dt);
    a.pitch = damp(a.pitch, lunging ? 0.3 : held && age < 0.5 ? -0.34 : -py * 0.1, 8, dt);
    a.roll = damp(a.roll, mood === "thinking" ? 0.13 : held && age < 1 ? 0.16 : Math.sin(t * 0.8) * 0.018 * motion, 6, dt);
    const b = bodyRef.current;
    b.rotation.set(a.pitch, a.yaw + no, a.roll);
    b.scale.set(1 - breath * 0.6 - a.squash * 0.35, 1 + breath + a.squash * 0.5, 1 - breath * 0.6 - a.squash * 0.35);

    // Arms: hang, reach out for the vault, or fly up when the leash catches.
    const swing = Math.sin(t * 1.7) * 0.05 * motion, flail = held && age < 1 ? Math.sin(t * 26) * 0.4 * (1 - age) * motion : 0;
    const carry = Math.min(1, world.coins * 1.4);
    let L = [-0.16, 0, -0.44 - swing], R = [-0.16, 0, 0.44 + swing];
    if (lunging) { L = [-1.62 + Math.sin(t * 9) * 0.1, 0, -0.1]; R = [-1.62 - Math.sin(t * 9) * 0.1, 0, 0.1]; }
    else if (held && age < 1) { L = [-0.8, 0, -2.0 + flail]; R = [-0.8, 0, 2.0 + flail]; }
    else if (mood === "thinking") R = [-1.75, 0, -0.42];
    else if (cheer) { L = [0, 0, -2.5]; R = [0, 0, 2.5]; }
    else if (carry > 0) { L = [lerp(-0.16, -1.15, carry), 0, lerp(-0.44, 0.16, carry)]; R = [lerp(-0.16, -1.15, carry), 0, lerp(0.44, -0.16, carry)]; }
    for (let i = 0; i < 3; i++) { a.aL[i] = damp(a.aL[i], L[i], 10, dt); a.aR[i] = damp(a.aR[i], R[i], 10, dt); }
    armL.current.rotation.set(a.aL[0], a.aL[1], a.aL[2]);
    armR.current.rotation.set(a.aR[0], a.aR[1], a.aR[2]);
    feet.current.forEach((f, i) => { if (f) { f.position.y = run ? Math.max(0, Math.sin(t * 11 + i * Math.PI)) * 0.2 : 0; f.rotation.y = a.yaw * 0.7; } });

    // Face.
    a.lx = damp(a.lx, wants ? 0.25 : px * 0.42, 12, dt);
    a.ly = damp(a.ly, mood === "thinking" ? 0.4 : py * 0.3, 12, dt);
    eyes.current.forEach((e) => e?.rotation.set(-a.ly, a.lx, 0));
    a.blink -= dt;
    if (a.blink < 0) { a.shut = 1; a.blink = 1.6 + Math.random() * 3.6; }
    a.shut = Math.max(0, a.shut - dt * 6);
    const wince = held && age < 0.7 ? 1 : 0;
    const lid = Math.max(Math.sin(a.shut * Math.PI), wince * 0.8, lunging ? 0.18 : 0.06);
    lids.current.forEach((l) => l && (l.rotation.x = lerp(-1.05, 1.35, lid)));
    a.brow = damp(a.brow, lunging ? 0.5 : held ? -0.5 : mood === "refused" ? 0.3 : -0.08, 10, dt);
    brows.current.forEach((br, i) => { if (br) { br.rotation.z = Math.PI / 2 + (i ? a.brow : -a.brow); br.position.y = FACE.y + 0.31 - Math.max(0, a.brow) * 0.1; } });
    a.open = damp(a.open, lunging ? 1 : held && age < 0.8 ? 0.7 : cheer ? 0.8 : 0, 12, dt);
    mouth.current.scale.set(1 - a.open * 0.12, 0.16 + a.open * 0.95, 1);

    // The coat trails behind the body.
    a.drag.set(THREE.MathUtils.clamp(-a.v * 0.32, -1.5, 1.5), run ? -0.25 : -a.squashV * 0.05, 0);
    furUniforms.uDrag.value.lerp(a.drag, 1 - Math.exp(-9 * dt));
    furUniforms.uTime.value = still ? 0 : t;
  });

  return (
    <group ref={root}>
      {[-0.46, 0.46].map((x, i) => (
        <group key={x} position-x={x}>
          <group ref={(g) => { feet.current[i] = g; }}>
            <mesh geometry={m.foot} material={m.under} castShadow />
            <mesh geometry={m.fur.foot} material={m.coat} frustumCulled={false} receiveShadow onBeforeRender={thinInReflection} />
            {[-0.2, 0, 0.2].map((tx) => <mesh key={tx} material={m.skin} position={[tx, 0.13, 0.68 - Math.abs(tx) * 0.35]} scale={[0.115, 0.1, 0.13]} castShadow><sphereGeometry args={[1, 18, 12]} /></mesh>)}
          </group>
        </group>
      ))}
      <group ref={bodyRef}>
        <mesh geometry={m.body} material={m.under} castShadow />
        <mesh geometry={m.fur.body} material={m.coat} frustumCulled={false} receiveShadow onBeforeRender={thinInReflection} />
        <mesh material={m.collar} position-y={COLLAR} rotation-x={Math.PI / 2} scale={[1, 0.86, 1]}><torusGeometry args={[1.0, 0.075, 14, 72]} /></mesh>
        <mesh material={m.steel} position={[0, COLLAR - 0.21, 1.05]} rotation-x={Math.PI / 2 - 0.16} castShadow><cylinderGeometry args={[0.15, 0.15, 0.04, 36]} /></mesh>
        <object3D ref={anchor} position={[-0.78, COLLAR, -0.54]} />

        {/* Face */}
        <mesh material={m.skin} position={[0, FACE.y, 0.42]} scale={[FACE.w * 1.03, FACE.h * 1.04, 0.36]}><sphereGeometry args={[1, 40, 28]} /></mesh>
        {[-0.205, 0.205].map((x, i) => (
          <group key={x} position={[x, FACE.y + 0.08, 0.73]}>
            <group ref={(g) => { eyes.current[i] = g; }}>
              <mesh material={m.sclera}><sphereGeometry args={[0.155, 32, 24]} /></mesh>
              <group rotation-x={Math.PI / 2}>
                <mesh material={m.iris}>{cap(0.158, 0.72)}</mesh>
                <mesh material={m.pupil}>{cap(0.1605, 0.43)}</mesh>
              </group>
              <mesh material={m.glint} position={[0.045, 0.06, 0.148]}><sphereGeometry args={[0.02, 12, 10]} /></mesh>
            </group>
            <mesh ref={(l) => { lids.current[i] = l; }} material={m.skin}>{cap(0.17, Math.PI / 2)}</mesh>
          </group>
        ))}
        {[-0.22, 0.22].map((x, i) => (
          <mesh key={x} ref={(b) => { brows.current[i] = b; }} material={m.brow} position={[x, FACE.y + 0.31, 0.745]}><capsuleGeometry args={[0.036, 0.16, 6, 12]} /></mesh>
        ))}
        <mesh material={m.pupil} position={[0, FACE.y - 0.06, 0.79]} scale={[0.075, 0.05, 0.05]}><sphereGeometry args={[1, 18, 12]} /></mesh>
        <group ref={mouth} position={[0, FACE.y - 0.21, 0.69]}>
          <mesh material={m.mouth} scale={[0.22, 0.14, 0.09]}><sphereGeometry args={[1, 28, 16]} /></mesh>
        </group>
        {[-0.115, 0.115].map((x) => <mesh key={x} material={m.bone} position={[x, FACE.y - 0.2, 0.765]} castShadow><coneGeometry args={[0.036, 0.13, 14]} /></mesh>)}
        {m.horns.map((g, i) => <mesh key={i} geometry={g} material={m.bone} position={[i ? 0.52 : -0.52, 2.66, 0]} castShadow />)}

        {([[armL, -1, m.fur.armL], [armR, 1, m.fur.armR]] as const).map(([ref, side, fur]) => (
          <group key={side} ref={ref} position={[side * 0.94, 1.5, 0.2]}>
            <mesh geometry={m.arm} material={m.under} castShadow />
            <mesh geometry={fur} material={m.coat} frustumCulled={false} receiveShadow onBeforeRender={thinInReflection} />
            <group position={[0, -1.12, 0.02]}>
              <mesh material={m.skin} scale={[0.21, 0.19, 0.17]} castShadow><sphereGeometry args={[1, 22, 16]} /></mesh>
              {[-0.12, 0, 0.12].map((x) => <mesh key={x} material={m.skin} position={[x, -0.19 + Math.abs(x) * 0.3, 0.02]} rotation-z={x * 1.4} castShadow><capsuleGeometry args={[0.058, 0.12, 6, 12]} /></mesh>)}
              <mesh material={m.skin} position={[-side * 0.19, -0.03, 0.06]} rotation-z={-side * 0.9} castShadow><capsuleGeometry args={[0.055, 0.1, 6, 12]} /></mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
