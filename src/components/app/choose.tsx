"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { connectTrouble, label, type useWallet } from "./use-wallet";

type Wallets = ReturnType<typeof useWallet>;
const card = "relative flex flex-col rounded-[2rem] bg-white p-6 shadow-[0_18px_60px_rgb(40_80_130/0.12)] sm:p-8";

/** The first step: borrow a practice wallet, or bring your own. */
export function Choose({ wallets, connect, practice }: Pick<Wallets, "wallets" | "connect" | "practice">) {
  const [waiting, setWaiting] = useState("");
  const [problem, setProblem] = useState<{ name: string; text: string } | null>(null);
  const turn = useRef(0);
  const open = async (w: Wallets["wallets"][number]) => {
    // Only the newest try counts, so a forgotten window can't lock the page.
    const mine = ++turn.current;
    setWaiting(w.name); setProblem(null);
    try { await connect(w); } catch (e) { if (mine === turn.current) setProblem({ name: w.name, text: connectTrouble(e, label(w)) }); }
    if (mine === turn.current) setWaiting("");
  };

  return (
    <section aria-label="Choose a wallet" className="mx-auto max-w-[54rem]">
      <div className="grid gap-3 md:grid-cols-2">
        <div className={card}>
          <h2 className="display text-2xl">Just try it</h2>
          <p className="mt-2 text-dim">We give you a practice wallet with pretend money. Nothing to install and nothing to lose.</p>
          <div aria-hidden="true" className="my-6 flex flex-1 items-center rounded-2xl bg-raised px-5 py-5"><p className="display text-xl leading-[1.6]">My AI can use <b className="rounded-lg bg-leash/12 px-1.5 font-medium text-leash-ink">$50</b> at a time and <b className="rounded-lg bg-leash/12 px-1.5 font-medium text-leash-ink">$200</b> a day.</p></div>
          <button data-do="practice" className="btn btn-main btn-go min-h-12 w-full text-[0.9375rem]" onClick={() => { turn.current++; practice(); }}>Start with practice money</button>
        </div>

        <div className={card}>
          <h2 className="display text-2xl">Use your own wallet</h2>
          <p className="mt-2 text-dim">You approve everything yourself. It runs on Sui testnet, so your real money is never touched.</p>
          <ul className="my-6 grid flex-1 content-start gap-2">
            {!wallets.length && <li role="status" className="flex min-h-14 items-center gap-3 rounded-2xl bg-raised px-4 text-[0.9375rem] text-dim"><i className="size-3.5 animate-spin rounded-full border-2 border-ink/15 border-t-leash" />Looking for wallets</li>}
            {wallets.map((w) => {
              const busy = waiting === w.name, bad = problem?.name === w.name ? problem.text : "";
              return (
                <li key={w.name} className={`rounded-2xl transition-colors ${bad ? "bg-leash/10" : "bg-raised"}`}>
                  <button data-wallet={w.name} onClick={() => void open(w)} className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 text-left text-[0.9375rem] font-medium transition-[background-color,transform] duration-150 hover:bg-ink/5 active:scale-[0.985]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={w.icon} alt="" className="size-7 rounded-lg" />{label(w)}
                    <span className="ml-auto flex items-center gap-2 text-sm font-normal text-dim">
                      {busy ? <><i className="size-3.5 animate-spin rounded-full border-2 border-ink/15 border-t-leash" />Waiting for you</> : bad ? <span className="font-medium text-leash-ink">Try again</span> : <>{w.name === "Slush" ? "No install needed" : "Connect"}<svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 2l4 4-4 4" /></svg></>}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {(busy || bad) && (
                      <motion.p key={busy ? "busy" : "bad"} role={bad ? "alert" : "status"} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", bounce: 0, duration: 0.35 }} className="overflow-hidden text-sm leading-snug">
                        <span className="block px-4 pb-4">{busy ? `Finish in the ${label(w)} window. Can’t see it? Press ${label(w)} again.` : bad}</span>
                      </motion.p>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
          <details className="group text-sm text-dim">
            <summary className="link w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden">Don’t see your wallet?</summary>
            <p className="mt-3 leading-snug">Any Sui wallet shows up here once it’s installed in this browser. Set it to testnet first. MetaMask doesn’t speak Sui by itself, so it also asks to install a Sui add-on made by the community.</p>
          </details>
        </div>
      </div>
      <p className="mt-7 text-center text-sm text-dim">Your AI never gets your wallet. It gets a key that only works inside your limits.</p>
    </section>
  );
}

const STEPS = ["Wallet", "Rules", "Your AI"];
/** Where you are, and what comes next. */
export function Steps({ at }: { at: number }) {
  return (
    <ol aria-label="Steps" className="flex items-center gap-2 text-sm">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined} className={`flex items-center gap-2 transition-colors duration-500 ${i <= at ? "text-ink" : "text-ink/55"}`}>
          {i > 0 && <span aria-hidden="true" className="relative h-0.5 w-6 overflow-hidden rounded-full bg-ink/15 sm:w-9"><i className="absolute inset-0 origin-left rounded-full bg-leash transition-transform duration-700 ease-out-soft" style={{ transform: `scaleX(${i <= at ? 1 : 0})` }} /></span>}
          <span className={`grid size-6 place-items-center rounded-full text-xs font-medium transition-colors duration-500 ${i < at ? "bg-leash text-black" : i === at ? "bg-ink text-white" : "bg-white/80"}`}>
            {i < at ? <svg aria-label="Done" viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.5l2.5 2.5 4.5-5.5" /></svg> : i + 1}
          </span>
          <span className={i === at ? "font-medium" : ""}>{s}</span>
        </li>
      ))}
    </ol>
  );
}
