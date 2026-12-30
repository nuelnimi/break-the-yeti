"use client";
import { AnimatePresence, motion } from "motion/react";
import { short, txUrl } from "@/lib/format";
import type { ArenaState } from "@/lib/types";
import { Counter } from "./counter";
import type { Run } from "./use-arena";

/** The same theft, the same key, two vaults. */
export function Compare({ state, run, start }: { state: ArenaState | null; run: Run | null; start: () => void }) {
  const mine = run?.lane === "twin" ? run : null;
  const running = Boolean(mine && !mine.verdict && !mine.error);
  const control = mine?.control;
  const verdict = mine?.verdict;
  const free = control?.after.usd ?? state?.twin.control.usd ?? null;
  const held = verdict?.after?.usd ?? state?.twin.guarded.usd ?? null;
  return (
    <section id="compare" className="mx-auto max-w-[1120px] px-5 py-24 sm:px-8 sm:py-28">
      <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[1.25fr_1fr]">
        <h2 className="display text-[clamp(2.5rem,6vw,4.75rem)]">Same key. Same theft. One leash.</h2>
        <div>
          <p className="text-lg text-dim">Two vaults, 1,000 test dollars each. One button signs the same theft against both with the same stolen key.</p>
          <button className="btn btn-main mt-5" onClick={start} disabled={Boolean(run && !run.decided)}>{running ? "Robbing both" : mine?.decided ? "Rob them again" : "Rob both vaults"}</button>
        </div>
      </div>
      <div className="mt-10 grid overflow-hidden rounded-[2rem] border border-line sm:grid-cols-2">
        <Side title="No leash" note="The control. Built to be unsafe." value={free} result={control ? "Robbed of 100" : undefined} digest={control?.digest} />
        <Side leash title="On the leash" note="The same vault with Yeti Leash." value={held} result={verdict ? (verdict.outcome === "chain_rejected" ? "Theft cancelled" : "Settled") : undefined} digest={verdict?.digest} />
      </div>
      <p className="mt-5 text-sm text-dim" aria-live="polite">
        {mine?.error ?? (control?.reset ? <>These are mock coins, so we put the 100 back for the next visitor. <a className="link" href={txUrl(control.reset)} target="_blank" rel="noreferrer">See the refill</a></> : "Real transactions on Sui testnet, with mock coins.")}
      </p>
    </section>
  );
}

function Side({ title, note, value, result, digest, leash }: { title: string; note: string; value: number | null; result?: string; digest?: string; leash?: boolean }) {
  return (
    <div className={`relative flex min-h-[16rem] flex-col justify-between gap-8 p-6 sm:min-h-[19rem] sm:p-8 ${leash ? "bg-raised max-sm:border-t sm:border-l border-line" : ""}`}>
      <div>
        <h3 className="flex items-center gap-3 text-xl font-medium tracking-[-0.02em]">{title}{leash && <span className="block h-[3px] w-10 rounded-full bg-leash" />}</h3>
        <p className="mt-1 text-dim">{note}</p>
      </div>
      <div>
        <p className="num text-[clamp(4rem,10vw,7.5rem)] font-medium leading-none"><Counter value={value} /></p>
        <div className="mt-4 flex min-h-6 flex-wrap items-baseline justify-between gap-x-4">
          <AnimatePresence>
            {result && (
              <motion.p key={result} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={leash ? "text-leash" : "text-snow"}>{result}</motion.p>
            )}
          </AnimatePresence>
          {digest && <a className="link text-sm" href={txUrl(digest)} target="_blank" rel="noreferrer">Transaction {short(digest)}</a>}
        </div>
      </div>
    </div>
  );
}
