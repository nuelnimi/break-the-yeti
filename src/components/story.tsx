"use client";
import { AnimatePresence, motion } from "motion/react";

export const BEATS = [
  { title: "Your agent asks for money.", text: "The vault hands over the coins, and a receipt that says what it owes.", code: "begin_trade() → (Coin, Receipt)" },
  { title: "It can’t lose the receipt.", text: "It can’t save it, copy it or throw it away. Move, the language Sui runs on, won’t allow it.", code: "struct Receipt { … }  // no abilities" },
  { title: "It has to pay it back.", text: "The receipt only clears when the vault gets a fair trade in return, at your price or better.", code: "finish_trade(receipt, bought)" },
  { title: "Or nothing happened.", text: "No fair trade? Sui undoes the whole thing. The money never left.", code: "abort EBelowFloor" },
];

/** A long scroll over one still scene. `beat` comes from the scroll director. */
export function Story({ beat }: { beat: number }) {
  const b = BEATS[beat];
  return (
    <section id="how" className="relative z-20 h-[460svh]" aria-label="How the leash works">
      <div className="sticky top-0 flex h-svh items-start px-6 pt-[13svh] md:items-center md:px-[max(2rem,calc(50vw-38rem))] md:pt-0">
        <div className="w-full max-w-[33rem] max-md:text-center" aria-hidden="true">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={beat} initial={{ opacity: 0, y: 34, filter: "blur(16px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -26, filter: "blur(16px)", transition: { duration: 0.22 } }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
              <p className="display text-[clamp(1.75rem,3vw,2.75rem)]">{b.title}</p>
              <p className="mt-4 max-w-[23rem] text-dim max-md:mx-auto md:text-[1.0625rem]">{b.text}</p>
              <code className="mt-6 inline-block whitespace-pre font-mono text-[0.8125rem] text-leash-ink">{b.code}</code>
            </motion.div>
          </AnimatePresence>
        </div>
        <ol className="sr-only">{BEATS.map((x) => <li key={x.title}>{x.title} {x.text}</li>)}</ol>
      </div>
    </section>
  );
}
