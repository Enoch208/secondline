// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineEscrowV3} from "../../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../../src/v3/ISecondlineEventsV3.sol";
import {MockToken} from "../../mocks/MockToken.sol";
import {DigestsV3} from "../helpers/DigestsV3.sol";
import {EscrowV3HandlerActions} from "./EscrowV3HandlerActions.sol";

contract EscrowV3Handler is EscrowV3HandlerActions {
    address internal constant SINK = address(uint160(uint256(keccak256("handler-sink"))));

    constructor(SecondlineEscrowV3 target, MockToken asset, address payer, uint256 payerKey, address arbiter)
        EscrowV3HandlerActions(target, asset, payer, payerKey, arbiter)
    {}

    function resolve(uint256 orderSeed, uint256 idSeed, uint256 splitSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Disputed) return;
        vm.prank(resolver);
        escrow.resolveDispute(orderId, id, bound(splitSeed, 0, milestone.amount), keccak256("ruling"));
        _terminal(orderId, id);
    }

    function settleStalled(uint256 orderSeed, uint256 idSeed, uint256 partySeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Disputed) return;
        uint256 cutoff = uint256(milestone.disputedAt) + escrow.resolutionPeriod();
        if (block.timestamp < cutoff) vm.warp(cutoff);
        vm.prank(partySeed % 2 == 0 ? customer : milestone.assignee);
        escrow.settleStalledDispute(orderId, id);
        _terminal(orderId, id);
    }

    function mutualByCustomer(uint256 orderSeed, uint256 idSeed, uint256 splitSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Disputed) return;
        IEscrow.Settlement memory value = _mutualSettlement(orderId, id, splitSeed);
        bytes memory signature = _sign(milestone.assignee, DigestsV3.settlement(value));
        vm.prank(customer);
        escrow.resolveMutually(value, signature);
        _terminal(orderId, id);
    }

    function mutualByAssignee(uint256 orderSeed, uint256 idSeed, uint256 splitSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Disputed) return;
        IEscrow.Settlement memory value = _mutualSettlement(orderId, id, splitSeed);
        bytes memory signature = _sign(customer, DigestsV3.settlement(value));
        vm.prank(milestone.assignee);
        escrow.resolveMutually(value, signature);
        _terminal(orderId, id);
    }

    function withdraw(uint256 actorSeed, uint256 assetSeed) external observed {
        address asset = _pickAsset(assetSeed);
        address actor = _actor(actorSeed);
        uint256 amount = escrow.claimable(asset, actor);
        if (amount == 0) return;
        vm.prank(actor);
        escrow.withdraw(asset);
        ghostWithdrawn[asset] += amount;
    }

    function withdrawTo(uint256 actorSeed, uint256 assetSeed, uint256 recipientSeed) external observed {
        address asset = _pickAsset(assetSeed);
        address actor = _actor(actorSeed);
        uint256 amount = escrow.claimable(asset, actor);
        if (amount == 0) return;
        address recipient = recipientSeed % 5 == 4 ? SINK : _actor(recipientSeed);
        vm.prank(actor);
        escrow.withdrawTo(asset, recipient);
        ghostWithdrawn[asset] += amount;
    }

    function _actor(uint256 seed) private view returns (address) {
        return seed % 4 == 3 ? customer : providers[seed % 4];
    }
}
