/// MUST NOT COMPILE: throws the receipt away explicitly.
module receipt_dropped::attack;

use yeti_leash::leash::Receipt;

public fun discard<In, Out>(receipt: Receipt<In, Out>) {
    let _ = receipt;
}
