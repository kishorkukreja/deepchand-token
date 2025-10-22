// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/governance/TimelockController.sol";

/**
 * @title DCTTimelockController
 * @dev Extension of OpenZeppelin's TimelockController
 *
 * This contract enforces a delay on admin actions for transparency and security.
 * Default delay: 24-48 hours for production
 *
 * Features:
 * - Queue transactions with delay
 * - Execute after timelock period
 * - Cancel pending transactions
 * - Multiple proposers and executors
 */
contract DCTTimelockController is TimelockController {
    /**
     * @dev Constructor
     * @param minDelay Minimum delay in seconds before execution (e.g., 86400 for 24h)
     * @param proposers Array of addresses that can propose operations
     * @param executors Array of addresses that can execute operations
     * @param admin Optional admin address (use zero address for no admin)
     */
    constructor(
        uint256 minDelay,
        address[] memory proposers,
        address[] memory executors,
        address admin
    ) TimelockController(minDelay, proposers, executors, admin) {
        // TimelockController handles all initialization
    }
}
