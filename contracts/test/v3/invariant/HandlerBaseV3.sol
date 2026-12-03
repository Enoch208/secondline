// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {CommonBase} from "forge-std/Base.sol";
import {StdUtils} from "forge-std/StdUtils.sol";
import {SecondlineEscrowV3} from "../../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {MockToken} from "../../mocks/MockToken.sol";
import {DigestsV3} from "../helpers/DigestsV3.sol";

abstract contract HandlerBaseV3 is CommonBase, StdUtils {
    bytes32 internal constant TERMS = keccak256("terms-v1");
    bytes32 internal constant HANDOFF = keccak256("handoff-package");

    SecondlineEscrowV3 public immutable escrow;
    MockToken public immutable token;
    address public immutable customer;
    address public immutable resolver;
    address[3] internal providers;
    mapping(address account => uint256) internal keyOf;

    uint256[] public orderIds;
    mapping(address asset => uint256) public ghostFunded;
    mapping(address asset => uint256) public ghostWithdrawn;
    mapping(uint256 orderId => mapping(uint16 id => uint256)) public ghostTerminalTransitions;
    mapping(uint256 orderId => mapping(uint16 id => uint64)) public ghostVersion;
    uint256 public versionRegressions;
    uint256 public migrations;
    uint256 public settlements;

    constructor(SecondlineEscrowV3 target, MockToken asset, address payer, uint256 payerKey, address arbiter) {
        escrow = target;
        token = asset;
        customer = payer;
        resolver = arbiter;
        keyOf[payer] = payerKey;
        for (uint256 i; i < 3; ++i) {
            uint256 key = uint256(keccak256(abi.encode("handler-provider", i)));
            providers[i] = vm.addr(key);
            keyOf[providers[i]] = key;
        }
    }

    modifier observed() {
        _;
        _observeVersions();
    }

    function orderCount() external view returns (uint256) {
        return orderIds.length;
    }

    function provider(uint256 index) external view returns (address) {
        return providers[index];
    }

    function _pick(uint256 orderSeed, uint256 idSeed)
        internal
        view
        returns (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone)
    {
        if (orderIds.length == 0) return (false, 0, 0, order, milestone);
        orderId = orderIds[orderSeed % orderIds.length];
        order = escrow.getOrder(orderId);
        id = uint16(idSeed % order.milestoneCount);
        milestone = escrow.getMilestone(orderId, id);
        found = true;
    }

    function _isActive(IEscrow.Order memory order) internal pure returns (bool) {
        return order.status == IEscrow.OrderStatus.Active;
    }

    function _cutoff(IEscrow.Milestone memory milestone) internal view returns (uint256) {
        return uint256(milestone.dueAt) + escrow.gracePeriod();
    }

    function _reviewEnd(IEscrow.Milestone memory milestone) internal view returns (uint256) {
        uint256 start = milestone.submittedAt > milestone.dueAt ? milestone.submittedAt : milestone.dueAt;
        return start + escrow.reviewPeriod();
    }

    function _sign(address signer, bytes32 structHash) internal view returns (bytes memory) {
        bytes32 digest = DigestsV3.typed(escrow.domainSeparator(), structHash);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(keyOf[signer], digest);
        return abi.encodePacked(r, s, v);
    }

    function _terminal(uint256 orderId, uint16 id) internal {
        ghostTerminalTransitions[orderId][id] += 1;
        settlements += 1;
    }

    function _otherProvider(address current, uint256 seed) internal view returns (address replacement) {
        replacement = providers[seed % 3];
        if (replacement == current) replacement = providers[(seed % 3 + 1) % 3];
    }

    function _observeVersions() internal {
        for (uint256 i; i < orderIds.length; ++i) {
            uint256 orderId = orderIds[i];
            uint16 count = escrow.getOrder(orderId).milestoneCount;
            for (uint16 id; id < count; ++id) {
                uint64 live = escrow.getMilestone(orderId, id).version;
                if (live < ghostVersion[orderId][id]) versionRegressions += 1;
                ghostVersion[orderId][id] = live;
            }
        }
    }

    function _pickAsset(uint256 seed) internal view returns (address) {
        return seed % 2 == 1 ? address(token) : address(0);
    }

    function _mutualSettlement(uint256 orderId, uint16 id, uint256 splitSeed)
        internal
        view
        returns (IEscrow.Settlement memory)
    {
        IEscrow.Order memory order = escrow.getOrder(orderId);
        IEscrow.Milestone memory milestone = escrow.getMilestone(orderId, id);
        return IEscrow.Settlement(
            orderId,
            id,
            milestone.version,
            order.asset,
            bound(splitSeed, 0, milestone.amount),
            keccak256("mutual"),
            uint64(block.timestamp)
        );
    }
}
