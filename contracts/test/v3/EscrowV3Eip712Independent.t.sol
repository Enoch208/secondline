// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ISecondlineEscrowV3 as IEscrow} from "../../src/v3/ISecondlineEscrowV3.sol";
import {ISecondlineEventsV3 as Events} from "../../src/v3/ISecondlineEventsV3.sol";
import {SigningV3Fixture} from "./helpers/SigningV3Fixture.sol";

contract EscrowV3Eip712IndependentTest is SigningV3Fixture {
    function test_NE_refundAndSettlementDigestsMatchIndependentEip712() public {
        uint256 orderId = _activeNative(_amounts(10 ether, 5 ether));
        uint64 expiry = uint64(block.timestamp + 1 hours);
        bytes32 refundDigest = vm.eip712HashTypedData(_refundJson(orderId, expiry));
        vm.prank(customer);
        escrow.refundOpen(orderId, 0, 1, expiry, _sign(providerAKey, refundDigest));
        assertEq(uint8(_milestone(orderId, 0).status), uint8(Events.MilestoneStatus.Refunded));
        _submit(orderId, 1, providerA);
        _dispute(orderId, 1);
        bytes32 resolution = keccak256("mutual");
        bytes32 settleDigest = vm.eip712HashTypedData(_settleJson(orderId, expiry, resolution));
        IEscrow.Settlement memory s =
            IEscrow.Settlement(orderId, 1, _milestone(orderId, 1).version, address(0), 2 ether, resolution, expiry);
        vm.prank(customer);
        escrow.resolveMutually(s, _sign(providerAKey, settleDigest));
        assertEq(_claimable(providerA), 2 ether);
        assertEq(_claimable(customer), 13 ether);
        _assertConserved(orderId);
    }

    function _refundJson(uint256 orderId, uint64 expiry) private view returns (string memory) {
        return string.concat(
            '{"types":{',
            _domainTypes(),
            '"RefundConsent":[{"name":"orderId","type":"uint256"},{"name":"milestoneId","type":"uint16"},',
            '{"name":"version","type":"uint64"},{"name":"asset","type":"address"},',
            '{"name":"amount","type":"uint256"},{"name":"expiry","type":"uint64"}]},',
            '"primaryType":"RefundConsent",',
            _jsonDomain(),
            '"message":{"orderId":"',
            vm.toString(orderId),
            '","milestoneId":"0","version":"1","asset":"0x0000000000000000000000000000000000000000",',
            '"amount":"10000000000000000000","expiry":"',
            vm.toString(uint256(expiry)),
            '"}}'
        );
    }

    function _settleJson(uint256 orderId, uint64 expiry, bytes32 resolution) private view returns (string memory) {
        return string.concat(
            '{"types":{',
            _domainTypes(),
            '"MutualSettlement":[{"name":"orderId","type":"uint256"},{"name":"milestoneId","type":"uint16"},',
            '{"name":"version","type":"uint64"},{"name":"asset","type":"address"},',
            '{"name":"providerAmount","type":"uint256"},{"name":"resolutionHash","type":"bytes32"},',
            '{"name":"expiry","type":"uint64"}]},"primaryType":"MutualSettlement",',
            _jsonDomain(),
            '"message":{"orderId":"',
            vm.toString(orderId),
            '","milestoneId":"1","version":"',
            vm.toString(uint256(_milestone(orderId, 1).version)),
            '","asset":"0x0000000000000000000000000000000000000000","providerAmount":"2000000000000000000",',
            '"resolutionHash":"',
            vm.toString(resolution),
            '","expiry":"',
            vm.toString(uint256(expiry)),
            '"}}'
        );
    }

    function _domainTypes() private pure returns (string memory) {
        return string.concat(
            '"EIP712Domain":[{"name":"name","type":"string"},{"name":"version","type":"string"},',
            '{"name":"chainId","type":"uint256"},{"name":"verifyingContract","type":"address"}],'
        );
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
}
