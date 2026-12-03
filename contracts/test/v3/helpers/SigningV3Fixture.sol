// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";
import {EscrowV3Fixture} from "./EscrowV3Fixture.sol";
import {DigestsV3} from "./DigestsV3.sol";

abstract contract SigningV3Fixture is EscrowV3Fixture {
    function _domain(uint256 chainId, address verifyingContract) internal pure returns (bytes32) {
        return DigestsV3.domain(chainId, verifyingContract);
    }

    function _typed(bytes32 domain, bytes32 structHash) internal pure returns (bytes32) {
        return DigestsV3.typed(domain, structHash);
    }

    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function _migrationHash(IEscrow.Migration memory offer) internal pure returns (bytes32) {
        return DigestsV3.migration(offer);
    }

    function _migrationDigest(IEscrow.Migration memory offer) internal view returns (bytes32) {
        return _typed(_domain(block.chainid, address(escrow)), _migrationHash(offer));
    }

    function _item(uint256 orderId, uint16 id, uint256 newAmount, uint64 newDueAt)
        internal
        view
        returns (IEscrow.MigrationItem memory)
    {
        IEscrow.Milestone memory milestone = _milestone(orderId, id);
        return IEscrow.MigrationItem(id, milestone.amount, milestone.dueAt, newAmount, newDueAt);
    }

    function _items(IEscrow.MigrationItem memory first) internal pure returns (IEscrow.MigrationItem[] memory items) {
        items = new IEscrow.MigrationItem[](1);
        items[0] = first;
    }

    function _items(IEscrow.MigrationItem memory first, IEscrow.MigrationItem memory second)
        internal
        pure
        returns (IEscrow.MigrationItem[] memory items)
    {
        items = new IEscrow.MigrationItem[](2);
        items[0] = first;
        items[1] = second;
    }

    function _offer(uint256 orderId, address outgoing, address replacement, IEscrow.MigrationItem[] memory items)
        internal
        view
        returns (IEscrow.Migration memory)
    {
        IEscrow.Order memory order = _order(orderId);
        return IEscrow.Migration({
            orderId: orderId,
            revision: order.revision,
            outgoing: outgoing,
            replacement: replacement,
            asset: order.asset,
            itemsHash: keccak256(abi.encode(items)),
            termsHash: order.termsHash,
            handoffHash: HANDOFF,
            expiry: uint64(block.timestamp + 1 hours)
        });
    }

    function _execute(
        IEscrow.Migration memory offer,
        IEscrow.MigrationItem[] memory items,
        uint256 replacementKey,
        uint256 outgoingKey
    ) internal {
        bytes32 digest = _migrationDigest(offer);
        bytes memory outgoingSig = outgoingKey == 0 ? bytes("") : _sign(outgoingKey, digest);
        vm.prank(customer);
        escrow.migrate(offer, items, _sign(replacementKey, digest), outgoingSig);
    }

    function _refundConsent(uint256 orderId, uint16 id, uint256 signerKey, uint64 expiry)
        internal
        view
        returns (bytes memory)
    {
        IEscrow.Order memory order = _order(orderId);
        uint256 amount = _milestone(orderId, id).amount;
        bytes32 structHash = DigestsV3.refundConsent(orderId, id, order.revision, order.asset, amount, expiry);
        return _sign(signerKey, _typed(_domain(block.chainid, address(escrow)), structHash));
    }

    function _settlement(uint256 orderId, uint16 id, uint256 providerAmount)
        internal
        view
        returns (IEscrow.Settlement memory)
    {
        IEscrow.Order memory order = _order(orderId);
        return IEscrow.Settlement(
            orderId,
            id,
            order.revision,
            order.asset,
            providerAmount,
            keccak256("mutual"),
            uint64(block.timestamp + 1 hours)
        );
    }

    function _signSettlement(IEscrow.Settlement memory settlement, uint256 signerKey)
        internal
        view
        returns (bytes memory)
    {
        bytes32 structHash = DigestsV3.settlement(settlement);
        return _sign(signerKey, _typed(_domain(block.chainid, address(escrow)), structHash));
    }
}
