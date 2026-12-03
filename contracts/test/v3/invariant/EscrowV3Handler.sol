// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineEscrowV3} from "../../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../../src/v3/ISecondlineEventsV3.sol";
import {MockToken} from "../../mocks/MockToken.sol";
import {DigestsV3} from "../helpers/DigestsV3.sol";
import {HandlerBaseV3} from "./HandlerBaseV3.sol";

contract EscrowV3Handler is HandlerBaseV3 {
    constructor(SecondlineEscrowV3 target, MockToken asset, address payer, address arbiter)
        HandlerBaseV3(target, asset, payer, arbiter)
    {}

    function create(uint256 countSeed, uint256 amountSeed, uint256 providerSeed, bool useToken) external {
        uint256 count = bound(countSeed, 1, 4);
        address asset = useToken ? address(token) : address(0);
        uint256 unit = useToken ? 1e6 : 1 ether;
        IEscrow.OrderInput memory input;
        input.provider = providers[providerSeed % 3];
        input.resolver = resolver;
        input.asset = asset;
        input.acceptBy = uint64(block.timestamp + 1 days);
        input.termsHash = TERMS;
        input.milestones = new IEscrow.MilestoneInput[](count);
        uint256 total;
        for (uint256 i; i < count; ++i) {
            uint256 amount = bound(uint256(keccak256(abi.encode(amountSeed, i))), 1, 50 * unit);
            input.milestones[i] =
                IEscrow.MilestoneInput(amount, uint64(block.timestamp + 2 days + i * 3 days), bytes32(i + 1));
            total += amount;
        }
        if (useToken) token.mint(customer, total);
        else vm.deal(customer, customer.balance + total);
        vm.prank(customer);
        uint256 orderId = escrow.createOrder{value: useToken ? 0 : total}(input);
        orderIds.push(orderId);
        ghostFunded[asset] += total;
    }

    function accept(uint256 orderSeed) external {
        (bool found, uint256 orderId,, IEscrow.Order memory order,) = _pick(orderSeed, 0);
        if (!found || order.status != IEscrow.OrderStatus.PendingAcceptance || block.timestamp >= order.acceptBy) {
            return;
        }
        vm.prank(order.originalProvider);
        escrow.acceptOrder(orderId);
    }

    function cancel(uint256 orderSeed) external {
        (bool found, uint256 orderId,, IEscrow.Order memory order,) = _pick(orderSeed, 0);
        if (!found || order.status != IEscrow.OrderStatus.PendingAcceptance) return;
        vm.prank(customer);
        escrow.cancelUnaccepted(orderId);
        for (uint16 id; id < order.milestoneCount; ++id) {
            _terminal(orderId, id);
        }
    }

    function submit(uint256 orderSeed, uint256 idSeed) external {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Open) return;
        if (block.timestamp >= _cutoff(milestone)) return;
        vm.prank(milestone.assignee);
        escrow.submitMilestone(orderId, id, keccak256(abi.encode(orderId, id, block.timestamp)));
    }

    function approve(uint256 orderSeed, uint256 idSeed) external {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Submitted) return;
        vm.prank(customer);
        escrow.approveMilestone(orderId, id);
        _terminal(orderId, id);
    }

    function dispute(uint256 orderSeed, uint256 idSeed) external {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Submitted) return;
        if (block.timestamp >= _reviewEnd(milestone)) return;
        vm.prank(customer);
        escrow.disputeMilestone(orderId, id, keccak256("reason"));
    }

    function claim(uint256 orderSeed, uint256 idSeed) external {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Submitted) return;
        uint256 cutoff = _reviewEnd(milestone);
        if (block.timestamp < cutoff) vm.warp(cutoff);
        vm.prank(milestone.assignee);
        escrow.claimUncontested(orderId, id);
        _terminal(orderId, id);
    }

    function resolve(uint256 orderSeed, uint256 idSeed, uint256 splitSeed, bool mutual) external {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Disputed) return;
        uint256 providerAmount = bound(splitSeed, 0, milestone.amount);
        if (mutual) {
            IEscrow.Settlement memory value = IEscrow.Settlement(
                orderId,
                id,
                milestone.version,
                order.asset,
                providerAmount,
                keccak256("mutual"),
                uint64(block.timestamp)
            );
            bytes memory signature = _sign(milestone.assignee, DigestsV3.settlement(value));
            vm.prank(customer);
            escrow.resolveMutually(value, signature);
        } else {
            vm.prank(resolver);
            escrow.resolveDispute(orderId, id, providerAmount, keccak256("ruling"));
        }
        _terminal(orderId, id);
    }

    function refund(uint256 orderSeed, uint256 idSeed, bool consented) external {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Open) return;
        bytes memory consent;
        uint64 expiry = uint64(block.timestamp + 1 hours);
        if (consented) {
            bytes32 structHash =
                DigestsV3.refundConsent(orderId, id, milestone.version, order.asset, milestone.amount, expiry);
            consent = _sign(milestone.assignee, structHash);
        } else if (block.timestamp < _cutoff(milestone)) {
            vm.warp(_cutoff(milestone));
        }
        vm.prank(customer);
        escrow.refundOpen(orderId, id, milestone.version, expiry, consent);
        _terminal(orderId, id);
    }

    function migrate(uint256 orderSeed, uint256 idSeed, uint256 amountSeed, uint256 replacementSeed) external {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _pick(orderSeed, idSeed);
        if (!found || !_isActive(order) || milestone.status != Events.MilestoneStatus.Open) return;
        IEscrow.MigrationItem[] memory items = new IEscrow.MigrationItem[](1);
        uint64 newDueAt = uint64(block.timestamp + 3 days);
        items[0] = IEscrow.MigrationItem(
            id, milestone.version, milestone.amount, milestone.dueAt, bound(amountSeed, 1, milestone.amount), newDueAt
        );
        IEscrow.Migration memory offer = IEscrow.Migration(
            orderId,
            milestone.assignee,
            _otherProvider(milestone.assignee, replacementSeed),
            order.asset,
            items,
            order.termsHash,
            HANDOFF,
            uint64(block.timestamp + 1 hours)
        );
        bytes32 structHash = DigestsV3.migration(offer);
        bytes memory replacementSig = _sign(offer.replacement, structHash);
        bytes memory outgoingSig = _sign(offer.outgoing, structHash);
        vm.prank(customer);
        escrow.migrate(offer, replacementSig, outgoingSig);
        migrations += 1;
    }

    function withdraw(uint256 actorSeed, bool useToken) external {
        address asset = useToken ? address(token) : address(0);
        address actor = actorSeed % 4 == 3 ? customer : providers[actorSeed % 4];
        uint256 amount = escrow.claimable(asset, actor);
        if (amount == 0) return;
        vm.prank(actor);
        escrow.withdraw(asset);
        ghostWithdrawn[asset] += amount;
    }

    function warp(uint256 secondsSeed) external {
        vm.warp(block.timestamp + bound(secondsSeed, 0, 4 days));
    }
}
