// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3StalledTest is SigningV3Fixture {
    function _disputed(uint256 amount) private returns (uint256 orderId) {
        orderId = _activeNative(_amounts(amount, 1 ether));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
    }

    function _cutoff(uint256 orderId) private view returns (uint256) {
        return uint256(_milestone(orderId, 0).disputedAt) + RESOLUTION;
    }

    function test_stalledDisputeSplitsEvenly() public {
        uint256 orderId = _disputed(10 ether);
        uint64 revision = _order(orderId).revision;
        uint64 version = _milestone(orderId, 0).version;
        vm.warp(_cutoff(orderId));
        vm.expectEmit(address(escrow));
        emit Events.DisputeTimedOut(orderId, 0);
        vm.expectEmit(address(escrow));
        emit Events.MilestoneSettled(
            orderId, 0, providerA, 5 ether, 5 ether, Events.MilestoneStatus.SplitSettled, bytes32(0), revision + 1
        );
        vm.prank(providerA);
        escrow.settleStalledDispute(orderId, 0);
        assertEq(_claimable(providerA), 5 ether);
        assertEq(_claimable(customer), 5 ether);
        assertEq(_order(orderId).revision, revision + 1);
        assertEq(_milestone(orderId, 0).version, version + 1);
        _assertConserved(orderId);
    }

    function test_oddAmountGivesProviderTheFloor() public {
        uint256 orderId = _activeNative(_amounts(7, 1));
        _submit(orderId, 0, providerA);
        _submit(orderId, 1, providerA);
        _dispute(orderId, 0);
        _dispute(orderId, 1);
        vm.warp(block.timestamp + RESOLUTION);
        vm.startPrank(customer);
        escrow.settleStalledDispute(orderId, 0);
        escrow.settleStalledDispute(orderId, 1);
        vm.stopPrank();
        assertEq(_claimable(providerA), 3);
        assertEq(_claimable(customer), 5);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.SplitSettled));
        assertEq(uint8(_milestone(orderId, 1).status), uint8(Events.MilestoneStatus.Refunded));
        _assertConserved(orderId);
    }

    function test_stalledSettleBlockedUntilDeadline() public {
        uint256 orderId = _disputed(10 ether);
        uint256 cutoff = _cutoff(orderId);
        vm.warp(cutoff - 1);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.ResolutionWindowOpen.selector, 0, cutoff));
        escrow.settleStalledDispute(orderId, 0);
        vm.warp(cutoff);
        vm.prank(customer);
        escrow.settleStalledDispute(orderId, 0);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.SplitSettled));
    }

    function test_onlyCustomerOrAssigneeSettlesStalled() public {
        uint256 orderId = _disputed(10 ether);
        vm.warp(_cutoff(orderId));
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, stranger));
        escrow.settleStalledDispute(orderId, 0);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, resolver));
        escrow.settleStalledDispute(orderId, 0);
        vm.prank(providerB);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, providerB));
        escrow.settleStalledDispute(orderId, 0);
    }

    function test_resolverMayRuleAfterDeadline() public {
        uint256 orderId = _disputed(10 ether);
        vm.warp(_cutoff(orderId) + 30 days);
        vm.prank(resolver);
        escrow.resolveDispute(orderId, 0, 9 ether, keccak256("late ruling"));
        assertEq(_claimable(providerA), 9 ether);
        assertEq(_claimable(customer), 1 ether);
        _assertConserved(orderId);
    }

    function test_stalledRequiresDisputed() public {
        uint256 orderId = _disputed(10 ether);
        vm.warp(_cutoff(orderId));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotDisputed.selector, 1));
        escrow.settleStalledDispute(orderId, 1);
        vm.prank(customer);
        escrow.settleStalledDispute(orderId, 0);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotDisputed.selector, 0));
        escrow.settleStalledDispute(orderId, 0);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.UnknownMilestone.selector, orderId, 9));
        escrow.settleStalledDispute(orderId, 9);
    }

    function test_assigneeSubmitsCustomerSignedSettlement() public {
        uint256 orderId = _disputed(10 ether);
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 6 ether);
        bytes memory signature = _signSettlement(settlement, customerKey);
        vm.prank(providerA);
        escrow.resolveMutually(settlement, signature);
        assertEq(_claimable(providerA), 6 ether);
        assertEq(_claimable(customer), 4 ether);
        _assertConserved(orderId);
    }

    function test_customerSubmitsAssigneeSignedSettlement() public {
        uint256 orderId = _disputed(10 ether);
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 6 ether);
        bytes memory signature = _signSettlement(settlement, providerAKey);
        vm.prank(customer);
        escrow.resolveMutually(settlement, signature);
        assertEq(_claimable(providerA), 6 ether);
        assertEq(_claimable(customer), 4 ether);
        _assertConserved(orderId);
    }

    function test_callerOwnSignatureIsRejected() public {
        uint256 orderId = _disputed(10 ether);
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 6 ether);
        vm.prank(providerA);
        vm.expectRevert(Errors.InvalidCounterpartySignature.selector);
        escrow.resolveMutually(settlement, _signSettlement(settlement, providerAKey));
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidCounterpartySignature.selector);
        escrow.resolveMutually(settlement, _signSettlement(settlement, customerKey));
    }

    function test_strangerCannotSubmitSettlement() public {
        uint256 orderId = _disputed(10 ether);
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 6 ether);
        for (uint256 i; i < 3; ++i) {
            address caller = i == 0 ? stranger : i == 1 ? resolver : providerB;
            vm.prank(caller);
            vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, caller));
            escrow.resolveMutually(settlement, _signSettlement(settlement, customerKey));
        }
    }
}
