# yeti-leash

Give an AI agent a spending limit that Sui enforces. This package has two parts: an MCP server for AI apps, and a TypeScript kit for your own code. Sui testnet only. Not audited.

## Connect an AI app

Make a vault at `/app` on the [Yeti Leash site](https://yeti-leash.feranmioladele04.workers.dev/app). It gives you this with your agent's key filled in:

```json
{
  "mcpServers": {
    "yeti-leash": {
      "command": "npx",
      "args": ["-y", "https://yeti-leash.feranmioladele04.workers.dev/yeti-leash.tgz"],
      "env": { "YETI_AGENT_KEY": "suiprivkey…" }
    }
  }
}
```

The AI gets three tools: `vault_status`, `get_price` and `trade`. The server runs on your computer and holds only the agent's key. It doesn't check the limits itself. Sui does.

## Use it in code

```bash
npm install https://yeti-leash.feranmioladele04.workers.dev/yeti-leash.tgz @mysten/sui
```

```ts
import { agentRunner, deepbook } from "yeti-leash";

const agent = agentRunner(client, agentKeypair);
const { digest, refused } = await agent.trade({ market: deepbook, vault, agentCap, amount: 300_000_000n });
if (refused) console.log("Sui cancelled it:", refused.why);
```

Any exchange fits. A `Swap` takes the borrowed coin and returns what it bought:

```ts
const mySwap = (tx, coin) => ({ bought: tx.moveCall({ target: "0x…::dex::swap", arguments: [coin] }) });
await agent.trade({ market, vault, agentCap, amount }, mySwap);
```

Owners have `createVault`, `setLimits`, `cutOff`, `giveAgent` and `withdraw`. Each adds its step to a transaction your wallet signs.
