// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC1271} from "@openzeppelin/contracts/interfaces/IERC1271.sol";
import {ISecondlineEscrowV2} from "../../src/ISecondlineEscrowV2.sol";

contract RejectingReceiver {}

contract ReentrantReceiver {
    ISecondlineEscrowV2 public immutable escrow;
    uint256 public receivedCount;
    bool public reentryAttempted;
    bool public reentrySucceeded;

    constructor(ISecondlineEscrowV2 target) {
        escrow = target;
    }

    function pull() external {
        escrow.withdraw(address(0));
    }

    receive() external payable {
        receivedCount += 1;
        if (reentryAttempted) return;
        reentryAttempted = true;
        try escrow.withdraw(address(0)) {
            reentrySucceeded = true;
        } catch {
            reentrySucceeded = false;
        }
    }
}

contract SmartWallet is IERC1271 {
    address public immutable owner;

    constructor(address walletOwner) {
        owner = walletOwner;
    }

    function isValidSignature(bytes32 hash, bytes memory signature) external view returns (bytes4) {
        (address recovered, ECDSA.RecoverError failure,) = ECDSA.tryRecover(hash, signature);
        bool valid = failure == ECDSA.RecoverError.NoError && recovered == owner;
        return valid ? IERC1271.isValidSignature.selector : bytes4(0xffffffff);
    }
}
