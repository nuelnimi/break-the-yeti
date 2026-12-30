"use client";
import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { Counter } from "./counter";

export type Mood = "idle" | "thinking" | "lunge" | "held" | "refused" | "traded";

const W = 1000;
const H = 300;
const POST = { x: 70, y: 196 };
const HOME = 330;
const REACH = 560; // Where the cord runs out, just short of the vault.
const SEGMENTS = 22;

/** Shaggy outline: a tall mound whose edge is broken into downward tufts. */
function furPath() {
  const point = (t: number) => {
    const a = Math.PI * (1 - t); // left foot, over the head, to the right foot
    const shoulder = 1 + 0.1 * Math.sin(Math.PI * t) ** 2;
    return { x: Math.cos(a) * 84 * shoulder, y: 104 - Math.sin(a) ** 0.62 * 208 };
  };
  const n = 30;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const p = point(i / n);
    if (!i) { d = `M${p.x} ${p.y}`; continue; }
    const q = point((i - 0.5) / n);
    const side = q.x < 0 ? -1 : 1;
    const steep = Math.min(1, Math.abs(q.x) / 70);
    const len = 5 + 8 * steep + (i % 3) * 2;
    d += ` Q${q.x + side * len * 0.7} ${q.y + len * 0.2} ${q.x + side * len * steep} ${q.y + len * (0.5 + steep * 0.5)} L${p.x} ${p.y}`;
  }
  for (let x = 84, i = 0; x > -84; x -= 12, i++) d += ` L${x - 5} ${113 + (i % 3) * 3} L${Math.max(-84, x - 12)} 104`;
  return d + "Z";
}

/**
 * The Yeti on its leash. One animation loop owns the position, the cord and the
 * eyes, so an attack can interrupt whatever is happening without a jump.
 */
export function Stage({ mood, balance, vaultLabel }: { mood: Mood; balance: number | null; vaultLabel: string }) {
  const reduced = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const yeti = useRef<SVGGElement>(null);
  const cord = useRef<SVGPathElement>(null);
  const eyes = useRef<SVGGElement>(null);
  const moodRef = useRef<Mood>(mood);
  const fur = useMemo(furPath, []);

  useEffect(() => { moodRef.current = mood; }, [mood]);

  useEffect(() => {
    let x = HOME, v = 0, lookX = 0, lookY = 0, frame = 0, last = performance.now();
    let pulled = false;
    let seen: Mood = "idle";
    const pointer = { x: W * 0.8, y: H * 0.5 };
    const rope = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
      const px = POST.x + ((HOME - 74 - POST.x) * i) / SEGMENTS;
      return { x: px, y: POST.y, ox: px, oy: POST.y };
    });
    const link = (REACH - 74 - POST.x) / SEGMENTS;
    const onMove = (e: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      pointer.x = ((e.clientX - box.left) / box.width) * W;
      pointer.y = ((e.clientY - box.top) / box.height) * H;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    const draw = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const m = moodRef.current;
      if (m !== seen) {
        if (m === "held") { pulled = true; v = -900; }
        seen = m;
      }
      // Lunging strains against the cord; everything else springs back home.
      const straining = m === "lunge";
      const target = straining ? REACH + 26 : m === "thinking" ? HOME + 24 : HOME;
      const stiffness = straining ? 90 : pulled ? 60 : 70;
      const damping = straining ? 13 : pulled ? 9 : 14;
      if (reduced) { x = straining ? REACH : HOME; v = 0; }
      else {
        v += ((target - x) * stiffness - v * damping) * dt;
        x += v * dt;
        if (x > REACH) { x = REACH; v = Math.min(0, v) - 60; } // The cord is at full length.
      }
      if (pulled && Math.abs(x - HOME) < 1 && Math.abs(v) < 5) pulled = false;

      const breathe = reduced ? 0 : Math.sin(now / 900) * 1.6;
      const shake = m === "refused" && !reduced ? Math.sin(now / 70) * 5 : 0;
      const lean = Math.max(-9, Math.min(12, v * 0.012 + (straining ? 7 : 0)));
      yeti.current?.setAttribute("transform", `translate(${x} 172) rotate(${lean} 0 100) scale(${1 - breathe / 300} ${1 + breathe / 160})`);

      const aimVault = straining || m === "thinking";
      const tx = aimVault ? 1 : Math.max(-1, Math.min(1, (pointer.x - x) / 260));
      const ty = aimVault ? 0 : Math.max(-1, Math.min(1, (pointer.y - 90) / 200));
      lookX += (tx - lookX) * 0.14;
      lookY += (ty - lookY) * 0.14;
      eyes.current?.setAttribute("transform", `translate(${lookX * 5 + shake} ${lookY * 4})`);

      const end = { x: x - 70, y: 186 + lean };
      for (const p of rope) {
        const vx = (p.x - p.ox) * 0.97, vy = (p.y - p.oy) * 0.97;
        p.ox = p.x; p.oy = p.y;
        p.x += vx; p.y += vy + 1500 * dt * dt;
        if (p.y > 284) p.y = 284; // floor
      }
      for (let k = 0; k < 26; k++) {
        Object.assign(rope[0], POST);
        Object.assign(rope[SEGMENTS], end);
        for (let i = 0; i < SEGMENTS; i++) {
          const a = rope[i], b = rope[i + 1];
          const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
          if (dist <= link) continue;
          const f = (dist - link) / dist / 2;
          a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
        }
      }
      Object.assign(rope[0], POST);
      Object.assign(rope[SEGMENTS], end);
      let d = `M${rope[0].x} ${rope[0].y}`;
      for (let i = 1; i < SEGMENTS; i++) {
        d += ` Q${rope[i].x} ${rope[i].y} ${(rope[i].x + rope[i + 1].x) / 2} ${(rope[i].y + rope[i + 1].y) / 2}`;
      }
      cord.current?.setAttribute("d", `${d} L${end.x} ${end.y}`);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", onMove); };
  }, [reduced]);

  return (
    <div className="relative mx-auto w-full max-w-[1000px]">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.6" stopColor="#dfe4ea" />
            <stop offset="1" stopColor="#8d96a3" />
          </linearGradient>
          <linearGradient id="floor" x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="0" y="286" width={W} height="1" fill="url(#floor)" />
        <rect x={POST.x - 5} y="150" width="10" height="136" rx="5" fill="#3a3a3d" />
        <circle cx={POST.x} cy={POST.y} r="9" fill="none" stroke="#6e6e73" strokeWidth="3" />
        <g ref={yeti} transform={`translate(${HOME} 172)`}>
          <ellipse cx="-34" cy="112" rx="26" ry="9" fill="#5b636f" />
          <ellipse cx="36" cy="112" rx="26" ry="9" fill="#5b636f" />
          <path d={fur} fill="url(#fur)" />
          <path d="M-46 -34 C-50 -84 50 -84 46 -34 C44 2 -44 2 -46 -34Z" fill="#39414d" />
          <g ref={eyes}>
            <circle cx="-17" cy="-44" r="10" fill="#fff" />
            <circle cx="17" cy="-44" r="10" fill="#fff" />
            <circle cx="-15" cy="-43" r="5" fill="#000" />
            <circle cx="19" cy="-43" r="5" fill="#000" />
          </g>
          <path d="M-18 -20 Q0 -9 18 -20" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M-11 -17 l3.5 8 l4 -6.4z M11 -17 l-3.5 8 l-4 -6.4z" fill="#fff" />
          <path d="M-86 10 Q0 36 86 10 L84 24 Q0 50 -84 24Z" fill="var(--color-leash)" />
        </g>
        <path ref={cord} d={`M${POST.x} ${POST.y} L${HOME - 70} 186`} fill="none" stroke="var(--color-leash)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="absolute right-0 top-[8%] flex aspect-square h-[86%] flex-col justify-between rounded-[18%] border border-line bg-raised p-[3%]">
        <span className="text-[clamp(0.6875rem,1.4vw,0.875rem)] text-dim">{vaultLabel}</span>
        <span>
          <span className="num block text-[clamp(1.25rem,5vw,3.25rem)] leading-none"><Counter value={balance} /></span>
          <span className="mt-1 block text-[clamp(0.6875rem,1.4vw,0.875rem)] text-dim">test dollars</span>
        </span>
      </div>
    </div>
  );
}
