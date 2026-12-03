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
            _find(orderSeed, idSeed, Events.MilestoneStatus.Disputed, Window.Any);
        if (!found) return;
        vm.prank(resolver);
        escrow.resolveDispute(orderId, id, bound(splitSeed, 0, milestone.amount), keccak256("ruling"));
        _terminal(orderId, id);
        _hit("resolve", order, milestone.assignee);
    }

    function settleStalled(uint256 orderSeed, uint256 idSeed, uint256 partySeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Disputed, Window.Any);
        if (!found) return;
        uint256 cutoff = uint256(milestone.disputedAt) + escrow.resolutionPeriod();
        if (block.timestamp < cutoff) vm.warp(cutoff);
        vm.prank(partySeed % 2 == 0 ? customer : milestone.assignee);
        escrow.settleStalledDispute(orderId, id);
        _terminal(orderId, id);
        _hit("settleStalled", order, milestone.assignee);
    }

    function mutualByCustomer(uint256 orderSeed, uint256 idSeed, uint256 splitSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Disputed, Window.Any);
        if (!found) return;
        IEscrow.Settlement memory value = _mutualSettlement(orderId, id, splitSeed);
        bytes memory signature = _sign(milestone.assignee, DigestsV3.settlement(value));
        vm.prank(customer);
        escrow.resolveMutually(value, signature);
        _terminal(orderId, id);
        _hit("mutualByCustomer", order, milestone.assignee);
    }

    function mutualByAssignee(uint256 orderSeed, uint256 idSeed, uint256 splitSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Disputed, Window.Any);
        if (!found) return;
        IEscrow.Settlement memory value = _mutualSettlement(orderId, id, splitSeed);
        bytes memory signature = _sign(customer, DigestsV3.settlement(value));
        vm.prank(milestone.assignee);
        escrow.resolveMutually(value, signature);
        _terminal(orderId, id);
        _hit("mutualByAssignee", order, milestone.assignee);
    }

    function withdraw(uint256 actorSeed, uint256 assetSeed) external observed {
        (bool found, address asset, address actor, uint256 amount) = _findCredit(actorSeed, assetSeed);
        if (!found) return;
        vm.prank(actor);
        escrow.withdraw(asset);
        ghostWithdrawn[asset] += amount;
        _bump("withdraw");
    }

    function withdrawTo(uint256 actorSeed, uint256 assetSeed, uint256 recipientSeed) external observed {
        (bool found, address asset, address actor, uint256 amount) = _findCredit(actorSeed, assetSeed);
        if (!found) return;
        address recipient = recipientSeed % 5 == 4 ? SINK : _actor(recipientSeed);
        vm.prank(actor);
        escrow.withdrawTo(asset, recipient);
        ghostWithdrawn[asset] += amount;
        _bump("withdrawTo");
        if (recipient == SINK) _bump(asset == address(0) ? "withdrawTo_sink_native" : "withdrawTo_sink_token");
    }

    function _findCredit(uint256 actorSeed, uint256 assetSeed)
        private
        view
        returns (bool, address asset, address actor, uint256 amount)
    {
        for (uint256 i; i < 8; ++i) {
            asset = _pickAsset(assetSeed % 2 + i / 4);
            actor = _actor(actorSeed % 4 + i);
            amount = escrow.claimable(asset, actor);
            if (amount > 0) return (true, asset, actor, amount);
        }
        return (false, address(0), address(0), 0);
    }

    function _actor(uint256 seed) private view returns (address) {
        return seed % 4 == 3 ? customer : providers[seed % 4];
    }
}
