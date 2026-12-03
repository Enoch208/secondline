// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3FuzzTest is SigningV3Fixture {
    function testFuzz_createFundsExactTotal(uint8 countSeed, uint256 amountSeed) public {
        uint256 count = bound(countSeed, 1, 16);
        uint256[] memory amounts = new uint256[](count);
        for (uint256 i; i < count; ++i) {
            amounts[i] = bound(uint256(keccak256(abi.encode(amountSeed, i))), 1, NATIVE_CAP / 16);
        }
        uint256 orderId = _create(address(0), amounts);
        assertEq(_order(orderId).funded, _sum(amounts));
        assertEq(address(escrow).balance, _sum(amounts));
        _assertConserved(orderId);
    }

    function testFuzz_resolverSplitConserves(uint256 amount, uint256 providerAmount) public {
        amount = bound(amount, 1, NATIVE_CAP);
        providerAmount = bound(providerAmount, 0, amount);
        uint256 orderId = _activeNative(_amounts(amount));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
        vm.prank(resolver);
        escrow.resolveDispute(orderId, 0, providerAmount, keccak256("ruling"));
        assertEq(_claimable(providerA), providerAmount);
        assertEq(_claimable(customer), amount - providerAmount);
        _assertConserved(orderId);
        _assertSolvent(address(0));
    }

    function testFuzz_migrationSavingsConserve(uint256 oldAmount, uint256 newAmount, uint256 elapsed) public {
        oldAmount = bound(oldAmount, 1, NATIVE_CAP);
        newAmount = bound(newAmount, 1, oldAmount);
        elapsed = bound(elapsed, 0, 30 days);
        uint256 orderId = _activeNative(_amounts(oldAmount));
        vm.warp(block.timestamp + elapsed);
        bool overdue = block.timestamp >= uint256(_dueAt(0)) + GRACE;
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, newAmount, uint64(block.timestamp + 1 days)));
        _execute(_offer(orderId, providerA, providerB, items), providerBKey, overdue ? 0 : providerAKey);
        assertEq(_claimable(customer), oldAmount - newAmount);
        assertEq(_milestone(orderId, 0).amount, newAmount);
        _submit(orderId, 0, providerB);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        assertEq(_claimable(providerB), newAmount);
        assertEq(escrow.escrowedByAsset(address(0)), 0);
        _assertConserved(orderId);
        _assertSolvent(address(0));
    }

    function testFuzz_withdrawPaysExactlyOnce(uint256 amount) public {
        amount = bound(amount, 1, NATIVE_CAP);
        uint256 orderId = _activeNative(_amounts(amount));
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        uint256 before = providerA.balance;
        vm.prank(providerA);
        escrow.withdraw(address(0));
        assertEq(providerA.balance - before, amount);
        vm.prank(providerA);
        vm.expectRevert();
        escrow.withdraw(address(0));
        assertEq(address(escrow).balance, 0);
    }

    function testFuzz_stalledSplitConserves(uint256 amount, bool useToken) public {
        address asset = useToken ? address(token) : address(0);
        amount = bound(amount, 1, escrow.capOf(asset));
        uint256 orderId = _active(asset, _amounts(amount));
        _submit(orderId, 0, providerA);
        _dispute(orderId, 0);
        vm.warp(block.timestamp + RESOLUTION);
        vm.prank(customer);
        escrow.settleStalledDispute(orderId, 0);
        uint256 toProvider = escrow.claimable(asset, providerA);
        assertEq(toProvider + escrow.claimable(asset, customer), amount);
        assertEq(toProvider, amount / 2);
        _assertConserved(orderId);
    }

    function testFuzz_reviewCutoffIsLaterOfSubmissionAndDue(uint64 offset) public {
        uint256 orderId = _activeNative(_amounts(10 ether));
        uint256 submitAt = START + bound(offset, 0, uint256(FIRST_DUE - START) + GRACE - 1);
        vm.warp(submitAt);
        _submit(orderId, 0, providerA);
        uint256 cutoff = (submitAt > FIRST_DUE ? submitAt : FIRST_DUE) + REVIEW;
        vm.warp(cutoff - 1);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.ReviewWindowOpen.selector, 0, cutoff));
        escrow.claimUncontested(orderId, 0);
        vm.warp(cutoff);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(Errors.DisputeWindowClosed.selector, 0, cutoff));
        escrow.disputeMilestone(orderId, 0, keccak256("late"));
        vm.prank(providerA);
        escrow.claimUncontested(orderId, 0);
        assertEq(_claimable(providerA), 10 ether);
    }

    function testFuzz_withdrawToConserves(uint256 amount, address recipient, bool useToken) public {
        assumePayable(recipient);
        assumeNotPrecompile(recipient);
        assumeNotForgeAddress(recipient);
        vm.assume(recipient != address(escrow) && recipient != address(0) && recipient != address(token));
        address asset = useToken ? address(token) : address(0);
        amount = bound(amount, 1, escrow.capOf(asset));
        _settledOn(escrow, asset, amount, providerA);
        uint256 before = useToken ? token.balanceOf(recipient) : recipient.balance;
        uint256 escrowBefore = useToken ? token.balanceOf(address(escrow)) : address(escrow).balance;
        vm.prank(providerA);
        escrow.withdrawTo(asset, recipient);
        uint256 afterBalance = useToken ? token.balanceOf(recipient) : recipient.balance;
        uint256 escrowAfter = useToken ? token.balanceOf(address(escrow)) : address(escrow).balance;
        assertEq(afterBalance - before, amount);
        assertEq(escrowBefore - escrowAfter, amount);
        assertEq(escrow.claimable(asset, providerA), 0);
        assertEq(escrow.claimableByAsset(asset), 0);
        assertEq(escrow.shortfall(asset), 0);
    }
}
