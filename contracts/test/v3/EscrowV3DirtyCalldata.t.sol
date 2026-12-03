// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3DirtyCalldataTest is SigningV3Fixture {
    function _word(bytes memory data, uint256 offset) private pure returns (uint256 value) {
        assembly {
            value := mload(add(add(data, 32), offset))
        }
    }

    function _setWord(bytes memory data, uint256 offset, uint256 value) private pure {
        assembly {
            mstore(add(add(data, 32), offset), value)
        }
    }

    function test_NE_dirtyItemIdRejectedByDecoder() public {
        uint256 orderId = _activeNative(_amounts(10 ether));
        vm.warp(uint256(_dueAt(0)) + GRACE);
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 9 ether, uint64(block.timestamp + 3 days)));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        bytes memory replacementSig = _sign(providerBKey, _migrationDigest(offer));
        bytes memory clean = abi.encodeCall(escrow.migrate, (offer, replacementSig, bytes("")));
        bytes memory dirty = abi.encodePacked(clean);
        uint256 offerStart = 4 + _word(dirty, 4);
        uint256 itemsStart = offerStart + _word(dirty, offerStart + 4 * 32);
        assertEq(_word(dirty, itemsStart), 1);
        assertEq(_word(dirty, itemsStart + 32), 0);
        _setWord(dirty, itemsStart + 32, 0x10000);
        vm.prank(customer);
        (bool dirtyAccepted,) = address(escrow).call(dirty);
        assertFalse(dirtyAccepted, "dirty id must not be accepted");
        assertEq(_milestone(orderId, 0).assignee, providerA);
        vm.prank(customer);
        (bool cleanAccepted,) = address(escrow).call(clean);
        assertTrue(cleanAccepted, "clean control");
        assertEq(_milestone(orderId, 0).assignee, providerB);
    }
}
