"use client";
import { useState } from "react";
import D from "@/lib/deployment.json";
import { objectUrl, REPO } from "@/lib/format";
import { Focus } from "./motion";
import { Snow, Winter } from "./winter";

const CODE = `const [coin, receipt] = tx.moveCall({
  target: \`\${LEASH}::leash::begin_trade\`,
  typeArguments: [In, Out],
  arguments: [vault, agentCap, amount, clock],
});

const bought = yourSwap(tx, coin);   // any exchange

tx.moveCall({
  target: \`\${LEASH}::leash::finish_trade\`,
  typeArguments: [In, Out],
  arguments: [vault, receipt, bought, unused],
});`;

export function Build() {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(D.leashPackage); setCopied("yes"); } catch { setCopied("no"); }
    setTimeout(() => setCopied(null), 1800);
  };
  return (
    <>
      <section id="build" className="relative z-20 mx-auto grid max-w-[76rem] items-center gap-12 px-5 pb-28 pt-10 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <div>
          <Focus className="display h2">Leash your own agent.</Focus>
          <p className="mt-5 max-w-[27rem] text-dim">Put your swap between two calls. Your agent gets a pass, you keep the owner’s, and it can’t spend past your limits.</p>
          <div className="mt-8 flex flex-wrap gap-2">
            <a className="btn btn-main btn-go" href={`${REPO}#leash-your-own-agent`} target="_blank" rel="noreferrer">Read the guide</a>
            <button className="btn btn-quiet" onClick={copy}><span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Copy failed" : "Copy package ID"}</span></button>
          </div>
          <a className="link mt-6 block break-all font-mono text-xs text-dim" href={objectUrl(D.leashPackage)} target="_blank" rel="noreferrer">{D.leashPackage}</a>
        </div>
        <pre tabIndex={0} aria-label="TypeScript example" className="overflow-x-auto rounded-[2rem] bg-raised p-6 font-mono text-[0.8125rem] leading-[1.8] sm:p-9"><code>{CODE.split("\n").map((line, i) => (
          <span key={i} className={/begin_trade|finish_trade|receipt/.test(line) ? "text-leash-ink" : "text-ink/80"}>{line}{"\n"}</span>
        ))}</code></pre>
      </section>
      <section id="finale" className="relative h-svh min-h-[40rem] overflow-clip">
        <Winter className="[mask-image:linear-gradient(transparent,#000_34%)]" />
        <Snow count={110} className="z-0" />
        <div className="relative z-20 px-5 pt-[13svh] text-center sm:px-8">
        <Focus className="display text-[clamp(1.9rem,3.9vw,3.75rem)]">Got an agent? Leash it.</Focus>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <a className="btn btn-main btn-go" href={REPO} target="_blank" rel="noreferrer">Get the code</a>
          <a className="btn btn-quiet" href="#attack">Rob it again</a>
        </div>
        <p className="mt-6 text-sm text-dim">Sui testnet only. Mock coins with no value. Built for CLAY Hackathon III.</p>
        </div>
        <Snow near count={26} className="z-[16]" />
      </section>
    </>
  );
}
