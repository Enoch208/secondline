// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {BlacklistToken, BurnableToken} from "./mocks/TokenMocksV3.sol";
import {EscrowV3Fixture} from "./helpers/EscrowV3Fixture.sol";

contract EscrowV3AdversarialTest is EscrowV3Fixture {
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
        vm.expectRevert();
        target.withdraw(address(rt));
        assertEq(target.claimable(address(rt), providerB), 10e6);
        assertEq(target.claimableByAsset(address(rt)), 10e6);
    }
}
