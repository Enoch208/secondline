// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface ISecondlineEscrowV3 {
    enum OrderStatus {
        PendingAcceptance,
        Active,
        Closed,
        Cancelled
    }

    enum MilestoneStatus {
        Open,
        Submitted,
        Disputed,
        Settled,
        Refunded,
        SplitSettled
    }

    struct MilestoneInput {
        uint256 amount;
        uint64 dueAt;
        bytes32 scopeHash;
    }

    struct OrderInput {
        address provider;
        address resolver;
        address asset;
        uint64 acceptBy;
        bytes32 termsHash;
        MilestoneInput[] milestones;
    }

    struct Order {
        address customer;
        address originalProvider;
        address resolver;
        address asset;
        uint256 funded;
        uint256 remaining;
        uint256 providerAllocated;
        uint256 customerRefundAllocated;
        uint64 acceptBy;
        uint64 revision;
        uint16 milestoneCount;
        uint16 terminalCount;
        bytes32 termsHash;
        OrderStatus status;
    }

    struct Milestone {
        address assignee;
        uint256 amount;
        uint64 dueAt;
        uint64 submittedAt;
        uint64 version;
        uint64 disputedAt;
        bytes32 scopeHash;
        bytes32 evidenceHash;
        MilestoneStatus status;
    }

    struct MigrationItem {
        uint16 id;
        uint64 version;
        uint256 oldAmount;
        uint64 oldDueAt;
        uint256 newAmount;
        uint64 newDueAt;
    }

    struct Migration {
        uint256 orderId;
        address outgoing;
        address replacement;
        address asset;
        MigrationItem[] items;
        bytes32 termsHash;
        bytes32 handoffHash;
        uint64 expiry;
    }

    struct Settlement {
        uint256 orderId;
        uint16 milestoneId;
        uint64 version;
        address asset;
        uint256 providerAmount;
        bytes32 resolutionHash;
        uint64 expiry;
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
    event Withdrawn(address indexed recipient, address indexed asset, uint256 amount);

    function createOrder(OrderInput calldata input) external payable returns (uint256 orderId);
    function acceptOrder(uint256 orderId) external;
    function cancelUnaccepted(uint256 orderId) external;
    function submitMilestone(uint256 orderId, uint16 id, bytes32 evidenceHash) external;
    function approveMilestone(uint256 orderId, uint16 id) external;
    function disputeMilestone(uint256 orderId, uint16 id, bytes32 reasonHash) external;
    function claimUncontested(uint256 orderId, uint16 id) external;
    function migrate(Migration calldata offer, bytes calldata replacementSig, bytes calldata outgoingSig) external;
    function refundOpen(
        uint256 orderId,
        uint16 id,
        uint64 expectedVersion,
        uint64 expiry,
        bytes calldata outgoingConsent
    ) external;
    function resolveDispute(uint256 orderId, uint16 id, uint256 providerAmount, bytes32 resolutionHash) external;
    function resolveMutually(Settlement calldata settlement, bytes calldata providerSig) external;
    function withdraw(address asset) external;

    function getOrder(uint256 orderId) external view returns (Order memory);
    function getMilestone(uint256 orderId, uint16 id) external view returns (Milestone memory);
    function claimable(address asset, address recipient) external view returns (uint256);
    function orderCount() external view returns (uint256);
    function capOf(address asset) external view returns (uint256);
    function reviewPeriod() external view returns (uint64);
    function gracePeriod() external view returns (uint64);
    function resolutionPeriod() external view returns (uint64);
    function token() external view returns (address);
    function maxMilestones() external view returns (uint16);
    function escrowedByAsset(address asset) external view returns (uint256);
    function claimableByAsset(address asset) external view returns (uint256);
    function domainSeparator() external view returns (bytes32);
    function migrationDigest(Migration calldata offer) external view returns (bytes32);
    function refundConsentDigest(
        uint256 orderId,
        uint16 milestoneId,
        uint64 version,
        address asset,
        uint256 amount,
        uint64 expiry
    ) external view returns (bytes32);
    function settlementDigest(Settlement calldata settlement) external view returns (bytes32);
}
