// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3RefundTest is SigningV3Fixture {
    function test_overdueRefundNeedsNoConsent() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 6 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE);
        uint64 revision = _order(orderId).revision;
        vm.expectEmit(address(escrow));
        emit IEscrow.MilestoneRefunded(orderId, 0, 4 ether, revision + 1);
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, revision, 0, "");
        assertEq(_claimable(customer), 4 ether);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(IEscrow.MilestoneStatus.Refunded));
        assertEq(uint8(_order(orderId).status), uint8(IEscrow.OrderStatus.Active));
        _assertConserved(orderId);
    }

    function test_refundBeforeCutoffWithoutConsentReverts() public {
        uint256 orderId = _activeNative(_amounts(4 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE - 1);
        uint64 revision = _order(orderId).revision;
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidRefundConsent.selector);
        escrow.refundOpen(orderId, 0, revision, uint64(block.timestamp), "");
    }

    function test_consentedEarlyRefundClosesOrder() public {
        uint256 orderId = _activeNative(_amounts(4 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes memory consent = _refundConsent(orderId, 0, providerAKey, expiry);
        uint64 revision = _order(orderId).revision;
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, revision, expiry, consent);
        assertEq(_claimable(customer), 4 ether);
        assertEq(uint8(_order(orderId).status), uint8(IEscrow.OrderStatus.Closed));
        _assertConserved(orderId);
    }

    function test_earlyRefundRejectsBadConsent() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 1 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        uint64 revision = _order(orderId).revision;
        _expectRefundRevert(orderId, 0, revision, expiry, _refundConsent(orderId, 0, providerBKey, expiry));
        _expectRefundRevert(orderId, 0, revision, expiry, _refundConsent(orderId, 1, providerAKey, expiry));
        _expectRefundRevert(orderId, 0, revision, expiry + 1, _refundConsent(orderId, 0, providerAKey, expiry));
        bytes memory consent = _refundConsent(orderId, 0, providerAKey, expiry);
        vm.warp(expiry + 1);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.SignatureExpired.selector, expiry));
        escrow.refundOpen(orderId, 0, revision, expiry, consent);
    }

    function test_refundRequiresCurrentRevision() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 1 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes memory consent = _refundConsent(orderId, 0, providerAKey, expiry);
        uint64 staleRevision = _order(orderId).revision;
        _submit(orderId, 1, providerA);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleRevision.selector, staleRevision, staleRevision + 1));
        escrow.refundOpen(orderId, 0, staleRevision, expiry, consent);
        vm.warp(uint256(_dueAt(0)) + GRACE);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.StaleRevision.selector, staleRevision, staleRevision + 1));
        escrow.refundOpen(orderId, 0, staleRevision, 0, "");
    }

    function test_refundRejectsNonCustomerAndSubmittedWork() public {
        uint256 orderId = _activeNative(_amounts(4 ether, 1 ether));
        _submit(orderId, 0, providerA);
        vm.warp(uint256(_dueAt(1)) + GRACE);
        uint64 revision = _order(orderId).revision;
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotCustomer.selector, providerA));
        escrow.refundOpen(orderId, 1, revision, 0, "");
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotOpen.selector, 0));
        escrow.refundOpen(orderId, 0, revision, 0, "");
    }

    function test_overdueRecoveryBlocksLateSubmission() public {
        uint256 orderId = _activeNative(_amounts(4 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE);
        vm.prank(providerA);
        vm.expectPartialRevert(Errors.SubmissionWindowClosed.selector);
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        uint64 revision = _order(orderId).revision;
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, revision, 0, "");
        assertEq(_claimable(customer), 4 ether);
    }

    function _expectRefundRevert(uint256 orderId, uint16 id, uint64 revision, uint64 expiry, bytes memory consent)
        private
    {
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidRefundConsent.selector);
        escrow.refundOpen(orderId, id, revision, expiry, consent);
    }
}
