# Yeti Leash

**Give an AI your money. Keep it on a leash.**

**Try it live: [yeti-leash.feranmioladele04.workers.dev](https://yeti-leash.feranmioladele04.workers.dev)**

<img src="public/site.jpg" alt="The site: a white Yeti on an orange leash, next to test money frozen in ice" width="900">

AI agents now trade with real money, and to do it they hold a key to your wallet. One clever message or one stolen key, and all of it is gone. Yeti Leash keeps the money in a vault on Sui with rules the agent can't break.

- **The product** is [the vault](move/yeti_leash/sources/leash.move), a small Move package any AI agent can trade through, and [a page to make your own](https://yeti-leash.feranmioladele04.workers.dev/app).
- **The challenge** is the website, "Break the Yeti". Trick our agent, steal its key, or design your own theft. No wallet or sign-up needed.

## Who it's for

| You | What you get | Start |
| --- | --- | --- |
| **Have a wallet** and want an AI to trade for you | A vault with a budget you set in one sentence, a live record of everything the AI did, and a button that cuts it off | [Make a vault](https://yeti-leash.feranmioladele04.workers.dev/app) |
| **Use an AI app** such as Claude or Cursor | An MCP server that lets it trade from your vault, inside your limits | [Connect it](#connect-an-ai-app) |
| **Build agents or apps** | A TypeScript kit: one call for a leashed trade on DeepBook or any other exchange | [Use the kit](#typescript) |
| **Write smart contracts** or run a DAO | An `OwnerCap` your own contract can hold, with a [group treasury example](examples/treasury/sources/treasury.move) where members vote on the AI's limits | [Build on it](#smart-contracts) |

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
pnpm test:example     # 6 tests of the group treasury contract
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

## Use it yourself

### With a wallet

Open [`/app`](https://yeti-leash.feranmioladele04.workers.dev/app). Any Sui wallet on testnet works. Slush also runs in a browser tab with nothing installed. MetaMask works through its [Sui add-on](https://suisnap.com). With no wallet at all, the page makes a practice one and gives it a little test SUI.

One signature makes the vault, puts the money in and gives the agent its pass. The agent's key is made in your browser and never sent to us.

### Connect an AI app

Your vault page gives you this with the key filled in:

```bash
claude mcp add yeti-leash -e YETI_AGENT_KEY=suiprivkey… -- npx -y https://yeti-leash.feranmioladele04.workers.dev/yeti-leash.tgz
```

The AI gets `vault_status`, `get_price` and `trade`. The server runs on your computer and has no limit checks of its own, so a trade over the limit really is sent, and Sui cancels it.

To point your AI at our Yeti instead:

```bash
claude mcp add --transport http yeti https://yeti-leash.feranmioladele04.workers.dev/mcp
```

### TypeScript

```bash
npm install https://yeti-leash.feranmioladele04.workers.dev/yeti-leash.tgz @mysten/sui
```

```ts
import { agentRunner, deepbook } from "yeti-leash";

const agent = agentRunner(client, agentKeypair);
const { digest, refused } = await agent.trade({ market: deepbook, vault, agentCap, amount: 300_000_000n });
if (refused) console.log("Sui cancelled it:", refused.why);
```

For another exchange, pass your own swap: `(tx, coin) => ({ bought: … })`. The kit is in [`packages/yeti-leash`](packages/yeti-leash).

### Smart contracts

```toml
yeti_leash = { git = "https://github.com/nuelnimi/break-the-yeti.git", subdir = "move/yeti_leash", rev = "main" }
```

```move
let (coin, receipt) = leash::begin_trade(vault, agent_cap, amount, clock, ctx);
let bought = your_exchange::swap(pool, coin, ctx);
leash::finish_trade(vault, receipt, bought, coin::zero(ctx));
```

`OwnerCap` has `store`, so a contract can hold it. In the [treasury example](examples/treasury), changing the AI's limits takes two of three members, and any one of them can cut the AI off.

### Proof that it works on a real exchange

`pnpm prove:product deepbook` lives the whole story on testnet with the kit above. One run, against DeepBook's live DEEP/SUI book:

| Step | Result | Transaction |
| --- | --- | --- |
| Owner makes a vault | Allowed | [`AXFK7YGa…`](https://suiscan.xyz/testnet/tx/AXFK7YGa4nArvwywGdFiMvBescpitT727S64vWYK9UFZ) |
| Agent keeps the money | `EBelowFloor` | [`CjdHGB5d…`](https://suiscan.xyz/testnet/tx/CjdHGB5dFhdBXuDoiHcnAGjxQcv45124r1WG8yEPvS49) |
| Agent takes too much at once | `EOverTradeCap` | [`24nn1FQf…`](https://suiscan.xyz/testnet/tx/24nn1FQfE1U4XfmcS7f7w2aRUy3ZtbzGmngLuty2QgbG) |
| Agent swaps 0.2924 SUI for 11 DEEP | Allowed | [`E6zmHS5R…`](https://suiscan.xyz/testnet/tx/E6zmHS5RybG9m5RorTaTyJZEGbNQeYKZBuxMe8H48C1u) |
| Owner cuts the agent off | Allowed | [`duuqGDbm…`](https://suiscan.xyz/testnet/tx/duuqGDbm1T2ESyu5Cj34x29NgRqvXrdW5WRT3yETYQU) |
| Agent tries again | `EAgentNotActive` | [`HG6MZzav…`](https://suiscan.xyz/testnet/tx/HG6MZzavVFPhtjMsKTdV9XniyLMTpVThdbxKyrNwWz5k) |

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
- The public Yeti and practice money use a fixed-price mock pool. Your own vault can use DeepBook, where testnet has few sellers, so some sizes don't fill.
- The vault page keeps the agent's key in your browser's storage. That is fine for testnet, not for real money.
- A new practice wallet gets its test SUI from us, and the daily supply is small.
- MCP attempts on the public Yeti are recorded without the AI's messages, because we never see them.
- Walrus testnet replays expire. Transactions and log entries don't depend on them.

## Run the site

```bash
pnpm install
pnpm setup:keys       # makes testnet keys in .env.local, which git ignores
pnpm dev
```

To deploy your own copy: fund the owner, agent and recorder addresses from the [faucet](https://faucet.sui.io), publish `move/yeti_leash` and then `move/yeti_arena`, put the new `Log` object's ID in `scripts/log-id.txt`, run `pnpm setup:chain`, then `pnpm tsx scripts/practice.ts` for the practice money. Add `GROQ_API_KEY` to turn on the AI. Without it, the stolen-key attacks still work. `pnpm prove` signs the evidence transactions above again with your own keys.

### Put it online

On Cloudflare:

```bash
pnpm exec wrangler login
pnpm deploy:cloudflare
```

The pages are plain files. [`worker/index.ts`](worker/index.ts) runs the API and the MCP server in one Durable Object, because every visitor has to share the same rate limit and transaction queue. The command uploads only the agent, recorder, attacker and Groq keys. The owner key never leaves your computer.

Any host that keeps one Node process running also works, with `pnpm build` and `pnpm start`.

Next.js · React Three Fiber · GSAP · Sui Move · Sui gRPC and GraphQL · Walrus · Groq. MIT licensed. Built for CLAY Hackathon III.
