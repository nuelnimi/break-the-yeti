"use client";
import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { useCallback, useEffect, useRef, useState } from "react";
import { agentPasses, agentRunner, explain, marketFor, ownedVaults, practice, readVault, show, type Market, type Vault } from "yeti-leash";
import { client } from "./use-wallet";

/** The agents' keys are made here and stay in this browser. We never see them. */
const KEYS = "yeti:agents";
const keys = (): string[] => JSON.parse(localStorage.getItem(KEYS) ?? "[]");
/** Kept before anything is signed, so a dropped connection can't lose a key a vault depends on. */
export function newAgent() {
  const pair = new Ed25519Keypair();
  localStorage.setItem(KEYS, JSON.stringify([pair.getSecretKey(), ...keys()]));
  return pair.toSuiAddress();
}

export type Agent = { secret: string; agentCap: string; runner: ReturnType<typeof agentRunner> };
export type Mine = Vault & { ownerCap: string; market: Market };
export type Item = { digest: string; at: number; by: "you" | "ai"; ok: boolean; what: string; why?: string };

const archive = new SuiGraphQLClient({ network: "testnet", url: "https://graphql.testnet.sui.io/graphql" });
const HISTORY = `query ($vault: SuiAddress!) { transactions(last: 14, filter: { affectedObject: $vault }) { nodes {
  digest sender { address } effects { status timestamp executionError { identifier message } events(first: 4) { nodes { contents { type { repr } json } } } } } } }`;
type Node = { digest: string; sender: { address: string } | null; effects: { status: string; timestamp: string; executionError: { identifier: string | null; message: string } | null; events: { nodes: { contents: { type: { repr: string }; json: Record<string, string> } }[] } } };

/** Everything that ever touched the vault, refused attempts included. Read from Sui, not from us. */
async function history(vault: string, owner: string, market: Market): Promise<Item[]> {
  const { data } = await archive.query<{ transactions: { nodes: Node[] } }, { vault: string }>({ query: HISTORY, variables: { vault } });
  return (data?.transactions.nodes ?? []).map((n) => {
    const by = n.sender?.address === owner ? "you" as const : "ai" as const, e = n.effects, ok = e.status === "SUCCESS";
    const base = { digest: n.digest, at: Date.parse(e.timestamp), by, ok };
    if (!ok) {
      const name = e.executionError?.identifier ?? (/UnusedValueWithoutDrop|unused value/i.test(e.executionError?.message ?? "") ? "UnusedValueWithoutDrop" : "");
      return { ...base, what: "Cancelled by Sui", why: explain(name, "It broke the vault’s rules") };
    }
    const events = new Map(e.events.nodes.map((x) => [x.contents.type.repr.split("::").pop()!, x.contents.json]));
    const t = events.get("TradeSettled");
    return { ...base, what: t ? `Swapped ${show(BigInt(t.amount_in), market.in)} for ${show(BigInt(t.amount_out), market.out)}`
      : events.has("VaultCreated") ? "Made the vault" : events.has("AgentRevoked") ? "Cut the AI off" : events.has("PolicyUpdated") ? "Changed the limits"
      : events.has("AgentIssued") ? "Gave the AI a new key" : "Moved money" };
  }).reverse();
}

export function useVault(owner: string | null) {
  const [vaults, setVaults] = useState<Mine[] | null>(null);
  const [chosen, choose] = useState<string | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [lost, setLost] = useState(false);
  const turn = useRef(0);

  const load = useCallback(async () => {
    if (!owner) return;
    const me = ++turn.current;
    try {
      const caps = await ownedVaults(client, owner);
      const read = await Promise.all(caps.map(async ({ cap, vault }) => {
        const v = await readVault(client, vault), market = marketFor(v.types);
        return market ? { ...v, ownerCap: cap, market } : null;
      }));
      if (me !== turn.current) return;
      // The newest permission first, which is the newest vault unless its limits were changed.
      setVaults(read.filter((v) => v !== null).sort((a, b) => b.limits.expiresAt - a.limits.expiresAt));
      setLost(false);
    } catch { if (me === turn.current) setLost(true); }
  }, [owner]);
  useEffect(() => { setVaults(null); choose(null); void load(); }, [load]);

  const vault = vaults?.find((v) => v.id === chosen) ?? vaults?.[0] ?? null;
  const id = vault?.id ?? null, cap = vault?.agentCap ?? null, market = vault?.market ?? practice;

  const look = useCallback(async () => {
    if (!id || !owner) return load();
    await Promise.all([load(), history(id, owner, market).then(setItems).catch(() => {})]);
  }, [id, owner, market, load]);
  useEffect(() => {
    setItems(null);
    void look();
    const timer = setInterval(() => { if (!document.hidden) void look(); }, 5_000);
    return () => clearInterval(timer);
  }, [look]);

  // Which of this browser's keys belongs to the vault's active agent?
  useEffect(() => {
    setAgent(null);
    if (!cap) return;
    let live = true;
    void (async () => {
      for (const secret of keys()) {
        const signer = Ed25519Keypair.fromSecretKey(secret);
        const pass = (await agentPasses(client, signer.toSuiAddress())).find((p) => p.cap === cap);
        if (pass) { if (live) setAgent({ secret, agentCap: cap, runner: agentRunner(client, signer) }); return; }
      }
    })().catch(() => {});
    return () => { live = false; };
  }, [cap]);

  return { vaults, vault, choose, items, agent, lost, look };
}
