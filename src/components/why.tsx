"use client";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { money } from "@/lib/format";
import type { ArenaState } from "@/lib/types";
import { calm, gsap, SplitText } from "./motion";

const PROBLEM = "AI agents now trade with real money. To do it, they hold a key to your wallet. One clever message or one stolen key, and all of it is gone.";
const ANSWER = "Yeti Leash keeps the money in a vault, with rules the agent can’t break.";

/** The whole idea in four sentences, read at the speed you scroll. */
export function Why({ state }: { state: ArenaState | null }) {
  const box = useRef<HTMLElement>(null);
  useGSAP(() => {
    if (calm()) return;
    const split = SplitText.create("[data-lit]", { type: "words" });
    gsap.fromTo(split.words, { opacity: 0.13 }, { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: "[data-lit-box]", start: "top 78%", end: "bottom 52%", scrub: 0.4 } });
    gsap.from("[data-rule]", { opacity: 0, y: 40, filter: "blur(14px)", stagger: 0.12, duration: 0.9, clearProps: "filter", scrollTrigger: { trigger: "[data-rules]", start: "top 82%" } });
    return () => split.revert();
  }, { scope: box });
  const v = state?.vault;
  const rules = [
    [v && money(v.maxPerTrade), "dollars, the most it can use in one trade"],
    [v && money(v.dailyCap), "dollars, the most it can use in a day"],
    [v && money(v.minRate), "SNOW coins, the least it must bring back for every dollar"],
  ] as const;
  return (
    <section ref={box} id="what" className="relative z-20 mx-auto max-w-[60rem] px-6 pb-[16svh] pt-[24svh] sm:px-8" aria-label="What Yeti Leash is for">
      <div data-lit-box className="display text-[clamp(1.375rem,2.6vw,2.375rem)] leading-[1.22] [text-wrap:pretty]">
        <p data-lit>{PROBLEM}</p>
        <p data-lit className="mt-[0.7em]">{ANSWER}</p>
      </div>
      <div data-rules className="mt-[14svh]">
        <h2 className="font-medium">You set three rules. These are ours:</h2>
        <ul className="mt-6 grid gap-3 md:grid-cols-3">
          {rules.map(([n, text]) => (
            <li key={text} data-rule className="flex min-h-[10.5rem] flex-col justify-between rounded-[2rem] bg-raised p-6">
              <span className="num text-[clamp(2.25rem,3.2vw,3rem)] font-medium leading-none">{n ?? "–"}</span>
              <span className="max-w-[15rem] text-dim">{text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
