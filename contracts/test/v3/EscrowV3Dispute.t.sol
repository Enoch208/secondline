// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3DisputeTest is SigningV3Fixture {
    function _disputed(uint256 amount) private returns (uint256 orderId) {
        orderId = _activeNative(_amounts(amount, 1 ether));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
    }

    function test_resolverSplitAllocatesBothSides() public {
        uint256 orderId = _disputed(10 ether);
        vm.expectEmit(address(escrow));
        emit Events.MilestoneSettled(
            orderId, 0, providerA, 7 ether, 3 ether, Events.MilestoneStatus.SplitSettled, keccak256("ruling"), 4
        );
        vm.prank(resolver);
        escrow.resolveDispute(orderId, 0, 7 ether, keccak256("ruling"));
        assertEq(_claimable(providerA), 7 ether);
        assertEq(_claimable(customer), 3 ether);
        assertEq(_claimable(resolver), 0);
        _assertConserved(orderId);
    }

    function test_resolverOutcomesMapToStatuses() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 1 ether));
        _submit(orderId, 0, providerA);
        _submit(orderId, 1, providerA);
        _dispute(orderId, 0);
        _dispute(orderId, 1);
        vm.startPrank(resolver);
        escrow.resolveDispute(orderId, 0, 0, bytes32(0));
        escrow.resolveDispute(orderId, 1, 1 ether, bytes32(0));
        vm.stopPrank();
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.Refunded));
        assertEq(uint8(_milestone(orderId, 1).status), uint8(Events.MilestoneStatus.Settled));
        assertEq(uint8(_order(orderId).status), uint8(IEscrow.OrderStatus.Closed));
        _assertConserved(orderId);
    }

    function test_resolverBoundsAndAuthority() public {
        uint256 orderId = _disputed(10 ether);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.ProviderAmountExceedsMilestone.selector, 10 ether + 1, 10 ether));
        escrow.resolveDispute(orderId, 0, 10 ether + 1, bytes32(0));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotResolver.selector, customer));
        escrow.resolveDispute(orderId, 0, 0, bytes32(0));
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotDisputed.selector, 1));
        escrow.resolveDispute(orderId, 1, 0, bytes32(0));
    }

    function test_resolverCannotTouchUndisputedOrUnrelatedOrders() public {
        uint256 orderId = _activeNative(_amounts(1 ether));
        _submit(orderId, 0, providerA);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotDisputed.selector, 0));
        escrow.resolveDispute(orderId, 0, 0, bytes32(0));
        IEscrow.OrderInput memory input = _input(address(0), _amounts(1 ether));
        input.resolver = stranger;
        vm.prank(customer);
        uint256 other = escrow.createOrder{value: 1 ether}(input);
        vm.prank(providerA);
        escrow.acceptOrder(other);
        _submit(other, 0, providerA);
        _dispute(other, 0);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotResolver.selector, resolver));
        escrow.resolveDispute(other, 0, 1 ether, bytes32(0));
    }

    function test_mutualSettlementWithProviderSignature() public {
        uint256 orderId = _disputed(10 ether);
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 4 ether);
        bytes memory signature = _signSettlement(settlement, providerAKey);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, stranger));
        escrow.resolveMutually(settlement, signature);
        vm.prank(customer);
        escrow.resolveMutually(settlement, signature);
        assertEq(_claimable(providerA), 4 ether);
        assertEq(_claimable(customer), 6 ether);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.SplitSettled));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotDisputed.selector, 0));
        escrow.resolveMutually(settlement, signature);
        _assertConserved(orderId);
    }

    function test_mutualSettlementRejectsBadAuthorizations() public {
        uint256 orderId = _disputed(10 ether);
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 4 ether);
        _expectMutualRevert(
            settlement, _signSettlement(settlement, providerBKey), Errors.InvalidCounterpartySignature.selector
        );
        _expectMutualRevert(
            settlement, _signSettlement(settlement, customerKey), Errors.InvalidCounterpartySignature.selector
        );
        IEscrow.Settlement memory tampered = settlement;
        bytes memory signature = _signSettlement(settlement, providerAKey);
        tampered.resolutionHash = keccak256("tampered");
        _expectMutualRevert(tampered, signature, Errors.InvalidCounterpartySignature.selector);
        settlement = _settlement(orderId, 0, 4 ether);
        settlement.version -= 1;
        _expectMutualRevert(settlement, _signSettlement(settlement, providerAKey), Errors.StaleVersion.selector);
        settlement = _settlement(orderId, 0, 4 ether);
        settlement.asset = address(token);
        _expectMutualRevert(settlement, _signSettlement(settlement, providerAKey), Errors.AssetMismatch.selector);
        settlement = _settlement(orderId, 0, 11 ether);
        _expectMutualRevert(
            settlement, _signSettlement(settlement, providerAKey), Errors.ProviderAmountExceedsMilestone.selector
        );
        settlement = _settlement(orderId, 0, 4 ether);
        signature = _signSettlement(settlement, providerAKey);
        vm.warp(settlement.expiry + 1);
        _expectMutualRevert(settlement, signature, Errors.SignatureExpired.selector);
    }

    function _expectMutualRevert(IEscrow.Settlement memory settlement, bytes memory signature, bytes4 selector)
        private
    {
        vm.prank(customer);
        vm.expectPartialRevert(selector);
        escrow.resolveMutually(settlement, signature);
    }
}
