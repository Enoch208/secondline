// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {EscrowV3Fixture} from "./helpers/EscrowV3Fixture.sol";

contract EscrowV3CreateTest is EscrowV3Fixture {
    function test_constructorExposesImmutableTerms() public view {
        assertEq(escrow.reviewPeriod(), REVIEW);
        assertEq(escrow.gracePeriod(), GRACE);
        assertEq(escrow.maxMilestones(), 16);
        assertEq(escrow.capOf(address(0)), NATIVE_CAP);
        assertEq(escrow.capOf(address(token)), TOKEN_CAP);
        assertEq(escrow.capOf(stranger), 0);
        assertEq(escrow.orderCount(), 0);
    }

    function test_constructorRejectsInvalidConfiguration() public {
        vm.expectRevert(Errors.InvalidConfiguration.selector);
        new SecondlineEscrowV3(address(0), 0, 0, REVIEW, GRACE, RESOLUTION);
        vm.expectRevert(Errors.InvalidConfiguration.selector);
        new SecondlineEscrowV3(address(0), NATIVE_CAP, 1, REVIEW, GRACE, RESOLUTION);
        vm.expectRevert(Errors.InvalidConfiguration.selector);
        new SecondlineEscrowV3(address(token), NATIVE_CAP, 0, REVIEW, GRACE, RESOLUTION);
        vm.expectRevert(Errors.InvalidConfiguration.selector);
        new SecondlineEscrowV3(stranger, NATIVE_CAP, TOKEN_CAP, REVIEW, GRACE, RESOLUTION);
        vm.expectRevert(Errors.InvalidConfiguration.selector);
        new SecondlineEscrowV3(address(0), NATIVE_CAP, 0, 0, GRACE, RESOLUTION);
        vm.expectRevert(Errors.InvalidConfiguration.selector);
        new SecondlineEscrowV3(address(0), NATIVE_CAP, 0, REVIEW, 0, RESOLUTION);
    }

    function test_createStoresOrderAndMilestones() public {
        uint256 orderId = _create(address(0), _amounts(40 ether, 60 ether));
        assertEq(orderId, 1);
        assertEq(escrow.orderCount(), 1);
        IEscrow.Order memory order = _order(orderId);
        assertEq(order.customer, customer);
        assertEq(order.originalProvider, providerA);
        assertEq(order.resolver, resolver);
        assertEq(order.funded, 100 ether);
        assertEq(order.remaining, 100 ether);
        assertEq(order.milestoneCount, 2);
        assertEq(order.revision, 0);
        assertEq(uint8(order.status), uint8(IEscrow.OrderStatus.PendingAcceptance));
        IEscrow.Milestone memory second = _milestone(orderId, 1);
        assertEq(second.assignee, providerA);
        assertEq(second.amount, 60 ether);
        assertEq(second.dueAt, _dueAt(1));
        assertEq(address(escrow).balance, 100 ether);
        assertEq(escrow.escrowedByAsset(address(0)), 100 ether);
        _assertConserved(orderId);
    }

    function test_createRequiresExactNativeValue() public {
        IEscrow.OrderInput memory input = _input(address(0), _amounts(1 ether));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.IncorrectNativeValue.selector, 1 ether, 1 ether - 1));
        escrow.createOrder{value: 1 ether - 1}(input);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.IncorrectNativeValue.selector, 1 ether, 1 ether + 1));
        escrow.createOrder{value: 1 ether + 1}(input);
    }

    function test_createRejectsInvalidMilestoneCounts() public {
        IEscrow.OrderInput memory input = _input(address(0), new uint256[](0));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.InvalidMilestoneCount.selector, 0));
        escrow.createOrder(input);
        input = _input(address(0), new uint256[](17));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.InvalidMilestoneCount.selector, 17));
        escrow.createOrder(input);
    }

    function test_createAcceptsSixteenMilestones() public {
        uint256[] memory amounts = new uint256[](16);
        for (uint256 i; i < 16; ++i) {
            amounts[i] = 1 ether;
        }
        uint256 orderId = _create(address(0), amounts);
        assertEq(_order(orderId).milestoneCount, 16);
        assertEq(_milestone(orderId, 15).amount, 1 ether);
    }

    function test_createRejectsInvalidAmountsAndDates() public {
        IEscrow.OrderInput memory input = _input(address(0), _amounts(1 ether, 0));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.ZeroMilestoneAmount.selector, 1));
        escrow.createOrder{value: 1 ether}(input);
        input = _input(address(0), _amounts(1 ether));
        input.milestones[0].dueAt = ACCEPT_BY;
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.DueDateNotAfterAcceptance.selector, 0, ACCEPT_BY));
        escrow.createOrder{value: 1 ether}(input);
        input = _input(address(0), _amounts(1 ether));
        input.acceptBy = START;
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.InvalidAcceptanceDeadline.selector, START));
        escrow.createOrder{value: 1 ether}(input);
        input = _input(address(0), _amounts(NATIVE_CAP, 1));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.CapExceeded.selector, NATIVE_CAP + 1, NATIVE_CAP));
        escrow.createOrder{value: NATIVE_CAP + 1}(input);
    }

    function test_createRejectsBadParticipantsTermsAndAsset() public {
        IEscrow.OrderInput memory input = _input(address(0), _amounts(1 ether));
        input.provider = customer;
        _expectCreateRevert(input, abi.encodeWithSelector(Errors.InvalidParticipants.selector));
        input = _input(address(0), _amounts(1 ether));
        input.resolver = providerA;
        _expectCreateRevert(input, abi.encodeWithSelector(Errors.InvalidParticipants.selector));
        input = _input(address(0), _amounts(1 ether));
        input.resolver = address(0);
        _expectCreateRevert(input, abi.encodeWithSelector(Errors.InvalidParticipants.selector));
        input = _input(address(0), _amounts(1 ether));
        input.termsHash = bytes32(0);
        _expectCreateRevert(input, abi.encodeWithSelector(Errors.MissingTermsHash.selector));
        input = _input(stranger, _amounts(1 ether));
        _expectCreateRevert(input, abi.encodeWithSelector(Errors.UnsupportedAsset.selector, stranger));
    }

    function test_acceptOnlyByNamedProviderBeforeCutoff() public {
        uint256 orderId = _create(address(0), _amounts(1 ether));
        vm.prank(providerB);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotOriginalProvider.selector, providerB));
        escrow.acceptOrder(orderId);
        vm.warp(ACCEPT_BY);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.AcceptanceExpired.selector, ACCEPT_BY));
        escrow.acceptOrder(orderId);
        vm.warp(ACCEPT_BY - 1);
        vm.prank(providerA);
        escrow.acceptOrder(orderId);
        IEscrow.Order memory order = _order(orderId);
        assertEq(uint8(order.status), uint8(IEscrow.OrderStatus.Active));
        assertEq(order.revision, 1);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotPendingAcceptance.selector, orderId));
        escrow.acceptOrder(orderId);
    }

    function test_unknownOrderAndMilestoneRevert() public {
        vm.expectRevert(abi.encodeWithSelector(Errors.UnknownOrder.selector, 1));
        escrow.getOrder(1);
        uint256 orderId = _create(address(0), _amounts(1 ether));
        vm.expectRevert(abi.encodeWithSelector(Errors.UnknownMilestone.selector, orderId, 1));
        escrow.getMilestone(orderId, 1);
    }

    function _expectCreateRevert(IEscrow.OrderInput memory input, bytes memory reason) private {
        vm.prank(customer);
        vm.expectRevert(reason);
        escrow.createOrder{value: 1 ether}(input);
    }
}
