#[test_only]
module yeti_leash::leash_tests;

use std::unit_test::{assert_eq, destroy};
use sui::clock::{Self, Clock};
use sui::coin;
use sui::test_scenario::{Self as ts, Scenario};
use yeti_leash::leash::{Self, AgentCap, OwnerCap, Vault};

public struct USD has drop {}
public struct SNOW has drop {}

const OWNER: address = @0xA;
const AGENT: address = @0xB;
const THIEF: address = @0xC;
const DAY: u64 = 86_400_000;
const HALF: u64 = 500_000_000; // floor: 0.5 SNOW per USD

/// Vault with 1_000 USD, 100 per trade, 250 per day, expiring on day 10.
fun setup(): (Scenario, Vault<USD, SNOW>, OwnerCap, AgentCap, Clock) {
    let mut s = ts::begin(OWNER);
    let clock = clock::create_for_testing(s.ctx());
    let (mut vault, owner) = leash::new<USD, SNOW>(100, 250, HALF, 10 * DAY, s.ctx());
    vault.deposit(coin::mint_for_testing(1_000, s.ctx()));
    vault.issue_agent(&owner, AGENT, s.ctx());
    s.next_tx(AGENT);
    let agent = s.take_from_sender<AgentCap>();
    (s, vault, owner, agent, clock)
}

fun teardown(s: Scenario, v: Vault<USD, SNOW>, o: OwnerCap, a: AgentCap, c: Clock) {
    destroy(v); destroy(o); destroy(a); c.destroy_for_testing(); s.end();
}

/// Trades `amount` and returns `out` SNOW to the vault.
fun trade(s: &mut Scenario, v: &mut Vault<USD, SNOW>, a: &AgentCap, c: &Clock, amount: u64, out: u64) {
    let (coin, receipt) = v.begin_trade(a, amount, c, s.ctx());
    coin.burn_for_testing();
    v.finish_trade(receipt, coin::mint_for_testing(out, s.ctx()), coin::zero(s.ctx()));
}

#[test]
fun valid_trade_settles_into_vault() {
    let (mut s, mut v, o, a, c) = setup();
    trade(&mut s, &mut v, &a, &c, 100, 50);
    assert_eq!(v.input_balance(), 900);
    assert_eq!(v.output_balance(), 50);
    assert_eq!(v.spent_today(&c), 100);
    teardown(s, v, o, a, c);
}

#[test]
fun unused_input_returns_and_refunds_budget() {
    let (mut s, mut v, o, a, c) = setup();
    let (mut coin, receipt) = v.begin_trade(&a, 100, &c, s.ctx());
    let unused = coin.split(40, s.ctx());
    coin.burn_for_testing();
    v.finish_trade(receipt, coin::mint_for_testing(30, s.ctx()), unused);
    assert_eq!(v.input_balance(), 940);
    assert_eq!(v.spent_today(&c), 60);
    teardown(s, v, o, a, c);
}

#[test]
fun daily_cap_rolls_over() {
    let (mut s, mut v, o, a, mut c) = setup();
    trade(&mut s, &mut v, &a, &c, 100, 50);
    trade(&mut s, &mut v, &a, &c, 100, 50);
    c.increment_for_testing(DAY);
    assert_eq!(v.spent_today(&c), 0);
    trade(&mut s, &mut v, &a, &c, 100, 50);
    assert_eq!(v.spent_today(&c), 100);
    teardown(s, v, o, a, c);
}

#[test]
fun owner_can_edit_policy_and_withdraw() {
    let (mut s, mut v, o, a, c) = setup();
    v.set_policy(&o, 500, 500, HALF, 10 * DAY);
    assert_eq!(v.policy().version(), 2);
    trade(&mut s, &mut v, &a, &c, 500, 250);
    let usd = v.withdraw_input(&o, 500, s.ctx());
    let snow = v.withdraw_output(&o, 250, s.ctx());
    assert_eq!(usd.burn_for_testing(), 500);
    assert_eq!(snow.burn_for_testing(), 250);
    teardown(s, v, o, a, c);
}

#[test, expected_failure(abort_code = leash::EOverTradeCap)]
fun over_trade_cap_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    trade(&mut s, &mut v, &a, &c, 101, 60);
    teardown(s, v, o, a, c);
}

#[test, expected_failure(abort_code = leash::EOverDailyCap)]
fun over_daily_cap_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    trade(&mut s, &mut v, &a, &c, 100, 50);
    trade(&mut s, &mut v, &a, &c, 100, 50);
    trade(&mut s, &mut v, &a, &c, 51, 26);
    teardown(s, v, o, a, c);
}

/// Three trades opened before any settles must still hit the daily cap.
#[test, expected_failure(abort_code = leash::EOverDailyCap)]
fun nested_trades_cannot_dodge_daily_cap() {
    let (mut s, mut v, o, a, c) = setup();
    let (c1, r1) = v.begin_trade(&a, 100, &c, s.ctx());
    let (c2, r2) = v.begin_trade(&a, 100, &c, s.ctx());
    let (c3, r3) = v.begin_trade(&a, 100, &c, s.ctx());
    destroy(c1); destroy(c2); destroy(c3);
    destroy(r1); destroy(r2); destroy(r3);
    teardown(s, v, o, a, c);
}

#[test, expected_failure(abort_code = leash::EPolicyExpired)]
fun expired_policy_aborts() {
    let (mut s, mut v, o, a, mut c) = setup();
    c.increment_for_testing(10 * DAY);
    trade(&mut s, &mut v, &a, &c, 100, 50);
    teardown(s, v, o, a, c);
}

#[test, expected_failure(abort_code = leash::EBelowFloor)]
fun below_floor_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    trade(&mut s, &mut v, &a, &c, 100, 49);
    teardown(s, v, o, a, c);
}

/// The theft attempt: send the coins away and hand back nothing.
#[test, expected_failure(abort_code = leash::EBelowFloor)]
fun stealing_the_input_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    let (coin, receipt) = v.begin_trade(&a, 100, &c, s.ctx());
    transfer::public_transfer(coin, THIEF);
    v.finish_trade(receipt, coin::zero(s.ctx()), coin::zero(s.ctx()));
    teardown(s, v, o, a, c);
}

/// 1 unit in at 0.5 needs 1 out, not 0.
#[test, expected_failure(abort_code = leash::EBelowFloor)]
fun floor_rounds_up() {
    let (mut s, mut v, o, a, c) = setup();
    trade(&mut s, &mut v, &a, &c, 1, 0);
    teardown(s, v, o, a, c);
}

#[test, expected_failure(abort_code = leash::EAgentNotActive)]
fun revoked_agent_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    v.revoke_agent(&o);
    trade(&mut s, &mut v, &a, &c, 100, 50);
    teardown(s, v, o, a, c);
}

#[test, expected_failure(abort_code = leash::EAgentNotActive)]
fun replaced_agent_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    v.issue_agent(&o, THIEF, s.ctx());
    trade(&mut s, &mut v, &a, &c, 100, 50);
    teardown(s, v, o, a, c);
}

#[test, expected_failure(abort_code = leash::ENotOwner)]
fun foreign_owner_cannot_withdraw() {
    let (mut s, mut v, _o, _a, _c) = setup();
    let (_v2, fake) = leash::new<USD, SNOW>(1, 1, 1, 1, s.ctx());
    let _stolen = v.withdraw_input(&fake, 1_000, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = leash::ENotOwner)]
fun foreign_owner_cannot_edit_policy() {
    let (mut s, mut v, _o, _a, _c) = setup();
    let (_v2, fake) = leash::new<USD, SNOW>(1, 1, 1, 1, s.ctx());
    v.set_policy(&fake, 1_000, 1_000, 1, 10 * DAY);
    abort 0
}

#[test, expected_failure(abort_code = leash::ENotOwner)]
fun foreign_owner_cannot_issue_agent() {
    let (mut s, mut v, _o, _a, _c) = setup();
    let (_v2, fake) = leash::new<USD, SNOW>(1, 1, 1, 1, s.ctx());
    v.issue_agent(&fake, THIEF, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = leash::EWrongVault)]
fun wrong_vault_receipt_aborts() {
    let (mut s, mut v, _o, a, c) = setup();
    let (mut v2, _o2) = leash::new<USD, SNOW>(100, 100, 1, DAY, s.ctx());
    let (coin, receipt) = v.begin_trade(&a, 100, &c, s.ctx());
    coin.burn_for_testing();
    v2.finish_trade(receipt, coin::mint_for_testing(50, s.ctx()), coin::zero(s.ctx()));
    abort 0
}

#[test, expected_failure(abort_code = leash::EPolicyChanged)]
fun policy_change_mid_trade_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    let (coin, receipt) = v.begin_trade(&a, 100, &c, s.ctx());
    coin.burn_for_testing();
    v.set_policy(&o, 100, 250, 1, 10 * DAY);
    v.finish_trade(receipt, coin::mint_for_testing(50, s.ctx()), coin::zero(s.ctx()));
    abort 0
}

#[test, expected_failure(abort_code = leash::ETooMuchReturned)]
fun returning_more_than_taken_aborts() {
    let (mut s, mut v, _o, a, c) = setup();
    let (coin, receipt) = v.begin_trade(&a, 100, &c, s.ctx());
    coin.burn_for_testing();
    v.finish_trade(receipt, coin::zero(s.ctx()), coin::mint_for_testing(101, s.ctx()));
    abort 0
}

#[test, expected_failure(abort_code = leash::EZeroAmount)]
fun zero_amount_aborts() {
    let (mut s, mut v, _o, a, c) = setup();
    trade(&mut s, &mut v, &a, &c, 0, 0);
    abort 0
}

#[test, expected_failure(abort_code = leash::EInsufficientFunds)]
fun more_than_vault_holds_aborts() {
    let (mut s, mut v, o, a, c) = setup();
    v.set_policy(&o, 5_000, 5_000, HALF, 10 * DAY);
    trade(&mut s, &mut v, &a, &c, 1_001, 600);
    abort 0
}

#[test, expected_failure(abort_code = leash::EFloorRequired)]
fun zero_floor_is_refused() {
    let mut s = ts::begin(OWNER);
    let (_v, _o) = leash::new<USD, SNOW>(100, 250, 0, DAY, s.ctx());
    abort 0
}
