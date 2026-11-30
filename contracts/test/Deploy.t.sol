// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {SecondlineEscrowV2} from "../src/SecondlineEscrowV2.sol";

contract DeployScriptTest is Test {
    Deploy private script;

    function setUp() public {
        script = new Deploy();
        vm.setEnv("SECONDLINE_NATIVE_CAP", "5000000000000000000");
        vm.setEnv("SECONDLINE_TOKEN", "0x0000000000000000000000000000000000000000");
        vm.setEnv("SECONDLINE_TOKEN_CAP", "0");
        vm.setEnv("SECONDLINE_REVIEW_PERIOD", "172800");
        vm.setEnv("SECONDLINE_GRACE_PERIOD", "86400");
    }

    function test_deploysPilotTermsFromEnvironment() public {
        vm.chainId(1990);
        SecondlineEscrowV2 escrow = script.run();
        assertEq(escrow.capOf(address(0)), 5 ether);
        assertEq(escrow.reviewPeriod(), 48 hours);
        assertEq(escrow.gracePeriod(), 24 hours);
        assertEq(
            escrow.domainSeparator(),
            keccak256(
                abi.encode(
                    keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                    keccak256("SECONDLINE"),
                    keccak256("2"),
                    uint256(1990),
                    address(escrow)
                )
            )
        );
    }

    function test_mainnetRejectsShortPeriods() public {
        vm.chainId(1990);
        vm.setEnv("SECONDLINE_REVIEW_PERIOD", "600");
        vm.expectRevert(abi.encodeWithSelector(Deploy.MainnetRequiresPilotPeriods.selector, 600, 24 hours));
        script.run();
    }

    function test_testnetAllowsShortPeriods() public {
        vm.chainId(1983);
        vm.setEnv("SECONDLINE_REVIEW_PERIOD", "600");
        vm.setEnv("SECONDLINE_GRACE_PERIOD", "300");
        SecondlineEscrowV2 escrow = script.run();
        assertEq(escrow.reviewPeriod(), 600);
        assertEq(escrow.gracePeriod(), 300);
    }
}
