"use client";
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { money } from "@/lib/format";

/** A number that rolls from what is on screen to its new value. */
export function Counter({ value }: { value: number | null }) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (value === null || !el.current) return;
    const write = (n: number) => { shown.current = n; if (el.current) el.current.textContent = money(n); };
    if (shown.current === null || reduced) return write(value);
    const controls = animate(shown.current, value, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: (n) => write(n === value ? n : Math.round(n)) });
    return () => controls.stop();
  }, [value, reduced]);
  return <span ref={el}>–</span>;
}
