/// Example: a group's treasury that lets an AI trade, built on Yeti Leash.
///
/// The leash's `OwnerCap` can be stored, so another contract can hold it. Here no
/// single person controls the money: changing the AI's limits takes `needed` of the
/// members, while any one member can cut the AI off at once.
///
/// An example to copy from, not audited code.
module treasury::treasury;

use sui::clock::Clock;
use sui::coin::Coin;
use sui::vec_set::{Self, VecSet};
use yeti_leash::leash::{Self, Vault, OwnerCap, AgentCap};

#[error(code = 1)]
const ENotMember: vector<u8> = b"Only a member can do this";
#[error(code = 2)]
const ENotEnoughVotes: vector<u8> = b"Not enough members have agreed yet";
#[error(code = 3)]
const EBadThreshold: vector<u8> = b"The number of votes needed must be between 1 and the number of members";
#[error(code = 4)]
const ENothingProposed: vector<u8> = b"No new limits have been proposed";

public struct Treasury has key {
    id: UID,
    owner_cap: OwnerCap,
    members: VecSet<address>,
    needed: u64,
    proposal: Option<Limits>,
}

public struct Limits has drop, store {
    max_per_trade: u64,
    daily_cap: u64,
    min_rate: u64,
    expires_at_ms: u64,
    votes: VecSet<address>,
}

/// Puts a vault under the group's control.
public fun open(owner_cap: OwnerCap, members: vector<address>, needed: u64, ctx: &mut TxContext) {
    assert!(needed > 0 && needed <= members.length(), EBadThreshold);
    transfer::share_object(Treasury {
        id: object::new(ctx),
        owner_cap,
        members: vec_set::from_keys(members),
        needed,
        proposal: option::none(),
    });
}

/// Suggests new limits and votes for them. Replaces any earlier suggestion.
public fun propose(
    self: &mut Treasury,
    max_per_trade: u64,
    daily_cap: u64,
    min_rate: u64,
    expires_at_ms: u64,
    ctx: &TxContext,
) {
    self.assert_member(ctx);
    let votes = vec_set::singleton(ctx.sender());
    self.proposal = option::some(Limits { max_per_trade, daily_cap, min_rate, expires_at_ms, votes });
}

public fun agree(self: &mut Treasury, ctx: &TxContext) {
    self.assert_member(ctx);
    assert!(self.proposal.is_some(), ENothingProposed);
    self.proposal.borrow_mut().votes.insert(ctx.sender());
}

/// Applies the suggested limits once enough members agree.
public fun apply<In, Out>(self: &mut Treasury, vault: &mut Vault<In, Out>) {
    assert!(self.proposal.is_some(), ENothingProposed);
    let limits = self.proposal.extract();
    assert!(limits.votes.length() >= self.needed, ENotEnoughVotes);
    vault.set_policy(
        &self.owner_cap,
        limits.max_per_trade,
        limits.daily_cap,
        limits.min_rate,
        limits.expires_at_ms,
    );
}

/// Stopping the AI should never wait for a vote.
public fun cut_off<In, Out>(self: &Treasury, vault: &mut Vault<In, Out>, ctx: &TxContext) {
    self.assert_member(ctx);
    vault.revoke_agent(&self.owner_cap);
}

/// The leash from inside a contract: open a trade, use any exchange, settle.
/// Written as a macro so `$swap` can be any call your contract can make.
public macro fun trade<$In, $Out>(
    $vault: &mut Vault<$In, $Out>,
    $agent: &AgentCap,
    $amount: u64,
    $clock: &Clock,
    $ctx: &mut TxContext,
    $swap: |Coin<$In>, &mut TxContext| -> Coin<$Out>,
) {
    let vault = $vault;
    let ctx = $ctx;
    let (coin, receipt) = leash::begin_trade(vault, $agent, $amount, $clock, ctx);
    let bought = $swap(coin, ctx);
    leash::finish_trade(vault, receipt, bought, sui::coin::zero(ctx));
}

fun assert_member(self: &Treasury, ctx: &TxContext) {
    assert!(self.members.contains(&ctx.sender()), ENotMember);
}
