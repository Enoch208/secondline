// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {DeployV3} from "../../script/DeployV3.s.sol";
import {DeployLocalV3} from "../../script/DeployLocalV3.s.sol";
import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {MockToken} from "../mocks/MockToken.sol";

contract DeployV3ScriptTest is Test {
    address private constant QUSDC = 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5;

    DeployV3 private script = new DeployV3();

    function _mainnet() private {
        vm.chainId(1990);
        deployCodeTo("MockToken.sol:MockToken", QUSDC);
    }

    function _expectPin(string memory field, address token, uint256 nativeCap, uint256 tokenCap, uint256[3] memory p)
        private
    {
        vm.expectRevert(abi.encodeWithSelector(DeployV3.MainnetPinMismatch.selector, field));
        script.deploy(token, nativeCap, tokenCap, p[0], p[1], p[2]);
    }

    function test_mainnetDeploysWithPins() public {
        _mainnet();
        SecondlineEscrowV3 escrow = script.deploy(QUSDC, 100 ether, 500_000_000, 48 hours, 24 hours, 14 days);
        assertEq(escrow.token(), QUSDC);
        assertEq(escrow.capOf(QUSDC), 500_000_000);
        assertEq(escrow.capOf(address(0)), 100 ether);
        assertEq(escrow.reviewPeriod(), 48 hours);
        assertEq(escrow.gracePeriod(), 24 hours);
        assertEq(escrow.resolutionPeriod(), 14 days);
        assertEq(
            escrow.domainSeparator(),
            keccak256(
                abi.encode(
                    keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                    keccak256("SECONDLINE"),
                    keccak256("3"),
                    uint256(1990),
                    address(escrow)
                )
            )
        );
    }

    function test_mainnetRejectsWrongToken() public {
        _mainnet();
        _expectPin("token", address(1), 100 ether, 500_000_000, [uint256(48 hours), 24 hours, 14 days]);
    }

    function test_mainnetRejectsWrongCaps() public {
        _mainnet();
        _expectPin("tokenCap", QUSDC, 100 ether, 500_000_001, [uint256(48 hours), 24 hours, 14 days]);
        _expectPin("nativeCap", QUSDC, 5 ether, 500_000_000, [uint256(48 hours), 24 hours, 14 days]);
    }

    function test_mainnetRejectsWrongPeriods() public {
        _mainnet();
        _expectPin("review", QUSDC, 100 ether, 500_000_000, [uint256(600), 24 hours, 14 days]);
        _expectPin("grace", QUSDC, 100 ether, 500_000_000, [uint256(48 hours), 300, 14 days]);
        _expectPin("resolution", QUSDC, 100 ether, 500_000_000, [uint256(48 hours), 24 hours, 60]);
    }

    function test_testnetAllowsOtherTerms() public {
        vm.chainId(1983);
        deployCodeTo("MockToken.sol:MockToken", QUSDC);
        SecondlineEscrowV3 escrow = script.deploy(QUSDC, 5 ether, 1_000_000, 600, 300, 120);
        assertEq(escrow.reviewPeriod(), 600);
        assertEq(escrow.resolutionPeriod(), 120);
    }

    function test_localDeploysTokenAndEscrow() public {
        vm.chainId(31337);
        (SecondlineEscrowV3 escrow, MockToken token) = new DeployLocalV3().run();
        assertEq(escrow.token(), address(token));
        assertEq(token.decimals(), 6);
        assertEq(escrow.capOf(address(0)), 1_000 ether);
        assertEq(escrow.capOf(address(token)), 1_000_000e6);
        assertEq(escrow.reviewPeriod(), 300);
        assertEq(escrow.gracePeriod(), 120);
        assertEq(escrow.resolutionPeriod(), 60);
        assertEq(token.balanceOf(address(this)), 1_000_000e6);
    }

    function test_localRefusesOtherChains() public {
        DeployLocalV3 local = new DeployLocalV3();
        vm.chainId(1990);
        vm.expectRevert(abi.encodeWithSelector(DeployLocalV3.LocalOnly.selector, 1990));
        local.run();
    }
}
