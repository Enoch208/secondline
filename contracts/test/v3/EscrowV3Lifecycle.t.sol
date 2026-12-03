// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {EscrowV3Fixture} from "./helpers/EscrowV3Fixture.sol";

contract EscrowV3LifecycleTest is EscrowV3Fixture {
    function test_happyPathNative() public {
        uint256 orderId = _activeNative(_amounts(40 ether, 60 ether));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        _submit(orderId, 1, providerA);
        vm.expectEmit(address(escrow));
        emit Events.OrderClosed(orderId, 5);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 1);
        IEscrow.Order memory order = _order(orderId);
        assertEq(uint8(order.status), uint8(IEscrow.OrderStatus.Closed));
        assertEq(order.providerAllocated, 100 ether);
        assertEq(order.remaining, 0);
        assertEq(order.revision, 5);
        assertEq(_claimable(providerA), 100 ether);
        uint256 before = providerA.balance;
        vm.prank(providerA);
        escrow.withdraw(address(0));
        assertEq(providerA.balance - before, 100 ether);
        assertEq(_claimable(providerA), 0);
        assertEq(address(escrow).balance, 0);
        assertEq(escrow.claimableByAsset(address(0)), 0);
        assertEq(escrow.escrowedByAsset(address(0)), 0);
        _assertConserved(orderId);
    }

    function test_withdrawDoesNotChangeRevision() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 1 ether));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        uint64 revision = _order(orderId).revision;
        vm.prank(providerA);
        escrow.withdraw(address(0));
        assertEq(_order(orderId).revision, revision);
    }

    function test_cancelBeforeAcceptanceRefundsEverything() public {
        uint256 orderId = _create(address(0), _amounts(40 ether, 60 ether));
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotCustomer.selector, stranger));
        escrow.cancelUnaccepted(orderId);
        vm.expectEmit(address(escrow));
        emit Events.OrderCancelled(orderId, customer, 100 ether, 1);
        vm.prank(customer);
        escrow.cancelUnaccepted(orderId);
        IEscrow.Order memory order = _order(orderId);
        assertEq(uint8(order.status), uint8(IEscrow.OrderStatus.Cancelled));
        assertEq(order.terminalCount, 2);
        assertEq(order.customerRefundAllocated, 100 ether);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.Refunded));
        assertEq(uint8(_milestone(orderId, 1).status), uint8(Events.MilestoneStatus.Refunded));
        assertEq(_claimable(customer), 100 ether);
        _assertConserved(orderId);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotPendingAcceptance.selector, orderId));
        escrow.acceptOrder(orderId);
    }

    function test_cancelAllowedAfterAcceptanceExpiry() public {
        uint256 orderId = _create(address(0), _amounts(1 ether));
        vm.warp(ACCEPT_BY + 30 days);
        vm.prank(customer);
        escrow.cancelUnaccepted(orderId);
        assertEq(_claimable(customer), 1 ether);
    }

    function test_cancelRejectedAfterAcceptance() public {
        uint256 orderId = _activeNative(_amounts(1 ether));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotPendingAcceptance.selector, orderId));
        escrow.cancelUnaccepted(orderId);
    }

    function test_pendingMilestonesAreNotActionable() public {
        uint256 orderId = _create(address(0), _amounts(1 ether));
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.refundOpen(orderId, 0, 0, 0, "");
    }

    function test_cancelledOrderRejectsEveryAction() public {
        uint256 orderId = _create(address(0), _amounts(1 ether));
        vm.prank(customer);
        escrow.cancelUnaccepted(orderId);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotPendingAcceptance.selector, orderId));
        escrow.cancelUnaccepted(orderId);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.approveMilestone(orderId, 0);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.resolveDispute(orderId, 0, 0, bytes32(0));
    }

    function test_closedOrderRejectsFurtherSettlement() public {
        uint256 orderId = _activeNative(_amounts(1 ether));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.approveMilestone(orderId, 0);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.claimUncontested(orderId, 0);
    }

    function test_terminalMilestoneCannotSettleAgain() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 1 ether));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotSubmitted.selector, 0));
        escrow.approveMilestone(orderId, 0);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotOpen.selector, 0));
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        assertEq(_claimable(providerA), 1 ether);
    }

    function test_withdrawWithZeroCreditReverts() public {
        vm.prank(stranger);
        vm.expectRevert(Errors.NothingToWithdraw.selector);
        escrow.withdraw(address(0));
    }
}
