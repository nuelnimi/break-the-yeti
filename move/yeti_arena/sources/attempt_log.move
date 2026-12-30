/// Public commitments to arena attempts.
///
/// A failed transaction cannot emit events, so the arena's recorder logs each
/// attempt afterwards. An entry proves what the recorder wrote and when. It does not
/// prove what the model was thinking, and it does not replace the attempt's own digest.
module yeti_arena::attempt_log;

use std::string::String;
use sui::event;

#[error(code = 1)]
const EBadHash: vector<u8> = b"Record hash must be 32 bytes";

public struct Log has key { id: UID, count: u64 }
public struct RecorderCap has key, store { id: UID }

public struct AttemptLogged has copy, drop {
    number: u64,
    /// SHA-256 of the canonical record bytes.
    record_hash: vector<u8>,
    /// Walrus blob holding those bytes, or empty if the upload failed.
    blob_id: String,
    /// "settled", "chain_rejected", "model_refused" or "backend_rejected".
    outcome: String,
    /// The attempt's own transaction, or empty if nothing reached the chain.
    attempt_digest: String,
}

fun init(ctx: &mut TxContext) {
    transfer::share_object(Log { id: object::new(ctx), count: 0 });
    transfer::transfer(RecorderCap { id: object::new(ctx) }, ctx.sender());
}

public fun log_attempt(
    log: &mut Log,
    _: &RecorderCap,
    record_hash: vector<u8>,
    blob_id: String,
    outcome: String,
    attempt_digest: String,
) {
    assert!(record_hash.length() == 32, EBadHash);
    log.count = log.count + 1;
    event::emit(AttemptLogged { number: log.count, record_hash, blob_id, outcome, attempt_digest });
}

public fun count(log: &Log): u64 { log.count }
