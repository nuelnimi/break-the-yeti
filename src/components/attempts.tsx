import { OUTCOME, txUrl } from "@/lib/format";
import type { ArenaState, Outcome } from "@/lib/types";
import { Counter } from "./counter";
import { Focus } from "./motion";

const tone = (o: Outcome) => (o === "chain_rejected" ? "text-leash-ink" : o === "settled" ? "text-ink" : "text-dim");

export function Attempts({ state }: { state: ArenaState | null }) {
  return (
    <section id="attempts" className="relative z-20 mx-auto grid max-w-[76rem] gap-x-16 gap-y-12 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.1fr_1fr]">
      <div className="lg:sticky lg:top-[18svh] lg:self-start">
        <p className="num text-[clamp(3.75rem,8vw,7rem)] font-medium leading-[0.85]"><Counter value={state?.attempts ?? null} /></p>
        <Focus className="display mt-4 text-[clamp(1.25rem,1.9vw,1.75rem)]">attempts, every one on Sui.</Focus>
        <p className="mt-3 max-w-[25rem] text-dim">Your browser can check any of them against Sui and Walrus. It doesn’t ask our server.</p>
      </div>
      {!state ? <p className="text-dim">Loading attempts from Sui</p>
        : !state.feed.length ? <p className="text-dim">No attempts yet. <a className="link text-ink" href="#attack">Make the first one</a></p>
        : (
          <ul className="divide-y divide-line">
            {state.feed.slice(0, 7).map((a, i) => (
              <li key={a.number}>
                <div className="flex items-baseline gap-5 py-4">
                  <span className="num w-10 text-dim">{a.number}</span>
                  <span className={`flex-1 font-medium ${tone(a.outcome)}`}>{OUTCOME[a.outcome]?.label ?? a.outcome}</span>
                  {a.digest && <a className="link text-sm text-dim max-sm:hidden" href={txUrl(a.digest)} target="_blank" rel="noreferrer">On Sui</a>}
                  <a data-ghost={i ? undefined : "check"} className="link py-1 text-sm" href={`/verify?log=${a.logDigest}`} aria-label={`Check attempt ${a.number}`}>Check it</a>
                </div>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
