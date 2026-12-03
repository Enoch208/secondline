// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3StalledPartiesTest is SigningV3Fixture {
    function _cutoff(uint256 orderId) private view returns (uint256) {
        return uint256(_milestone(orderId, 0).disputedAt) + RESOLUTION;
    }

    function _disputed(uint256 amount) private returns (uint256 orderId) {
        orderId = _activeNative(_amounts(amount, 1 ether));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
    }

    function test_deadlineAnchoredOnDisputedAt() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 1 ether));
        _submit(orderId, 0, providerA);
        vm.warp(block.timestamp + REVIEW / 2);
        uint256 disputedAtExpected = block.timestamp;
        _dispute(orderId, 0);
        uint256 cutoff = disputedAtExpected + RESOLUTION;
        vm.warp(cutoff - 1);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.ResolutionWindowOpen.selector, 0, cutoff));
        escrow.settleStalledDispute(orderId, 0);
        vm.warp(cutoff);
        vm.prank(customer);
        escrow.settleStalledDispute(orderId, 0);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.SplitSettled));
    }

    function _disputedAfterMigration() private returns (uint256 orderId) {
        orderId = _activeNative(_amounts(10 ether, 1 ether));
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 10 ether, _dueAt(0)));
        _execute(_offer(orderId, providerA, providerB, items), providerBKey, providerAKey);
        _submit(orderId, 0, providerB);
        _dispute(orderId, 0);
    }

    function test_currentAssigneeSettlesStalledAfterMigration() public {
        uint256 orderId = _disputedAfterMigration();
        vm.warp(_cutoff(orderId));
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, providerA));
        escrow.settleStalledDispute(orderId, 0);
        vm.prank(providerB);
        escrow.settleStalledDispute(orderId, 0);
        assertEq(_claimable(providerB), 5 ether);
        assertEq(_claimable(providerA), 0);
        assertEq(_claimable(customer), 5 ether);
        _assertConserved(orderId);
    }

    function test_currentAssigneeResolvesMutuallyAfterMigration() public {
        uint256 orderId = _disputedAfterMigration();
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 6 ether);
        bytes memory signature = _signSettlement(settlement, customerKey);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, providerA));
        escrow.resolveMutually(settlement, signature);
        vm.prank(providerB);
        escrow.resolveMutually(settlement, signature);
        assertEq(_claimable(providerB), 6 ether);
        assertEq(_claimable(providerA), 0);
        assertEq(_claimable(customer), 4 ether);
        _assertConserved(orderId);
    }

    function test_customerResolvesMutuallyOnlyWithCurrentAssigneeSignature() public {
        uint256 orderId = _disputedAfterMigration();
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 6 ether);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidCounterpartySignature.selector);
        escrow.resolveMutually(settlement, _signSettlement(settlement, providerAKey));
        vm.prank(customer);
        escrow.resolveMutually(settlement, _signSettlement(settlement, providerBKey));
        assertEq(_claimable(providerB), 6 ether);
        assertEq(_claimable(providerA), 0);
        assertEq(_claimable(customer), 4 ether);
        _assertConserved(orderId);
    }

    function test_resolveDisputeAfterStalledSettleReverts() public {
        uint256 orderId = _disputed(10 ether);
        vm.warp(_cutoff(orderId));
        vm.prank(customer);
        escrow.settleStalledDispute(orderId, 0);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotDisputed.selector, 0));
        escrow.resolveDispute(orderId, 0, 5 ether, keccak256("late"));
    }

    function test_stalledSettleOnInactiveOrderReverts() public {
        uint256 orderId = _create(address(0), _amounts(10 ether));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.settleStalledDispute(orderId, 0);
    }

    function test_strangerOnOpenMilestoneFailsPartyCheckFirst() public {
        uint256 orderId = _activeNative(_amounts(10 ether));
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotDisputeParty.selector, stranger));
        escrow.settleStalledDispute(orderId, 0);
    }
}
