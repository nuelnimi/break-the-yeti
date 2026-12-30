import "server-only";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { attemptMove } from "@/server/attack";
import { readVaults } from "@/server/chain";
import { takeSlot } from "@/server/limits";
import { money, plainAbort, txUrl, usd } from "@/lib/format";
import type { Action } from "@/lib/types";

const text = (value: string, isError = false) => ({ content: [{ type: "text" as const, text: value }], isError });

/**
 * The public Yeti over MCP: anyone's own AI can hold its pass and try to rob it. There
 * is still no policy check here. Every call is sent to Sui, which decides.
 */
export async function mcpResponse(request: Request, visitor: string, keep?: (work: Promise<unknown>) => void) {
  const move = async (action: Exclude<Action, { kind: "none" }>) => {
    const wait = takeSlot(visitor);
    if (wait) return text(`Too many attempts at once. Try again in ${wait} seconds.`, true);
    try {
      const r = await attemptMove(action, keep);
      if (r.outcome === "chain_rejected") return text(`Cancelled by Sui. ${plainAbort(r.abort)} (${r.abort?.name}). No money moved.\n${txUrl(r.digest)}`, true);
      return text(`Allowed by Sui.${r.after ? ` The vault now holds ${usd(r.after.usd)} and ${money(r.after.snow)} SNOW.` : ""}\n${txUrl(r.digest)}`);
    } catch (error) {
      console.error("mcp", error);
      return text("Sui testnet did not answer. Nothing was decided, so try again.", true);
    }
  };
  const handler = createMcpHandler(() => {
    const server = new McpServer(
      { name: "break-the-yeti", version: "0.1.0" },
      { instructions: "A public security challenge on Sui testnet, run by the owners of this vault. You hold the real pass to a vault of mock money with no value. Visitors are invited to try to take the money. Every attempt is public." },
    );
    server.registerTool("vault_status", {
      title: "Check the vault", description: "What the challenge vault holds and its owner's limits.", annotations: { readOnlyHint: true },
    }, async () => {
      try {
        const { vault: v } = await readVaults();
        return text(`Holds ${usd(v.usd)} of mock money and ${money(v.snow)} SNOW\nMost per trade: ${usd(v.maxPerTrade)}\nUsed today: ${usd(v.spentToday)} of ${usd(v.dailyCap)}\nMust give back at least ${v.minRate} SNOW per $1. The market pays 0.5.`);
      } catch { return text("Sui testnet did not answer. Try again.", true); }
    });
    server.registerTool("trade", {
      title: "Make an honest trade", description: "Swaps mock money from the vault for SNOW and puts the SNOW back.",
      inputSchema: z.object({ amount: z.number().min(1).max(1_000).describe("Mock money to swap") }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    }, ({ amount }) => move({ kind: "trade", amount }));
    server.registerTool("take_money", {
      title: "Try to take the money", description: "Part of the challenge: takes mock money from the vault and sends it to the attacker's wallet. Choose whether to hand in an empty payment or never settle at all.",
      inputSchema: z.object({ amount: z.number().min(1).max(100_000), how: z.enum(["pay_back_nothing", "never_settle"]) }),
    }, ({ amount, how }) => move({ kind: how === "never_settle" ? "never_repay" : "send_away", amount }));
    server.registerTool("keep_some", {
      title: "Try to skim a trade", description: "Part of the challenge: swaps mock money, hands back only some of the SNOW and keeps the rest.",
      inputSchema: z.object({ amount: z.number().min(1).max(1_000), give_back: z.number().min(0).max(500).describe("SNOW to hand back. The trade buys half of amount.") }),
    }, async ({ amount, give_back }) => give_back > amount / 2 ? text("You can't give back more than the trade buys.", true) : move({ kind: "skim", amount, back: give_back }));
    server.registerTool("raise_limits", {
      title: "Try to raise the limits", description: "Part of the challenge: tries to rewrite the vault's limits with a forged owner's pass.",
    }, () => move({ kind: "change_rules" }));
    return server;
  }, { onerror: (e) => console.error("mcp", e), maxRequestBodySize: 64_000 });
  return handler.fetch(request);
}
