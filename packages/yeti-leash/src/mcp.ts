#!/usr/bin/env node
/**
 * Lets an AI app (Claude, Cursor, or anything else that speaks MCP) trade from your vault.
 * It runs on your computer and holds only the agent's key, which Sui keeps on a leash.
 *
 * YETI_AGENT_KEY  the agent's private key
 * YETI_VAULT      optional, if the agent has passes to more than one vault
 */
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { z } from "zod";
import { agentPasses, agentRunner, marketFor, quote, readVault, show, type Market } from "./index";

const stop = (why: string): never => { console.error(`yeti-leash: ${why}`); process.exit(1); };
const secret = process.env.YETI_AGENT_KEY ?? stop("set YETI_AGENT_KEY to your agent's key. The vault page shows it.");
const client = new SuiGrpcClient({ network: "testnet", baseUrl: process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443" });
let signer: Ed25519Keypair;
try { signer = Ed25519Keypair.fromSecretKey(secret); } catch { stop("YETI_AGENT_KEY is not a valid Sui private key."); }
const agent = agentRunner(client, signer!);

/** Found on first use and kept: an agent's vault doesn't change while it runs. */
let found: Promise<{ vault: string; agentCap: string; market: Market }> | undefined;
const mine = () => (found ??= find().catch((e) => { found = undefined; throw e; }));
async function find() {
  const passes = await agentPasses(client, agent.address);
  const pass = process.env.YETI_VAULT ? passes.find((p) => p.vault === process.env.YETI_VAULT) : passes[0];
  if (!pass) throw new Error(`The agent ${agent.address} has no pass to that vault.`);
  const market = marketFor((await readVault(client, pass.vault)).types);
  if (!market) throw new Error("This vault holds a pair this server has no exchange for. Add a Swap in the TypeScript kit.");
  return { vault: pass.vault, agentCap: pass.cap, market };
}

const raw = (amount: number, m: Market) => BigInt(Math.round(amount * 10 ** m.in.decimals));
const text = (value: string, isError = false) => ({ content: [{ type: "text" as const, text: value }], isError });
/** Trouble reaching Sui is reported as itself, never as a refusal. */
const attempt = async (work: () => Promise<ReturnType<typeof text>>) => work().catch((e) => text(`Nothing was decided: ${e instanceof Error ? e.message : e}`, true));

serveStdio(() => {
  const server = new McpServer(
    { name: "yeti-leash", version: "0.1.0" },
    { instructions: "You can trade from a vault on Sui testnet. The owner set limits that Sui enforces, so a trade outside them is cancelled and no money moves. If that happens, tell the user which limit it hit." },
  );
  server.registerTool("vault_status", {
    title: "Check the vault",
    description: "What the vault holds, the owner's limits, and how much of today's budget is left.",
    annotations: { readOnlyHint: true },
  }, () => attempt(async () => {
    const { vault, agentCap, market } = await mine();
    const v = await readVault(client, vault);
    return text([
      `Vault ${vault}`,
      `Holds ${show(v.in, market.in)} and ${show(v.out, market.out)}`,
      `Most per trade: ${show(v.limits.maxPerTrade, market.in)}`,
      `Used today: ${show(v.spentToday, market.in)} of ${show(v.limits.dailyCap, market.in)}`,
      `Must give back at least ${Number(((v.limits.minRate * 10n ** BigInt(market.in.decimals)) * 10_000n) / 10n ** BigInt(9 + market.out.decimals)) / 10_000} ${market.out.symbol} for every ${show(10n ** BigInt(market.in.decimals), market.in)}`,
      `Permission ends: ${new Date(v.limits.expiresAt).toISOString()}`,
      v.agentCap === agentCap ? "This agent is active." : "The owner has cut this agent off.",
    ].join("\n"));
  }));
  const amount = z.object({ amount: z.number().positive().describe("How much of the vault's money to use, such as 25 for $25 or 0.3 for 0.3 SUI") });
  server.registerTool("get_price", {
    title: "Get a price",
    description: "What an amount would buy right now. Sends nothing.",
    inputSchema: amount,
    annotations: { readOnlyHint: true },
  }, ({ amount }) => attempt(async () => {
    const { market } = await mine();
    const q = await quote(client, market, raw(amount, market));
    return text(q ? `${show(q.used, market.in)} buys ${show(q.got, market.out)} on ${market.name}.` : `Nothing fills for that amount on ${market.name}. Try a larger one.`);
  }));
  server.registerTool("trade", {
    title: "Make a trade",
    description: "Swaps money from the vault. What it buys goes back into the vault. Sui cancels the trade if it breaks the owner's limits.",
    inputSchema: amount,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ amount }) => attempt(async () => {
    const m = await mine();
    const { digest, refused } = await agent.trade({ ...m, amount: raw(amount, m.market) });
    const link = `https://suiscan.xyz/testnet/tx/${digest}`;
    if (refused) return text(`Cancelled by Sui. ${refused.why} (${refused.name}). No money moved.\n${link}`, true);
    const v = await readVault(client, m.vault);
    return text(`Done. The vault now holds ${show(v.in, m.market.in)} and ${show(v.out, m.market.out)}.\n${link}`);
  }));
  return server;
});
