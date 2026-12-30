"use client";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import { useEffect, useRef, useState } from "react";

gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin, useGSAP);
gsap.defaults({ ease: "power3.out", duration: 0.8 });
export { gsap, ScrollTrigger, SplitText };

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let lenis: Lenis | null = null;
/** Scrolls the page and resolves on arrival. */
export function glide(target: string | number, seconds = 1.4): Promise<void> {
  return new Promise((done) => {
    if (!lenis) {
      if (typeof target === "string") document.querySelector(target)?.scrollIntoView();
      else scrollTo(0, target);
      return done();
    }
    lenis.scrollTo(target, { duration: seconds, onComplete: () => done() });
    setTimeout(done, seconds * 1000 + 400);
  });
}

/** One clock for scrolling, GSAP and the 3D camera. */
export function useSmoothScroll(onScroll: () => void) {
  useEffect(() => {
    const run = () => { onScroll(); ScrollTrigger.update(); };
    addEventListener("resize", run);
    ScrollTrigger.addEventListener("refresh", onScroll);
    run();
    if (calm()) {
      addEventListener("scroll", run, { passive: true });
      return () => { removeEventListener("scroll", run); removeEventListener("resize", run); ScrollTrigger.removeEventListener("refresh", onScroll); };
    }
    const l = (lenis = new Lenis({ lerp: 0.11, anchors: { duration: 1.5 } }));
    l.on("scroll", run);
    const tick = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(tick); l.destroy(); lenis = null; removeEventListener("resize", run); ScrollTrigger.removeEventListener("refresh", onScroll); };
  }, [onScroll]);
}

/** Text that comes into focus word by word when you reach it. */
export function Focus({ as: Tag = "h2", className, children }: { as?: "h2" | "h3" | "p"; className?: string; children: React.ReactNode }) {
  const el = useRef<HTMLHeadingElement>(null);
  useGSAP(() => {
    if (calm()) return;
    const split = SplitText.create(el.current, { type: "words", autoSplit: true, onSplit: (s) =>
      gsap.from(s.words, { opacity: 0, filter: "blur(14px)", yPercent: 38, duration: 0.95, stagger: 0.055, clearProps: "filter", scrollTrigger: { trigger: el.current, start: "top 84%" } }) });
    return () => split.revert();
  }, { scope: el });
  return <Tag ref={el} className={className}>{children}</Tag>;
}

/** Blurs the old words out and the new ones in, whenever `text` changes. */
export function Swap({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef(text);
  useEffect(() => {
    const node = el.current;
    if (!node || shown.current === text) return;
    shown.current = text;
    if (calm()) { node.textContent = text; return; }
    const tl = gsap.timeline()
      .to(node, { opacity: 0, filter: "blur(18px)", yPercent: -14, duration: 0.26, ease: "power2.in", delay })
      .add(() => { node.textContent = text; })
      .fromTo(node, { opacity: 0, filter: "blur(18px)", yPercent: 16 }, { opacity: 1, filter: "blur(0px)", yPercent: 0, duration: 0.55, clearProps: "filter" });
    // If interrupted, finish on the right words.
    return () => { tl.kill(); node.textContent = shown.current; gsap.set(node, { opacity: 1, clearProps: "filter,transform" }); };
  }, [text, delay]);
  // React must not touch the text after the first render: the tween owns it.
  const first = useRef(text).current;
  return <span ref={el} className={`inline-block whitespace-nowrap ${className ?? ""}`}>{first}</span>;
}

/** The leash, carried on down the page. It draws itself as you scroll. `d` is drawn in a 1000 by 300 box. */
export function Cord({ d, className }: { d: string; className?: string }) {
  const box = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setSize([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  let n = 0;
  const path = size && d.replace(/-?\d+(\.\d+)?/g, (v) => String(Math.round((Number(v) * (n++ % 2 ? size[1] / 300 : size[0] / 1000)) * 10) / 10));
  useGSAP(() => {
    if (calm() || !path) return;
    gsap.fromTo("path", { drawSVG: "0%" }, { drawSVG: "100%", ease: "none", scrollTrigger: { trigger: box.current, start: "top 80%", end: "bottom 60%", scrub: 0.6 } });
  }, { scope: box, dependencies: [path], revertOnUpdate: true });
  return (
    <svg ref={box} aria-hidden="true" className={`block h-[clamp(9rem,26vw,24rem)] w-full overflow-x-clip overflow-y-visible ${className ?? ""}`}>
      {path && <path d={path} fill="none" stroke="var(--color-leash)" strokeWidth="6" strokeLinecap="round" />}
    </svg>
  );
}
