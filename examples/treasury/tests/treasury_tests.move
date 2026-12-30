#[test_only]
module treasury::treasury_tests;

use std::unit_test::assert_eq;
use sui::clock;
use sui::coin;
use sui::test_scenario as ts;
use treasury::treasury::{Self, Treasury};
use yeti_leash::leash::{Self, AgentCap, Vault};

public struct USD has drop {}
public struct SNOW has drop {}

const ANN: address = @0xA;
const BEN: address = @0xB;
const CAL: address = @0xC;
const STRANGER: address = @0xD;
const AGENT: address = @0xE;

/// A 2-of-3 treasury with 1,000 inside: 100 a trade, 500 a day, at least 0.5 SNOW each.
fun start(): ts::Scenario {
    let mut s = ts::begin(ANN);
    let (mut vault, cap) = leash::new<USD, SNOW>(100, 500, 500_000_000, 1_000_000, s.ctx());
    vault.deposit(coin::mint_for_testing(1_000, s.ctx()));
    vault.issue_agent(&cap, AGENT, s.ctx());
    vault.share();
    treasury::open(cap, vector[ANN, BEN, CAL], 2, s.ctx());
    s
}

#[test]
fun ai_trades_from_inside_a_contract() {
    let mut s = start();
    s.next_tx(AGENT);
    let mut vault = s.take_shared<Vault<USD, SNOW>>();
    let cap = s.take_from_sender<AgentCap>();
    let clock = clock::create_for_testing(s.ctx());
    treasury::trade!(&mut vault, &cap, 100, &clock, s.ctx(), |coin, ctx| {
        coin.burn_for_testing();
        coin::mint_for_testing<SNOW>(50, ctx)
    });
    assert_eq!(vault.input_balance(), 900);
    assert_eq!(vault.output_balance(), 50);
    clock.destroy_for_testing();
    s.return_to_sender(cap);
    ts::return_shared(vault);
    s.end();
}

#[test, expected_failure(abort_code = leash::EBelowFloor)]
fun a_bad_swap_is_cancelled() {
    let mut s = start();
    s.next_tx(AGENT);
    let mut vault = s.take_shared<Vault<USD, SNOW>>();
    let cap = s.take_from_sender<AgentCap>();
    let clock = clock::create_for_testing(s.ctx());
    treasury::trade!(&mut vault, &cap, 100, &clock, s.ctx(), |coin, ctx| {
        coin.burn_for_testing();
        coin::mint_for_testing<SNOW>(49, ctx)
    });
    abort
}

#[test]
fun two_members_change_the_limits() {
    let mut s = start();
    s.next_tx(ANN);
    let mut t = s.take_shared<Treasury>();
    let mut vault = s.take_shared<Vault<USD, SNOW>>();
    t.propose(10, 50, 500_000_000, 1_000_000, s.ctx());
    s.next_tx(BEN);
    t.agree(s.ctx());
    t.apply(&mut vault);
    assert_eq!(vault.policy().max_per_trade(), 10);
    ts::return_shared(t);
    ts::return_shared(vault);
    s.end();
}

#[test, expected_failure(abort_code = treasury::ENotEnoughVotes)]
fun one_member_cannot() {
    let mut s = start();
    s.next_tx(ANN);
    let mut t = s.take_shared<Treasury>();
    let mut vault = s.take_shared<Vault<USD, SNOW>>();
    t.propose(1_000, 1_000, 1, 1_000_000, s.ctx());
    t.apply(&mut vault);
    abort
}

#[test, expected_failure(abort_code = treasury::ENotMember)]
fun a_stranger_cannot_vote() {
    let mut s = start();
    s.next_tx(STRANGER);
    let mut t = s.take_shared<Treasury>();
    t.propose(1_000, 1_000, 1, 1_000_000, s.ctx());
    abort
}

#[test]
fun any_member_cuts_the_ai_off() {
    let mut s = start();
    s.next_tx(CAL);
    let t = s.take_shared<Treasury>();
    let mut vault = s.take_shared<Vault<USD, SNOW>>();
    t.cut_off(&mut vault, s.ctx());
    assert!(vault.active_agent().is_none());
    ts::return_shared(t);
    ts::return_shared(vault);
    s.end();
}
