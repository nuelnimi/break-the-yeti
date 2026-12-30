/// MUST NOT COMPILE: unpacks the receipt outside the module that defines it.
module receipt_forged::attack;

use yeti_leash::leash::Receipt;

public fun unpack<In, Out>(receipt: Receipt<In, Out>) {
    let Receipt { .. } = receipt;
}
