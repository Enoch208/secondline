// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3VersionsTest is SigningV3Fixture {
    function test_versionIsZeroBeforeAcceptAndOneAfter() public {
        uint256 orderId = _create(address(0), _amounts(1 ether, 2 ether, 3 ether));
        for (uint16 id; id < 3; ++id) {
            assertEq(_milestone(orderId, id).version, 0);
        }
        vm.prank(providerA);
        escrow.acceptOrder(orderId);
        for (uint16 id; id < 3; ++id) {
            assertEq(_milestone(orderId, id).version, 1);
        }
    }

    function test_eachTransitionBumpsOnlyItsMilestone() public {
        uint256 orderId = _activeNative(_amounts(5 ether, 7 ether));
        assertEq(_milestone(orderId, 0).version, 1);
        _submit(orderId, 0, providerA);
        assertEq(_milestone(orderId, 0).version, 2);
        _dispute(orderId, 0);
        assertEq(_milestone(orderId, 0).version, 3);
        vm.prank(resolver);
        escrow.resolveDispute(orderId, 0, 5 ether, keccak256("ruling"));
        assertEq(_milestone(orderId, 0).version, 4);
        assertEq(_milestone(orderId, 1).version, 1);
    }

    function test_refundAndReassignBumpVersion() public {
        uint256 refunded = _activeNative(_amounts(4 ether, 6 ether));
        uint256 moved = _activeNative(_amounts(4 ether, 6 ether));
        vm.warp(uint256(_dueAt(1)) + GRACE);
        vm.prank(customer);
        escrow.refundOpen(refunded, 0, 1, 0, "");
        assertEq(_milestone(refunded, 0).version, 2);
        assertEq(_milestone(refunded, 1).version, 1);
        uint64 newDue = uint64(block.timestamp + 7 days);
        IEscrow.MigrationItem[] memory items =
            _items(_item(moved, 0, 3 ether, newDue), _item(moved, 1, 5 ether, newDue));
        _execute(_offer(moved, providerA, providerB, items), providerBKey, 0);
        assertEq(_milestone(moved, 0).version, 2);
        assertEq(_milestone(moved, 1).version, 2);
    }

    function test_singleItemMigrationBumpsOnlyMovedMilestone() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 6 ether));
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 1, 5 ether, _dueAt(1)));
        _execute(_offer(orderId, providerA, providerB, items), providerBKey, providerAKey);
        assertEq(_milestone(orderId, 1).version, 2);
        assertEq(_milestone(orderId, 0).version, 1);
        assertEq(_milestone(orderId, 0).assignee, providerA);
    }

    function test_cancelBumpsEveryMilestone() public {
        uint256 orderId = _create(address(0), _amounts(1 ether, 2 ether, 3 ether));
        vm.prank(customer);
        escrow.cancelUnaccepted(orderId);
        for (uint16 id; id < 3; ++id) {
            assertEq(_milestone(orderId, id).version, 1);
        }
    }

    function test_disputeRecordsDisputedAt() public {
        uint256 orderId = _activeNative(_amounts(5 ether));
        _submit(orderId, 0, providerA);
        assertEq(_milestone(orderId, 0).disputedAt, 0);
        vm.warp(block.timestamp + 1 hours);
        _dispute(orderId, 0);
        assertEq(_milestone(orderId, 0).disputedAt, block.timestamp);
    }

    function test_rejectsZeroResolutionPeriod() public {
        vm.expectRevert(Errors.InvalidConfiguration.selector);
        new SecondlineEscrowV3(address(token), NATIVE_CAP, TOKEN_CAP, REVIEW, GRACE, 0);
    }

    function test_exposesResolutionPeriodAndToken() public view {
        assertEq(escrow.resolutionPeriod(), 14 days);
        assertEq(escrow.token(), address(token));
    }
}
