// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {SecondlineEscrowV3} from "../src/v3/SecondlineEscrowV3.sol";

contract DeployV3 is Script {
    uint256 private constant QIE_MAINNET = 1990;
    address private constant QUSDC = 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5;
    uint256 private constant MAINNET_TOKEN_CAP = 500_000_000;
    uint256 private constant MAINNET_NATIVE_CAP = 100 ether;
    uint256 private constant DEFAULT_REVIEW = 48 hours;
    uint256 private constant DEFAULT_GRACE = 24 hours;
    uint256 private constant DEFAULT_RESOLUTION = 14 days;

    error MainnetPinMismatch(string field);
    error PeriodOutOfRange(uint256 period);

    function run() external returns (SecondlineEscrowV3 escrow) {
        address token = vm.envAddress("SECONDLINE_TOKEN");
        uint256 tokenCap = vm.envUint("SECONDLINE_TOKEN_CAP");
        uint256 nativeCap = vm.envUint("SECONDLINE_NATIVE_CAP");
        uint256 review = vm.envOr("SECONDLINE_REVIEW_PERIOD", DEFAULT_REVIEW);
        uint256 grace = vm.envOr("SECONDLINE_GRACE_PERIOD", DEFAULT_GRACE);
        uint256 resolution = vm.envOr("SECONDLINE_RESOLUTION_PERIOD", DEFAULT_RESOLUTION);
        escrow = deploy(token, nativeCap, tokenCap, review, grace, resolution);
    }

    function deploy(
        address token,
        uint256 nativeCap,
        uint256 tokenCap,
        uint256 review,
        uint256 grace,
        uint256 resolution
    ) public returns (SecondlineEscrowV3 escrow) {
        if (block.chainid == QIE_MAINNET) {
            _requirePins(token, tokenCap, nativeCap, review, grace, resolution);
        }
        vm.startBroadcast();
        escrow =
            new SecondlineEscrowV3(token, nativeCap, tokenCap, _period(review), _period(grace), _period(resolution));
        vm.stopBroadcast();
    }

    function _requirePins(
        address token,
        uint256 tokenCap,
        uint256 nativeCap,
        uint256 review,
        uint256 grace,
        uint256 resolution
    ) private pure {
        if (token != QUSDC) revert MainnetPinMismatch("token");
        if (tokenCap != MAINNET_TOKEN_CAP) revert MainnetPinMismatch("tokenCap");
        if (nativeCap != MAINNET_NATIVE_CAP) revert MainnetPinMismatch("nativeCap");
        if (review != DEFAULT_REVIEW) revert MainnetPinMismatch("review");
        if (grace != DEFAULT_GRACE) revert MainnetPinMismatch("grace");
        if (resolution != DEFAULT_RESOLUTION) revert MainnetPinMismatch("resolution");
    }

    function _period(uint256 value) private pure returns (uint64) {
        if (value > type(uint64).max) revert PeriodOutOfRange(value);
        return uint64(value);
    }
}
