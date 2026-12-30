"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { REPO } from "@/lib/format";

/** YETI and LEASH, joined by the cord. */
export function Wordmark() {
  return (
    <span className="flex items-center gap-2 font-display text-base font-medium tracking-[-0.02em]">
      Yeti<span className="block h-[2px] w-7 rounded-full bg-leash" />Leash
    </span>
  );
}

/**
 * Opening: the cord pulls tight between the two words, then the page appears.
 * The page is rendered underneath the whole time, and any input skips it.
 */
export function Opening({ ready }: { ready: boolean }) {
  const reduced = useReducedMotion();
  const [drawn, setDrawn] = useState(false);
  const [show, setShow] = useState(true);
  useEffect(() => {
    if (reduced) return setShow(false);
    const end = () => setShow(false);
    const cord = setTimeout(() => setDrawn(true), 1350);
    // Never hold the page hostage to a slow graphics card.
    const limit = setTimeout(end, 6500);
    const events = ["pointerdown", "keydown", "wheel"] as const;
    events.forEach((e) => addEventListener(e, end, { passive: true }));
    return () => { clearTimeout(cord); clearTimeout(limit); events.forEach((e) => removeEventListener(e, end)); };
  }, [reduced]);
  useEffect(() => { if (drawn && ready) setShow(false); }, [drawn, ready]);
  const ease = [0.22, 1, 0.36, 1] as const;
  return (
    <AnimatePresence>
      {show && (
        <motion.div aria-hidden="true" className="opening fixed inset-0 z-50 grid place-items-center bg-paper" exit={{ opacity: 0 }} transition={{ duration: 0.45, ease }}>
          <motion.div className="flex items-center text-[clamp(1.25rem,3vw,2rem)] font-display font-medium tracking-[-0.04em]" exit={{ scale: 0.5, y: "-38vh" }} transition={{ duration: 0.6, ease }}>
            <motion.span initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease }}>Yeti</motion.span>
            <svg viewBox="0 0 200 60" className="mx-4 w-[clamp(6rem,22vw,16rem)] overflow-visible">
              <motion.path fill="none" stroke="var(--color-leash)" strokeWidth="3" strokeLinecap="round"
                initial={{ d: "M100 30 Q100 30 100 30", opacity: 0 }}
                animate={{ d: ["M100 30 Q100 30 100 30", "M0 30 Q100 78 200 30", "M0 30 Q100 22 200 30", "M0 30 Q100 32 200 30", "M0 30 Q100 30 200 30"], opacity: 1 }}
                transition={{ duration: 1.25, times: [0, 0.5, 0.72, 0.86, 1], ease: "easeInOut", opacity: { duration: 0.2 } }} />
            </svg>
            <motion.span initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease }}>Leash</motion.span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const LINKS = [["how", "How it works"], ["compare", "Compare"], ["limits", "Limits"], ["attempts", "Attempts"], ["use", "Use it"]] as const;

export function Nav({ tour, touring }: { tour?: () => void; touring?: boolean }) {
  const [active, setActive] = useState("attack");
  const away = active !== "attack";
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    document.querySelectorAll("section[id]").forEach((s) => seen.observe(s));
    return () => seen.disconnect();
  }, []);
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-30 mx-auto flex max-w-[90rem] items-center justify-between px-5 py-5 sm:px-8">
        <a href="/" aria-label="Yeti Leash home"><Wordmark /></a>
        <div className="flex items-center gap-2 text-[0.9375rem]">
          <a href={REPO} className="link mr-4 max-sm:hidden" target="_blank" rel="noreferrer">GitHub</a>
          {tour && <button className="btn bg-white/85 text-ink shadow-[0_2px_12px_rgb(40_80_130/0.12)] hover:bg-white" onClick={tour} aria-pressed={touring}>{touring ? "Stop the tour" : "Watch the tour"}</button>}
          <a className="btn btn-main max-sm:hidden" href="/app">Make a vault</a>
        </div>
      </header>
      <nav aria-label="Page" inert={!away} className={`fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-full border border-white/10 bg-[#141416]/90 p-1.5 shadow-[0_12px_40px_rgb(0_0_0/0.22)] backdrop-blur-xl backdrop-saturate-150 transition-[translate,opacity] duration-500 ease-out-soft ${away ? "" : "translate-y-24 opacity-0"}`}>
        {LINKS.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={active === id ? "true" : undefined} className="relative hidden min-h-10 items-center rounded-full px-4 text-sm font-medium sm:inline-flex">
            {active === id && <motion.span layoutId="nav" className="absolute inset-0 rounded-full bg-white/12" transition={{ type: "spring", bounce: 0, duration: 0.4 }} />}
            <span className={`relative transition-colors ${active === id ? "text-white" : "text-white/65 hover:text-white"}`}>{label}</span>
          </a>
        ))}
        <a href="#how" className="btn min-h-10 text-sm text-white sm:hidden">How it works</a>
        <a href="#attack" className="btn min-h-10 bg-white text-sm text-ink hover:bg-white/90">Try to rob it</a>
      </nav>
    </>
  );
}
