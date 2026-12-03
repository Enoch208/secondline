// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../../src/v3/ISecondlineEscrowV3.sol";

library DigestsV3 {
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 internal constant MIGRATION_TYPEHASH = keccak256(
        "Migration(uint256 orderId,uint64 revision,address outgoing,address replacement,address asset,bytes32 itemsHash,bytes32 termsHash,bytes32 handoffHash,uint64 expiry)"
    );
    bytes32 internal constant REFUND_CONSENT_TYPEHASH = keccak256(
        "RefundConsent(uint256 orderId,uint16 milestoneId,uint64 revision,address asset,uint256 amount,uint64 expiry)"
    );
    bytes32 internal constant MUTUAL_SETTLEMENT_TYPEHASH = keccak256(
        "MutualSettlement(uint256 orderId,uint16 milestoneId,uint64 revision,address asset,uint256 providerAmount,bytes32 resolutionHash,uint64 expiry)"
    );

    function domain(uint256 chainId, address verifyingContract) internal pure returns (bytes32) {
        return
            keccak256(abi.encode(DOMAIN_TYPEHASH, keccak256("SECONDLINE"), keccak256("3"), chainId, verifyingContract));
    }

    function typed(bytes32 domainHash, bytes32 structHash) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", domainHash, structHash));
    }

    function migration(IEscrow.Migration memory offer) internal pure returns (bytes32) {
        return keccak256(
            abi.encode(
                MIGRATION_TYPEHASH,
                offer.orderId,
                offer.revision,
                offer.outgoing,
                offer.replacement,
                offer.asset,
                offer.itemsHash,
                offer.termsHash,
                offer.handoffHash,
                offer.expiry
            )
        );
    }

    function refundConsent(uint256 orderId, uint16 id, uint64 revision, address asset, uint256 amount, uint64 expiry)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(REFUND_CONSENT_TYPEHASH, orderId, id, revision, asset, amount, expiry));
    }

    function settlement(IEscrow.Settlement memory value) internal pure returns (bytes32) {
        return keccak256(
            abi.encode(
                MUTUAL_SETTLEMENT_TYPEHASH,
                value.orderId,
                value.milestoneId,
                value.revision,
                value.asset,
                value.providerAmount,
                value.resolutionHash,
                value.expiry
            )
        );
    }
}
