// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {SecondlineEscrowV3} from "../../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../../src/v3/ISecondlineEventsV3.sol";
import {MockToken} from "../../mocks/MockToken.sol";
import {EscrowV3Handler} from "./EscrowV3Handler.sol";
import {EscrowV3HandlerActions} from "./EscrowV3HandlerActions.sol";

contract EscrowV3InvariantTest is StdInvariant, Test {
    SecondlineEscrowV3 private escrow;
    MockToken private token;
    EscrowV3Handler private handler;
    address private customer;
    uint256 private customerKey;
    address private resolver = makeAddr("invariant-resolver");

    function setUp() public {
        vm.warp(1_800_000_000);
        (customer, customerKey) = makeAddrAndKey("invariant-customer");
        token = new MockToken();
        escrow = new SecondlineEscrowV3(address(token), 1_000 ether, 1_000_000e6, 48 hours, 24 hours, 14 days);
        handler = new EscrowV3Handler(escrow, token, customer, customerKey, resolver);
        vm.prank(customer);
        token.approve(address(escrow), type(uint256).max);
        bytes4[] memory selectors = new bytes4[](24);
        selectors[0] = EscrowV3HandlerActions.create.selector;
        selectors[1] = EscrowV3HandlerActions.accept.selector;
        selectors[2] = EscrowV3HandlerActions.cancel.selector;
        selectors[3] = EscrowV3HandlerActions.submit.selector;
        selectors[4] = EscrowV3HandlerActions.submit.selector;
        selectors[5] = EscrowV3HandlerActions.approve.selector;
        selectors[6] = EscrowV3HandlerActions.dispute.selector;
        selectors[7] = EscrowV3HandlerActions.dispute.selector;
        selectors[8] = EscrowV3HandlerActions.dispute.selector;
        selectors[9] = EscrowV3HandlerActions.claim.selector;
        selectors[10] = EscrowV3Handler.resolve.selector;
        selectors[11] = EscrowV3Handler.resolve.selector;
        selectors[12] = EscrowV3Handler.settleStalled.selector;
        selectors[13] = EscrowV3Handler.settleStalled.selector;
        selectors[14] = EscrowV3Handler.mutualByCustomer.selector;
        selectors[15] = EscrowV3Handler.mutualByCustomer.selector;
        selectors[16] = EscrowV3Handler.mutualByAssignee.selector;
        selectors[17] = EscrowV3Handler.mutualByAssignee.selector;
        selectors[18] = EscrowV3HandlerActions.refund.selector;
        selectors[19] = EscrowV3HandlerActions.migrate.selector;
        selectors[20] = EscrowV3HandlerActions.migrate.selector;
        selectors[21] = EscrowV3Handler.withdraw.selector;
        selectors[22] = EscrowV3Handler.withdrawTo.selector;
        selectors[23] = EscrowV3HandlerActions.warp.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
        targetContract(address(handler));
    }

    function afterInvariant() public {
        string[18] memory paths = [
            "create",
            "accept",
            "cancel",
            "submit",
            "approve",
            "dispute",
            "claim",
            "resolve",
            "settleStalled",
            "mutualByCustomer",
            "mutualByAssignee",
            "refund",
            "migrate",
            "withdraw",
            "withdrawTo",
            "withdrawTo_sink_token",
            "withdrawTo_sink_native",
            "warp"
        ];
        for (uint256 i; i < paths.length; ++i) {
            string memory key = string.concat("SECONDLINE_HIT_", paths[i]);
            console.log(paths[i], vm.envOr(key, uint256(0)), vm.envOr(string.concat(key, "_migrated"), uint256(0)));
        }
    }

    function invariant_orderFundsConserved() public view {
        uint256 count = handler.orderCount();
        for (uint256 i; i < count; ++i) {
            uint256 orderId = handler.orderIds(i);
            IEscrow.Order memory order = escrow.getOrder(orderId);
            assertEq(order.funded, order.remaining + order.providerAllocated + order.customerRefundAllocated);
            uint256 open;
            uint16 terminal;
            for (uint16 id; id < order.milestoneCount; ++id) {
                IEscrow.Milestone memory milestone = escrow.getMilestone(orderId, id);
                if (uint8(milestone.status) <= uint8(Events.MilestoneStatus.Disputed)) open += milestone.amount;
                else terminal += 1;
                assertLe(handler.ghostTerminalTransitions(orderId, id), 1, "milestone settled twice");
            }
            assertEq(order.remaining, open, "remaining equals open milestones");
            assertEq(order.terminalCount, terminal, "terminal count");
            if (order.status == IEscrow.OrderStatus.Closed || order.status == IEscrow.OrderStatus.Cancelled) {
                assertEq(order.remaining, 0, "terminal order holds no escrow");
                assertEq(order.terminalCount, order.milestoneCount, "terminal order fully terminal");
            }
        }
    }

    function invariant_assetSolvency() public view {
        _assertAsset(address(0), address(escrow).balance);
        _assertAsset(address(token), token.balanceOf(address(escrow)));
        assertEq(escrow.shortfall(address(0)), 0);
        assertEq(escrow.shortfall(address(token)), 0);
    }

    function invariant_versionsNeverDecrease() public view {
        assertEq(handler.versionRegressions(), 0, "version regressed during an action");
        uint256 count = handler.orderCount();
        for (uint256 i; i < count; ++i) {
            uint256 orderId = handler.orderIds(i);
            uint16 milestoneCount = escrow.getOrder(orderId).milestoneCount;
            for (uint16 id; id < milestoneCount; ++id) {
                assertGe(escrow.getMilestone(orderId, id).version, handler.ghostVersion(orderId, id), "version fell");
            }
        }
    }

    function invariant_resolverNeverCredited() public view {
        assertEq(escrow.claimable(address(0), resolver), 0);
        assertEq(escrow.claimable(address(token), resolver), 0);
    }

    function _assertAsset(address asset, uint256 balance) private view {
        uint256 escrowed = escrow.escrowedByAsset(asset);
        uint256 claimable = escrow.claimableByAsset(asset);
        assertGe(balance, escrowed + claimable, "balance covers liabilities");
        assertEq(
            handler.ghostFunded(asset), escrowed + claimable + handler.ghostWithdrawn(asset), "global conservation"
        );
        uint256 remaining;
        uint256 count = handler.orderCount();
        for (uint256 i; i < count; ++i) {
            IEscrow.Order memory order = escrow.getOrder(handler.orderIds(i));
            if (order.asset == asset) remaining += order.remaining;
        }
        assertEq(escrowed, remaining, "escrowed equals open order balances");
        uint256 credits = escrow.claimable(asset, customer);
        for (uint256 i; i < 3; ++i) {
            credits += escrow.claimable(asset, handler.provider(i));
        }
        assertEq(claimable, credits, "aggregate claimable equals recipient credits");
    }
}
