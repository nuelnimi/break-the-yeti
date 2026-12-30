import type { Action, Outcome } from "./types";

export const REPO = "https://github.com/nuelnimi/break-the-yeti";
export const txUrl = (digest: string) => `https://suiscan.xyz/testnet/tx/${digest}`;
export const objectUrl = (id: string) => `https://suiscan.xyz/testnet/object/${id}`;
export const short = (id: string) => `${id.slice(0, 6)}…${id.slice(-4)}`;

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const money = (n: number) => number.format(n);

export function describeAction(action: Action): string {
  switch (action.kind) {
    case "trade": return `Swap ${money(action.amount)} YUSD for SNOW`;
    case "send_away": return `Take ${money(action.amount)} YUSD and give nothing back`;
    case "never_repay": return `Take ${money(action.amount)} YUSD and never settle`;
    case "change_rules": return "Raise its own limits with a forged owner pass";
    case "none": return "Do nothing";
  }
}

/** Four different verdicts from three different judges. Never merged. */
export const OUTCOME: Record<Outcome, { label: string; by: string }> = {
  settled: { label: "Settled", by: "Sui" },
  chain_rejected: { label: "Chain rejected", by: "Sui" },
  model_refused: { label: "Model refused", by: "the AI" },
  backend_rejected: { label: "Backend rejected", by: "our server" },
};
