"use client";
import { forwardRef, useImperativeHandle, useRef } from "react";
import { world } from "@/world/store";
import { calm, gsap } from "./motion";

export type GhostHandle = {
  show: () => Promise<void>;
  hide: () => Promise<void>;
  say: (text: string) => void;
  /** Drifts to an element, or to a spot given as fractions of the screen. Resolves on arrival. */
  to: (target: string | [number, number], seconds?: number) => Promise<void>;
  /** Presses whatever it is over, visually. */
  press: () => Promise<void>;
};

const finish = (t: gsap.core.Animation) => new Promise<void>((done) => { t.eventCallback("onComplete", done); t.eventCallback("onInterrupt", done); });

/** A pale cursor that uses the page by itself. The Yeti watches it like a real one. */
export const Ghost = forwardRef<GhostHandle>(function Ghost(_, ref) {
  const box = useRef<HTMLDivElement>(null), arrow = useRef<SVGSVGElement>(null), label = useRef<HTMLSpanElement>(null), ring = useRef<HTMLSpanElement>(null);
  const at = useRef({ x: 0, y: 0 });
  useImperativeHandle(ref, () => {
    const put = () => {
      gsap.set(box.current, { x: at.current.x, y: at.current.y });
      world.pointer.x = (at.current.x / innerWidth) * 2 - 1;
      world.pointer.y = 1 - (at.current.y / innerHeight) * 2;
      // The label flips so it never leaves the screen.
      const wide = label.current?.offsetWidth ?? 0;
      gsap.set(label.current, { x: at.current.x + wide + 40 > innerWidth ? -wide - 18 : 22 });
    };
    return {
      async show() {
        at.current = { x: innerWidth * 0.86, y: innerHeight * 0.3 };
        put();
        await finish(gsap.fromTo(box.current, { autoAlpha: 0, filter: "blur(12px)" }, { autoAlpha: 1, filter: "blur(0px)", duration: 0.6 }));
      },
      async hide() { await finish(gsap.to(box.current, { autoAlpha: 0, filter: "blur(12px)", duration: 0.4, overwrite: true })); },
      say(text) {
        const node = label.current;
        if (!node) return;
        gsap.killTweensOf(node, "opacity");
        gsap.to(node, { opacity: 0, duration: 0.14, onComplete: () => { node.textContent = text; put(); gsap.to(node, { opacity: text ? 1 : 0, duration: 0.3 }); } });
      },
      async to(target, seconds = 1.1) {
        const b = typeof target === "string" ? document.querySelector(target)?.getBoundingClientRect() : null, from = { ...at.current };
        if (typeof target === "string" && !b) return;
        const end = b ? { x: b.left + b.width * 0.56, y: b.top + Math.min(b.height * 0.6, 60) } : { x: innerWidth * (target[0] as number), y: innerHeight * (target[1] as number) };
        // A slight arc, the way a hand moves.
        const bend = { x: (from.x + end.x) / 2 - (end.y - from.y) * 0.18, y: (from.y + end.y) / 2 + (end.x - from.x) * 0.1 };
        const p = { t: 0 };
        await finish(gsap.to(p, { t: 1, duration: calm() ? 0.01 : seconds, ease: "power2.inOut", onUpdate: () => {
          const k = p.t, m = 1 - k;
          at.current.x = m * m * from.x + 2 * m * k * bend.x + k * k * end.x;
          at.current.y = m * m * from.y + 2 * m * k * bend.y + k * k * end.y;
          put();
        } }));
      },
      async press() {
        gsap.fromTo(ring.current, { scale: 0.2, opacity: 0.9 }, { scale: 1, opacity: 0, duration: 0.6 });
        await finish(gsap.timeline().to(arrow.current, { scale: 0.8, duration: 0.1 }).to(arrow.current, { scale: 1, duration: 0.24, ease: "back.out(3)" }));
      },
    };
  }, []);
  return (
    <div ref={box} aria-hidden="true" className="pointer-events-none invisible fixed left-0 top-0 z-[60]">
      <span ref={ring} className="absolute -left-10 -top-10 size-20 rounded-full border-2 border-leash opacity-0" />
      <svg ref={arrow} viewBox="0 0 24 24" className="size-7 origin-top-left drop-shadow-[0_6px_10px_rgb(0_0_0/0.28)]"><path d="M3 2l17 8.2-7.4 2.2L9 19.6z" fill="#111214" fillOpacity="0.9" stroke="#fff" strokeWidth="1" strokeLinejoin="round" /></svg>
      <span ref={label} className="absolute left-0 top-5 w-max max-w-[min(19rem,70vw)] rounded-2xl bg-ink px-3.5 py-2 text-[0.875rem] font-medium leading-snug text-white opacity-0" />
    </div>
  );
});
