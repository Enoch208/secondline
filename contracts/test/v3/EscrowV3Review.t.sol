// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {EscrowV3Fixture} from "./helpers/EscrowV3Fixture.sol";

contract EscrowV3ReviewTest is EscrowV3Fixture {
    function test_onlyAssigneeSubmitsWithEvidence() public {
        uint256 orderId = _activeNative(_amounts(1 ether));
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotAssignee.selector, stranger));
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        vm.prank(providerA);
        vm.expectRevert(Errors.MissingEvidence.selector);
        escrow.submitMilestone(orderId, 0, bytes32(0));
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.UnknownMilestone.selector, orderId, 1));
        escrow.submitMilestone(orderId, 1, EVIDENCE);
    }

    function test_submissionClosesExactlyAtDuePlusGrace() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 1 ether));
        uint256 cutoff = uint256(_dueAt(0)) + GRACE;
        vm.warp(cutoff - 1);
        _submit(orderId, 0, providerA);
        IEscrow.Milestone memory milestone = _milestone(orderId, 0);
        assertEq(uint8(milestone.status), uint8(Events.MilestoneStatus.Submitted));
        assertEq(milestone.submittedAt, cutoff - 1);
        assertEq(milestone.evidenceHash, EVIDENCE);
        vm.warp(uint256(_dueAt(1)) + GRACE);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.SubmissionWindowClosed.selector, 1, uint256(_dueAt(1)) + GRACE));
        escrow.submitMilestone(orderId, 1, EVIDENCE);
    }

    function test_onlyCustomerApprovesOrDisputes() public {
        uint256 orderId = _activeNative(_amounts(1 ether));
        _submit(orderId, 0, providerA);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotCustomer.selector, providerA));
        escrow.approveMilestone(orderId, 0);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotCustomer.selector, resolver));
        escrow.disputeMilestone(orderId, 0, keccak256("reason"));
    }

    function test_earlySubmissionReviewRunsFromDueDate() public {
        uint256 orderId = _activeNative(_amounts(3 ether));
        uint256 other = _activeNative(_amounts(2 ether));
        vm.warp(START + 1);
        _submit(orderId, 0, providerA);
        _submit(other, 0, providerA);
        uint256 cutoff = uint256(FIRST_DUE) + REVIEW;
        vm.warp(cutoff - 1);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.ReviewWindowOpen.selector, 0, cutoff));
        escrow.claimUncontested(orderId, 0);
        _dispute(other, 0);
        assertEq(uint8(_milestone(other, 0).status), uint8(Events.MilestoneStatus.Disputed));
    }

    function test_lateSubmissionReviewRunsFromSubmission() public {
        uint256 orderId = _activeNative(_amounts(3 ether));
        uint256 submittedAt = uint256(FIRST_DUE) + GRACE - 1;
        vm.warp(submittedAt);
        _submit(orderId, 0, providerA);
        uint256 cutoff = submittedAt + REVIEW;
        vm.warp(cutoff - 1);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.ReviewWindowOpen.selector, 0, cutoff));
        escrow.claimUncontested(orderId, 0);
        vm.warp(cutoff);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.DisputeWindowClosed.selector, 0, cutoff));
        escrow.disputeMilestone(orderId, 0, keccak256("late"));
    }

    function test_lateSubmissionDisputableUntilCutoff() public {
        uint256 orderId = _activeNative(_amounts(3 ether));
        uint256 submittedAt = uint256(FIRST_DUE) + GRACE / 2;
        vm.warp(submittedAt);
        _submit(orderId, 0, providerA);
        vm.warp(submittedAt + REVIEW - 1);
        _dispute(orderId, 0);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.Disputed));
    }

    function test_lateSubmissionClaimableAtExactCutoff() public {
        uint256 orderId = _activeNative(_amounts(3 ether));
        uint256 submittedAt = uint256(FIRST_DUE) + GRACE / 2;
        vm.warp(submittedAt);
        _submit(orderId, 0, providerA);
        vm.warp(submittedAt + REVIEW);
        vm.prank(providerA);
        escrow.claimUncontested(orderId, 0);
        assertEq(_claimable(providerA), 3 ether);
    }

    function test_disputeClosesAtExactCutoff() public {
        uint256 orderId = _activeNative(_amounts(3 ether));
        _submit(orderId, 0, providerA);
        uint256 cutoff = uint256(FIRST_DUE) + REVIEW;
        vm.warp(cutoff);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.DisputeWindowClosed.selector, 0, cutoff));
        escrow.disputeMilestone(orderId, 0, keccak256("late"));
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotAssignee.selector, stranger));
        escrow.claimUncontested(orderId, 0);
    }

    function test_claimOpensAtExactCutoff() public {
        uint256 orderId = _activeNative(_amounts(3 ether));
        _submit(orderId, 0, providerA);
        vm.warp(uint256(FIRST_DUE) + REVIEW);
        vm.prank(providerA);
        escrow.claimUncontested(orderId, 0);
        assertEq(_claimable(providerA), 3 ether);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.Settled));
        assertEq(uint8(_order(orderId).status), uint8(IEscrow.OrderStatus.Closed));
        _assertConserved(orderId);
    }

    function test_disputeFreezesMilestone() public {
        uint256 orderId = _activeNative(_amounts(2 ether, 1 ether));
        _submit(orderId, 0, providerA);
        vm.warp(uint256(FIRST_DUE) + REVIEW - 1);
        _dispute(orderId, 0);
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.Disputed));
        vm.warp(block.timestamp + 30 days);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotSubmitted.selector, 0));
        escrow.claimUncontested(orderId, 0);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotSubmitted.selector, 0));
        escrow.approveMilestone(orderId, 0);
        uint64 version = _milestone(orderId, 0).version;
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotOpen.selector, 0));
        escrow.refundOpen(orderId, 0, version, 0, "");
        _assertConserved(orderId);
    }

    function test_approvedRecordsAreNotOverwritten() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 1 ether));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        IEscrow.Milestone memory settled = _milestone(orderId, 0);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.MilestoneNotOpen.selector, 0));
        escrow.submitMilestone(orderId, 0, keccak256("other"));
        IEscrow.Milestone memory after_ = _milestone(orderId, 0);
        assertEq(after_.evidenceHash, settled.evidenceHash);
        assertEq(after_.submittedAt, settled.submittedAt);
        assertEq(uint8(after_.status), uint8(Events.MilestoneStatus.Settled));
    }

    function test_revisionIncrementsOncePerMutation() public {
        uint256 orderId = _activeNative(_amounts(1 ether, 1 ether));
        assertEq(_order(orderId).revision, 1);
        _submit(orderId, 0, providerA);
        assertEq(_order(orderId).revision, 2);
        _dispute(orderId, 0);
        assertEq(_order(orderId).revision, 3);
        vm.prank(resolver);
        escrow.resolveDispute(orderId, 0, 0.5 ether, keccak256("ruling"));
        assertEq(_order(orderId).revision, 4);
    }
}
