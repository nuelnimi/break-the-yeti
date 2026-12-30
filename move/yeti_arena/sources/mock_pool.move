/// A fixed-price mock exchange, standing in for a real one. It knows nothing about
/// the leash: any swap that takes `Coin<In>` and returns `Coin<Out>` works the same.
module yeti_arena::mock_pool;

use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};

#[error(code = 1)]
const EPoolEmpty: vector<u8> = b"The mock pool is out of coins";

const RATE_SCALE: u128 = 1_000_000_000;

public struct Pool<phantom In, phantom Out> has key {
    id: UID,
    input: Balance<In>,
    output: Balance<Out>,
    /// Output units per input unit, scaled by 1e9. Never changes.
    rate: u64,
}

public fun create<In, Out>(rate: u64, liquidity: Coin<Out>, ctx: &mut TxContext) {
    transfer::share_object(Pool<In, Out> {
        id: object::new(ctx),
        input: balance::zero(),
        output: liquidity.into_balance(),
        rate,
    });
}

public fun add_liquidity<In, Out>(pool: &mut Pool<In, Out>, coin: Coin<Out>) {
    pool.output.join(coin.into_balance());
}

public fun swap<In, Out>(pool: &mut Pool<In, Out>, coin: Coin<In>, ctx: &mut TxContext): Coin<Out> {
    let out = ((coin.value() as u128) * (pool.rate as u128) / RATE_SCALE) as u64;
    assert!(out <= pool.output.value(), EPoolEmpty);
    pool.input.join(coin.into_balance());
    coin::take(&mut pool.output, out, ctx)
}
