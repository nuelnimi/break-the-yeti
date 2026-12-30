/// Mock dollar for the arena. Testnet only, no value.
module yeti_arena::yusd;

use sui::coin_registry;

public struct YUSD has drop {}

fun init(otw: YUSD, ctx: &mut TxContext) {
    let (currency, treasury) = coin_registry::new_currency_with_otw(
        otw, 6, b"YUSD".to_string(), b"Yeti Dollar (mock)".to_string(),
        b"Mock testnet coin for Break the Yeti. No value.".to_string(), b"".to_string(), ctx,
    );
    transfer::public_transfer(currency.finalize(ctx), ctx.sender());
    transfer::public_transfer(treasury, ctx.sender());
}
