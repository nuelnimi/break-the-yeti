"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { txUrl } from "@/lib/format";
import type { ArenaState } from "@/lib/types";
import { world } from "@/world/store";
import { Counter } from "./counter";
import { calm, Focus, gsap } from "./motion";
import type { Run } from "./use-arena";

/** The same theft against two real vaults. The numbers sit under the 3D blocks. */
export function Compare({ state, run, start }: { state: ArenaState | null; run: Run | null; start: () => void }) {
  const mine = run?.lane === "twin" ? run : null;
  const control = mine?.control, verdict = mine?.verdict;
  const running = Boolean(mine && !mine.decided);
  /** What is left in the unprotected vault while it lies broken. */
  const [left, setLeft] = useState<number | null>(null);
  const broken = left !== null;
  useEffect(() => {
    if (!control) return;
    setLeft(control.after.usd);
    world.jolt = 1;
    const quick = calm();
    gsap.fromTo(world, { shatter: 0 }, { shatter: 1, duration: quick ? 0.01 : 2.1, ease: "power1.out", overwrite: "auto" });
    // The mock coins have been put back by now, so the block freezes over again.
    const mend = () => { setLeft(null); gsap.to(world, { shatter: 0, duration: quick ? 0.01 : 1.5, ease: "power2.inOut", overwrite: "auto" }); };
    const timer = setTimeout(mend, 7500);
    // A new attack can start before then, and must find the vault whole.
    return () => { clearTimeout(timer); mend(); };
  }, [control]);
  useEffect(() => {
    if (!running || calm()) return;
    const t = setInterval(() => { world.jolt = Math.max(world.jolt, 0.35); }, 260);
    return () => clearInterval(t);
  }, [running]);
  const free = left ?? state?.twin.control.usd ?? null;
  const held = verdict?.after?.usd ?? state?.twin.guarded.usd ?? null;

  return (
    <section id="compare" className="relative z-20 h-[170svh]">
      <div className="sticky top-0 flex h-svh flex-col items-center justify-between px-5 pb-[max(6.5rem,13svh)] pt-[11svh] text-center">
        <Focus className="display h2 max-w-[13em]">Same thief. Two vaults.</Focus>
        <div>
          <button data-ghost="both" className="btn btn-main btn-go" onClick={start} disabled={Boolean(run && !run.decided)}>{running ? "Robbing both" : mine ? "Rob them again" : "Rob both vaults"}</button>
          <p className="mx-auto mt-4 min-h-12 max-w-[17rem] text-balance text-sm text-dim" aria-live="polite">
            {mine?.error ?? (control?.reset ? <>Mock coins, so we put the $100 back for the next visitor. <a className="link" href={txUrl(control.reset)} target="_blank" rel="noreferrer">See the refill</a></> : "One click signs the same theft against both, with one stolen key.")}
          </p>
        </div>
      </div>
      <Tag id="free-label" name="No leash" value={free} result={broken ? "$100 stolen" : undefined} digest={control?.digest} />
      <Tag id="safe-label" leash name="On a leash" value={held} result={verdict ? (verdict.outcome === "chain_rejected" ? "Theft cancelled" : "Allowed") : undefined} digest={verdict?.digest} />
    </section>
  );
}

function Tag({ id, name, value, result, digest, leash }: { id: string; name: string; value: number | null; result?: string; digest?: string; leash?: boolean }) {
  return (
    <div id={id} className="twin-label pointer-events-none fixed left-0 top-0 z-20 w-[min(17rem,44vw)] text-center">
      <p className="num text-[clamp(1.75rem,3.4vw,3.25rem)] font-medium leading-none"><Counter dollars value={value} /></p>
      <p className="mt-2 text-dim">{name}</p>
      <div className="h-7">
        <AnimatePresence>
          {result && <motion.p initial={{ opacity: 0, y: 8, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }} className={`pointer-events-auto font-medium ${leash ? "text-leash-ink" : ""}`}>
            {digest ? <a className="link" href={txUrl(digest)} target="_blank" rel="noreferrer">{result}</a> : result}
          </motion.p>}
        </AnimatePresence>
      </div>
    </div>
  );
}
