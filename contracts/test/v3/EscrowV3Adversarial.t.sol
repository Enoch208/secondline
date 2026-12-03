// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {BlacklistToken, BurnableToken} from "./mocks/TokenMocksV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3AdversarialTest is SigningV3Fixture {
    function test_M02_placeholderNoLongerShortensReview() public {
        uint256 orderId = _activeNative(_amounts(30 ether, 30 ether, 40 ether));
        for (uint16 id; id < 3; ++id) {
            _submit(orderId, id, providerA);
        }
        vm.warp(uint256(_dueAt(2)) + GRACE + 1);
        uint256 cutoff = uint256(_dueAt(2)) + REVIEW;
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.ReviewWindowOpen.selector, 2, cutoff));
        escrow.claimUncontested(orderId, 2);
        _dispute(orderId, 2);
        assertEq(uint8(_milestone(orderId, 2).status), uint8(Events.MilestoneStatus.Disputed));
        vm.startPrank(providerA);
        escrow.claimUncontested(orderId, 0);
        escrow.claimUncontested(orderId, 1);
        vm.stopPrank();
        assertEq(_claimable(providerA), 60 ether);
        _assertConserved(orderId);
    }

    function test_M01_silentResolverNoLongerLocksFunds() public {
        uint256 orderId = _activeNative(_amounts(10 ether));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
        vm.warp(block.timestamp + RESOLUTION);
        vm.prank(providerA);
        escrow.settleStalledDispute(orderId, 0);
        assertEq(_claimable(providerA), 5 ether);
        assertEq(_claimable(customer), 5 ether);
        assertEq(uint8(_order(orderId).status), uint8(IEscrow.OrderStatus.Closed));
        _assertConserved(orderId);
    }

    function test_M02_attentiveCustomerGetsEvenSplit() public {
        uint256 orderId = _activeNative(_amounts(30 ether, 70 ether));
        _submit(orderId, 0, providerA);
        _submit(orderId, 1, providerA);
        _dispute(orderId, 0);
        _dispute(orderId, 1);
        vm.warp(block.timestamp + RESOLUTION);
        vm.startPrank(customer);
        escrow.settleStalledDispute(orderId, 0);
        assertEq(_claimable(providerA), 15 ether);
        escrow.settleStalledDispute(orderId, 1);
        vm.stopPrank();
        assertEq(_claimable(providerA), 50 ether);
        assertEq(_claimable(customer), 50 ether);
        _assertConserved(orderId);
    }

    function test_I02_blacklistedRecipientRedirectsCredit() public {
        BlacklistToken usdc = new BlacklistToken();
        SecondlineEscrowV3 target =
            new SecondlineEscrowV3(address(usdc), NATIVE_CAP, TOKEN_CAP, REVIEW, GRACE, RESOLUTION);
        usdc.mint(customer, 10e6);
        vm.prank(customer);
        usdc.approve(address(target), 10e6);
        _settledOn(target, address(usdc), 10e6, providerA);
        usdc.setBlocked(providerA, true);
        vm.prank(providerA);
        vm.expectRevert(bytes("blacklisted"));
        target.withdraw(address(usdc));
        assertEq(target.claimable(address(usdc), providerA), 10e6);
        vm.prank(providerA);
        target.withdrawTo(address(usdc), stranger);
        assertEq(usdc.balanceOf(stranger), 10e6);
        assertEq(target.claimable(address(usdc), providerA), 0);
        assertEq(target.shortfall(address(usdc)), 0);
    }

    function test_I02_issuerBurnIsReportedByShortfall() public {
        BurnableToken rt = new BurnableToken();
        SecondlineEscrowV3 target =
            new SecondlineEscrowV3(address(rt), NATIVE_CAP, TOKEN_CAP, REVIEW, GRACE, RESOLUTION);
        rt.mint(customer, 20e6);
        vm.prank(customer);
        rt.approve(address(target), 20e6);
        _settledOn(target, address(rt), 10e6, providerA);
        _settledOn(target, address(rt), 10e6, providerB);
        rt.burn(address(target), 1);
        assertEq(target.shortfall(address(rt)), 1);
        vm.prank(providerA);
        target.withdraw(address(rt));
        assertEq(target.shortfall(address(rt)), 1);
        vm.prank(providerB);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, address(target), 10e6 - 1, 10e6)
        );
        target.withdraw(address(rt));
        assertEq(target.claimable(address(rt), providerB), 10e6);
        assertEq(target.claimableByAsset(address(rt)), 10e6);
    }

    function test_I03_signedSettlementIrrevocableAndPreemptsResolver() public {
        uint256 orderId = _activeNative(_amounts(10 ether));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
        IEscrow.Settlement memory s = _settlement(orderId, 0, 3 ether);
        s.expiry = uint64(block.timestamp + 30 days);
        bytes memory sig = _signSettlement(s, providerAKey);
        vm.warp(block.timestamp + 29 days);
        vm.prank(customer);
        escrow.resolveMutually(s, sig);
        vm.prank(resolver);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotActive.selector, orderId));
        escrow.resolveDispute(orderId, 0, 10 ether, keccak256("ruling"));
        assertEq(_claimable(providerA), 3 ether);
        assertEq(_claimable(customer), 7 ether);
    }

    function test_I01_capIsPerOrderNotAggregate() public {
        SecondlineEscrowV3 pilot = new SecondlineEscrowV3(address(0), 100 ether, 0, REVIEW, GRACE, RESOLUTION);
        IEscrow.OrderInput memory input = _input(address(0), _amounts(60 ether, 40 ether));
        vm.startPrank(customer);
        for (uint256 i; i < 5; ++i) {
            pilot.createOrder{value: 100 ether}(input);
        }
        input = _input(address(0), _amounts(60 ether, 40 ether + 1));
        vm.expectRevert(abi.encodeWithSelector(Errors.CapExceeded.selector, 100 ether + 1, 100 ether));
        pilot.createOrder{value: 100 ether + 1}(input);
        vm.stopPrank();
        assertEq(pilot.escrowedByAsset(address(0)), 500 ether);
        assertEq(address(pilot).balance, 500 ether);
    }

    function test_I01_pilotTokenCapIsFiveHundredUnits() public {
        SecondlineEscrowV3 pilot = new SecondlineEscrowV3(address(token), 100 ether, 500e6, REVIEW, GRACE, RESOLUTION);
        vm.startPrank(customer);
        token.approve(address(pilot), type(uint256).max);
        pilot.createOrder(_input(address(token), _amounts(300e6, 200e6)));
        vm.expectRevert(abi.encodeWithSelector(Errors.CapExceeded.selector, 500e6 + 1, 500e6));
        pilot.createOrder(_input(address(token), _amounts(300e6, 200e6 + 1)));
        vm.stopPrank();
        assertEq(pilot.escrowedByAsset(address(token)), 500e6);
        assertEq(token.balanceOf(address(pilot)), 500e6);
    }

    function test_I04_acceptFrontRunsCancelAndLocksUntilCutoff() public {
        IEscrow.OrderInput memory input = _input(address(0), _amounts(10 ether));
        input.milestones[0].dueAt = uint64(block.timestamp + 365 days);
        vm.prank(customer);
        uint256 orderId = escrow.createOrder{value: 10 ether}(input);
        vm.prank(providerA);
        escrow.acceptOrder(orderId);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.OrderNotPendingAcceptance.selector, orderId));
        escrow.cancelUnaccepted(orderId);
        vm.warp(block.timestamp + 365 days + GRACE - 1);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidRefundConsent.selector);
        escrow.refundOpen(orderId, 0, 1, uint64(block.timestamp), "");
        vm.warp(block.timestamp + 1);
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, 1, 0, "");
        assertEq(_claimable(customer), 10 ether);
    }
}
