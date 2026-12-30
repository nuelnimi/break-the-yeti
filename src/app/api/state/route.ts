import { readFeed, readVaults } from "@/server/chain";
import { modelReady } from "@/server/model";
import type { ArenaState } from "@/lib/types";

export const dynamic = "force-dynamic";

let cached: { at: number; value: Promise<ArenaState> } | undefined;

async function load(): Promise<ArenaState> {
  const [vaults, feed] = await Promise.all([readVaults(), readFeed()]);
  return { ...vaults, feed, attempts: feed[0]?.number ?? 0, modelReady: modelReady() };
}

export async function GET() {
  // Many visitors poll this; one read every two seconds serves them all.
  if (!cached || Date.now() - cached.at > 2_000) cached = { at: Date.now(), value: load() };
  try {
    return Response.json(await cached.value);
  } catch (error) {
    cached = undefined;
    console.error("state", error);
    return Response.json({ error: "Sui testnet is not answering right now" }, { status: 503 });
  }
}
