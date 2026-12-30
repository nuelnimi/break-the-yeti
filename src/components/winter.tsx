"use client";
import { useEffect, useRef } from "react";
import { world } from "@/world/store";
import { calm, gsap } from "./motion";

/** One mountain: a sunlit face, a shaded face and a broken ridge between them. */
function Peak({ x, top, w, base }: { x: number; top: number; w: number; base: number }) {
  const h = base - top;
  const ridge = `${x},${top} ${x + w * 0.05},${top + h * 0.2} ${x - w * 0.04},${top + h * 0.38} ${x + w * 0.08},${top + h * 0.62} ${x + w * 0.01},${base}`;
  return (
    <g>
      <polygon points={`${x - w},${base} ${x - w * 0.62},${top + h * 0.57} ${x - w * 0.46},${top + h * 0.5} ${x - w * 0.2},${top + h * 0.17} ${ridge}`} fill="url(#lit)" />
      <polygon points={`${x + w},${base} ${x + w * 0.66},${top + h * 0.62} ${x + w * 0.5},${top + h * 0.53} ${x + w * 0.24},${top + h * 0.22} ${ridge}`} fill="url(#shade)" />
    </g>
  );
}

const Pine = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0-62 13-38H7L20-17H12L26 4H-26L-12-17H-20L-7-38H-13Z" fill="#7ea3cb" />
    <path d="M0-62 13-38H7L4-40-2-36-7-38H-13ZM-20-17-12-17-7-38 0-30-8-22ZM-26 4-12-17-2-10-14-3Z" fill="#fff" opacity="0.85" />
    <rect x="-2.5" y="4" width="5" height="8" fill="#6d8fb5" />
  </g>
);

/**
 * The Yeti's home, behind the 3D scene: morning sky, mountains, hills. Layers slide
 * against each other as the pointer moves and as the page scrolls away.
 */
export function Winter({ className = "" }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (calm()) return;
    const layers = [...box.current!.querySelectorAll<SVGGElement>("[data-depth]")].map((el) => ({
      depth: Number(el.dataset.depth), x: gsap.quickTo(el, "x", { duration: 1.2, ease: "power3.out" }), y: gsap.quickTo(el, "y", { duration: 0.5, ease: "power2.out" }),
    }));
    const tick = () => {
      const r = box.current!.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      for (const l of layers) { l.x(-world.pointer.x * l.depth * 26); l.y(-r.top * (1 - l.depth) * 0.3); }
    };
    gsap.ticker.add(tick);
    return () => { gsap.ticker.remove(tick); };
  }, []);
  return (
    <div ref={box} aria-hidden="true" className={`pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[linear-gradient(180deg,#b4d5f8_0%,#cfe4fb_30%,#eaf3fd_56%,#fbfbfa_88%)] ${className}`}>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <defs>
          <radialGradient id="sun"><stop offset="0" stopColor="#fffaf0" stopOpacity="1" /><stop offset="0.3" stopColor="#fffaf2" stopOpacity="0.72" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
          <linearGradient id="lit" gradientUnits="userSpaceOnUse" x1="0" y1="250" x2="0" y2="690"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dbe9f9" /></linearGradient>
          <linearGradient id="shade" gradientUnits="userSpaceOnUse" x1="0" y1="250" x2="0" y2="690"><stop offset="0" stopColor="#8fb7e4" /><stop offset="1" stopColor="#cfe2f7" /></linearGradient>
          <linearGradient id="hillFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d3e5f8" /><stop offset="1" stopColor="#e9f2fc" /></linearGradient>
          <linearGradient id="hillNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="0.5" stopColor="#f3f7fc" /><stop offset="1" stopColor="#fbfbfa" /></linearGradient>
        </defs>
        <circle cx="800" cy="430" r="560" fill="url(#sun)" />
        <g data-depth="0.18">
          <Peak x={800} top={540} w={300} base={720} />
          <Peak x={1010} top={455} w={250} base={720} />
          <Peak x={560} top={440} w={270} base={720} />
          <Peak x={330} top={330} w={330} base={720} />
          <Peak x={1290} top={315} w={350} base={720} />
          <Peak x={60} top={400} w={300} base={720} />
          <Peak x={1560} top={385} w={300} base={720} />
        </g>
        <g data-depth="0.42">
          <path d="M-80 640C120 560 300 600 470 632S760 662 930 626 1290 556 1690 628V960H-80Z" fill="url(#hillFar)" />
          <Pine x={150} y={594} s={0.72} /><Pine x={196} y={596} s={0.95} /><Pine x={236} y={600} s={0.6} />
          <Pine x={1392} y={594} s={0.8} /><Pine x={1436} y={598} s={1.05} /><Pine x={1480} y={604} s={0.7} /><Pine x={1096} y={606} s={0.5} />
        </g>
        <g data-depth="0.75">
          <path d="M-80 700C160 634 420 664 640 690S1120 700 1300 672 1560 664 1690 690V960H-80Z" fill="url(#hillNear)" />
          <Pine x={62} y={682} s={1.5} /><Pine x={1546} y={674} s={1.35} />
        </g>
      </svg>
    </div>
  );
}

type Flake = { x: number; y: number; r: number; fall: number; sway: number; phase: number; vx: number; vy: number; puff: number };

/** Falling snow. The wind follows the pointer, and snow flies up when the leash catches the Yeti. */
export function Snow({ count, near = false, className }: { count: number; near?: boolean; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, ctx = canvas.getContext("2d")!;
    let w = 0, h = 0, seen = true, mood = world.mood, wind = 0;
    const fit = () => {
      const k = Math.min(devicePixelRatio, 1.5);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * k; canvas.height = h * k;
      ctx.setTransform(k, 0, 0, k, 0, 0);
    };
    fit();
    const size = near ? [1.6, 4.6] : [0.8, 2.3];
    const make = (y = Math.random() * h): Flake => ({ x: Math.random() * w, y, r: size[0] + Math.random() ** 2 * (size[1] - size[0]), fall: 0.6 + Math.random() * 0.6, sway: 8 + Math.random() * 22, phase: Math.random() * 7, vx: 0, vy: 0, puff: 0 });
    let flakes = Array.from({ length: Math.round(count * Math.min(1, w / 1100 + 0.25)) }, () => make());
    const draw = (t: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      wind += (world.pointer.x * 26 + world.tension * 260 - wind) * Math.min(1, dt * 2.4);
      if (near && world.mood !== mood) {
        mood = world.mood;
        if (mood === "held" || mood === "traded") for (let i = 0; i < 70; i++) {
          const a = -Math.PI * (0.12 + Math.random() * 0.76), v = 120 + Math.random() * 380;
          flakes.push({ ...make(h * 0.84), x: w * (0.5 + (Math.random() - 0.35) * 0.24), r: 1.5 + Math.random() * 4.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, puff: 1 });
        }
      }
      ctx.fillStyle = "#fff";
      for (const f of flakes) {
        if (f.puff) { f.vy += 620 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.puff = Math.max(0.001, f.puff - dt * 0.75); }
        else {
          f.y += f.fall * f.r * (near ? 17 : 15) * dt + 8 * dt;
          f.x += (wind * f.r * 0.35 + Math.cos(t * 0.8 + f.phase) * f.sway) * dt;
          if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
          if (f.x > w + 8) f.x = -8; else if (f.x < -8) f.x = w + 8;
        }
        ctx.globalAlpha = (near ? 0.85 : 0.95) * (f.puff ? f.puff : Math.min(1, (h - f.y) / (h * 0.22)));
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
      }
      flakes = flakes.filter((f) => !f.puff || (f.puff > 0.01 && f.y < h));
    };
    const size2 = new ResizeObserver(() => { fit(); if (calm()) draw(0, 0); });
    size2.observe(canvas);
    if (calm()) { draw(0, 0); return () => size2.disconnect(); }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    io.observe(canvas);
    const tick = (t: number, ms: number) => { if (seen) draw(t, Math.min(ms / 1000, 0.05)); };
    gsap.ticker.add(tick);
    return () => { gsap.ticker.remove(tick); io.disconnect(); size2.disconnect(); };
  }, [count, near]);
  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute inset-0 size-full ${className}`} />;
}

/** The drift in front of the Yeti's feet. It holds the controls, and slides up over the scene as you scroll. */
export function Drift({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 1600 240" preserveAspectRatio="none" className={`pointer-events-none absolute inset-x-0 bottom-0 z-[15] w-full ${className}`}>
      <defs><linearGradient id="drift" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#fbfbfa" /></linearGradient></defs>
      <path d="M0 74C180 52 330 44 520 26S900 -4 1120 26 1440 66 1600 50V240H0Z" fill="#cfe1f5" opacity="0.55" />
      <path d="M0 92C190 78 350 66 540 48S900 20 1110 46 1430 88 1600 72V240H0Z" fill="url(#drift)" />
    </svg>
  );
}
