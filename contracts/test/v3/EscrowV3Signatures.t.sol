// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {DigestsV3} from "./helpers/DigestsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3SignaturesTest is SigningV3Fixture {
    function test_otherMilestoneTransitionKeepsQuoteValid() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE);
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 10 ether, uint64(block.timestamp + 7 days)));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerC, items);
        bytes memory replacementSig = _sign(providerCKey, _migrationDigest(offer));
        _submit(orderId, 1, providerA);
        vm.prank(customer);
        escrow.migrate(offer, replacementSig, "");
        assertEq(_milestone(orderId, 0).assignee, providerC);
        assertEq(_milestone(orderId, 0).version, 2);
        assertEq(_milestone(orderId, 1).version, 2);
        assertEq(uint8(_milestone(orderId, 1).status), uint8(Events.MilestoneStatus.Submitted));
    }

    function test_quoteGoesStaleWhenItsMilestoneChanges() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 10 ether, _dueAt(0)));
        IEscrow.Migration memory first = _offer(orderId, providerA, providerB, items);
        bytes32 firstDigest = _migrationDigest(first);
        bytes memory firstReplacementSig = _sign(providerBKey, firstDigest);
        bytes memory firstOutgoingSig = _sign(providerAKey, firstDigest);
        _execute(_offer(orderId, providerA, providerC, items), providerCKey, providerAKey);
        IEscrow.Milestone memory moved = _milestone(orderId, 0);
        assertEq(moved.version, 2);
        assertEq(moved.amount, 10 ether);
        assertEq(moved.dueAt, _dueAt(0));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleVersion.selector, 0, 1, 2));
        escrow.migrate(first, firstReplacementSig, firstOutgoingSig);
    }

    function test_versionAloneRejectsMigrationReplay() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 10 ether, _dueAt(0)));
        IEscrow.Migration memory quote = _offer(orderId, providerA, providerB, items);
        bytes32 digest = _migrationDigest(quote);
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        _reassign(orderId, providerA, providerC, providerCKey, providerAKey);
        _reassign(orderId, providerC, providerA, providerAKey, providerCKey);
        IEscrow.Milestone memory current = _milestone(orderId, 0);
        assertEq(current.assignee, providerA);
        assertEq(current.amount, 10 ether);
        assertEq(current.dueAt, _dueAt(0));
        assertEq(current.version, 3);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleVersion.selector, 0, 1, 3));
        escrow.migrate(quote, replacementSig, outgoingSig);
    }

    function test_refundConsentBindsMilestoneVersion() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 6 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes memory staleConsent = _refundConsent(orderId, 0, providerAKey, expiry);
        _reassign(orderId, providerA, providerC, providerCKey, providerAKey);
        _reassign(orderId, providerC, providerA, providerAKey, providerCKey);
        assertEq(_milestone(orderId, 0).assignee, providerA);
        assertEq(_milestone(orderId, 0).version, 3);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleVersion.selector, 0, 1, 3));
        escrow.refundOpen(orderId, 0, 1, expiry, staleConsent);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidRefundConsent.selector);
        escrow.refundOpen(orderId, 0, 3, expiry, staleConsent);
        bytes memory freshConsent = _refundConsent(orderId, 0, providerAKey, expiry);
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, 3, expiry, freshConsent);
        assertEq(_claimable(customer), 4 ether);
        assertEq(_milestone(orderId, 0).version, 4);
    }

    function test_settlementBindsMilestoneVersion() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 1 ether));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
        IEscrow.Settlement memory stale = _settlement(orderId, 0, 4 ether);
        stale.version = 2;
        bytes memory staleSig = _signSettlement(stale, providerAKey);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleVersion.selector, 0, 2, 3));
        escrow.resolveMutually(stale, staleSig);
        stale.version = 3;
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidCounterpartySignature.selector);
        escrow.resolveMutually(stale, staleSig);
        IEscrow.Settlement memory settlement = _settlement(orderId, 0, 4 ether);
        bytes memory signature = _signSettlement(settlement, providerAKey);
        _submit(orderId, 1, providerA);
        vm.prank(customer);
        escrow.resolveMutually(settlement, signature);
        assertEq(_claimable(providerA), 4 ether);
        assertEq(_milestone(orderId, 0).version, 4);
    }

    function test_itemsMustStrictlyIncrease() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 2 ether, 3 ether));
        IEscrow.MigrationItem memory first = _item(orderId, 0, 1 ether, _dueAt(0));
        IEscrow.MigrationItem memory second = _item(orderId, 1, 2 ether, _dueAt(1));
        IEscrow.MigrationItem memory third = _item(orderId, 2, 3 ether, _dueAt(2));
        bytes4 unsorted = Errors.ItemsNotStrictlyIncreasing.selector;
        _rejects(orderId, _three(first, third, second), abi.encodeWithSelector(unsorted, 1));
        _rejects(orderId, _items(second, second), abi.encodeWithSelector(unsorted, 1));
        _rejects(orderId, _items(third, first), abi.encodeWithSelector(unsorted, 0));
        _execute(_offer(orderId, providerA, providerB, _three(first, second, third)), providerBKey, providerAKey);
        for (uint16 id; id < 3; ++id) {
            assertEq(_milestone(orderId, id).assignee, providerB);
        }
    }

    function test_itemCountWithinOneAndMilestoneCount() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 2 ether));
        IEscrow.MigrationItem memory first = _item(orderId, 0, 1 ether, _dueAt(0));
        IEscrow.MigrationItem memory second = _item(orderId, 1, 2 ether, _dueAt(1));
        IEscrow.MigrationItem memory extra = IEscrow.MigrationItem(2, 1, 1 ether, _dueAt(2), 1 ether, _dueAt(2));
        bytes4 invalidCount = Errors.InvalidItemCount.selector;
        _rejects(orderId, new IEscrow.MigrationItem[](0), abi.encodeWithSelector(invalidCount, 0));
        _rejects(orderId, _three(first, second, extra), abi.encodeWithSelector(invalidCount, 3));
        _execute(_offer(orderId, providerA, providerB, _items(first, second)), providerBKey, providerAKey);
        assertEq(_milestone(orderId, 1).assignee, providerB);
        uint256 single = _activeNative(_amounts(1 ether, 2 ether));
        _execute(
            _offer(single, providerA, providerB, _items(_item(single, 1, 2 ether, _dueAt(1)))),
            providerBKey,
            providerAKey
        );
        assertEq(_milestone(single, 1).assignee, providerB);
    }

    function test_digestViewsMatchIndependentEncoder() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        bytes32 domain = _domain(block.chainid, address(escrow));
        IEscrow.Migration memory offer = _offer(
            orderId,
            providerA,
            providerB,
            _items(_item(orderId, 0, 9 ether, _dueAt(0) + 1 days), _item(orderId, 1, 15 ether, _dueAt(1)))
        );
        assertEq(escrow.migrationDigest(offer), DigestsV3.typed(domain, DigestsV3.migration(offer)));
        offer.items = new IEscrow.MigrationItem[](0);
        assertEq(escrow.migrationDigest(offer), DigestsV3.typed(domain, DigestsV3.migration(offer)));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        assertEq(
            escrow.refundConsentDigest(orderId, 1, 1, address(0), 20 ether, expiry),
            DigestsV3.typed(domain, DigestsV3.refundConsent(orderId, 1, 1, address(0), 20 ether, expiry))
        );
        IEscrow.Settlement memory settlement = _settlement(orderId, 1, 5 ether);
        assertEq(escrow.settlementDigest(settlement), DigestsV3.typed(domain, DigestsV3.settlement(settlement)));
    }

    function _reassign(uint256 orderId, address from, address to, uint256 toKey, uint256 fromKey) private {
        IEscrow.Milestone memory milestone = _milestone(orderId, 0);
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, milestone.amount, milestone.dueAt));
        _execute(_offer(orderId, from, to, items), toKey, fromKey);
    }

    function _rejects(uint256 orderId, IEscrow.MigrationItem[] memory items, bytes memory expected) private {
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        bytes32 digest = _migrationDigest(offer);
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.prank(customer);
        vm.expectRevert(expected);
        escrow.migrate(offer, replacementSig, outgoingSig);
    }

    function _three(IEscrow.MigrationItem memory a, IEscrow.MigrationItem memory b, IEscrow.MigrationItem memory c)
        private
        pure
        returns (IEscrow.MigrationItem[] memory items)
    {
        items = new IEscrow.MigrationItem[](3);
        items[0] = a;
        items[1] = b;
        items[2] = c;
    }
}
