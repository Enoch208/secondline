// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {RejectingReceiver, SmartWallet} from "../mocks/Accounts.sol";
import {ReentrantReceiverV3} from "./mocks/AccountsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3SafetyTest is SigningV3Fixture {
    function _settledFor(address provider, uint256 amount) private returns (uint256 orderId) {
        IEscrow.OrderInput memory input = _input(address(0), _amounts(amount));
        input.provider = provider;
        vm.prank(customer);
        orderId = escrow.createOrder{value: amount}(input);
        vm.prank(provider);
        escrow.acceptOrder(orderId);
        vm.prank(provider);
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
    }

    function test_failedNativeTransferRevertsAndKeepsCredit() public {
        RejectingReceiver receiver = new RejectingReceiver();
        _settledFor(address(receiver), 2 ether);
        vm.prank(address(receiver));
        vm.expectRevert(Errors.NativeTransferFailed.selector);
        escrow.withdraw(address(0));
        assertEq(_claimable(address(receiver)), 2 ether);
        assertEq(escrow.claimableByAsset(address(0)), 2 ether);
        assertEq(address(escrow).balance, 2 ether);
    }

    function test_reentrantWithdrawPaysOnce() public {
        ReentrantReceiverV3 attacker = new ReentrantReceiverV3(escrow);
        _settledFor(address(attacker), 3 ether);
        _settledFor(providerA, 5 ether);
        attacker.pull();
        assertEq(address(attacker).balance, 3 ether);
        assertEq(attacker.receivedCount(), 1);
        assertTrue(attacker.reentryAttempted());
        assertFalse(attacker.reentrySucceeded());
        assertEq(_claimable(address(attacker)), 0);
        assertEq(address(escrow).balance, 5 ether);
        assertEq(escrow.claimableByAsset(address(0)), 5 ether);
    }

    function test_forcedNativeBalanceCreatesNoCredit() public {
        uint256 orderId = _activeNative(_amounts(1 ether));
        vm.deal(address(escrow), address(escrow).balance + 9 ether);
        assertEq(escrow.escrowedByAsset(address(0)), 1 ether);
        assertEq(escrow.claimableByAsset(address(0)), 0);
        _submit(orderId, 0, providerA);
        vm.prank(customer);
        escrow.approveMilestone(orderId, 0);
        vm.prank(providerA);
        escrow.withdraw(address(0));
        assertEq(address(escrow).balance, 9 ether);
        vm.prank(customer);
        vm.expectRevert(Errors.NothingToWithdraw.selector);
        escrow.withdraw(address(0));
    }

    function test_plainNativeTransferIsRejected() public {
        vm.prank(customer);
        (bool sent,) = address(escrow).call{value: 1 ether}("");
        assertFalse(sent);
    }

    function test_smartWalletReplacementSignsViaErc1271() public {
        SmartWallet wallet = new SmartWallet(providerB);
        uint256 orderId = _activeNative(_amounts(10 ether));
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 9 ether, _dueAt(0)));
        IEscrow.Migration memory offer = _offer(orderId, providerA, address(wallet), items);
        bytes32 digest = _migrationDigest(offer);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidReplacementSignature.selector);
        escrow.migrate(offer, _sign(providerCKey, digest), outgoingSig);
        vm.prank(customer);
        escrow.migrate(offer, _sign(providerBKey, digest), outgoingSig);
        assertEq(_milestone(orderId, 0).assignee, address(wallet));
    }

    function test_domainSeparatorMatchesSpec() public {
        assertEq(escrow.domainSeparator(), _domain(block.chainid, address(escrow)));
        vm.chainId(1990);
        assertEq(escrow.domainSeparator(), _domain(1990, address(escrow)));
    }

    function test_digestMatchesIndependentEip712Encoder() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 20 ether));
        IEscrow.MigrationItem[] memory items =
            _items(_item(orderId, 0, 9 ether, _dueAt(0)), _item(orderId, 1, 20 ether, _dueAt(1) + 1 days));
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        string memory json = string.concat(
            '{"types":{"EIP712Domain":[{"name":"name","type":"string"},{"name":"version","type":"string"},',
            '{"name":"chainId","type":"uint256"},{"name":"verifyingContract","type":"address"}],',
            '"Migration":[{"name":"orderId","type":"uint256"},{"name":"outgoing","type":"address"},',
            '{"name":"replacement","type":"address"},{"name":"asset","type":"address"},',
            '{"name":"items","type":"MigrationItem[]"},{"name":"termsHash","type":"bytes32"},',
            '{"name":"handoffHash","type":"bytes32"},{"name":"expiry","type":"uint64"}],',
            '"MigrationItem":[{"name":"id","type":"uint16"},{"name":"version","type":"uint64"},',
            '{"name":"oldAmount","type":"uint256"},{"name":"oldDueAt","type":"uint64"},',
            '{"name":"newAmount","type":"uint256"},{"name":"newDueAt","type":"uint64"}]},"primaryType":"Migration",',
            _jsonDomain(),
            _jsonMessage(offer)
        );
        bytes32 digest = vm.eip712HashTypedData(json);
        assertEq(digest, _migrationDigest(offer));
        assertEq(digest, escrow.migrationDigest(offer));
        vm.prank(customer);
        escrow.migrate(offer, _sign(providerBKey, digest), _sign(providerAKey, digest));
        assertEq(_milestone(orderId, 0).assignee, providerB);
        assertEq(_milestone(orderId, 1).assignee, providerB);
    }

    function _jsonDomain() private view returns (string memory) {
        return string.concat(
            '"domain":{"name":"SECONDLINE","version":"3","chainId":',
            vm.toString(block.chainid),
            ',"verifyingContract":"',
            vm.toString(address(escrow)),
            '"},'
        );
    }

    function _jsonMessage(IEscrow.Migration memory offer) private pure returns (string memory) {
        return string.concat(
            string.concat(
                '"message":{"orderId":',
                vm.toString(offer.orderId),
                ',"outgoing":"',
                vm.toString(offer.outgoing),
                '","replacement":"',
                vm.toString(offer.replacement),
                '","asset":"',
                vm.toString(offer.asset),
                '","items":',
                _jsonItems(offer.items)
            ),
            string.concat(
                ',"termsHash":"',
                vm.toString(offer.termsHash),
                '","handoffHash":"',
                vm.toString(offer.handoffHash),
                '","expiry":',
                vm.toString(uint256(offer.expiry)),
                "}}"
            )
        );
    }

    function _jsonItems(IEscrow.MigrationItem[] memory items) private pure returns (string memory json) {
        for (uint256 i; i < items.length; ++i) {
            IEscrow.MigrationItem memory item = items[i];
            json = string.concat(
                json,
                i == 0 ? "[" : ",",
                string.concat(
                    '{"id":', vm.toString(uint256(item.id)), ',"version":', vm.toString(uint256(item.version))
                ),
                string.concat(',"oldAmount":"', vm.toString(item.oldAmount), '","oldDueAt":'),
                string.concat(vm.toString(uint256(item.oldDueAt)), ',"newAmount":"', vm.toString(item.newAmount)),
                string.concat('","newDueAt":', vm.toString(uint256(item.newDueAt)), "}")
            );
        }
        json = string.concat(json, "]");
    }
}
