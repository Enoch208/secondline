// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockToken is ERC20 {
    bool public transfersReturnFalse;
    uint256 public feeBasisPoints;

    constructor() ERC20("Mock USD", "MUSD") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setTransfersReturnFalse(bool value) external {
        transfersReturnFalse = value;
    }

    function setFeeBasisPoints(uint256 value) external {
        feeBasisPoints = value;
    }

    function transfer(address to, uint256 value) public override returns (bool) {
        if (transfersReturnFalse) return false;
        return super.transfer(to, value);
    }

    function _update(address from, address to, uint256 value) internal override {
        uint256 fee = from == address(0) ? 0 : value * feeBasisPoints / 10_000;
        if (fee > 0) super._update(from, address(0), fee);
        super._update(from, to, value - fee);
    }
}
