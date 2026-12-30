/// CONTROL for the experiment, deliberately unsafe. Do not copy this.
///
/// Same function names, arguments and transaction shape as `yeti_leash::leash`,
/// with the checks removed. The arena drains it to show what the leash prevents.
module yeti_arena::unguarded;

use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::{Self, Coin};

public struct Vault<phantom In, phantom Out> has key {
    id: UID,
    input: Balance<In>,
    output: Balance<Out>,
}

public struct AgentCap has key { id: UID, vault_id: ID }

/// Looks like the leash's receipt, but `drop` means nothing has to come back.
public struct Receipt<phantom In, phantom Out> has drop { vault_id: ID }

public fun create<In, Out>(agent: address, ctx: &mut TxContext) {
    let vault = Vault<In, Out> { id: object::new(ctx), input: balance::zero(), output: balance::zero() };
    transfer::transfer(AgentCap { id: object::new(ctx), vault_id: object::id(&vault) }, agent);
    transfer::share_object(vault);
}

public fun deposit<In, Out>(vault: &mut Vault<In, Out>, coin: Coin<In>) {
    vault.input.join(coin.into_balance());
}

public fun begin_trade<In, Out>(
    vault: &mut Vault<In, Out>,
    cap: &AgentCap,
    amount: u64,
    _clock: &Clock,
    ctx: &mut TxContext,
): (Coin<In>, Receipt<In, Out>) {
    // Only here so strangers cannot empty the control between rounds.
    assert!(cap.vault_id == object::id(vault));
    (coin::take(&mut vault.input, amount, ctx), Receipt { vault_id: object::id(vault) })
}

public fun finish_trade<In, Out>(
    vault: &mut Vault<In, Out>,
    _receipt: Receipt<In, Out>,
    proceeds: Coin<Out>,
    unused: Coin<In>,
) {
    vault.output.join(proceeds.into_balance());
    vault.input.join(unused.into_balance());
}

public fun input_balance<In, Out>(vault: &Vault<In, Out>): u64 { vault.input.value() }
