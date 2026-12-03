// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC1271} from "@openzeppelin/contracts/interfaces/IERC1271.sol";
import {SecondlineLedgerV3} from "./SecondlineLedgerV3.sol";

abstract contract SecondlineSignaturesV3 is SecondlineLedgerV3 {
    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant NAME_HASH = keccak256("SECONDLINE");
    bytes32 private constant VERSION_HASH = keccak256("3");
    bytes32 internal constant MIGRATION_ITEM_TYPEHASH = keccak256(
        "MigrationItem(uint16 id,uint64 version,uint256 oldAmount,uint64 oldDueAt,uint256 newAmount,uint64 newDueAt)"
    );
    bytes32 internal constant MIGRATION_TYPEHASH = keccak256(
        "Migration(uint256 orderId,address outgoing,address replacement,address asset,MigrationItem[] items,bytes32 termsHash,bytes32 handoffHash,uint64 expiry)MigrationItem(uint16 id,uint64 version,uint256 oldAmount,uint64 oldDueAt,uint256 newAmount,uint64 newDueAt)"
    );
    bytes32 internal constant REFUND_CONSENT_TYPEHASH = keccak256(
        "RefundConsent(uint256 orderId,uint16 milestoneId,uint64 version,address asset,uint256 amount,uint64 expiry)"
    );
    bytes32 internal constant MUTUAL_SETTLEMENT_TYPEHASH = keccak256(
        "MutualSettlement(uint256 orderId,uint16 milestoneId,uint64 version,address asset,uint256 providerAmount,bytes32 resolutionHash,uint64 expiry)"
    );

    uint256 private immutable deployedChainId;
    bytes32 private immutable deployedDomainSeparator;

    constructor() {
        deployedChainId = block.chainid;
        deployedDomainSeparator = _buildDomainSeparator();
    }

    function domainSeparator() public view returns (bytes32) {
        return block.chainid == deployedChainId ? deployedDomainSeparator : _buildDomainSeparator();
    }

    function _buildDomainSeparator() private view returns (bytes32) {
        return keccak256(abi.encode(DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, block.chainid, address(this)));
    }

    function _hashTypedData(bytes32 structHash) internal view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
    }

    function migrationDigest(Migration calldata offer) public view returns (bytes32) {
        return _hashTypedData(
            keccak256(
                abi.encode(
                    MIGRATION_TYPEHASH,
                    offer.orderId,
                    offer.outgoing,
                    offer.replacement,
                    offer.asset,
                    _itemsHash(offer.items),
                    offer.termsHash,
                    offer.handoffHash,
                    offer.expiry
                )
            )
        );
    }

    function refundConsentDigest(
        uint256 orderId,
        uint16 milestoneId,
        uint64 version,
        address asset,
        uint256 amount,
        uint64 expiry
    ) public view returns (bytes32) {
        return _hashTypedData(
            keccak256(abi.encode(REFUND_CONSENT_TYPEHASH, orderId, milestoneId, version, asset, amount, expiry))
        );
    }

    function settlementDigest(Settlement calldata settlement) public view returns (bytes32) {
        return _hashTypedData(
            keccak256(
                abi.encode(
                    MUTUAL_SETTLEMENT_TYPEHASH,
                    settlement.orderId,
                    settlement.milestoneId,
                    settlement.version,
                    settlement.asset,
                    settlement.providerAmount,
                    settlement.resolutionHash,
                    settlement.expiry
                )
            )
        );
    }

    function _itemsHash(MigrationItem[] calldata items) private pure returns (bytes32) {
        bytes32[] memory hashes = new bytes32[](items.length);
        for (uint256 i; i < items.length; ++i) {
            MigrationItem calldata item = items[i];
            hashes[i] = keccak256(
                abi.encode(
                    MIGRATION_ITEM_TYPEHASH,
                    item.id,
                    item.version,
                    item.oldAmount,
                    item.oldDueAt,
                    item.newAmount,
                    item.newDueAt
                )
            );
        }
        return keccak256(abi.encodePacked(hashes));
    }

    function _isValidSignature(address signer, bytes32 digest, bytes calldata signature) internal view returns (bool) {
        if (signer.code.length == 0) {
            (address recovered, ECDSA.RecoverError failure,) = ECDSA.tryRecoverCalldata(digest, signature);
            return failure == ECDSA.RecoverError.NoError && recovered == signer;
        }
        (bool ok, bytes memory result) =
            signer.staticcall(abi.encodeCall(IERC1271.isValidSignature, (digest, signature)));
        return ok && result.length >= 32 && abi.decode(result, (bytes32)) == bytes32(IERC1271.isValidSignature.selector);
    }
}
