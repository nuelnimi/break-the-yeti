import "server-only";
import { isValidSuiAddress } from "@mysten/sui/utils";
import { client, giveStarter } from "@/server/chain";

const DAY = 86_400_000;
const PER_VISITOR = 2, EVERYONE = 20;
const given = new Map<string, number[]>();

/** Free testnet gas for people trying the product without a wallet. No value, small and limited. */
export async function starterResponse(request: Request, visitor: string) {
  const { address } = ((await request.json().catch(() => null)) ?? {}) as { address?: unknown };
  if (typeof address !== "string" || !isValidSuiAddress(address)) return Response.json({ error: "That is not a Sui address" }, { status: 400 });
  const now = Date.now();
  const recent = (who: string) => (given.get(who) ?? []).filter((t) => now - t < DAY);
  if (recent(visitor).length >= PER_VISITOR || recent("*").length >= EVERYONE) return Response.json({ error: "Today’s free test SUI is used up" }, { status: 429 });
  // Counted before anything is sent, so a burst of requests can't slip through.
  for (const who of [visitor, "*"]) given.set(who, [...recent(who), now]);
  try {
    const { balance } = await client.getBalance({ owner: address });
    if (BigInt(balance.balance) > 0n) return Response.json({ ok: true });
    return (await giveStarter(address)) ? Response.json({ ok: true }) : Response.json({ error: "Today’s free test SUI is used up" }, { status: 503 });
  } catch (error) {
    console.error("starter", error);
    return Response.json({ error: "Sui testnet did not answer. Try again." }, { status: 503 });
  }
}
