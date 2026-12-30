/// MUST NOT COMPILE: parks the receipt in an object to "repay later".
module receipt_stored::attack;

use yeti_leash::leash::Receipt;

public struct Later<phantom In, phantom Out> has key {
    id: UID,
    receipt: Receipt<In, Out>,
}

public fun park<In, Out>(receipt: Receipt<In, Out>, ctx: &mut TxContext) {
    transfer::transfer(Later { id: object::new(ctx), receipt }, ctx.sender());
}
