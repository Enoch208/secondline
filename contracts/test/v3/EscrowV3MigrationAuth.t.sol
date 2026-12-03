// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3 as Errors} from "../../src/v3/ISecondlineErrorsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3MigrationAuthTest is SigningV3Fixture {
    uint256 private orderId;
    IEscrow.MigrationItem[] private quoted;

    function setUp() public override {
        super.setUp();
        orderId = _activeNative(_amounts(10 ether, 20 ether));
        quoted.push(_item(orderId, 0, 8 ether, _dueAt(0)));
        quoted.push(_item(orderId, 1, 20 ether, _dueAt(1)));
    }

    function _signedRevert(
        IEscrow.Migration memory offer,
        IEscrow.MigrationItem[] memory items,
        bytes32 digest,
        bytes memory expected
    ) private {
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.prank(customer);
        vm.expectRevert(expected);
        escrow.migrate(offer, items, replacementSig, outgoingSig);
    }

    function _rejects(IEscrow.Migration memory offer, IEscrow.MigrationItem[] memory items, bytes memory expected)
        private
    {
        _signedRevert(offer, items, _migrationDigest(offer), expected);
    }

    function test_tamperedItemsAfterSigning() public {
        IEscrow.MigrationItem[] memory items = quoted;
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        bytes32 digest = _migrationDigest(offer);
        items[0].newAmount = 9 ether;
        bytes32 tamperedHash = keccak256(abi.encode(items));
        _signedRevert(
            offer,
            items,
            digest,
            abi.encodeWithSelector(Errors.ItemsHashMismatch.selector, offer.itemsHash, tamperedHash)
        );
        offer.itemsHash = tamperedHash;
        _signedRevert(offer, items, digest, abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector));
    }

    function test_tamperedOfferFieldsBreakSignature() public {
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, quoted);
        bytes32 digest = _migrationDigest(offer);
        offer.expiry += 1;
        _signedRevert(offer, quoted, digest, abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector));
        offer = _offer(orderId, providerA, providerB, quoted);
        offer.handoffHash = keccak256("different handoff");
        _signedRevert(offer, quoted, digest, abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector));
    }

    function test_staleRevisionRejected() public {
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, quoted);
        bytes32 digest = _migrationDigest(offer);
        vm.prank(providerA);
        escrow.submitMilestone(orderId, 0, EVIDENCE);
        _signedRevert(offer, quoted, digest, abi.encodeWithSelector(Errors.StaleRevision.selector, 1, 2));
    }

    function test_replayAfterExecutionRejected() public {
        IEscrow.MigrationItem[] memory items = quoted;
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, items);
        _execute(offer, items, providerBKey, providerAKey);
        _rejects(offer, items, abi.encodeWithSelector(Errors.StaleRevision.selector, 1, 2));
    }

    function test_expiredOfferRejected() public {
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, quoted);
        bytes32 digest = _migrationDigest(offer);
        vm.warp(offer.expiry + 1);
        _signedRevert(offer, quoted, digest, abi.encodeWithSelector(Errors.SignatureExpired.selector, offer.expiry));
    }

    function test_wrongSignersRejected() public {
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, quoted);
        bytes32 digest = _migrationDigest(offer);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidReplacementSignature.selector);
        escrow.migrate(offer, quoted, _sign(providerCKey, digest), _sign(providerAKey, digest));
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidOutgoingSignature.selector);
        escrow.migrate(offer, quoted, _sign(providerBKey, digest), _sign(providerCKey, digest));
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidOutgoingSignature.selector);
        escrow.migrate(offer, quoted, _sign(providerBKey, digest), _sign(providerBKey, digest));
    }

    function test_wrongDomainOrChainRejected() public {
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, quoted);
        bytes32 structHash = _migrationHash(offer);
        bytes memory wrongContract = abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector);
        _signedRevert(offer, quoted, _typed(_domain(block.chainid, stranger), structHash), wrongContract);
        _signedRevert(offer, quoted, _typed(_domain(1983, address(escrow)), structHash), wrongContract);
        bytes32 digest = _migrationDigest(offer);
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.chainId(1983);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidReplacementSignature.selector);
        escrow.migrate(offer, quoted, replacementSig, outgoingSig);
    }

    function test_duplicateAndUnsortedIdsRejected() public {
        IEscrow.MigrationItem[] memory items = _items(quoted[0], quoted[0]);
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.ItemsNotStrictlyIncreasing.selector, 0)
        );
        items = _items(quoted[1], quoted[0]);
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.ItemsNotStrictlyIncreasing.selector, 0)
        );
        items = new IEscrow.MigrationItem[](0);
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.InvalidItemCount.selector, 0)
        );
    }

    function test_budgetIncreaseAndZeroAmountRejected() public {
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 10 ether + 1, _dueAt(0)));
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.InvalidNewAmount.selector, 0)
        );
        items = _items(_item(orderId, 0, 0, _dueAt(0)));
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.InvalidNewAmount.selector, 0)
        );
    }

    function test_invalidDeadlinesAndSnapshotsRejected() public {
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 5 ether, uint64(block.timestamp)));
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.NewDueDateNotInFuture.selector, 0)
        );
        items = _items(_item(orderId, 0, 5 ether, _dueAt(0)));
        items[0].oldAmount = 11 ether;
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.MilestoneSnapshotMismatch.selector, 0)
        );
        items = _items(_item(orderId, 0, 5 ether, _dueAt(0)));
        items[0].oldDueAt += 1;
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.MilestoneSnapshotMismatch.selector, 0)
        );
        items = _items(_item(orderId, 0, 5 ether, _dueAt(0)));
        items[0].id = 2;
        _rejects(
            _offer(orderId, providerA, providerB, items),
            items,
            abi.encodeWithSelector(Errors.UnknownMilestone.selector, orderId, 2)
        );
    }

    function test_handoffTermsAndAssetBindingEnforced() public {
        IEscrow.Migration memory offer = _offer(orderId, providerA, providerB, quoted);
        offer.handoffHash = bytes32(0);
        _rejects(offer, quoted, abi.encodeWithSelector(Errors.MissingHandoffHash.selector));
        offer = _offer(orderId, providerA, providerB, quoted);
        offer.termsHash = keccak256("other terms");
        _rejects(offer, quoted, abi.encodeWithSelector(Errors.TermsMismatch.selector));
        offer = _offer(orderId, providerA, providerB, quoted);
        offer.asset = address(token);
        _rejects(offer, quoted, abi.encodeWithSelector(Errors.AssetMismatch.selector, address(token), address(0)));
    }

    function test_invalidParticipantsRejected() public {
        address[4] memory invalid = [customer, resolver, providerA, address(0)];
        for (uint256 i; i < invalid.length; ++i) {
            IEscrow.Migration memory offer = _offer(orderId, providerA, invalid[i], quoted);
            _rejects(offer, quoted, abi.encodeWithSelector(Errors.InvalidReplacement.selector, invalid[i]));
        }
        IEscrow.Migration memory wrongOutgoing = _offer(orderId, providerC, providerB, quoted);
        _rejects(wrongOutgoing, quoted, abi.encodeWithSelector(Errors.AssigneeMismatch.selector, 0));
        IEscrow.Migration memory valid = _offer(orderId, providerA, providerB, quoted);
        bytes32 digest = _migrationDigest(valid);
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotCustomer.selector, providerA));
        escrow.migrate(valid, quoted, replacementSig, outgoingSig);
    }
}
