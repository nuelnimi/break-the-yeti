"use client";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";

const STORY: [text: string, leash?: boolean][] = [
  ["When the Yeti takes coins out, the vault hands it a receipt."],
  ["The receipt can’t be saved, copied or thrown away."],
  ["The only way to finish is to give it back, along with what the coins bought."],
  ["If that falls short,"],
  ["Sui cancels everything", true],
  ["and the coins never left."],
];
const WORDS = STORY.flatMap(([text, leash]) => text.split(" ").map((word) => ({ word, leash })));

function Word({ word, leash, progress, range }: { word: string; leash?: boolean; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.18, 1]);
  return <motion.span style={{ opacity }} className={leash ? "text-leash" : ""}>{word} </motion.span>;
}

export function How() {
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 0.8", "end 0.55"] });
  return (
    <section id="how" className="border-t border-line">
      <div className="mx-auto max-w-[1120px] px-5 py-28 sm:px-8 sm:py-40">
        <h2 className="text-xl font-medium text-dim">How the leash works</h2>
        <div ref={box} className="mt-8 text-[clamp(1.875rem,5vw,4rem)] font-medium leading-[1.12] tracking-[-0.04em]">
          {reduced ? STORY.map(([t, l]) => <span key={t} className={l ? "text-leash" : ""}>{t} </span>)
            : WORDS.map((w, i) => <Word key={i} {...w} progress={scrollYProgress} range={[i / WORDS.length, Math.min(1, (i + 3) / WORDS.length)]} />)}
        </div>
        <div className="mt-24 grid gap-12 sm:grid-cols-2 sm:gap-16">
          <div>
            <h3 className="text-2xl font-medium tracking-[-0.03em]">What it stops</h3>
            <ul className="mt-5 divide-y divide-line border-y border-line text-dim">
              {["Sending coins to anyone else", "Spending over the per-trade or daily limit", "Accepting less than the owner’s minimum", "Changing the rules without the owner’s key", "Trading after the owner cuts it off"].map((t) => <li key={t} className="py-3">{t}</li>)}
            </ul>
          </div>
          <div>
            <h3 className="text-2xl font-medium tracking-[-0.03em]">What it doesn’t</h3>
            <ul className="mt-5 divide-y divide-line border-y border-line text-dim">
              {["Bad trades that still meet the owner’s minimum", "A minimum the owner set too low", "Theft of the owner’s own key", "Losses in general. It limits damage, not risk"].map((t) => <li key={t} className="py-3">{t}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
