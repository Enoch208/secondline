// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {SecondlineLedgerV3} from "./SecondlineLedgerV3.sol";
import {SecondlineSettlementV3} from "./SecondlineSettlementV3.sol";

contract SecondlineEscrowV3 is SecondlineSettlementV3 {
    using SafeERC20 for IERC20;

    constructor(
        address token_,
        uint256 nativeCapUnits,
        uint256 tokenCapUnits,
        uint64 review,
        uint64 grace,
        uint64 resolution
    ) SecondlineLedgerV3(token_, nativeCapUnits, tokenCapUnits, review, grace, resolution) {}

    function createOrder(OrderInput calldata input) external payable nonReentrant returns (uint256 orderId) {
        uint256 total = _validateOrder(input);
        if (input.asset == address(0) ? msg.value != total : msg.value != 0) {
            revert IncorrectNativeValue(input.asset == address(0) ? total : 0, msg.value);
        }
        orderId = ++orderCount;
        _storeOrder(orderId, input, total);
        escrowedByAsset[input.asset] += total;
        emit OrderCreated(
            orderId,
            msg.sender,
            input.provider,
            input.resolver,
            input.asset,
            total,
            input.termsHash,
            uint16(input.milestones.length)
        );
        if (input.asset != address(0)) _pullToken(IERC20(input.asset), total);
    }

    function acceptOrder(uint256 orderId) external nonReentrant {
        Order storage order = _order(orderId);
        if (order.status != OrderStatus.PendingAcceptance) revert OrderNotPendingAcceptance(orderId);
        if (msg.sender != order.originalProvider) revert NotOriginalProvider(msg.sender);
        if (block.timestamp >= order.acceptBy) revert AcceptanceExpired(order.acceptBy);
        order.status = OrderStatus.Active;
        for (uint16 id; id < order.milestoneCount; ++id) {
            milestones[orderId][id].version = 1;
        }
        order.revision += 1;
        emit OrderAccepted(orderId, msg.sender, order.revision);
    }

    function cancelUnaccepted(uint256 orderId) external nonReentrant {
        Order storage order = _order(orderId);
        if (order.status != OrderStatus.PendingAcceptance) revert OrderNotPendingAcceptance(orderId);
        _requireCustomer(order);
        uint256 refund = order.remaining;
        for (uint16 id; id < order.milestoneCount; ++id) {
            Milestone storage milestone = milestones[orderId][id];
            milestone.status = MilestoneStatus.Refunded;
            milestone.version += 1;
        }
        order.remaining = 0;
        order.customerRefundAllocated += refund;
        order.terminalCount = order.milestoneCount;
        order.status = OrderStatus.Cancelled;
        order.revision += 1;
        _credit(order.customer, order.asset, orderId, refund);
        emit OrderCancelled(orderId, msg.sender, refund, order.revision);
    }

    function submitMilestone(uint256 orderId, uint16 id, bytes32 evidenceHash) external nonReentrant {
        Order storage order = _activeOrder(orderId);
        Milestone storage milestone = _milestone(orderId, order, id);
        if (milestone.status != MilestoneStatus.Open) revert MilestoneNotOpen(id);
        if (msg.sender != milestone.assignee) revert NotAssignee(msg.sender);
        uint256 cutoff = _overdueCutoff(milestone);
        if (block.timestamp >= cutoff) revert SubmissionWindowClosed(id, cutoff);
        if (evidenceHash == bytes32(0)) revert MissingEvidence();
        milestone.status = MilestoneStatus.Submitted;
        milestone.submittedAt = uint64(block.timestamp);
        milestone.version += 1;
        milestone.evidenceHash = evidenceHash;
        order.revision += 1;
        emit MilestoneSubmitted(orderId, id, msg.sender, evidenceHash, order.revision);
    }

    function approveMilestone(uint256 orderId, uint16 id) external nonReentrant {
        Order storage order = _activeOrder(orderId);
        _requireCustomer(order);
        Milestone storage milestone = _submittedMilestone(orderId, order, id);
        _settle(orderId, order, id, milestone.amount, bytes32(0));
    }

    function disputeMilestone(uint256 orderId, uint16 id, bytes32 reasonHash) external nonReentrant {
        Order storage order = _activeOrder(orderId);
        _requireCustomer(order);
        Milestone storage milestone = _submittedMilestone(orderId, order, id);
        uint256 cutoff = _reviewCutoff(milestone);
        if (block.timestamp >= cutoff) revert DisputeWindowClosed(id, cutoff);
        milestone.status = MilestoneStatus.Disputed;
        milestone.disputedAt = uint64(block.timestamp);
        milestone.version += 1;
        order.revision += 1;
        emit MilestoneDisputed(orderId, id, reasonHash, order.revision);
    }

    function claimUncontested(uint256 orderId, uint16 id) external nonReentrant {
        Order storage order = _activeOrder(orderId);
        Milestone storage milestone = _submittedMilestone(orderId, order, id);
        if (msg.sender != milestone.assignee) revert NotAssignee(msg.sender);
        uint256 cutoff = _reviewCutoff(milestone);
        if (block.timestamp < cutoff) revert ReviewWindowOpen(id, cutoff);
        _settle(orderId, order, id, milestone.amount, bytes32(0));
    }

    function _reviewCutoff(Milestone storage milestone) internal view returns (uint256) {
        uint256 start = milestone.submittedAt > milestone.dueAt ? milestone.submittedAt : milestone.dueAt;
        return start + reviewPeriod;
    }

    function _validateOrder(OrderInput calldata input) private view returns (uint256 total) {
        uint256 count = input.milestones.length;
        if (count == 0 || count > maxMilestones) revert InvalidMilestoneCount(count);
        address provider = input.provider;
        address resolver = input.resolver;
        if (
            provider == address(0) || resolver == address(0) || provider == msg.sender || resolver == msg.sender
                || provider == resolver
        ) revert InvalidParticipants();
        if (input.termsHash == bytes32(0)) revert MissingTermsHash();
        if (input.acceptBy <= block.timestamp) revert InvalidAcceptanceDeadline(input.acceptBy);
        uint256 cap = capOf(input.asset);
        if (cap == 0) revert UnsupportedAsset(input.asset);
        for (uint16 id; id < count; ++id) {
            MilestoneInput calldata milestone = input.milestones[id];
            if (milestone.amount == 0) revert ZeroMilestoneAmount(id);
            if (milestone.dueAt <= input.acceptBy) revert DueDateNotAfterAcceptance(id, milestone.dueAt);
            total += milestone.amount;
        }
        if (total > cap) revert CapExceeded(total, cap);
    }

    function _storeOrder(uint256 orderId, OrderInput calldata input, uint256 total) private {
        Order storage order = orders[orderId];
        order.customer = msg.sender;
        order.originalProvider = input.provider;
        order.resolver = input.resolver;
        order.asset = input.asset;
        order.funded = total;
        order.remaining = total;
        order.acceptBy = input.acceptBy;
        order.milestoneCount = uint16(input.milestones.length);
        order.termsHash = input.termsHash;
        order.status = OrderStatus.PendingAcceptance;
        for (uint16 id; id < order.milestoneCount; ++id) {
            MilestoneInput calldata source = input.milestones[id];
            Milestone storage milestone = milestones[orderId][id];
            milestone.assignee = input.provider;
            milestone.amount = source.amount;
            milestone.dueAt = source.dueAt;
            milestone.scopeHash = source.scopeHash;
        }
    }

    function _pullToken(IERC20 asset, uint256 total) private {
        uint256 balanceBefore = asset.balanceOf(address(this));
        asset.safeTransferFrom(msg.sender, address(this), total);
        uint256 received = asset.balanceOf(address(this)) - balanceBefore;
        if (received != total) revert FundingDeltaMismatch(total, received);
    }
}
