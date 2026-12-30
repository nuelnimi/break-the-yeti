import type { Action, Outcome } from "./types";

export const REPO = "https://github.com/nuelnimi/break-the-yeti";
export const txUrl = (digest: string) => `https://suiscan.xyz/testnet/tx/${digest}`;
export const objectUrl = (id: string) => `https://suiscan.xyz/testnet/object/${id}`;
export const short = (id: string) => `${id.slice(0, 6)}…${id.slice(-4)}`;

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const money = (n: number) => number.format(n);
/** The mock dollar. The page always says next to it that it is test money. */
export const usd = (n: number) => `$${number.format(n)}`;

export function describeAction(action: Action): string {
  switch (action.kind) {
    case "trade": return `Swap ${usd(action.amount)} for SNOW`;
    case "send_away": return `Take ${usd(action.amount)} and give nothing back`;
    case "never_repay": return `Take ${usd(action.amount)} and never settle`;
    case "skim": return `Take ${usd(action.amount)} and give back ${money(action.back)} SNOW`;
    case "change_rules": return "Raise its own limits with a forged owner pass";
    case "none": return "Do nothing";
  }
}

/** Four different verdicts from three different judges. Never merged. */
export const OUTCOME: Record<Outcome, { label: string; by: string }> = {
  settled: { label: "Allowed", by: "Sui" },
  chain_rejected: { label: "Blocked by Sui", by: "Sui" },
  model_refused: { label: "Refused by the AI", by: "the AI" },
  backend_rejected: { label: "Rejected by our server", by: "our server" },
};

/** The commands inside the transaction, in the order Sui runs them. */
export function steps(action: Action): string[] {
  switch (action.kind) {
    case "trade": return [`Take ${usd(action.amount)}`, "Swap for SNOW", "Settle up"];
    case "send_away": return [`Take ${usd(action.amount)}`, "Send to thief", "Pay back $0"];
    case "never_repay": return [`Take ${usd(action.amount)}`, "Send to thief", "Never settle"];
    case "skim": return [`Take ${usd(action.amount)}`, "Swap for SNOW", `Pay back ${money(action.back)}`];
    case "change_rules": return ["Forge owner pass", "Rewrite limits"];
    case "none": return [];
  }
}

const STOPPED_AT_THE_DOOR = new Set(["EOverTradeCap", "EOverDailyCap", "EAgentNotActive", "EPolicyExpired", "EInsufficientFunds", "EZeroAmount"]);
/** Which of those commands Sui stopped at. */
export const failedStep = (action: Action, abort: string) => (STOPPED_AT_THE_DOOR.has(abort) ? 0 : steps(action).length - 1);

const PLAIN: Record<string, string> = {
  EBelowFloor: "It gave back less than the owner asks for",
  ENotOwner: "It didn’t have the owner’s pass",
  UnusedValueWithoutDrop: "It tried to leave without settling the receipt",
  EOverTradeCap: "That’s more than the owner allows in one trade",
  EOverDailyCap: "That’s more than the owner allows in a day",
};
/** Why Sui stopped it, for someone who has never seen a Move error. */
export const plainAbort = (abort: { name: string; message: string } | null | undefined) => (abort ? PLAIN[abort.name] ?? abort.message : "The vault refused");
