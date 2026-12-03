// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {SecondlineEscrowV3} from "../../src/v3/SecondlineEscrowV3.sol";
import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";

contract EscrowV3VectorsTest is Test {
    address private constant VERIFYING_CONTRACT = 0x0000000000000000000000000000000000003333;
    address private constant QUSDC = 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5;
    uint64 private constant EXPIRY = 1_899_990_000;

    function _deployed() private returns (SecondlineEscrowV3) {
        vm.chainId(1990);
        bytes memory args = abi.encode(address(0), 100e18, 0, uint64(172800), uint64(86400), uint64(1209600));
        deployCodeTo("SecondlineEscrowV3.sol:SecondlineEscrowV3", args, VERIFYING_CONTRACT);
        return SecondlineEscrowV3(VERIFYING_CONTRACT);
    }

    function test_migrationVector() public {
        SecondlineEscrowV3 escrow = _deployed();
        IEscrow.MigrationItem[] memory items = new IEscrow.MigrationItem[](2);
        items[0] = IEscrow.MigrationItem(1, 3, 60e6, 1_900_000_000, 50e6, 1_900_086_400);
        items[1] = IEscrow.MigrationItem(4, 1, 25e6, 1_900_500_000, 25e6, 1_900_600_000);
        IEscrow.Migration memory offer = IEscrow.Migration({
            orderId: 7,
            outgoing: 0x0000000000000000000000000000000000001111,
            replacement: 0x0000000000000000000000000000000000002222,
            asset: address(0),
            items: items,
            termsHash: keccak256("terms"),
            handoffHash: keccak256("handoff"),
            expiry: EXPIRY
        });
        assertEq(escrow.migrationDigest(offer), 0xf5ccf6ae24215d229f7ce314481e3f75596ebce95166860b83f634566445fe5a);
    }

    function test_refundConsentVector() public {
        SecondlineEscrowV3 escrow = _deployed();
        assertEq(
            escrow.refundConsentDigest(7, 2, 4, address(0), 1e18, EXPIRY),
            0x69d811d1f645e904c7b0fce82fba514ecbcf8f9e6f5e3498b944487e5ab097e7
        );
    }

    function test_settlementVector() public {
        SecondlineEscrowV3 escrow = _deployed();
        IEscrow.Settlement memory settlement =
            IEscrow.Settlement(7, 2, 5, QUSDC, 12_500_000, keccak256("resolution"), EXPIRY);
        assertEq(
            escrow.settlementDigest(settlement), 0xd9b978d801e95bcfc20665505d346a9cac27303a7a335d429bcd08ee67c7397d
        );
    }
}
