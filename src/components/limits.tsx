"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useState } from "react";
import { THEFT } from "@/lib/attacks";
import { money, plainAbort, txUrl, usd } from "@/lib/format";
import type { ArenaState } from "@/lib/types";
import { Chain } from "./chain";
import { Focus } from "./motion";
import type { Run, useAttack } from "./use-arena";

const cents = (n: number) => Math.round(n * 100) / 100;

/** Design your own theft. The page never says what will happen: Sui does. */
export function Limits({ state, run, start }: { state: ArenaState | null; run: Run | null; start: ReturnType<typeof useAttack>["start"] }) {
  const [take, setTake] = useState(100);
  const [share, setShare] = useState(50);
  const [best, setBest] = useState<number | null>(null);
  const worth = take * THEFT.poolRate, back = cents((worth * share) / 100);
  const mine = run?.theft ? run : null, v = mine?.verdict;
  const running = Boolean(mine && !mine.decided);
  const kept = mine?.theft ? cents(mine.theft.take * THEFT.poolRate - mine.theft.back) : 0;
  useEffect(() => { if (v?.outcome === "settled") setBest((b) => Math.max(b ?? 0, kept)); }, [v, kept]);
  const floor = state?.vault.minRate ?? 0.48;

  return (
    <section id="limits" className="relative z-20 mx-auto max-w-[60rem] px-5 pb-20 pt-10 sm:px-8">
      <Focus className="display mx-auto text-center h2">How much can you get away with?</Focus>
      <p className="mx-auto mt-4 max-w-[38rem] text-balance text-center text-dim">You have the real key. Pick what to take and what to give back, then sign it.</p>

      <div className="mt-10 grid gap-3 md:grid-cols-2">
        <Dial label="Take" unit="test money" format={usd} value={take} min={1} max={THEFT.maxTake} at={take} onChange={setTake} tone="var(--color-ink)" />
        <Dial label="Give back" unit={`SNOW, out of ${money(worth)} it buys`} value={back} min={0} max={100} at={share} onChange={setShare} tone="var(--color-leash)" />
      </div>
      <div className="mt-3 flex min-h-[11rem] flex-col items-center justify-center gap-5 rounded-[2rem] bg-raised px-5 py-8 text-center">
        <AnimatePresence mode="wait" initial={false}>
          {mine && !mine.error ? (
            <motion.div key="run" initial={{ opacity: 0, filter: "blur(10px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-4">
              <Chain key={`${mine.theft!.take}/${mine.theft!.back}`} action={{ kind: "skim", amount: mine.theft!.take, back: mine.theft!.back }} verdict={v} />
              <p className="display text-[clamp(1.25rem,2.1vw,1.875rem)]" aria-live="polite">
                {!v ? "Asking Sui" : v.outcome === "settled" ? (kept > 0 ? `You kept ${money(kept)} SNOW.` : "An honest trade.") : "Cancelled. You kept nothing."}
              </p>
              {v && <p className="max-w-[36rem] text-balance text-dim">
                {v.outcome === "settled"
                  ? kept > 0 ? `The owner accepts ${money(floor)} SNOW per $1 and the market pays ${money(THEFT.poolRate)}. That gap is all a thief can take on each trade, and the owner chose it.` : "You gave back everything the coins bought."
                  : `${plainAbort(v.abort)}.`}{" "}
                {v.digest && <a className="link whitespace-nowrap text-ink" href={txUrl(v.digest)} target="_blank" rel="noreferrer">See it on Sui</a>}
              </p>}
            </motion.div>
          ) : (
            <motion.p key="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="display text-[clamp(1.25rem,2.1vw,1.875rem)]">{mine?.error ?? `You’d keep ${money(worth - back)} SNOW.`}</motion.p>
          )}
        </AnimatePresence>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <button data-ghost="sign" className="btn btn-main btn-go" disabled={Boolean(run && !run.decided)} onClick={() => start({ lane: "stolen_key", theft: { take, back } })}>{running ? "Signing" : mine ? "Try these numbers" : "Sign the theft"}</button>
          {best !== null && <p className="text-dim">Your best: {money(best)} SNOW</p>}
        </div>
      </div>
      <p className="mx-auto mt-10 max-w-[40rem] text-balance text-center text-dim">A leash limits damage. It can’t fix a floor the owner set too low, or save an owner who loses their own key.</p>
    </section>
  );
}

function Dial({ label, unit, format = money, value, min, max, at, onChange, tone }: { label: string; unit: string; format?: (n: number) => string; value: number; min: number; max: number; at: number; onChange: (n: number) => void; tone: string }) {
  const id = useId();
  return (
    <div className="rounded-[2rem] bg-raised p-6 sm:p-8">
      <label htmlFor={id} className="text-dim">{label}</label>
      <p className="num mt-3 text-[clamp(2.5rem,4.8vw,4.25rem)] font-medium leading-[0.9]">{format(value)}</p>
      <p className="mt-2 text-dim">{unit}</p>
      <input id={id} type="range" className="pull mt-2" min={min} max={max} value={at} aria-valuetext={`${format(value)} ${unit}`} onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--at": `${((at - min) / (max - min)) * 100}%`, "--tone": tone } as React.CSSProperties} />
    </div>
  );
}
