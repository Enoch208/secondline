// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3TokenTest is SigningV3Fixture {
    function test_happyPathToken() public {
        uint256 customerStart = token.balanceOf(customer);
        uint256 orderId = _active(address(token), _amounts(400e6, 600e6));
        assertEq(token.balanceOf(address(escrow)), 1_000e6);
        assertEq(customerStart - token.balanceOf(customer), 1_000e6);
        assertEq(escrow.escrowedByAsset(address(token)), 1_000e6);
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        vm.warp(uint256(_dueAt(1)) + GRACE);
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 1, 500e6, uint64(block.timestamp + 3 days)));
        _execute(_offer(orderId, providerA, providerB, items), providerBKey, 0);
        _submit(orderId, 1, providerB);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 1);
        _withdrawToken(providerA, 400e6);
        _withdrawToken(providerB, 500e6);
        _withdrawToken(customer, 100e6);
        assertEq(token.balanceOf(address(escrow)), 0);
        assertEq(escrow.claimableByAsset(address(token)), 0);
        assertEq(escrow.escrowedByAsset(address(token)), 0);
        _assertConserved(orderId);
    }

    function test_tokenOrderRejectsNativeValue() public {
        IEscrow.OrderInput memory input = _input(address(token), _amounts(1e6));
        vm.deal(customer, 1 ether);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.IncorrectNativeValue.selector, 0, 1));
        escrow.createOrder{value: 1}(input);
    }

    function test_tokenCapEnforced() public {
        IEscrow.OrderInput memory input = _input(address(token), _amounts(TOKEN_CAP, 1));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.CapExceeded.selector, TOKEN_CAP + 1, TOKEN_CAP));
        escrow.createOrder(input);
    }

    function test_feeOnTransferFundingRejectedByBalanceDelta() public {
        token.setFeeBasisPoints(100);
        IEscrow.OrderInput memory input = _input(address(token), _amounts(1_000e6));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.FundingDeltaMismatch.selector, 1_000e6, 990e6));
        escrow.createOrder(input);
        assertEq(escrow.orderCount(), 0);
    }

    function test_insufficientAllowanceReverts() public {
        vm.prank(customer);
        token.approve(address(escrow), 1e6 - 1);
        IEscrow.OrderInput memory input = _input(address(token), _amounts(1e6));
        vm.prank(customer);
        vm.expectRevert();
        escrow.createOrder(input);
        assertEq(escrow.orderCount(), 0);
    }

    function test_failedTokenTransferKeepsCredit() public {
        uint256 orderId = _active(address(token), _amounts(5e6));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        token.setTransfersReturnFalse(true);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(token)));
        escrow.withdraw(address(token));
        assertEq(escrow.claimable(address(token), providerA), 5e6);
        assertEq(escrow.claimableByAsset(address(token)), 5e6);
        token.setTransfersReturnFalse(false);
        _withdrawToken(providerA, 5e6);
    }

    function test_nativeOnlyDeploymentRejectsTokens() public {
        SecondlineEscrowV3 nativeOnly = new SecondlineEscrowV3(address(0), NATIVE_CAP, 0, REVIEW, GRACE, RESOLUTION);
        assertEq(nativeOnly.capOf(address(token)), 0);
        IEscrow.OrderInput memory input = _input(address(token), _amounts(1e6));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.UnsupportedAsset.selector, address(token)));
        nativeOnly.createOrder(input);
    }

    function test_nativeOnlyDeploymentHasNoToken() public {
        SecondlineEscrowV3 nativeOnly = new SecondlineEscrowV3(address(0), NATIVE_CAP, 0, REVIEW, GRACE, RESOLUTION);
        assertEq(nativeOnly.token(), address(0));
        assertEq(nativeOnly.capOf(address(0)), NATIVE_CAP);
    }

    function test_unsolicitedTokenTransferCreatesNoCredit() public {
        vm.prank(customer);
        token.transfer(address(escrow), 7e6);
        assertEq(escrow.escrowedByAsset(address(token)), 0);
        assertEq(escrow.claimableByAsset(address(token)), 0);
        assertEq(escrow.claimable(address(token), customer), 0);
        _assertSolvent(address(token));
    }

    function _withdrawToken(address recipient, uint256 expected) private {
        uint256 before = token.balanceOf(recipient);
        vm.prank(recipient);
        escrow.withdraw(address(token));
        assertEq(token.balanceOf(recipient) - before, expected);
    }
}
