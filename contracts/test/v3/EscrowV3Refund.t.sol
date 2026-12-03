// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3RefundTest is SigningV3Fixture {
    function test_overdueRefundNeedsNoConsent() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 6 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE);
        uint64 revision = _order(orderId).revision;
        vm.expectEmit(address(escrow));
        emit Events.MilestoneRefunded(orderId, 0, 4 ether, revision + 1);
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, 1, 0, "");
        assertEq(_claimable(customer), 4 ether);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.Refunded));
        assertEq(uint8(_order(orderId).status), uint8(IEscrow.OrderStatus.Active));
        _assertConserved(orderId);
    }

    function test_refundBeforeCutoffWithoutConsentReverts() public {
        uint256 orderId = _activeNative(_amounts(4 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE - 1);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidRefundConsent.selector);
        escrow.refundOpen(orderId, 0, 1, uint64(block.timestamp), "");
    }

    function test_consentedEarlyRefundClosesOrder() public {
        uint256 orderId = _activeNative(_amounts(4 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes memory consent = _refundConsent(orderId, 0, providerAKey, expiry);
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, 1, expiry, consent);
        assertEq(_claimable(customer), 4 ether);
        assertEq(uint8(_order(orderId).status), uint8(IEscrow.OrderStatus.Closed));
        _assertConserved(orderId);
    }

    function test_earlyRefundRejectsBadConsent() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 1 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        _expectRefundRevert(orderId, 0, 1, expiry, _refundConsent(orderId, 0, providerBKey, expiry));
        _expectRefundRevert(orderId, 0, 1, expiry, _refundConsent(orderId, 1, providerAKey, expiry));
        _expectRefundRevert(orderId, 0, 1, expiry + 1, _refundConsent(orderId, 0, providerAKey, expiry));
        bytes memory consent = _refundConsent(orderId, 0, providerAKey, expiry);
        vm.warp(expiry + 1);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.SignatureExpired.selector, expiry));
        escrow.refundOpen(orderId, 0, 1, expiry, consent);
    }

    function test_refundRequiresCurrentVersion() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 1 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes memory consent = _refundConsent(orderId, 0, providerAKey, expiry);
        uint64 staleVersion = _milestone(orderId, 0).version;
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 4 ether, _dueAt(0)));
        _execute(_offer(orderId, providerA, providerB, items), providerBKey, providerAKey);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleVersion.selector, 0, staleVersion, staleVersion + 1));
        escrow.refundOpen(orderId, 0, staleVersion, expiry, consent);
        vm.warp(uint256(_dueAt(0)) + GRACE);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleVersion.selector, 0, staleVersion, staleVersion + 1));
        escrow.refundOpen(orderId, 0, staleVersion, 0, "");
    }

    function test_refundRejectsNonCustomerAndSubmittedWork() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 1 ether));
        _submit(orderId, 0, providerA);
        vm.warp(uint256(_dueAt(1)) + GRACE);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotCustomer.selector, providerA));
        escrow.refundOpen(orderId, 1, 1, 0, "");
        assertEq(_milestone(orderId, 0).version, 2);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotOpen.selector, 0));
        escrow.refundOpen(orderId, 0, 1, 0, "");
    }

    function test_overdueRecoveryBlocksLateSubmission() public {
        uint256 orderId = _activeNative(_amounts(4 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE);
        vm.prank(providerA);
        vm.expectPartialRevert(Errors.SubmissionWindowClosed.selector);
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, 1, 0, "");
        assertEq(_claimable(customer), 4 ether);
    }

    function _expectRefundRevert(uint256 orderId, uint16 id, uint64 version, uint64 expiry, bytes memory consent)
        private
    {
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidRefundConsent.selector);
        escrow.refundOpen(orderId, id, version, expiry, consent);
    }
}
