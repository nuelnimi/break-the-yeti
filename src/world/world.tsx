"use client";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CoinFlight, IceVault, Leash, Receipt, Studio, Twins, TWINS } from "./set";
import { world } from "./store";
import { Yeti } from "./yeti";

/** Follows `world.cam`, steps back on tall screens, and drifts a little with the pointer. */
function Rig({ still }: { still: boolean }) {
  const look = useRef(new THREE.Vector3(0, 1.4, 0));
  useFrame(({ camera, size }, raw) => {
    const dt = Math.min(raw, 1 / 20), c = world.cam;
    camera.userData.main = true;
    const tall = Math.max(1, 1.5 / (size.width / size.height));
    const back = 1 + (Math.min(tall, 3.4) - 1) * 0.56;
    const drift = still ? 0 : 1;
    // A jump between the two sets is a cut, not a flight.
    const k = Math.abs(c.x - camera.position.x) > 8 ? 1 : 1 - Math.exp(-7 * dt);
    camera.position.x += (c.x + world.pointer.x * 0.35 * drift - camera.position.x) * k;
    camera.position.y += (c.y + world.pointer.y * 0.16 * drift - camera.position.y) * k;
    camera.position.z += (c.tz + (c.z - c.tz) * back - camera.position.z) * k;
    look.current.x += (c.tx - look.current.x) * k;
    look.current.y += (c.ty - look.current.y) * k;
    look.current.z += (c.tz - look.current.z) * k;
    camera.lookAt(look.current);
  });
  return null;
}

/** Pins page labels to things in the scene. */
function Labels({ vault, tall }: { vault: THREE.Vector3; tall: boolean }) {
  const { camera, size } = useThree();
  const spots = useMemo(() => [
    ["vault-label", tall ? new THREE.Vector3(vault.x + 0.25, 2.75, vault.z) : new THREE.Vector3(vault.x, 2.5, vault.z)],
    ["free-label", new THREE.Vector3(TWINS.x - TWINS.gap, -0.25, 0.8)],
    ["safe-label", new THREE.Vector3(TWINS.x + TWINS.gap, -0.25, 0.8)],
  ] as const, [vault, tall]);
  const p = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    for (const [id, at] of spots) {
      const el = document.getElementById(id);
      if (!el) continue;
      p.copy(at).project(camera);
      el.style.transform = `translate(${((p.x + 1) / 2) * size.width}px, ${((1 - p.y) / 2) * size.height}px) translate(-50%, 0)`;
    }
  });
  return null;
}

function Scene({ density, mirror, still, onReady }: { density: number; mirror: boolean; still: boolean; onReady: () => void }) {
  const tall = useThree((s) => s.size.width / s.size.height < 0.9);
  const anchor = useRef<THREE.Object3D>(null);
  const { vault, post, reach } = useMemo(() => tall
    ? { vault: new THREE.Vector3(1.6, 0, -1.9), post: new THREE.Vector3(-3.4, 1.5, -0.8), reach: 0.75 }
    : { vault: new THREE.Vector3(4.2, 0, -0.9), post: new THREE.Vector3(-13, 2.6, -0.6), reach: 1.8 }, [tall]);
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let live = true;
    gl.compileAsync(scene, camera).catch(() => {}).then(() => live && requestAnimationFrame(() => requestAnimationFrame(onReady)));
    return () => { live = false; };
  }, [gl, scene, camera, onReady]);
  return (
    <>
      <hemisphereLight args={["#ffffff", "#c9d3e2", 1.5]} />
      <Sun />
      <Environment resolution={128} frames={1}>
        <color attach="background" args={["#b9c4d3"]} />
        <Lightformer intensity={3} color="#ffffff" position={[4, 5, 5]} scale={[6, 4, 1]} />
        <Lightformer intensity={2.2} color="#ffffff" position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[9, 5, 1]} />
        <Lightformer intensity={1} color="#39455a" position={[-7, 1, 0]} rotation-y={Math.PI / 2} scale={[8, 5, 1]} />
      </Environment>
      <Rig still={still} />
      <Labels vault={vault} tall={tall} />
      <Studio mirror={mirror} />
      <Yeti density={density} reach={reach} vault={vault} anchor={anchor} still={still} />
      <Leash key={String(tall)} post={post} anchor={anchor} reach={reach} still={still} />
      <IceVault position={vault} />
      <CoinFlight from={vault} />
      <Receipt />
      <Twins />
    </>
  );
}

/** One key light with shadows. It travels with the camera, so two sets cost the same as one. The fur makes its own rim light. */
function Sun() {
  const key = useRef<THREE.SpotLight>(null!), aim = useRef<THREE.Object3D>(null!);
  useEffect(() => { key.current.target = aim.current; }, []);
  useFrame(({ camera }) => {
    const x = camera.position.x > 13 ? TWINS.x : 0;
    aim.current.position.set(x + 0.4, 0.9, 0);
    key.current.position.set(x + 5.5, 8.5, 6);
  });
  return (
    <>
      <spotLight ref={key} angle={0.62} penumbra={0.9} intensity={270} decay={2} color="#f1f6ff" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.05} shadow-radius={9} />
      <object3D ref={aim} />
    </>
  );
}

export type Quality = { density: number; mirror: boolean; dpr: number };

function firstGuess(): Quality {
  const small = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 4;
  if (small) return { density: 0.36, mirror: false, dpr: Math.min(devicePixelRatio, 1.6) };
  if (cores <= 8) return { density: cores < 8 ? 0.5 : 0.62, mirror: true, dpr: Math.min(devicePixelRatio, 1.35) };
  return { density: 1, mirror: true, dpr: Math.min(devicePixelRatio, 1.6) };
}

export default function World({ playing, still, onReady }: { playing: boolean; still: boolean; onReady: () => void }) {
  const [quality, setQuality] = useState<Quality>(firstGuess);
  return (
    <Canvas shadows="percentage" dpr={quality.dpr} frameloop={playing ? "always" : "never"} camera={{ fov: 32, near: 0.1, far: 90, position: [0, 2.6, 15] }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }} style={{ pointerEvents: "none" }} aria-hidden="true">
      {/* Battery savers cap a page at 30 frames. That is not a slow computer, so expect less there. */}
      <PerformanceMonitor ms={250} iterations={5} bounds={(rate) => [rate > 40 ? 42 : 25, 200]} flipflops={3}
        onDecline={() => setQuality((q) => (q.mirror ? { ...q, mirror: false } : q.dpr > 1 ? { ...q, dpr: 1 } : { ...q, density: Math.min(q.density, 0.4) }))} />
      <Suspense fallback={null}><Scene density={quality.density} mirror={quality.mirror} still={still} onReady={onReady} /></Suspense>
    </Canvas>
  );
}
