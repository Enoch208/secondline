// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineMigrationV3} from "./SecondlineMigrationV3.sol";

abstract contract SecondlineSettlementV3 is SecondlineMigrationV3 {
    function refundOpen(
        uint256 orderId,
        uint16 id,
        uint64 expectedRevision,
        uint64 expiry,
        bytes calldata outgoingConsent
    ) external nonReentrant {
        Order storage order = _activeOrder(orderId);
        _requireCustomer(order);
        Milestone storage milestone = _milestone(orderId, order, id);
        if (milestone.status != MilestoneStatus.Open) revert MilestoneNotOpen(id);
        if (expectedRevision != order.revision) revert StaleRevision(expectedRevision, order.revision);
        uint256 amount = milestone.amount;
        if (block.timestamp < _overdueCutoff(milestone)) {
            if (block.timestamp > expiry) revert SignatureExpired(expiry);
            bytes32 digest = _refundConsentDigest(orderId, id, order.revision, order.asset, amount, expiry);
            if (!_isValidSignature(milestone.assignee, digest, outgoingConsent)) revert InvalidRefundConsent();
        }
        milestone.status = MilestoneStatus.Refunded;
        milestone.version += 1;
        order.remaining -= amount;
        order.customerRefundAllocated += amount;
        order.revision += 1;
        _credit(order.customer, order.asset, orderId, amount);
        emit MilestoneRefunded(orderId, id, amount, order.revision);
        _markTerminal(orderId, order);
    }

    function resolveDispute(uint256 orderId, uint16 id, uint256 providerAmount, bytes32 resolutionHash)
        external
        nonReentrant
    {
        Order storage order = _activeOrder(orderId);
        if (msg.sender != order.resolver) revert NotResolver(msg.sender);
        Milestone storage milestone = _disputedMilestone(orderId, order, id);
        if (providerAmount > milestone.amount) revert ProviderAmountExceedsMilestone(providerAmount, milestone.amount);
        _settle(orderId, order, id, providerAmount, resolutionHash);
    }

    function resolveMutually(Settlement calldata settlement, bytes calldata providerSig) external nonReentrant {
        Order storage order = _activeOrder(settlement.orderId);
        _requireCustomer(order);
        Milestone storage milestone = _disputedMilestone(settlement.orderId, order, settlement.milestoneId);
        if (settlement.revision != order.revision) revert StaleRevision(settlement.revision, order.revision);
        if (settlement.asset != order.asset) revert AssetMismatch(settlement.asset, order.asset);
        if (block.timestamp > settlement.expiry) revert SignatureExpired(settlement.expiry);
        if (settlement.providerAmount > milestone.amount) {
            revert ProviderAmountExceedsMilestone(settlement.providerAmount, milestone.amount);
        }
        if (!_isValidSignature(milestone.assignee, _settlementDigest(settlement), providerSig)) {
            revert InvalidProviderSignature();
        }
        _settle(settlement.orderId, order, settlement.milestoneId, settlement.providerAmount, settlement.resolutionHash);
    }

    function _settle(uint256 orderId, Order storage order, uint16 id, uint256 providerAmount, bytes32 resolutionHash)
        internal
    {
        Milestone storage milestone = milestones[orderId][id];
        uint256 customerAmount = milestone.amount - providerAmount;
        MilestoneStatus outcome = customerAmount == 0
            ? MilestoneStatus.Settled
            : providerAmount == 0 ? MilestoneStatus.Refunded : MilestoneStatus.SplitSettled;
        milestone.status = outcome;
        milestone.version += 1;
        order.remaining -= milestone.amount;
        order.providerAllocated += providerAmount;
        order.customerRefundAllocated += customerAmount;
        order.revision += 1;
        _credit(milestone.assignee, order.asset, orderId, providerAmount);
        _credit(order.customer, order.asset, orderId, customerAmount);
        emit MilestoneSettled(
            orderId, id, milestone.assignee, providerAmount, customerAmount, outcome, resolutionHash, order.revision
        );
        _markTerminal(orderId, order);
    }

    function _submittedMilestone(uint256 orderId, Order storage order, uint16 id)
        internal
        view
        returns (Milestone storage milestone)
    {
        milestone = _milestone(orderId, order, id);
        if (milestone.status != MilestoneStatus.Submitted) revert MilestoneNotSubmitted(id);
    }

    function _disputedMilestone(uint256 orderId, Order storage order, uint16 id)
        internal
        view
        returns (Milestone storage milestone)
    {
        milestone = _milestone(orderId, order, id);
        if (milestone.status != MilestoneStatus.Disputed) revert MilestoneNotDisputed(id);
    }
}
