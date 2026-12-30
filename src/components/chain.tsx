"use client";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { failedStep, steps } from "@/lib/format";
import type { Action, AttackEvent } from "@/lib/types";
import { calm, gsap } from "./motion";

type Verdict = Extract<AttackEvent, { t: "verdict" }>;

/**
 * One transaction, drawn as the commands Sui runs. When one fails, the leash
 * snaps at that point and everything before it is undone.
 */
export function Chain({ action, verdict }: { action: Action; verdict?: Verdict }) {
  const box = useRef<HTMLOListElement>(null);
  const list = steps(action);
  const failed = verdict?.outcome === "chain_rejected" ? failedStep(action, verdict.abort?.name ?? "") : -1;
  const settled = verdict?.outcome === "settled";

  useGSAP(() => {
    if (calm()) return;
    gsap.from("[data-step]", { opacity: 0, filter: "blur(10px)", x: -14, stagger: 0.42, duration: 0.5, clearProps: "filter" });
    gsap.from("[data-link]", { scaleX: 0, stagger: 0.42, delay: 0.3, duration: 0.45, ease: "power2.inOut" });
  }, { scope: box });
  useGSAP(() => {
    if (failed < 0 || calm()) return;
    gsap.fromTo(`[data-step="${failed}"]`, { x: 12 }, { x: 0, duration: 0.9, ease: "elastic.out(1.2, 0.28)" });
    // The undo runs backwards from the failure.
    gsap.fromTo("[data-strike]", { scaleX: 0 }, { scaleX: 1, transformOrigin: "right", stagger: { each: 0.14, from: "end" }, delay: 0.2, duration: 0.35 });
  }, { scope: box, dependencies: [failed] });

  return (
    <ol ref={box} className="flex flex-wrap items-center justify-center gap-y-2 text-[0.9375rem] font-medium">
      {list.map((label, i) => {
        const bad = i === failed, undone = failed >= 0 && i !== failed;
        return (
          <li key={label} className="flex items-center">
            {i > 0 && <span data-link className={`block h-[3px] w-4 origin-left rounded-full transition-colors duration-500 sm:w-9 ${failed >= 0 || settled ? (settled ? "bg-ink" : "bg-ink/20") : "bg-leash"}`} />}
            <span data-step={i} className={`relative rounded-full px-4 py-2 transition-colors duration-500 ${bad ? "bg-leash text-[#180700]" : settled ? "bg-ink text-white" : undone ? "bg-field text-dim" : "bg-white text-ink ring-1 ring-ink/10"}`}>
              {label}
              {undone && <span data-strike className="absolute inset-x-3 top-1/2 h-[2px] rounded-full bg-dim" />}
              {undone && <span className="sr-only"> (undone)</span>}
              {bad && <span className="sr-only"> (stopped here)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
