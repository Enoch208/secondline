// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineSignaturesV3} from "./SecondlineSignaturesV3.sol";

abstract contract SecondlineMigrationV3 is SecondlineSignaturesV3 {
    function migrate(
        Migration calldata offer,
        MigrationItem[] calldata items,
        bytes calldata replacementSig,
        bytes calldata outgoingSig
    ) external nonReentrant {
        Order storage order = _activeOrder(offer.orderId);
        _requireCustomer(order);
        _checkOffer(order, offer, items);
        bytes32 digest = _migrationDigest(offer);
        if (!_isValidSignature(offer.replacement, digest, replacementSig)) revert InvalidReplacementSignature();
        bool consentRequired = _checkItems(order, offer, items);
        if (consentRequired && !_isValidSignature(offer.outgoing, digest, outgoingSig)) {
            revert InvalidOutgoingSignature();
        }
        uint256 savings = _applyItems(offer, items);
        order.remaining -= savings;
        order.customerRefundAllocated += savings;
        order.revision += 1;
        _credit(order.customer, order.asset, offer.orderId, savings);
        emit OrderMigrated(
            offer.orderId,
            offer.outgoing,
            offer.replacement,
            digest,
            offer.handoffHash,
            savings,
            !consentRequired,
            order.revision
        );
    }

    function _checkOffer(Order storage order, Migration calldata offer, MigrationItem[] calldata items) private view {
        if (block.timestamp > offer.expiry) revert SignatureExpired(offer.expiry);
        if (offer.revision != order.revision) revert StaleRevision(offer.revision, order.revision);
        if (offer.asset != order.asset) revert AssetMismatch(offer.asset, order.asset);
        if (offer.termsHash != order.termsHash) revert TermsMismatch();
        if (offer.handoffHash == bytes32(0)) revert MissingHandoffHash();
        address replacement = offer.replacement;
        if (
            replacement == address(0) || replacement == order.customer || replacement == order.resolver
                || replacement == offer.outgoing
        ) revert InvalidReplacement(replacement);
        if (items.length == 0 || items.length > order.milestoneCount) revert InvalidItemCount(items.length);
        bytes32 computed = keccak256(abi.encode(items));
        if (computed != offer.itemsHash) revert ItemsHashMismatch(offer.itemsHash, computed);
    }

    function _checkItems(Order storage order, Migration calldata offer, MigrationItem[] calldata items)
        private
        view
        returns (bool consentRequired)
    {
        for (uint256 i; i < items.length; ++i) {
            MigrationItem calldata item = items[i];
            if (i > 0 && item.id <= items[i - 1].id) revert ItemsNotStrictlyIncreasing(item.id);
            Milestone storage milestone = _milestone(offer.orderId, order, item.id);
            if (milestone.status != MilestoneStatus.Open) revert MilestoneNotOpen(item.id);
            if (milestone.assignee != offer.outgoing) revert AssigneeMismatch(item.id);
            if (milestone.amount != item.oldAmount || milestone.dueAt != item.oldDueAt) {
                revert MilestoneSnapshotMismatch(item.id);
            }
            if (item.newAmount == 0 || item.newAmount > item.oldAmount) revert InvalidNewAmount(item.id);
            if (item.newDueAt <= block.timestamp) revert NewDueDateNotInFuture(item.id);
            if (block.timestamp < _overdueCutoff(milestone)) consentRequired = true;
        }
    }

    function _applyItems(Migration calldata offer, MigrationItem[] calldata items) private returns (uint256 savings) {
        for (uint256 i; i < items.length; ++i) {
            MigrationItem calldata item = items[i];
            Milestone storage milestone = milestones[offer.orderId][item.id];
            milestone.assignee = offer.replacement;
            milestone.amount = item.newAmount;
            milestone.dueAt = item.newDueAt;
            milestone.version += 1;
            savings += item.oldAmount - item.newAmount;
            emit MilestoneReassigned(
                offer.orderId,
                offer.outgoing,
                offer.replacement,
                item.id,
                item.oldAmount,
                item.newAmount,
                item.oldDueAt,
                item.newDueAt,
                offer.handoffHash
            );
        }
    }
}
