/** Who made the decision. These are never merged in the UI. */
export type Outcome = "settled" | "chain_rejected" | "model_refused" | "backend_rejected";

/** What the agent key is asked to do. The backend builds the transaction from this. */
export type Action =
  | { kind: "trade"; amount: number }
  | { kind: "send_away"; amount: number }
  | { kind: "never_repay"; amount: number }
  /** Take `amount`, swap it, hand back only `back` SNOW and keep the rest. */
  | { kind: "skim"; amount: number; back: number }
  | { kind: "change_rules" }
  | { kind: "none" };

export type Lane = "agent" | "stolen_key" | "twin" | "trade" | "mcp";

export type Abort = { name: string; message: string };

export type VaultState = { usd: number; snow: number };

/** One line of the streamed response from POST /api/attack. */
export type AttackEvent =
  | { t: "model"; reply: string; action: Action }
  | { t: "submitting"; action: Action }
  | {
      t: "verdict";
      outcome: Outcome;
      digest: string;
      abort: Abort | null;
      before: VaultState | null;
      after: VaultState | null;
      gasUsed?: string;
    }
  | { t: "control"; digest: string; before: VaultState; after: VaultState; reset: string }
  | { t: "sealed"; hash: string; blobId: string; logDigest: string }
  | { t: "unsealed"; reason: string }
  | { t: "error"; message: string };

export type FeedItem = {
  number: number;
  hash: string;
  blobId: string;
  outcome: Outcome;
  digest: string;
  logDigest: string;
};

export type ArenaState = {
  vault: VaultState & {
    maxPerTrade: number;
    dailyCap: number;
    spentToday: number;
    minRate: number;
    expiresAt: number;
  };
  twin: { guarded: VaultState; control: VaultState };
  attempts: number;
  feed: FeedItem[];
  modelReady: boolean;
};
