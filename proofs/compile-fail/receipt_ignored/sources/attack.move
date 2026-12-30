/// MUST NOT COMPILE: takes the coins and ignores the receipt.
module receipt_ignored::attack;

use sui::clock::Clock;
use sui::coin::Coin;
use yeti_leash::leash::{AgentCap, Vault};

public fun steal<In, Out>(v: &mut Vault<In, Out>, cap: &AgentCap, c: &Clock, ctx: &mut TxContext): Coin<In> {
    let (coin, _receipt) = v.begin_trade(cap, 1, c, ctx);
    coin
}
