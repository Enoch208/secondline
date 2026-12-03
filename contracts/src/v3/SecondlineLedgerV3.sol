// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ISecondlineEscrowV3} from "./ISecondlineEscrowV3.sol";
import {ISecondlineErrorsV3} from "./ISecondlineErrorsV3.sol";

abstract contract SecondlineLedgerV3 is ISecondlineEscrowV3, ISecondlineErrorsV3, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant maxMilestones = 16;
    uint64 public immutable reviewPeriod;
    uint64 public immutable gracePeriod;
    uint64 public immutable resolutionPeriod;
    address public immutable token;
    uint256 internal immutable nativeCap;
    uint256 internal immutable tokenCap;

    uint256 public orderCount;
    mapping(address asset => uint256) public escrowedByAsset;
    mapping(address asset => uint256) public claimableByAsset;
    mapping(uint256 orderId => Order) internal orders;
    mapping(uint256 orderId => mapping(uint16 id => Milestone)) internal milestones;
    mapping(address asset => mapping(address recipient => uint256)) internal credits;

    constructor(
        address token_,
        uint256 nativeCapUnits,
        uint256 tokenCapUnits,
        uint64 review,
        uint64 grace,
        uint64 resolution
    ) {
        bool tokenValid = token_ == address(0) ? tokenCapUnits == 0 : tokenCapUnits > 0 && token_.code.length > 0;
        if (nativeCapUnits == 0 || review == 0 || grace == 0 || resolution == 0 || !tokenValid) {
            revert InvalidConfiguration();
        }
        token = token_;
        nativeCap = nativeCapUnits;
        tokenCap = tokenCapUnits;
        reviewPeriod = review;
        gracePeriod = grace;
        resolutionPeriod = resolution;
    }

    function capOf(address asset) public view returns (uint256) {
        if (asset == address(0)) return nativeCap;
        return asset == token ? tokenCap : 0;
    }

    function getOrder(uint256 orderId) external view returns (Order memory) {
        return _order(orderId);
    }

    function getMilestone(uint256 orderId, uint16 id) external view returns (Milestone memory) {
        return _milestone(orderId, _order(orderId), id);
    }

    function claimable(address asset, address recipient) external view returns (uint256) {
        return credits[asset][recipient];
    }

    function shortfall(address asset) external view returns (uint256) {
        if (asset != address(0) && asset != token) return 0;
        uint256 liabilities = escrowedByAsset[asset] + claimableByAsset[asset];
        uint256 balance = asset == address(0) ? address(this).balance : IERC20(asset).balanceOf(address(this));
        return liabilities > balance ? liabilities - balance : 0;
    }

    function withdraw(address asset) external nonReentrant {
        _withdraw(asset, msg.sender);
    }

    function withdrawTo(address asset, address recipient) external nonReentrant {
        _withdraw(asset, recipient);
    }

    function _withdraw(address asset, address recipient) private {
        if (recipient == address(0) || recipient == address(this)) revert InvalidRecipient();
        uint256 amount = credits[asset][msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        credits[asset][msg.sender] = 0;
        claimableByAsset[asset] -= amount;
        emit Withdrawn(msg.sender, recipient, asset, amount);
        if (asset == address(0)) {
            (bool sent,) = payable(recipient).call{value: amount}("");
            if (!sent) revert NativeTransferFailed();
        } else {
            IERC20(asset).safeTransfer(recipient, amount);
        }
    }

    function _credit(address recipient, address asset, uint256 orderId, uint256 amount) internal {
        if (amount == 0) return;
        escrowedByAsset[asset] -= amount;
        claimableByAsset[asset] += amount;
        credits[asset][recipient] += amount;
        emit CreditAllocated(recipient, asset, orderId, amount);
    }

    function _markTerminal(uint256 orderId, Order storage order) internal {
        order.terminalCount += 1;
        if (order.terminalCount == order.milestoneCount) {
            order.status = OrderStatus.Closed;
            emit OrderClosed(orderId, order.revision);
        }
    }

    function _order(uint256 orderId) internal view returns (Order storage) {
        if (orderId == 0 || orderId > orderCount) revert UnknownOrder(orderId);
        return orders[orderId];
    }

    function _activeOrder(uint256 orderId) internal view returns (Order storage order) {
        order = _order(orderId);
        if (order.status != OrderStatus.Active) revert OrderNotActive(orderId);
    }

    function _milestone(uint256 orderId, Order storage order, uint16 id) internal view returns (Milestone storage) {
        if (id >= order.milestoneCount) revert UnknownMilestone(orderId, id);
        return milestones[orderId][id];
    }

    function _requireCustomer(Order storage order) internal view {
        if (msg.sender != order.customer) revert NotCustomer(msg.sender);
    }

    function _overdueCutoff(Milestone storage milestone) internal view returns (uint256) {
        return uint256(milestone.dueAt) + gracePeriod;
    }
}
