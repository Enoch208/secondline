// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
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
        assertEq(uint8(_milestone(orderId, 2).status), uint8(IEscrow.MilestoneStatus.Disputed));
        vm.startPrank(providerA);
        escrow.claimUncontested(orderId, 0);
        escrow.claimUncontested(orderId, 1);
        vm.stopPrank();
        assertEq(_claimable(providerA), 60 ether);
        _assertConserved(orderId);
    }
}
