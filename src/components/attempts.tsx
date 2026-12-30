import { OUTCOME, short, txUrl } from "@/lib/format";
import type { ArenaState } from "@/lib/types";
import { outcomeTone } from "./arena";

export function Attempts({ state }: { state: ArenaState | null }) {
  return (
    <section id="attempts" className="border-t border-line">
      <div className="mx-auto max-w-[1120px] px-5 py-28 sm:px-8 sm:py-36">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="display text-[clamp(2.25rem,5vw,4rem)]">Every attempt, on record</h2>
          {state && state.attempts > 0 && <p className="num text-lg text-dim">{state.attempts.toLocaleString("en-US")} logged on Sui</p>}
        </div>
        {!state ? <p className="mt-10 text-dim">Loading attempts from Sui</p>
          : !state.feed.length ? <p className="mt-10 text-dim">No attempts yet. <a className="link text-snow" href="#attack">Make the first one</a></p>
          : (
            <ul className="mt-10 divide-y divide-line border-y border-line">
              {state.feed.slice(0, 8).map((a) => (
                <li key={a.number} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 py-4 sm:grid-cols-[5rem_1fr_14rem_auto]">
                  <span className="num text-dim">{a.number}</span>
                  <span className={outcomeTone(a.outcome)}>{OUTCOME[a.outcome]?.label ?? a.outcome}</span>
                  <span className="text-sm max-sm:hidden">{a.digest ? <a className="link" href={txUrl(a.digest)} target="_blank" rel="noreferrer">Transaction {short(a.digest)}</a> : <span className="text-dim">Never reached Sui</span>}</span>
                  <a className="link py-2 text-sm" href={`/verify?log=${a.logDigest}`} aria-label={`Check attempt ${a.number}`}>Check it</a>
                </li>
              ))}
            </ul>
          )}
      </div>
    </section>
  );
}
