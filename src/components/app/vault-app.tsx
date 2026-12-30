"use client";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { short } from "@/lib/format";
import { world } from "@/world/store";
import { Wordmark } from "../chrome";
import { Snow, Winter } from "../winter";
import { Dashboard } from "./dashboard";
import { Setup } from "./setup";
import { useVault } from "./use-vault";
import { label, trouble, useWallet } from "./use-wallet";

export function VaultApp() {
  const { wallets, session, ready, connect, practice, leave } = useWallet();
  const { vaults, vault, choose, items, agent, lost, look } = useVault(session?.address ?? null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState("");
  useEffect(() => {
    const move = (e: PointerEvent) => { world.pointer.x = (e.clientX / innerWidth) * 2 - 1; world.pointer.y = 1 - (e.clientY / innerHeight) * 2; };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);

  const setup = session && vaults && (adding || !vault);
  const [title, line] = !session ? ["Give your AI a budget.", "Make a vault, set the limits, connect any AI. You can stop it any time."]
    : setup ? ["Your money. Your rules.", "Sui holds your AI to every word of this."]
    : vault && !vault.agentCap ? ["Your AI is cut off.", "Its key is dead. Your money is still here."]
    : vault ? ["Your AI is on a leash.", "It can trade inside your limits, and nothing else."] : ["Finding your vault", "Reading Sui."];
  const enter = async (name: string, work: () => Promise<void> | void) => { setOpening(name); setError(""); try { await work(); } catch (e) { setError(trouble(e)); } setOpening(""); };

  return (
    <MotionConfig reducedMotion="user">
      <div className="absolute inset-x-0 top-0 h-[34rem] overflow-clip"><Winter className="[mask-image:linear-gradient(#000_55%,transparent)]" /><Snow count={60} className="z-0" /></div>
      <header className="relative z-30 mx-auto flex max-w-[64rem] items-center justify-between px-5 py-5 sm:px-8">
        <a href="/" aria-label="Yeti Leash home"><Wordmark /></a>
        {session
          ? <div className="flex items-center gap-2 rounded-full bg-white/85 py-1.5 pl-4 pr-1.5 text-sm shadow-[0_2px_12px_rgb(40_80_130/0.12)]"><span className="whitespace-nowrap">{session.name} <span className="font-mono text-xs text-dim max-sm:hidden">{short(session.address)}</span></span><button className="min-h-8 cursor-pointer rounded-full bg-field px-3 font-medium hover:bg-[#dfdfdb]" onClick={() => { setAdding(false); leave(); }}>Leave</button></div>
          : <a className="link text-[0.9375rem]" href="/#attack">Try to rob ours</a>}
      </header>
      <main className="relative z-20 mx-auto max-w-[64rem] px-5 pb-28 sm:px-8">
        <div className={`pt-10 text-center sm:pt-14 ${session ? "pb-28 sm:pb-9" : "pb-32"}`}>
          <h1 className="display text-[clamp(1.9rem,3.9vw,3.5rem)]" aria-live="polite">{title}</h1>
          <p className="mx-auto mt-3 max-w-[32rem] text-balance text-ink/70">{line}</p>
        </div>

        {ready && !session && (
          <section aria-label="Choose a wallet" className="relative mx-auto max-w-[30rem]">
            <Peek className="left-1/2 -translate-x-1/2" />
            <div className="relative rounded-[2rem] bg-white p-5 shadow-[0_18px_60px_rgb(40_80_130/0.12)] sm:p-7">
            <button data-do="practice" className="btn btn-main btn-go w-full" onClick={() => enter("practice", practice)}>Try it now, no wallet needed</button>
            <p className="mb-3 mt-6 text-sm text-dim">Or use your own wallet</p>
            <ul className="grid gap-2">
              {wallets.map((w) => (
                <li key={w.name}><button data-wallet={w.name} disabled={Boolean(opening)} onClick={() => enter(w.name, () => connect(w))} className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl bg-raised px-4 text-left text-[0.9375rem] font-medium transition-colors hover:bg-field">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.icon} alt="" className="size-6 rounded-md" />{label(w)}<span className="ml-auto text-sm font-normal text-dim">{opening === w.name ? "Opening" : w.name === "Slush" ? "Works without an app" : ""}</span>
                </button></li>
              ))}
            </ul>
            {error && <p role="alert" className="mt-4 text-sm">{error}</p>}
            <p className="mt-5 text-[0.8125rem] leading-snug text-dim">Any Sui wallet on testnet works. MetaMask needs its Sui add-on and shows up here when it’s installed. The practice wallet lives in this browser and holds only test money.</p>
            </div>
          </section>
        )}
        {session && lost && !vaults && <p role="alert" className="text-center">Sui testnet didn’t answer. <button className="link cursor-pointer" onClick={() => void look()}>Try again</button></p>}
        {session && vaults && <div className="relative"><Peek className="right-3 sm:right-8" /></div>}
        {setup && <Setup session={session} onBack={vault ? () => setAdding(false) : undefined} onMade={(id) => { choose(id); setAdding(false); void look(); }} />}
        {session && vault && !setup && (
          <>
            <Dashboard key={vault.id} session={session} vault={vault} agent={agent} items={items} look={look} />
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-dim">
              {vaults!.length > 1 && <label>Showing <select className="cursor-pointer rounded-full bg-field px-3 py-1.5 text-ink" value={vault.id} onChange={(e) => choose(e.target.value)}>{vaults!.map((v) => <option key={v.id} value={v.id}>{short(v.id)}, {v.market.name}</option>)}</select></label>}
              <button className="link cursor-pointer" onClick={() => setAdding(true)}>Make another vault</button>
              <span>Sui testnet only. The code hasn’t been audited.</span>
            </div>
          </>
        )}
      </main>
    </MotionConfig>
  );
}

/** The Yeti, looking over the top of the card. */
function Peek({ className }: { className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/yeti.webp" alt="" width={640} height={427} className={`pointer-events-none absolute -top-[6.75rem] w-[12.5rem] max-w-none sm:-top-[7.5rem] sm:w-[14rem] ${className}`} />;
}
