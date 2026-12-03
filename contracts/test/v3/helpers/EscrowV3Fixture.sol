// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {SecondlineEscrowV3} from "../../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../../src/v3/ISecondlineEventsV3.sol";
import {MockToken} from "../../mocks/MockToken.sol";

abstract contract EscrowV3Fixture is Test {
    uint64 internal constant REVIEW = 48 hours;
    uint64 internal constant GRACE = 24 hours;
    uint64 internal constant RESOLUTION = 14 days;
    uint256 internal constant NATIVE_CAP = 1_000 ether;
    uint256 internal constant TOKEN_CAP = 1_000_000e6;
    bytes32 internal constant TERMS = keccak256("terms-v1");
    bytes32 internal constant HANDOFF = keccak256("handoff-package");
    bytes32 internal constant EVIDENCE = keccak256("evidence-bundle");
    uint64 internal constant START = 1_800_000_000;
    uint64 internal constant ACCEPT_BY = START + 1 days;
    uint64 internal constant FIRST_DUE = START + 7 days;

    SecondlineEscrowV3 internal escrow;
    MockToken internal token;
    address internal customer;
    address internal providerA;
    address internal providerB;
    address internal providerC;
    address internal resolver;
    address internal stranger;
    uint256 internal customerKey;
    uint256 internal providerAKey;
    uint256 internal providerBKey;
    uint256 internal providerCKey;
    uint256 internal resolverKey;

    function setUp() public virtual {
        vm.warp(START);
        (customer, customerKey) = makeAddrAndKey("customer");
        (providerA, providerAKey) = makeAddrAndKey("providerA");
        (providerB, providerBKey) = makeAddrAndKey("providerB");
        (providerC, providerCKey) = makeAddrAndKey("providerC");
        (resolver, resolverKey) = makeAddrAndKey("resolver");
        stranger = makeAddr("stranger");
        token = new MockToken();
        escrow = new SecondlineEscrowV3(address(token), NATIVE_CAP, TOKEN_CAP, REVIEW, GRACE, RESOLUTION);
        vm.deal(customer, 10_000 ether);
        token.mint(customer, 10 * TOKEN_CAP);
        vm.prank(customer);
        token.approve(address(escrow), type(uint256).max);
    }

    function _amounts(uint256 first) internal pure returns (uint256[] memory amounts) {
        amounts = new uint256[](1);
        amounts[0] = first;
    }

    function _amounts(uint256 first, uint256 second) internal pure returns (uint256[] memory amounts) {
        amounts = new uint256[](2);
        amounts[0] = first;
        amounts[1] = second;
    }

    function _amounts(uint256 first, uint256 second, uint256 third) internal pure returns (uint256[] memory amounts) {
        amounts = new uint256[](3);
        amounts[0] = first;
        amounts[1] = second;
        amounts[2] = third;
    }

    function _dueAt(uint256 id) internal pure returns (uint64) {
        return FIRST_DUE + uint64(id) * 7 days;
    }

    function _input(address asset, uint256[] memory amounts) internal view returns (IEscrow.OrderInput memory input) {
        input.provider = providerA;
        input.resolver = resolver;
        input.asset = asset;
        input.acceptBy = ACCEPT_BY;
        input.termsHash = TERMS;
        input.milestones = new IEscrow.MilestoneInput[](amounts.length);
        for (uint256 i; i < amounts.length; ++i) {
            input.milestones[i] = IEscrow.MilestoneInput(amounts[i], _dueAt(i), keccak256(abi.encode("scope", i)));
        }
    }

    function _sum(uint256[] memory amounts) internal pure returns (uint256 total) {
        for (uint256 i; i < amounts.length; ++i) {
            total += amounts[i];
        }
    }

    function _create(address asset, uint256[] memory amounts) internal returns (uint256 orderId) {
        IEscrow.OrderInput memory input = _input(asset, amounts);
        uint256 value = asset == address(0) ? _sum(amounts) : 0;
        vm.prank(customer);
        orderId = escrow.createOrder{value: value}(input);
    }

    function _active(address asset, uint256[] memory amounts) internal returns (uint256 orderId) {
        orderId = _create(asset, amounts);
        vm.prank(providerA);
        escrow.acceptOrder(orderId);
    }

    function _activeNative(uint256[] memory amounts) internal returns (uint256) {
        return _active(address(0), amounts);
    }

    function _submit(uint256 orderId, uint16 id, address assignee) internal {
        vm.prank(assignee);
        escrow.submitMilestone(orderId, id, EVIDENCE);
    }

    function _settledOn(SecondlineEscrowV3 target, address asset, uint256 amount, address provider)
        internal
        returns (uint256 orderId)
    {
        IEscrow.OrderInput memory input = _input(asset, _amounts(amount));
        input.provider = provider;
        vm.prank(customer);
        orderId = target.createOrder{value: asset == address(0) ? amount : 0}(input);
        vm.prank(provider);
        target.acceptOrder(orderId);
        vm.prank(provider);
        target.submitMilestone(orderId, 0, EVIDENCE);
        vm.prank(customer);
        target.approveMilestone(orderId, 0);
    }

    function _dispute(uint256 orderId, uint16 id) internal {
        vm.prank(customer);
        escrow.disputeMilestone(orderId, id, keccak256("reason"));
    }

    function _order(uint256 orderId) internal view returns (IEscrow.Order memory) {
        return escrow.getOrder(orderId);
    }

    function _milestone(uint256 orderId, uint16 id) internal view returns (IEscrow.Milestone memory) {
        return escrow.getMilestone(orderId, id);
    }

    function _claimable(address recipient) internal view returns (uint256) {
        return escrow.claimable(address(0), recipient);
    }

    function _expectError(bytes4 selector) internal {
        vm.expectRevert(abi.encodeWithSelector(selector));
    }

    function _assertConserved(uint256 orderId) internal view {
        IEscrow.Order memory order = _order(orderId);
        assertEq(
            order.funded, order.remaining + order.providerAllocated + order.customerRefundAllocated, "funded split"
        );
        uint256 open;
        uint16 terminal;
        for (uint16 id; id < order.milestoneCount; ++id) {
            IEscrow.Milestone memory milestone = _milestone(orderId, id);
            if (uint8(milestone.status) <= uint8(Events.MilestoneStatus.Disputed)) open += milestone.amount;
            else terminal += 1;
        }
        assertEq(order.remaining, open, "remaining equals open milestones");
        assertEq(order.terminalCount, terminal, "terminal count");
    }

    function _assertSolvent(address asset) internal view {
        uint256 balance = asset == address(0) ? address(escrow).balance : token.balanceOf(address(escrow));
        assertGe(balance, escrow.escrowedByAsset(asset) + escrow.claimableByAsset(asset), "solvency");
    }
}
