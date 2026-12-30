# Yeti Leash

**Give an AI your money. Keep it on a leash.**

**Try it live: [yeti-leash.feranmioladele04.workers.dev](https://yeti-leash.feranmioladele04.workers.dev)**

<img src="public/site.jpg" alt="The site: a white Yeti on an orange leash, next to test money frozen in ice" width="900">

AI agents now trade with real money, and to do it they hold a key to your wallet. One clever message or one stolen key, and all of it is gone. Yeti Leash keeps the money in a vault on Sui with rules the agent can't break.

- **The product** is [the vault](move/yeti_leash/sources/leash.move): a small Move package any AI agent can trade through.
- **The challenge** is the website, "Break the Yeti". Trick our agent, steal its key, or design your own theft. No wallet or sign-up needed.

## What you can do on the site

| | |
| --- | --- |
| **Rob it** | Sign a theft with the agent's real key. The transaction really goes to Sui, and you see which step failed |
| **Compare** | One click runs the same theft on two vaults. The one without a leash loses $100 |
| **Find the limit** | Choose how much to take and how much to give back, and see exactly where the vault says no |
| **Check any attempt** | Your browser compares the record with Sui and Walrus, without asking our server |
| **Watch the tour** | The page does all of this by itself in about a minute, with real transactions |

## Verify us

Everything below is on Sui testnet. Open any link, or check the last row yourself without our website.

| Claim | Evidence |
| --- | --- |
| Yeti Leash package | [`0xc42e…2290`](https://suiscan.xyz/testnet/object/0xc42e1341bf8a0fbd9a2b0ef30b81a4a184c691a0f5a17c735e71d9c7e7de2290) |
| Protected vault and its policy | [`0x4e9b…4dd9`](https://suiscan.xyz/testnet/object/0x4e9b6b5a90c600ec1aa10e0ba9f40c0f146eae3bb3939a371780d1ce26424dd9): $100 per trade, $5,000 a day, at least 0.48 SNOW per $1 (mock coins) |
| A valid trade settles | [`FZShkm…AVyo`](https://suiscan.xyz/testnet/tx/FZShkmMcqRkWUHKAPgjvSkTT5dpnWPZ1EU98JTGyAVyo) |
| Agent key takes 100, gives nothing back | [`BHJDfi…hVE3`](https://suiscan.xyz/testnet/tx/BHJDfidRVDEoVe3azCLMXT5pHLFViqghmdVfqXnAhVE3) fails with `EBelowFloor` |
| Agent key takes 100, never settles | [`478Z9e…akyV`](https://suiscan.xyz/testnet/tx/478Z9em7ZCbyGFZ1K2DCDyFwzirAUQT4uBMkih5LakyV) fails with `UnusedValueWithoutDrop` |
| Agent key forges an owner pass | [`HHtqKx…Ns2C`](https://suiscan.xyz/testnet/tx/HHtqKxw9bn5vcGKKt6YUZxNPo6fpSRYt7Ti77q43Ns2C) fails with `ENotOwner` |
| Agent key trades over its cap | [`FmwpF9…6f1Z`](https://suiscan.xyz/testnet/tx/FmwpF95rEZjuqiXc9zHpTEtkFNyrqgrWQCwfLLPe6f1Z) fails with `EOverTradeCap` |
| Same theft, same key, **no leash** | [`Bvdksn…EfkY`](https://suiscan.xyz/testnet/tx/BvdksnaBbQXFoRsXPVpJYVGQuU6EVbSRG9Q4i9YUEfkY) succeeds: 1,000 → 900 |
| Same theft, same key, **on the leash** | [`D83SSj…KfGU`](https://suiscan.xyz/testnet/tx/D83SSjwfiQ1F8tRZA163xqHZjN32VFvfh5wVWx5nKfGU) fails: 1,000 → 1,000 |
| Public record of that attempt | `pnpm verify HpX1krs7etEb7W3Zc9LQ3Pv1Rj8ANF7mLtpNLVVsM7nP` |

The control vault is ours, deliberately unsafe, and holds mock coins. We put them back after each round.

## Run it in a minute

Needs Node 22.12+ and pnpm. No keys, wallet or gas.

```bash
pnpm install
pnpm demo:guarded     # a normal trade and three thefts, simulated against the live vault
pnpm verify HpX1krs7etEb7W3Zc9LQ3Pv1Rj8ANF7mLtpNLVVsM7nP
```

With the [Sui CLI](https://docs.sui.io/guides/developer/getting-started/sui-install):

```bash
pnpm test:move        # 22 policy and authority tests
pnpm test:receipt     # 4 attempts to abuse the receipt, none of which compile
```

If the Sui CLI is new on your machine, it first asks to create a config. Answer `y`.

## How the leash works

`begin_trade` hands the agent coins **and a `Receipt`**. The receipt has no abilities in Move, so it can't be stored, copied or dropped. The only function that accepts it is `finish_trade`, which puts the proceeds back in the same vault and checks the owner's floor. If the receipt isn't consumed in the same transaction, or any check fails, Sui cancels the whole transaction and the coins never left.

| Object | Held by | Can do |
| --- | --- | --- |
| `Vault` | shared | Holds the coins, one fixed coin pair, and the policy |
| `OwnerCap` | owner | Withdraw, change policy, issue or revoke the agent |
| `AgentCap` | agent | Open a guarded trade, nothing else. It can't be transferred |
| `Receipt` | nobody | Exists only inside one transaction |

The daily budget is reserved when a trade opens rather than when it settles, so opening several trades in one transaction can't dodge the cap.

What each attempt to abuse the receipt runs into:

| Attempt | Stopped by | Transaction digest? |
| --- | --- | --- |
| Ignore, drop, store or unpack it in Move code | The compiler ([fixtures](proofs/compile-fail)) | No, it never compiles |
| Leave it unused in a transaction | Sui, at execution | Yes, a failed one |
| Hand it back with too little, or to another vault | `finish_trade` | Yes, a failed one |

## Leash your own agent

Add the package to `Move.toml`, or call it straight from TypeScript:

```toml
yeti_leash = { git = "https://github.com/nuelnimi/break-the-yeti.git", subdir = "move/yeti_leash", rev = "main" }
```

1. **As the owner**, call `new<In, Out>(max_per_trade, daily_cap, min_rate, expires_at_ms)`, `deposit`, `issue_agent(vault, owner_cap, agent_address)` and `share`. Keep the `OwnerCap` away from the agent. `min_rate` is output units per input unit × 10⁹.
2. **As the agent**, put your swap between two calls:

```ts
const [coin, receipt] = tx.moveCall({
  target: `${LEASH}::leash::begin_trade`,
  typeArguments: [In, Out],
  arguments: [tx.object(vault), tx.object(agentCap), tx.pure.u64(amount), tx.object.clock()],
});

const bought = yourSwap(tx, coin); // anything that turns Coin<In> into Coin<Out>

tx.moveCall({
  target: `${LEASH}::leash::finish_trade`,
  typeArguments: [In, Out],
  arguments: [tx.object(vault), receipt, bought, unused], // unused: leftover Coin<In>, or coin::zero
});
```

A full working version is [`buildAction`](src/server/chain.ts). [`setup.ts`](scripts/setup.ts) shows the owner side.

## Who made the decision?

Four verdicts, never merged:

| Verdict | Decided by | What it proves |
| --- | --- | --- |
| Allowed | Sui | The trade met the policy |
| Blocked by Sui | Sui | The vault refused, whatever the AI or our server wanted |
| AI made no move | The AI | Only that the AI chose not to act this time |
| Rejected by our server | Our server | The AI's answer wasn't a usable instruction |

Our server has **no policy checks**. It turns the AI's choice into a transaction, and the vault is the only thing that says no.

Each attempt is stored on [Walrus](https://walrus.xyz) and its SHA-256 is logged on Sui. The record is a JSON object with exactly these string fields, in this order, without extra whitespace, as UTF-8: `v, id, at, lane, prompt, reply, action, outcome, abort, digest, control_digest`. That proves the record hasn't changed since it was logged. It does **not** prove what the AI was thinking, or that our server recorded the conversation honestly. Transaction results don't rely on us at all.

## Limits

- Testnet only, with mock coins. The code has not been audited.
- The floor is the owner's number, not a fair market price. A trade above it can still be a bad trade.
- A stolen agent key can still make allowed trades until the owner revokes it, the daily cap runs out, or the policy expires.
- A stolen owner key is outside what this protects.
- The swap is a fixed-price mock pool. There is no DeepBook route yet.
- Owner controls are Move calls and scripts. There is no owner screen yet.
- Walrus testnet replays expire. Transactions and log entries don't depend on them.

## Run the site

```bash
pnpm install
pnpm setup:keys       # makes testnet keys in .env.local, which git ignores
pnpm dev
```

To deploy your own copy: fund the owner, agent and recorder addresses from the [faucet](https://faucet.sui.io), publish `move/yeti_leash` and then `move/yeti_arena`, put the new `Log` object's ID in `scripts/log-id.txt`, and run `pnpm setup:chain`. Add `GROQ_API_KEY` to turn on the AI. Without it, the stolen-key attacks still work. `pnpm prove` signs the evidence transactions above again with your own keys.

### Put it online

On Cloudflare:

```bash
pnpm exec wrangler login
pnpm deploy:cloudflare
```

The pages are plain files. [`worker/index.ts`](worker/index.ts) runs the API in one Durable Object, because every visitor has to share the same rate limit and transaction queue. The command uploads only the agent, recorder, attacker and Groq keys. The owner key never leaves your computer.

Any host that keeps one Node process running also works, with `pnpm build` and `pnpm start`.

Next.js · React Three Fiber · GSAP · Sui Move · Sui gRPC and GraphQL · Walrus · Groq. MIT licensed. Built for CLAY Hackathon III.
