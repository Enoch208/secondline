// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3} from "../../../src/v3/ISecondlineEscrowV3.sol";

contract ReentrantReceiverV3 {
    ISecondlineEscrowV3 public immutable escrow;
    uint256 public receivedCount;
    bool public reentryAttempted;
    bool public reentrySucceeded;

    constructor(ISecondlineEscrowV3 target) {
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

contract ReentrantRecipientV3 {
    ISecondlineEscrowV3 public immutable escrow;
    address public immutable sink;
    address public immutable spare;
    uint256 public receivedCount;
    bool public reentryAttempted;
    bool public reentrySucceeded;
    bytes public reentryRevert;

    constructor(ISecondlineEscrowV3 target, address sink_, address spare_) {
        escrow = target;
        sink = sink_;
        spare = spare_;
    }

    function pull(address asset) external {
        escrow.withdraw(asset);
    }

    function pullTo(address recipient) external {
        escrow.withdrawTo(address(0), recipient);
    }

    receive() external payable {
        receivedCount += 1;
        if (reentryAttempted) return;
        reentryAttempted = true;
        try escrow.withdrawTo(spare, sink) {
            reentrySucceeded = true;
        } catch (bytes memory reason) {
            reentryRevert = reason;
        }
    }
}
