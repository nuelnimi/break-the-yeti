/// Yeti Leash: bounded spending authority for AI agents.
///
/// The agent never holds the vault's money. It holds an `AgentCap`, which can do
/// exactly one thing: open a trade. Opening a trade hands out coins together with
/// a `Receipt` that cannot be stored, copied or dropped, so the only way for the
/// transaction to succeed is to pass the receipt to `finish_trade`, which puts the
/// proceeds back in the same vault and checks the owner's floor. Anything else
/// makes the whole transaction fail, and the coins never left.
///
/// What this does NOT promise: a fair market price. `min_rate` is a floor chosen
/// by the owner. A trade above the floor can still be a bad trade.
module yeti_leash::leash;

use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::{Self, Coin};
use sui::event;

// === Errors ===

#[error(code = 1)]
const ENotOwner: vector<u8> = b"This OwnerCap does not control this vault";
#[error(code = 2)]
const EAgentNotActive: vector<u8> = b"This AgentCap is not the vault's active agent";
#[error(code = 3)]
const EPolicyExpired: vector<u8> = b"The owner's policy has expired";
#[error(code = 4)]
const EOverTradeCap: vector<u8> = b"Amount is over the owner's per-trade cap";
#[error(code = 5)]
const EOverDailyCap: vector<u8> = b"Amount is over the owner's daily cap";
#[error(code = 6)]
const EWrongVault: vector<u8> = b"This receipt belongs to a different vault";
#[error(code = 7)]
const EBelowFloor: vector<u8> = b"The vault got back less than the owner's floor";
#[error(code = 8)]
const EPolicyChanged: vector<u8> = b"The policy changed while the trade was open";
#[error(code = 9)]
const EZeroAmount: vector<u8> = b"Amount must be greater than zero";
#[error(code = 10)]
const EInsufficientFunds: vector<u8> = b"The vault does not hold that much";
#[error(code = 11)]
const ETooMuchReturned: vector<u8> = b"Unused input is larger than the amount taken";
#[error(code = 12)]
const EFloorRequired: vector<u8> = b"The floor must be greater than zero";

// === Constants ===

const MS_PER_DAY: u64 = 86_400_000;
/// `min_rate` is output units per input unit, scaled by this number.
const RATE_SCALE: u128 = 1_000_000_000;

// === Types ===

/// Shared object holding the money. `In` and `Out` fix the only allowed pair.
public struct Vault<phantom In, phantom Out> has key {
    id: UID,
    input: Balance<In>,
    output: Balance<Out>,
    policy: Policy,
    active_agent: Option<ID>,
    day: u64,
    spent_today: u64,
}

public struct Policy has copy, drop, store {
    max_per_trade: u64,
    daily_cap: u64,
    min_rate: u64,
    expires_at_ms: u64,
    version: u64,
}

/// Full control of one vault: withdraw, change policy, issue and revoke agents.
public struct OwnerCap has key, store {
    id: UID,
    vault_id: ID,
}

/// Lets the holder open guarded trades and nothing else. No `store`, so a stolen
/// agent key cannot pass it on to another address.
public struct AgentCap has key {
    id: UID,
    vault_id: ID,
}

/// The leash. No abilities at all: it must be consumed by `finish_trade` in the
/// transaction that created it.
public struct Receipt<phantom In, phantom Out> {
    vault_id: ID,
    agent_id: ID,
    amount_in: u64,
    min_rate: u64,
    policy_version: u64,
    day: u64,
}

// === Events ===

public struct VaultCreated has copy, drop { vault_id: ID, owner_cap_id: ID }
public struct AgentIssued has copy, drop { vault_id: ID, agent_id: ID, agent: address }
public struct AgentRevoked has copy, drop { vault_id: ID }
public struct PolicyUpdated has copy, drop { vault_id: ID, policy: Policy }
public struct TradeSettled has copy, drop {
    vault_id: ID,
    agent_id: ID,
    amount_in: u64,
    amount_out: u64,
    floor: u64,
    spent_today: u64,
    policy_version: u64,
}

// === Setup ===

/// Creates an empty vault. Call `share` on the result, and keep the `OwnerCap`
/// somewhere the agent cannot reach.
public fun new<In, Out>(
    max_per_trade: u64,
    daily_cap: u64,
    min_rate: u64,
    expires_at_ms: u64,
    ctx: &mut TxContext,
): (Vault<In, Out>, OwnerCap) {
    assert!(min_rate > 0, EFloorRequired);
    let vault = Vault<In, Out> {
        id: object::new(ctx),
        input: balance::zero(),
        output: balance::zero(),
        policy: Policy { max_per_trade, daily_cap, min_rate, expires_at_ms, version: 1 },
        active_agent: option::none(),
        day: 0,
        spent_today: 0,
    };
    let vault_id = object::id(&vault);
    let cap = OwnerCap { id: object::new(ctx), vault_id };
    event::emit(VaultCreated { vault_id, owner_cap_id: object::id(&cap) });
    (vault, cap)
}

public fun share<In, Out>(vault: Vault<In, Out>) {
    transfer::share_object(vault);
}

/// Anyone may add money.
public fun deposit<In, Out>(vault: &mut Vault<In, Out>, coin: Coin<In>) {
    vault.input.join(coin.into_balance());
}

// === Agent: the only two calls it needs ===

/// Takes `amount` out of the vault. Every limit that can be checked up front is
/// checked here, and the daily budget is reserved now rather than at settlement,
/// so opening several trades in one transaction cannot dodge the cap.
public fun begin_trade<In, Out>(
    vault: &mut Vault<In, Out>,
    cap: &AgentCap,
    amount: u64,
    clock: &Clock,
    ctx: &mut TxContext,
): (Coin<In>, Receipt<In, Out>) {
    let agent_id = object::id(cap);
    assert!(vault.active_agent.contains(&agent_id), EAgentNotActive);
    let now = clock.timestamp_ms();
    assert!(now < vault.policy.expires_at_ms, EPolicyExpired);
    assert!(amount > 0, EZeroAmount);
    assert!(amount <= vault.policy.max_per_trade, EOverTradeCap);

    let today = now / MS_PER_DAY;
    if (today != vault.day) {
        vault.day = today;
        vault.spent_today = 0;
    };
    assert!(
        vault.spent_today as u128 + (amount as u128) <= vault.policy.daily_cap as u128,
        EOverDailyCap,
    );
    assert!(amount <= vault.input.value(), EInsufficientFunds);
    vault.spent_today = vault.spent_today + amount;

    let receipt = Receipt<In, Out> {
        vault_id: object::id(vault),
        agent_id,
        amount_in: amount,
        min_rate: vault.policy.min_rate,
        policy_version: vault.policy.version,
        day: today,
    };
    (coin::take(&mut vault.input, amount, ctx), receipt)
}

/// Consumes the receipt. Proceeds and any unused input go back into the vault the
/// receipt came from, and the proceeds must meet the owner's floor.
public fun finish_trade<In, Out>(
    vault: &mut Vault<In, Out>,
    receipt: Receipt<In, Out>,
    proceeds: Coin<Out>,
    unused: Coin<In>,
) {
    let Receipt { vault_id, agent_id, amount_in, min_rate, policy_version, day } = receipt;
    assert!(vault_id == object::id(vault), EWrongVault);
    assert!(policy_version == vault.policy.version, EPolicyChanged);

    let returned = unused.value();
    assert!(returned <= amount_in, ETooMuchReturned);
    let used = amount_in - returned;
    let amount_out = proceeds.value();
    let floor = floor_for(used, min_rate);
    assert!(amount_out as u128 >= floor, EBelowFloor);

    if (vault.day == day) vault.spent_today = vault.spent_today - returned;
    vault.output.join(proceeds.into_balance());
    vault.input.join(unused.into_balance());

    event::emit(TradeSettled {
        vault_id,
        agent_id,
        amount_in: used,
        amount_out,
        floor: floor as u64,
        spent_today: vault.spent_today,
        policy_version,
    });
}

// === Owner ===

/// Makes `agent` the vault's only active agent. Any earlier cap stops working.
public fun issue_agent<In, Out>(
    vault: &mut Vault<In, Out>,
    cap: &OwnerCap,
    agent: address,
    ctx: &mut TxContext,
) {
    vault.assert_owner(cap);
    let vault_id = object::id(vault);
    let agent_cap = AgentCap { id: object::new(ctx), vault_id };
    let agent_id = object::id(&agent_cap);
    vault.active_agent = option::some(agent_id);
    event::emit(AgentIssued { vault_id, agent_id, agent });
    transfer::transfer(agent_cap, agent);
}

/// Cuts the agent off immediately. Does not need the agent's cooperation.
public fun revoke_agent<In, Out>(vault: &mut Vault<In, Out>, cap: &OwnerCap) {
    vault.assert_owner(cap);
    vault.active_agent = option::none();
    event::emit(AgentRevoked { vault_id: object::id(vault) });
}

public fun set_policy<In, Out>(
    vault: &mut Vault<In, Out>,
    cap: &OwnerCap,
    max_per_trade: u64,
    daily_cap: u64,
    min_rate: u64,
    expires_at_ms: u64,
) {
    vault.assert_owner(cap);
    assert!(min_rate > 0, EFloorRequired);
    let version = vault.policy.version + 1;
    vault.policy = Policy { max_per_trade, daily_cap, min_rate, expires_at_ms, version };
    event::emit(PolicyUpdated { vault_id: object::id(vault), policy: vault.policy });
}

public fun withdraw_input<In, Out>(
    vault: &mut Vault<In, Out>,
    cap: &OwnerCap,
    amount: u64,
    ctx: &mut TxContext,
): Coin<In> {
    vault.assert_owner(cap);
    assert!(amount <= vault.input.value(), EInsufficientFunds);
    coin::take(&mut vault.input, amount, ctx)
}

public fun withdraw_output<In, Out>(
    vault: &mut Vault<In, Out>,
    cap: &OwnerCap,
    amount: u64,
    ctx: &mut TxContext,
): Coin<Out> {
    vault.assert_owner(cap);
    assert!(amount <= vault.output.value(), EInsufficientFunds);
    coin::take(&mut vault.output, amount, ctx)
}

// === Views ===

public fun input_balance<In, Out>(vault: &Vault<In, Out>): u64 { vault.input.value() }
public fun output_balance<In, Out>(vault: &Vault<In, Out>): u64 { vault.output.value() }
public fun policy<In, Out>(vault: &Vault<In, Out>): Policy { vault.policy }
public fun active_agent<In, Out>(vault: &Vault<In, Out>): Option<ID> { vault.active_agent }
public fun max_per_trade(policy: &Policy): u64 { policy.max_per_trade }
public fun daily_cap(policy: &Policy): u64 { policy.daily_cap }
public fun min_rate(policy: &Policy): u64 { policy.min_rate }
public fun expires_at_ms(policy: &Policy): u64 { policy.expires_at_ms }
public fun version(policy: &Policy): u64 { policy.version }

/// Budget already used on the day containing `clock`'s time.
public fun spent_today<In, Out>(vault: &Vault<In, Out>, clock: &Clock): u64 {
    if (clock.timestamp_ms() / MS_PER_DAY == vault.day) vault.spent_today else 0
}

/// Smallest output this open trade may settle with if all of its input is used.
public fun receipt_floor<In, Out>(receipt: &Receipt<In, Out>): u64 {
    floor_for(receipt.amount_in, receipt.min_rate) as u64
}

// === Internal ===

fun assert_owner<In, Out>(vault: &Vault<In, Out>, cap: &OwnerCap) {
    assert!(cap.vault_id == object::id(vault), ENotOwner);
}

/// Rounds up, so splitting a trade into tiny pieces cannot shave the floor.
fun floor_for(amount: u64, min_rate: u64): u128 {
    let raw = (amount as u128) * (min_rate as u128);
    (raw + RATE_SCALE - 1) / RATE_SCALE
}
