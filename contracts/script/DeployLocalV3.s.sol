// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {SecondlineEscrowV3} from "../src/v3/SecondlineEscrowV3.sol";
import {MockToken} from "../test/mocks/MockToken.sol";

contract DeployLocalV3 is Script {
    uint256 private constant ANVIL = 31337;

    error LocalOnly(uint256 chainId);

    function run() external returns (SecondlineEscrowV3 escrow, MockToken token) {
        if (block.chainid != ANVIL) revert LocalOnly(block.chainid);
        vm.startBroadcast();
        token = new MockToken();
        escrow = new SecondlineEscrowV3(address(token), 1_000 ether, 1_000_000e6, 300, 120, 60);
        token.mint(msg.sender, 1_000_000e6);
        vm.stopBroadcast();
    }
}
