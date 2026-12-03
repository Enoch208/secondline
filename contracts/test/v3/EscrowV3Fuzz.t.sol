// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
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
        _execute(_offer(orderId, providerA, providerB, items), items, providerBKey, overdue ? 0 : providerAKey);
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
}
