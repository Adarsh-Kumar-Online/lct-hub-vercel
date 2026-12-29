// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title LibraryCreditToken
 * @notice LCT Hub — Minimal fixed-supply ERC-20 token for Library Credits (LCT).
 * @dev Total supply of 1,000,000 LCT (18 decimals) is minted once to the deployer in the
 *      constructor. There are intentionally no mint, burn, payable, or ownership functions.
 */
contract LibraryCreditToken is ERC20 {
    /// @notice Fixed total supply in whole tokens (1,000,000 LCT).
    uint256 public constant INITIAL_SUPPLY = 1_000_000;

    /// @notice Deploys Library Credits (LCT) and mints the entire fixed supply to msg.sender.
    constructor() ERC20("Library Credits", "LCT") {
        _mint(msg.sender, INITIAL_SUPPLY * (10 ** decimals()));
    }
}
