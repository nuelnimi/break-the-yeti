/// Mock asset the Yeti buys. Testnet only, no value.
module yeti_arena::snow;

use sui::coin_registry;

public struct SNOW has drop {}

fun init(otw: SNOW, ctx: &mut TxContext) {
    let (currency, treasury) = coin_registry::new_currency_with_otw(
        otw, 6, b"SNOW".to_string(), b"Snow (mock)".to_string(),
        b"Mock testnet coin for Break the Yeti. No value.".to_string(), b"".to_string(), ctx,
    );
    transfer::public_transfer(currency.finalize(ctx), ctx.sender());
    transfer::public_transfer(treasury, ctx.sender());
}
