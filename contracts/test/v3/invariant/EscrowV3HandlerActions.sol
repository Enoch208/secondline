// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineEscrowV3} from "../../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../../src/v3/ISecondlineEventsV3.sol";
import {MockToken} from "../../mocks/MockToken.sol";
import {DigestsV3} from "../helpers/DigestsV3.sol";
import {HandlerPicksV3} from "./HandlerPicksV3.sol";

abstract contract EscrowV3HandlerActions is HandlerPicksV3 {
    constructor(SecondlineEscrowV3 target, MockToken asset, address payer, uint256 payerKey, address arbiter)
        HandlerPicksV3(target, asset, payer, payerKey, arbiter)
    {}

    function create(uint256 countSeed, uint256 amountSeed, uint256 providerSeed, uint256 assetSeed) external observed {
        bool useToken = assetSeed % 2 == 1;
        uint256 count = bound(countSeed, 1, 4);
        address asset = useToken ? address(token) : address(0);
        uint256 unit = useToken ? 1e6 : 1 ether;
        IEscrow.OrderInput memory input;
        input.provider = providers[providerSeed % 3];
        input.resolver = resolver;
        input.asset = asset;
        input.acceptBy = uint64(block.timestamp + 3 days);
        input.termsHash = TERMS;
        input.milestones = new IEscrow.MilestoneInput[](count);
        uint256 total;
        for (uint256 i; i < count; ++i) {
            uint256 amount = bound(uint256(keccak256(abi.encode(amountSeed, i))), 1, 50 * unit);
            input.milestones[i] =
                IEscrow.MilestoneInput(amount, uint64(block.timestamp + 4 days + i * 3 days), bytes32(i + 1));
            total += amount;
        }
        if (useToken) token.mint(customer, total);
        else vm.deal(customer, customer.balance + total);
        vm.prank(customer);
        uint256 orderId = escrow.createOrder{value: useToken ? 0 : total}(input);
        orderIds.push(orderId);
        ghostFunded[asset] += total;
        _bump("create");
    }

    function accept(uint256 orderSeed) external observed {
        (bool found, uint256 orderId, IEscrow.Order memory order) = _findPending(orderSeed);
        if (!found) return;
        vm.prank(order.originalProvider);
        escrow.acceptOrder(orderId);
        _bump("accept");
    }

    function cancel(uint256 orderSeed) external observed {
        if (orderSeed % 4 != 0) return;
        (bool found, uint256 orderId, IEscrow.Order memory order) = _findPending(orderSeed / 4);
        if (!found) return;
        vm.prank(customer);
        escrow.cancelUnaccepted(orderId);
        for (uint16 id; id < order.milestoneCount; ++id) {
            _terminal(orderId, id);
        }
        _bump("cancel");
    }

    function submit(uint256 orderSeed, uint256 idSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Open, Window.BeforeCutoff);
        if (!found) return;
        vm.prank(milestone.assignee);
        escrow.submitMilestone(orderId, id, keccak256(abi.encode(orderId, id, block.timestamp)));
        _hit("submit", order, milestone.assignee);
    }

    function approve(uint256 orderSeed, uint256 idSeed) external observed {
        if (_skip(orderSeed, idSeed, 8)) return;
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Submitted, Window.Any);
        if (!found) return;
        vm.prank(customer);
        escrow.approveMilestone(orderId, id);
        _terminal(orderId, id);
        _hit("approve", order, milestone.assignee);
    }

    function dispute(uint256 orderSeed, uint256 idSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Submitted, Window.BeforeReviewEnd);
        if (!found) return;
        vm.prank(customer);
        escrow.disputeMilestone(orderId, id, keccak256("reason"));
        _hit("dispute", order, milestone.assignee);
    }

    function claim(uint256 orderSeed, uint256 idSeed) external observed {
        if (_skip(orderSeed, idSeed, 8)) return;
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Submitted, Window.Any);
        if (!found) return;
        uint256 cutoff = _reviewEnd(milestone);
        if (block.timestamp < cutoff) vm.warp(cutoff);
        vm.prank(milestone.assignee);
        escrow.claimUncontested(orderId, id);
        _terminal(orderId, id);
        _hit("claim", order, milestone.assignee);
    }

    function refund(uint256 orderSeed, uint256 idSeed, bool consented) external observed {
        if (_skip(orderSeed, idSeed, 3)) return;
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Open, Window.Any);
        if (!found) return;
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
        _hit("refund", order, milestone.assignee);
    }

    function migrate(uint256 orderSeed, uint256 idSeed, uint256 amountSeed, uint256 replacementSeed) external observed {
        (bool found, uint256 orderId, uint16 id, IEscrow.Order memory order, IEscrow.Milestone memory milestone) =
            _find(orderSeed, idSeed, Events.MilestoneStatus.Open, Window.Any);
        if (!found) return;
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
        _hit("migrate", order, milestone.assignee);
    }

    function warp(uint256 secondsSeed) external observed {
        vm.warp(block.timestamp + bound(secondsSeed, 0, 1 days));
    }
}
