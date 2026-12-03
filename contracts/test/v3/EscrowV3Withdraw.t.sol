// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {RejectingReceiver} from "../mocks/Accounts.sol";
import {ReentrantRecipientV3} from "./mocks/AccountsV3.sol";
import {BurnableToken} from "./mocks/TokenMocksV3.sol";
import {EscrowV3Fixture} from "./helpers/EscrowV3Fixture.sol";

contract EscrowV3WithdrawTest is EscrowV3Fixture {
    function test_withdrawToSendsWholeCredit() public {
        _settledOn(escrow, address(0), 4 ether, providerA);
        _settledOn(escrow, address(token), 7e6, providerA);
        vm.startPrank(providerA);
        escrow.withdrawTo(address(0), stranger);
        escrow.withdrawTo(address(token), stranger);
        vm.stopPrank();
        assertEq(stranger.balance, 4 ether);
        assertEq(token.balanceOf(stranger), 7e6);
        assertEq(_claimable(providerA), 0);
        assertEq(escrow.claimable(address(token), providerA), 0);
        assertEq(escrow.claimableByAsset(address(0)), 0);
        assertEq(escrow.claimableByAsset(address(token)), 0);
    }

    function test_withdrawToRejectsZeroRecipient() public {
        _settledOn(escrow, address(0), 4 ether, providerA);
        vm.prank(providerA);
        vm.expectRevert(Errors.InvalidRecipient.selector);
        escrow.withdrawTo(address(0), address(0));
        assertEq(_claimable(providerA), 4 ether);
    }

    function test_withdrawToRejectsTheEscrowItself() public {
        _settledOn(escrow, address(0), 4 ether, providerA);
        _settledOn(escrow, address(token), 7e6, providerA);
        vm.startPrank(providerA);
        vm.expectRevert(Errors.InvalidRecipient.selector);
        escrow.withdrawTo(address(0), address(escrow));
        vm.expectRevert(Errors.InvalidRecipient.selector);
        escrow.withdrawTo(address(token), address(escrow));
        vm.stopPrank();
        assertEq(_claimable(providerA), 4 ether);
        assertEq(escrow.claimable(address(token), providerA), 7e6);
    }

    function test_withdrawToWithoutCreditReverts() public {
        vm.prank(providerA);
        vm.expectRevert(Errors.NothingToWithdraw.selector);
        escrow.withdrawTo(address(0), stranger);
    }

    function test_withdrawIsWithdrawToSelf() public {
        _settledOn(escrow, address(0), 4 ether, providerA);
        vm.expectEmit(address(escrow));
        emit Events.Withdrawn(providerA, providerA, address(0), 4 ether);
        vm.prank(providerA);
        escrow.withdraw(address(0));
        assertEq(providerA.balance, 4 ether);
        _settledOn(escrow, address(0), 2 ether, providerA);
        vm.expectEmit(address(escrow));
        emit Events.Withdrawn(providerA, stranger, address(0), 2 ether);
        vm.prank(providerA);
        escrow.withdrawTo(address(0), stranger);
    }

    function test_withdrawToBlocksReentry() public {
        ReentrantRecipientV3 attacker = new ReentrantRecipientV3(escrow, stranger, address(token));
        _settledOn(escrow, address(0), 3 ether, address(attacker));
        _settledOn(escrow, address(token), 5e6, address(attacker));
        attacker.pullTo(address(attacker));
        assertEq(address(attacker).balance, 3 ether);
        assertEq(attacker.receivedCount(), 1);
        assertTrue(attacker.reentryAttempted());
        assertFalse(attacker.reentrySucceeded());
        assertEq(
            attacker.reentryRevert(), abi.encodeWithSelector(ReentrancyGuard.ReentrancyGuardReentrantCall.selector)
        );
        assertEq(escrow.claimable(address(token), address(attacker)), 5e6);
        assertEq(token.balanceOf(stranger), 0);
    }

    function test_withdrawBlocksReentryWithAnotherAsset() public {
        ReentrantRecipientV3 attacker = new ReentrantRecipientV3(escrow, stranger, address(token));
        _settledOn(escrow, address(0), 3 ether, address(attacker));
        _settledOn(escrow, address(token), 5e6, address(attacker));
        attacker.pull(address(0));
        assertEq(address(attacker).balance, 3 ether);
        assertTrue(attacker.reentryAttempted());
        assertFalse(attacker.reentrySucceeded());
        assertEq(
            attacker.reentryRevert(), abi.encodeWithSelector(ReentrancyGuard.ReentrancyGuardReentrantCall.selector)
        );
        assertEq(escrow.claimable(address(token), address(attacker)), 5e6);
        assertEq(token.balanceOf(stranger), 0);
    }

    function test_rejectingRecipientKeepsCredit() public {
        RejectingReceiver receiver = new RejectingReceiver();
        _settledOn(escrow, address(0), 2 ether, providerA);
        vm.prank(providerA);
        vm.expectRevert(Errors.NativeTransferFailed.selector);
        escrow.withdrawTo(address(0), address(receiver));
        assertEq(_claimable(providerA), 2 ether);
        assertEq(escrow.claimableByAsset(address(0)), 2 ether);
        vm.prank(providerA);
        escrow.withdrawTo(address(0), stranger);
        assertEq(stranger.balance, 2 ether);
    }

    function test_shortfallZeroWhenSolvent() public {
        assertEq(escrow.shortfall(address(0)), 0);
        assertEq(escrow.shortfall(address(token)), 0);
        _activeNative(_amounts(4 ether));
        _active(address(token), _amounts(7e6));
        assertEq(escrow.shortfall(address(0)), 0);
        assertEq(escrow.shortfall(address(token)), 0);
        vm.deal(address(escrow), address(escrow).balance + 1 ether);
        assertEq(escrow.shortfall(address(0)), 0);
    }

    function test_shortfallReportsIssuerBurn() public {
        BurnableToken burnable = new BurnableToken();
        SecondlineEscrowV3 target =
            new SecondlineEscrowV3(address(burnable), NATIVE_CAP, TOKEN_CAP, REVIEW, GRACE, RESOLUTION);
        burnable.mint(customer, 10e6);
        vm.prank(customer);
        burnable.approve(address(target), 10e6);
        _settledOn(target, address(burnable), 4e6, providerA);
        _settledOn(target, address(burnable), 6e6, providerB);
        uint256 credits =
            target.claimable(address(burnable), providerA) + target.claimable(address(burnable), providerB);
        uint256 total = target.claimableByAsset(address(burnable));
        burnable.burn(address(target), 1);
        assertEq(target.shortfall(address(burnable)), 1);
        assertEq(
            target.claimable(address(burnable), providerA) + target.claimable(address(burnable), providerB), credits
        );
        assertEq(target.claimableByAsset(address(burnable)), total);
        assertEq(target.escrowedByAsset(address(burnable)), 0);
    }

    function test_shortfallCountsEscrowedFunds() public {
        BurnableToken burnable = new BurnableToken();
        SecondlineEscrowV3 target =
            new SecondlineEscrowV3(address(burnable), NATIVE_CAP, TOKEN_CAP, REVIEW, GRACE, RESOLUTION);
        burnable.mint(customer, 10e6);
        vm.startPrank(customer);
        burnable.approve(address(target), 10e6);
        IEscrow.OrderInput memory input = _input(address(burnable), _amounts(10e6));
        uint256 orderId = target.createOrder(input);
        vm.stopPrank();
        vm.prank(providerA);
        target.acceptOrder(orderId);
        assertEq(target.escrowedByAsset(address(burnable)), 10e6);
        assertEq(target.shortfall(address(burnable)), 0);
        burnable.burn(address(target), 1);
        assertEq(target.shortfall(address(burnable)), 1);
    }

    function test_shortfallZeroForUnsupportedAsset() public view {
        assertEq(escrow.shortfall(address(0xdead)), 0);
        assertEq(escrow.shortfall(address(escrow)), 0);
    }
}
