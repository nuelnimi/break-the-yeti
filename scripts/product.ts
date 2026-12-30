/**
 * Lives the whole product on testnet with the kit people install: makes a vault, lets an
 * agent trade, tries to cheat it, cuts the agent off and takes the money back.
 * Usage: tsx scripts/product.ts [practice|deepbook]
 */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import * as leash from "../packages/yeti-leash/src/index";

process.loadEnvFile(".env.local");
const market = leash.MARKETS[process.argv[2] ?? "practice"];
const owner = Ed25519Keypair.fromSecretKey(process.env.OWNER_KEY!), me = owner.toSuiAddress();
const agent = new Ed25519Keypair();
const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });

function report(label: string, digest: string, said: string, expect: string) {
  console.log(`${said === expect ? "ok  " : "BAD "} ${label.padEnd(30)} ${said.padEnd(18)} ${digest}`);
  if (said !== expect) process.exitCode = 1;
}
async function asOwner(label: string, build: (tx: Transaction) => void) {
  const tx = new Transaction();
  build(tx);
  const r = await client.signAndExecuteTransaction({ transaction: tx, signer: owner });
  const done = r.Transaction ?? r.FailedTransaction;
  await client.waitForTransaction({ digest: done.digest });
  report(label, done.digest, done.status.success ? "allowed" : leash.refusal(done.status.error).name, "allowed");
}
const bot = leash.agentRunner(client, agent);
async function asAgent(label: string, amount: bigint, swap = market.swap, expect = "allowed") {
  const { digest, refused } = await bot.trade({ ...a, amount }, swap);
  report(label, digest, refused?.name ?? "allowed", expect);
}

const practice = market.id === "practice";
const each = practice ? 50_000_000n : 300_000_000n, put = practice ? 1_000_000_000n : each;
const price = await leash.quote(client, market, each);
if (!price) throw new Error(`${market.name} has nothing to sell right now`);
const limits = { maxPerTrade: each, dailyCap: practice ? each * 2n : each, minRate: leash.rateFor(price.used, price.got, 5), expiresAt: Date.now() + 30 * 86_400_000 };
console.log(`${market.name}: ${leash.show(price.used, market.in)} buys ${leash.show(price.got, market.out)}`);

await asOwner("Owner makes a vault", (tx) => {
  const money = practice ? leash.practiceMoney(tx, 1_000) : tx.splitCoins(tx.gas, [put])[0];
  leash.createVault(tx, { market, limits, money, agent: agent.toSuiAddress(), owner: me });
  leash.fuel(tx, tx.splitCoins(tx.gas, [leash.AGENT_START])[0], agent.toSuiAddress());
});
const [pass] = await leash.agentPasses(client, agent.toSuiAddress());
const mine = (await leash.ownedVaults(client, me)).find((v) => v.vault === pass.vault)!;
const o = { market, vault: pass.vault, ownerCap: mine.cap }, a = { market, vault: pass.vault, agentCap: pass.cap };

const keep: leash.Swap = (tx, coin) => { tx.transferObjects([coin], agent.toSuiAddress()); return { bought: leash.zero(tx, market.out.type) }; };
await asAgent("Agent keeps the money", each, keep, "EBelowFloor");
await asAgent("Agent takes too much at once", each + 1n, market.swap, "EOverTradeCap");
await asAgent("Agent makes an honest trade", each);
if (practice) {
  // The same package an AI app starts, spoken to the way an AI app does.
  const server = spawn("node", ["packages/yeti-leash/dist/mcp.js"], { env: { PATH: process.env.PATH, YETI_AGENT_KEY: agent.getSecretKey() } as unknown as NodeJS.ProcessEnv, stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
  let n = 0;
  const say = (method: string, params: object, id?: number) => server.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params, ...(id && { id }) }) + "\n");
  const ask = async (method: string, params: object) => { say(method, params, ++n); return JSON.parse((await lines.next()).value as string).result; };
  await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  say("notifications/initialized", {});
  console.log("MCP tools:", (await ask("tools/list", {})).tools.map((t: { name: string }) => t.name).join(", "));
  for (const [name, args] of [["vault_status", {}], ["get_price", { amount: 20 }], ["trade", { amount: 20 }], ["trade", { amount: 500 }]] as const) {
    const r = await ask("tools/call", { name, arguments: args });
    console.log(`\n${name} ${JSON.stringify(args)}\n  ${r.content[0].text.replaceAll("\n", "\n  ")}`);
    if (r.isError !== (name === "trade" && "amount" in args && args.amount === 500)) process.exitCode = 1;
  }
  console.log();
  server.kill();
}
await asOwner("Owner cuts the agent off", (tx) => leash.cutOff(tx, o));
await asAgent("Agent tries again", each / 10n, market.swap, "EAgentNotActive");
const v = await leash.readVault(client, pass.vault);
console.log(`vault ${v.id}: ${leash.show(v.in, market.in)} and ${leash.show(v.out, market.out)}, used today ${leash.show(v.spentToday, market.in)}`);
await asOwner("Owner takes everything back", (tx) => leash.withdraw(tx, o, v, me));
const { balance } = await client.getBalance({ owner: agent.toSuiAddress() });
const left = BigInt(balance.balance);
console.log(`The agent used ${leash.show(leash.AGENT_START - left, leash.deepbook.in)} of gas `);
await bot.send((tx) => { tx.transferObjects([tx.coin({ balance: left - leash.AGENT_GAS })], me); });
