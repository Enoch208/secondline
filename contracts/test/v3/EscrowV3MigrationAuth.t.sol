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

    function _signedRevert(IEscrow.Migration memory offer, bytes32 digest, bytes memory expected) private {
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.prank(customer);
        vm.expectRevert(expected);
        escrow.migrate(offer, replacementSig, outgoingSig);
    }

    function _rejects(IEscrow.Migration memory offer, bytes memory expected) private {
        _signedRevert(offer, _migrationDigest(offer), expected);
    }

    function _quotedOffer() private view returns (IEscrow.Migration memory) {
        return _offer(orderId, providerA, providerB, quoted);
    }

    function test_tamperedItemsAfterSigning() public {
        bytes memory invalid = abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector);
        IEscrow.Migration memory offer = _quotedOffer();
        bytes32 digest = _migrationDigest(offer);
        offer.items[0].newAmount = 9 ether;
        _signedRevert(offer, digest, invalid);
        offer = _quotedOffer();
        offer.items[1].newDueAt += 1;
        _signedRevert(offer, digest, invalid);
        offer = _quotedOffer();
        offer.items[1].version += 1;
        _signedRevert(offer, digest, invalid);
        offer = _quotedOffer();
        offer.items = _items(quoted[0]);
        _signedRevert(offer, digest, invalid);
    }

    function test_tamperedOfferFieldsBreakSignature() public {
        IEscrow.Migration memory offer = _quotedOffer();
        bytes32 digest = _migrationDigest(offer);
        offer.expiry += 1;
        _signedRevert(offer, digest, abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector));
        offer = _quotedOffer();
        offer.handoffHash = keccak256("different handoff");
        _signedRevert(offer, digest, abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector));
    }

    function test_staleVersionRejected() public {
        IEscrow.Migration memory offer = _quotedOffer();
        bytes32 digest = _migrationDigest(offer);
        IEscrow.MigrationItem[] memory moved = _items(_item(orderId, 1, 18 ether, _dueAt(1) + 1 days));
        _execute(_offer(orderId, providerA, providerC, moved), providerCKey, providerAKey);
        _signedRevert(offer, digest, abi.encodeWithSelector(Errors.StaleVersion.selector, 1, 1, 2));
        _submit(orderId, 0, providerA);
        _signedRevert(offer, digest, abi.encodeWithSelector(Errors.MilestoneNotOpen.selector, 0));
    }

    function test_replayAfterExecutionRejected() public {
        IEscrow.Migration memory offer = _quotedOffer();
        _execute(offer, providerBKey, providerAKey);
        _rejects(offer, abi.encodeWithSelector(Errors.StaleVersion.selector, 0, 1, 2));
    }

    function test_expiredOfferRejected() public {
        IEscrow.Migration memory offer = _quotedOffer();
        bytes32 digest = _migrationDigest(offer);
        vm.warp(offer.expiry + 1);
        _signedRevert(offer, digest, abi.encodeWithSelector(Errors.SignatureExpired.selector, offer.expiry));
    }

    function test_wrongSignersRejected() public {
        IEscrow.Migration memory offer = _quotedOffer();
        bytes32 digest = _migrationDigest(offer);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidReplacementSignature.selector);
        escrow.migrate(offer, _sign(providerCKey, digest), _sign(providerAKey, digest));
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidOutgoingSignature.selector);
        escrow.migrate(offer, _sign(providerBKey, digest), _sign(providerCKey, digest));
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidOutgoingSignature.selector);
        escrow.migrate(offer, _sign(providerBKey, digest), _sign(providerBKey, digest));
    }

    function test_wrongDomainOrChainRejected() public {
        IEscrow.Migration memory offer = _quotedOffer();
        bytes32 structHash = _migrationHash(offer);
        bytes memory wrongContract = abi.encodeWithSelector(Errors.InvalidReplacementSignature.selector);
        _signedRevert(offer, _typed(_domain(block.chainid, stranger), structHash), wrongContract);
        _signedRevert(offer, _typed(_domain(1983, address(escrow)), structHash), wrongContract);
        bytes32 digest = _migrationDigest(offer);
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.chainId(1983);
        vm.prank(customer);
        vm.expectRevert(Errors.InvalidReplacementSignature.selector);
        escrow.migrate(offer, replacementSig, outgoingSig);
    }

    function test_duplicateAndUnsortedIdsRejected() public {
        _rejects(
            _offer(orderId, providerA, providerB, _items(quoted[0], quoted[0])),
            abi.encodeWithSelector(Errors.ItemsNotStrictlyIncreasing.selector, 0)
        );
        _rejects(
            _offer(orderId, providerA, providerB, _items(quoted[1], quoted[0])),
            abi.encodeWithSelector(Errors.ItemsNotStrictlyIncreasing.selector, 0)
        );
        _rejects(
            _offer(orderId, providerA, providerB, new IEscrow.MigrationItem[](0)),
            abi.encodeWithSelector(Errors.InvalidItemCount.selector, 0)
        );
    }

    function test_budgetIncreaseAndZeroAmountRejected() public {
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 10 ether + 1, _dueAt(0)));
        _rejects(
            _offer(orderId, providerA, providerB, items), abi.encodeWithSelector(Errors.InvalidNewAmount.selector, 0)
        );
        items = _items(_item(orderId, 0, 0, _dueAt(0)));
        _rejects(
            _offer(orderId, providerA, providerB, items), abi.encodeWithSelector(Errors.InvalidNewAmount.selector, 0)
        );
    }

    function test_invalidDeadlinesAndSnapshotsRejected() public {
        IEscrow.MigrationItem[] memory items = _items(_item(orderId, 0, 5 ether, uint64(block.timestamp)));
        _rejects(
            _offer(orderId, providerA, providerB, items),
            abi.encodeWithSelector(Errors.NewDueDateNotInFuture.selector, 0)
        );
        items = _items(_item(orderId, 0, 5 ether, _dueAt(0)));
        items[0].oldAmount = 11 ether;
        _rejects(
            _offer(orderId, providerA, providerB, items),
            abi.encodeWithSelector(Errors.MilestoneSnapshotMismatch.selector, 0)
        );
        items = _items(_item(orderId, 0, 5 ether, _dueAt(0)));
        items[0].oldDueAt += 1;
        _rejects(
            _offer(orderId, providerA, providerB, items),
            abi.encodeWithSelector(Errors.MilestoneSnapshotMismatch.selector, 0)
        );
        items = _items(_item(orderId, 0, 5 ether, _dueAt(0)));
        items[0].id = 2;
        _rejects(
            _offer(orderId, providerA, providerB, items),
            abi.encodeWithSelector(Errors.UnknownMilestone.selector, orderId, 2)
        );
    }

    function test_handoffTermsAndAssetBindingEnforced() public {
        IEscrow.Migration memory offer = _quotedOffer();
        offer.handoffHash = bytes32(0);
        _rejects(offer, abi.encodeWithSelector(Errors.MissingHandoffHash.selector));
        offer = _quotedOffer();
        offer.termsHash = keccak256("other terms");
        _rejects(offer, abi.encodeWithSelector(Errors.TermsMismatch.selector));
        offer = _quotedOffer();
        offer.asset = address(token);
        _rejects(offer, abi.encodeWithSelector(Errors.AssetMismatch.selector, address(token), address(0)));
    }

    function test_invalidParticipantsRejected() public {
        address[4] memory invalid = [customer, resolver, providerA, address(0)];
        for (uint256 i; i < invalid.length; ++i) {
            IEscrow.Migration memory offer = _offer(orderId, providerA, invalid[i], quoted);
            _rejects(offer, abi.encodeWithSelector(Errors.InvalidReplacement.selector, invalid[i]));
        }
        _rejects(
            _offer(orderId, providerC, providerB, quoted), abi.encodeWithSelector(Errors.AssigneeMismatch.selector, 0)
        );
        IEscrow.Migration memory valid = _quotedOffer();
        bytes32 digest = _migrationDigest(valid);
        bytes memory replacementSig = _sign(providerBKey, digest);
        bytes memory outgoingSig = _sign(providerAKey, digest);
        vm.prank(providerA);
        vm.expectRevert(abi.encodeWithSelector(Errors.NotCustomer.selector, providerA));
        escrow.migrate(valid, replacementSig, outgoingSig);
    }
}
