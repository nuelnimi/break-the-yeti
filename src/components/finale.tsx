"use client";
import { Focus } from "./motion";
import { Snow, Winter } from "./winter";

export function Finale() {
  return (
    <section id="finale" className="relative h-svh min-h-[40rem] overflow-clip">
      <Winter className="[mask-image:linear-gradient(transparent,#000_34%)]" />
      <Snow count={110} className="z-0" />
      <div className="relative z-20 px-5 pt-[13svh] text-center sm:px-8">
        <Focus className="display text-[clamp(1.9rem,3.9vw,3.75rem)]">Got an agent? Leash it.</Focus>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <a className="btn btn-main btn-go" href="/app">Make my vault</a>
          <a className="btn btn-quiet" href="#attack">Rob it again</a>
        </div>
        <p className="mt-6 text-sm text-dim">Sui testnet only. Mock coins with no value. Built for CLAY Hackathon III.</p>
      </div>
      <Snow near count={26} className="z-[16]" />
    </section>
  );
}
