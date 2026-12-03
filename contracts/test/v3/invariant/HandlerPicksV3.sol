// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineEscrowV3} from "../../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../../src/v3/ISecondlineEventsV3.sol";
import {MockToken} from "../../mocks/MockToken.sol";
import {HandlerBaseV3} from "./HandlerBaseV3.sol";

abstract contract HandlerPicksV3 is HandlerBaseV3 {
    enum Window {
        Any,
        BeforeCutoff,
        BeforeReviewEnd
    }

    constructor(SecondlineEscrowV3 target, MockToken asset, address payer, uint256 payerKey, address arbiter)
        HandlerBaseV3(target, asset, payer, payerKey, arbiter)
    {}

    function _find(uint256 orderSeed, uint256 idSeed, Events.MilestoneStatus wanted, Window window)
        internal
        view
        returns (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone)
    {
        uint256 count = orderIds.length;
        for (uint256 i; i < count; ++i) {
            orderId = orderIds[(orderSeed % count + i) % count];
            order = escrow.getOrder(orderId);
            if (!_isActive(order)) continue;
            for (uint256 j; j < order.milestoneCount; ++j) {
                id = uint16((idSeed % order.milestoneCount + j) % order.milestoneCount);
                milestone = escrow.getMilestone(orderId, id);
                if (milestone.status == wanted && _inWindow(milestone, window)) {
                    return (true, orderId, id, order, milestone);
                }
            }
        }
        return (false, 0, 0, order, milestone);
    }

    function _findPending(uint256 orderSeed) internal view returns (bool, uint256 orderId, IEscrow.Order memory order) {
        uint256 count = orderIds.length;
        for (uint256 i; i < count; ++i) {
            orderId = orderIds[(orderSeed % count + i) % count];
            order = escrow.getOrder(orderId);
            if (order.status == IEscrow.OrderStatus.PendingAcceptance && block.timestamp < order.acceptBy) {
                return (true, orderId, order);
            }
        }
        return (false, 0, order);
    }

    function _inWindow(IEscrow.Milestone memory milestone, Window window) private view returns (bool) {
        if (window == Window.BeforeCutoff) return block.timestamp < _cutoff(milestone);
        if (window == Window.BeforeReviewEnd) return block.timestamp < _reviewEnd(milestone);
        return true;
    }

    function _skip(uint256 first, uint256 second, uint256 oneIn) internal pure returns (bool) {
        return uint256(keccak256(abi.encode(first, second))) % oneIn != 0;
    }

    function _hit(string memory path, IEscrow.Order memory order, address assignee) internal {
        _bump(path);
        if (assignee != order.originalProvider) _bump(string.concat(path, "_migrated"));
    }

    function _bump(string memory path) internal {
        string memory key = string.concat("SECONDLINE_HIT_", path);
        vm.setEnv(key, vm.toString(vm.envOr(key, uint256(0)) + 1));
    }
}
