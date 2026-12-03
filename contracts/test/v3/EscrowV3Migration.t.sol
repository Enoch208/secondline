// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3MigrationTest is SigningV3Fixture {
    function test_demoScenarioOverdueRecovery() public {
        uint256 orderId = _activeNative(_amounts(40 ether, 60 ether));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        vm.warp(uint256(_dueAt(1)) + GRACE);
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 1, 50 ether, uint64(block.timestamp + 7 days)));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        vm.expectEmit(address(escrow));
        emit Events.MilestoneReassigned(
            orderId, providerA, providerB, 1, 60 ether, 50 ether, _dueAt(1), uint64(block.timestamp + 7 days), HANDOFF
        );
        vm.expectEmit(address(escrow));
        emit Events.OrderMigrated(orderId, providerA, providerB, _migrationDigest(offer), HANDOFF, 10 ether, true, 4);
        _execute(offer, providerBKey, 0);
        _submit(orderId, 1, providerB);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 1);
        assertEq(_claimable(providerA), 40 ether);
        assertEq(_claimable(providerB), 50 ether);
        assertEq(_claimable(customer), 10 ether);
        assertEq(escrow.escrowedByAsset(address(0)), 0);
        IEscrow.Order memory order = _order(orderId);
        assertEq(order.providerAllocated, 90 ether);
        assertEq(order.customerRefundAllocated, 10 ether);
        assertEq(uint8(order.status), uint8(IEscrow.OrderStatus.Closed));
        assertEq(orderId, 1);
        _assertConserved(orderId);
        _assertSolvent(address(0));
    }

    function test_earlyMigrationWithBothSignatures() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        IEscrow.MigrationItem[] memory items =
            _items(_item(orderId, 0, 8 ether, _dueAt(0) + 1 days), _item(orderId, 1, 20 ether, _dueAt(1)));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        vm.expectEmit(address(escrow));
        emit Events.OrderMigrated(orderId, providerA, providerB, _migrationDigest(offer), HANDOFF, 2 ether, false, 2);
        _execute(offer, providerBKey, providerAKey);
        IEscrow.Milestone memory first = _milestone(orderId, 0);
        assertEq(first.assignee, providerB);
        assertEq(first.amount, 8 ether);
        assertEq(first.dueAt, _dueAt(0) + 1 days);
        assertEq(first.scopeHash, keccak256(abi.encode("scope", uint256(0))));
        assertEq(_milestone(orderId, 1).assignee, providerB);
        assertEq(_claimable(customer), 2 ether);
        assertEq(_order(orderId).revision, 2);
        assertEq(_order(orderId).originalProvider, providerA);
        _assertConserved(orderId);
    }

    function test_oldProviderLosesAuthorityAfterMigration() public {
        uint256 orderId = _activeNative(_amounts(10 ether));
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 10 ether, _dueAt(0)));
        _execute(_offer(orderId, providerA, providerB, items), providerBKey, providerAKey);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotAssignee.selector, providerA));
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        _submit(orderId, 0, providerB);
        vm.warp(uint256(FIRST_DUE) + REVIEW);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotAssignee.selector, providerA));
        escrow.claimUncontested(orderId, 0);
        vm.prank(providerB);
        escrow.claimUncontested(orderId, 0);
        assertEq(_claimable(providerB), 10 ether);
        assertEq(_claimable(providerA), 0);
    }

    function test_beforeCutoffWithoutOutgoingConsentReverts() public {
        uint256 orderId = _activeNative(_amounts(10 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE - 1);
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 9 ether, _dueAt(0) + 3 days));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        bytes memory replacementSig = _sign(providerBKey, _migrationDigest(offer));
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidOutgoingSignature.selector);
        escrow.migrate(offer, replacementSig, "");
    }

    function test_mixedCutoffBatchRequiresOutgoingSignature() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE);
        uint64 newDue = uint64(block.timestamp + 5 days);
        IEscrow.MigrationItem[] memory items =
            _items(_item(orderId, 0, 10 ether, newDue), _item(orderId, 1, 15 ether, newDue));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        bytes memory replacementSig = _sign(providerBKey, _migrationDigest(offer));
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidOutgoingSignature.selector);
        escrow.migrate(offer, replacementSig, "");
        _execute(offer, providerBKey, providerAKey);
        assertEq(_claimable(customer), 5 ether);
    }

    function test_nonOpenMilestonesCannotMigrate() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 1 ether, 1 ether));
        _submit(orderId, 0, providerA);
        _submit(orderId, 1, providerA);
        _dispute(orderId, 1);
        _submit(orderId, 2, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 2);
        for (uint16 id; id < 3; ++id) {
            IEscrow.MigrationItem[] memory items = _items(_item(orderId, id, 1 ether, _dueAt(id)));
            IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
            bytes32 digest = _migrationDigest(offer);
            bytes memory replacementSig = _sign(providerBKey, digest);
            bytes memory outgoingSig = _sign(providerAKey, digest);
            vm.prank(customer);
            vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotOpen.selector, id));
            escrow.migrate(offer, replacementSig, outgoingSig);
        }
    }

    function test_invalidItemRollsBackWholeBatch() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        IEscrow.MigrationItem[] memory items =
            _items(_item(orderId, 0, 5 ether, _dueAt(0)), _item(orderId, 1, 21 ether, _dueAt(1)));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        bytes32 digest = _migrationDigest(offer);
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.InvalidNewAmount.selector, 1));
        escrow.migrate(offer, replacementSig, outgoingSig);
        assertEq(_milestone(orderId, 0).assignee, providerA);
        assertEq(_milestone(orderId, 0).amount, 10 ether);
        assertEq(_claimable(customer), 0);
        assertEq(_order(orderId).revision, 1);
    }

    function test_chainedMigrationToSecondSpecialist() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 9 ether, _dueAt(0)));
        _execute(_offer(orderId, providerA, providerB, items), providerBKey, providerAKey);
        items = _items(_item(orderId, 1, 18 ether, _dueAt(1)));
        _execute(_offer(orderId, providerA, providerC, items), providerCKey, providerAKey);
        items = _items(_item(orderId, 0, 7 ether, _dueAt(0)));
        _execute(_offer(orderId, providerB, providerC, items), providerCKey, providerBKey);
        assertEq(_milestone(orderId, 0).assignee, providerC);
        assertEq(_milestone(orderId, 1).assignee, providerC);
        assertEq(_claimable(customer), 5 ether);
        assertEq(_order(orderId).revision, 4);
        _assertConserved(orderId);
    }
}
