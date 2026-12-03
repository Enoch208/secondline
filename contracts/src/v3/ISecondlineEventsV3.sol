// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface ISecondlineEventsV3 {
    enum MilestoneStatus {
        Open,
        Submitted,
        Disputed,
        Settled,
        Refunded,
        SplitSettled
    }

    event OrderCreated(
        uint256 indexed orderId,
        address indexed customer,
        address indexed provider,
        address resolver,
        address asset,
        uint256 funded,
        bytes32 termsHash,
        uint16 milestoneCount
    );
    event OrderAccepted(uint256 indexed orderId, address indexed provider, uint64 revision);
    event OrderCancelled(uint256 indexed orderId, address indexed customer, uint256 refunded, uint64 revision);
    event MilestoneSubmitted(
        uint256 indexed orderId,
        uint16 indexed milestoneId,
        address indexed assignee,
        bytes32 evidenceHash,
        uint64 revision
    );
    event MilestoneDisputed(uint256 indexed orderId, uint16 indexed milestoneId, bytes32 reasonHash, uint64 revision);
    event MilestoneSettled(
        uint256 indexed orderId,
        uint16 indexed milestoneId,
        address indexed assignee,
        uint256 providerAmount,
        uint256 customerAmount,
        MilestoneStatus status,
        bytes32 resolutionHash,
        uint64 revision
    );
    event MilestoneReassigned(
        uint256 indexed orderId,
        address indexed oldAssignee,
        address indexed newAssignee,
        uint16 milestoneId,
        uint256 oldAmount,
        uint256 newAmount,
        uint64 oldDueAt,
        uint64 newDueAt,
        bytes32 handoffHash
    );
    event OrderMigrated(
        uint256 indexed orderId,
        address indexed outgoing,
        address indexed replacement,
        bytes32 digest,
        bytes32 handoffHash,
        uint256 customerRefund,
        bool overdueRecovery,
        uint64 revision
    );
    event MilestoneRefunded(uint256 indexed orderId, uint16 indexed milestoneId, uint256 amount, uint64 revision);
    event OrderClosed(uint256 indexed orderId, uint64 revision);
    event CreditAllocated(address indexed recipient, address indexed asset, uint256 indexed orderId, uint256 amount);
    event Withdrawn(address indexed owner, address indexed recipient, address indexed asset, uint256 amount);
    event DisputeTimedOut(uint256 indexed orderId, uint16 indexed milestoneId);
}
