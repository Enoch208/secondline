// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {SecondlineEscrowV2} from "../src/SecondlineEscrowV2.sol";

contract Deploy is Script {
    uint256 private constant QIE_MAINNET = 1990;
    uint256 private constant PILOT_REVIEW = 48 hours;
    uint256 private constant PILOT_GRACE = 24 hours;

    error MainnetRequiresPilotPeriods(uint256 review, uint256 grace);
    error PeriodOutOfRange(uint256 period);

    function run() external returns (SecondlineEscrowV2 escrow) {
        address token = vm.envOr("SECONDLINE_TOKEN", address(0));
        uint256 nativeCap = vm.envUint("SECONDLINE_NATIVE_CAP");
        uint256 tokenCap = vm.envOr("SECONDLINE_TOKEN_CAP", uint256(0));
        uint256 review = vm.envOr("SECONDLINE_REVIEW_PERIOD", PILOT_REVIEW);
        uint256 grace = vm.envOr("SECONDLINE_GRACE_PERIOD", PILOT_GRACE);
        if (block.chainid == QIE_MAINNET && (review != PILOT_REVIEW || grace != PILOT_GRACE)) {
            revert MainnetRequiresPilotPeriods(review, grace);
        }
        vm.startBroadcast();
        escrow = new SecondlineEscrowV2(token, nativeCap, tokenCap, _period(review), _period(grace));
        vm.stopBroadcast();
    }

    function _period(uint256 value) private pure returns (uint64) {
        if (value > type(uint64).max) revert PeriodOutOfRange(value);
        return uint64(value);
    }
}
