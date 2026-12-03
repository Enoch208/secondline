// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineMigrationV3} from "./SecondlineMigrationV3.sol";

abstract contract SecondlineSettlementV3 is SecondlineMigrationV3 {
    function refundOpen(
        uint256 orderId,
        uint16 id,
        uint64 expectedVersion,
        uint64 expiry,
        bytes calldata outgoingConsent
    ) external nonReentrant {
        Order storage order = _activeOrder(orderId);
        _requireCustomer(order);
        Milestone storage milestone = _milestone(orderId, order, id);
        if (milestone.status != MilestoneStatus.Open) revert MilestoneNotOpen(id);
        if (expectedVersion != milestone.version) revert StaleVersion(id, expectedVersion, milestone.version);
        uint256 amount = milestone.amount;
        if (block.timestamp < _overdueCutoff(milestone)) {
            if (block.timestamp > expiry) revert SignatureExpired(expiry);
            bytes32 digest = refundConsentDigest(orderId, id, milestone.version, order.asset, amount, expiry);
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

    function settleStalledDispute(uint256 orderId, uint16 id) external nonReentrant {
        Order storage order = _activeOrder(orderId);
        Milestone storage milestone = _milestone(orderId, order, id);
        if (msg.sender != order.customer && msg.sender != milestone.assignee) revert NotDisputeParty(msg.sender);
        if (milestone.status != MilestoneStatus.Disputed) revert MilestoneNotDisputed(id);
        uint256 cutoff = uint256(milestone.disputedAt) + resolutionPeriod;
        if (block.timestamp < cutoff) revert ResolutionWindowOpen(id, cutoff);
        emit DisputeTimedOut(orderId, id);
        _settle(orderId, order, id, milestone.amount / 2, bytes32(0));
    }

    function resolveMutually(Settlement calldata settlement, bytes calldata counterpartySig) external nonReentrant {
        Order storage order = _activeOrder(settlement.orderId);
        Milestone storage milestone = _milestone(settlement.orderId, order, settlement.milestoneId);
        address signer;
        if (msg.sender == order.customer) signer = milestone.assignee;
        else if (msg.sender == milestone.assignee) signer = order.customer;
        else revert NotDisputeParty(msg.sender);
        if (milestone.status != MilestoneStatus.Disputed) revert MilestoneNotDisputed(settlement.milestoneId);
        if (settlement.version != milestone.version) {
            revert StaleVersion(settlement.milestoneId, settlement.version, milestone.version);
        }
        if (settlement.asset != order.asset) revert AssetMismatch(settlement.asset, order.asset);
        if (block.timestamp > settlement.expiry) revert SignatureExpired(settlement.expiry);
        if (settlement.providerAmount > milestone.amount) {
            revert ProviderAmountExceedsMilestone(settlement.providerAmount, milestone.amount);
        }
        if (!_isValidSignature(signer, settlementDigest(settlement), counterpartySig)) {
            revert InvalidCounterpartySignature();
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
