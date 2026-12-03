// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3} from "../../../src/v3/ISecondlineEscrowV3.sol";

contract FallbackReturnsTrue {
    fallback() external {
        assembly {
            mstore(0, 1)
            return(0, 32)
        }
    }
}

contract FallbackEchoes {
    fallback() external {
        assembly {
            calldatacopy(0, 0, calldatasize())
            return(0, calldatasize())
        }
    }
}

contract ReentrantCustomerV3 {
    ISecondlineEscrowV3 internal immutable ESCROW;
    uint256 public pendingOrder;
    bytes public reentryRevert;
    bool public reentered;

    constructor(ISecondlineEscrowV3 target) {
        ESCROW = target;
    }

    function create(ISecondlineEscrowV3.OrderInput calldata input) external payable returns (uint256 orderId) {
        orderId = ESCROW.createOrder{value: msg.value}(input);
    }

    function setPending(uint256 orderId) external {
        pendingOrder = orderId;
    }

    function cancel(uint256 orderId) external {
        ESCROW.cancelUnaccepted(orderId);
    }

    function pull() external {
        ESCROW.withdraw(address(0));
    }

    receive() external payable {
        if (reentered) return;
        reentered = true;
        try ESCROW.cancelUnaccepted(pendingOrder) {}
        catch (bytes memory reason) {
            reentryRevert = reason;
        }
    }
}
