// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Pausable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title DeepChandToken
 * @dev ERC20 token with the following features:
 * - Fixed supply of 1,000,000,000 tokens (1B)
 * - Role-based access control (Admin, Pauser, Distributor)
 * - Pausable transfers for emergency situations
 * - Blocklist functionality for anti-bot protection during TGE
 * - EIP-2612 permit support for gasless approvals
 */
contract DeepChandToken is ERC20, ERC20Pausable, ERC20Permit, AccessControl {
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");

    /// @notice Maximum supply of DCT tokens (1 billion with 18 decimals)
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 10**18;

    /// @notice Mapping to track blocked addresses
    mapping(address => bool) private _blocklist;

    /// @notice Emitted when an address is added to the blocklist
    event BlocklistAdded(address indexed account);

    /// @notice Emitted when an address is removed from the blocklist
    event BlocklistRemoved(address indexed account);

    /**
     * @dev Constructor that mints the entire supply to the specified treasury address
     * @param treasury Address that will receive the entire token supply (should be multisig)
     * @param admin Address that will have admin role
     */
    constructor(
        address treasury,
        address admin
    ) ERC20("DeepChand Token", "DCT") ERC20Permit("DeepChand Token") {
        require(treasury != address(0), "Treasury cannot be zero address");
        require(admin != address(0), "Admin cannot be zero address");

        // Mint entire supply to treasury
        _mint(treasury, MAX_SUPPLY);

        // Set up roles
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(DISTRIBUTOR_ROLE, admin);
    }

    /**
     * @dev Pause all token transfers
     * @notice Can only be called by accounts with PAUSER_ROLE
     */
    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    /**
     * @dev Unpause all token transfers
     * @notice Can only be called by accounts with PAUSER_ROLE
     */
    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    /**
     * @dev Add an address to the blocklist
     * @param account Address to block
     * @notice Can only be called by accounts with DEFAULT_ADMIN_ROLE
     */
    function addToBlocklist(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(account != address(0), "Cannot block zero address");
        require(!_blocklist[account], "Address already blocked");

        _blocklist[account] = true;
        emit BlocklistAdded(account);
    }

    /**
     * @dev Remove an address from the blocklist
     * @param account Address to unblock
     * @notice Can only be called by accounts with DEFAULT_ADMIN_ROLE
     */
    function removeFromBlocklist(address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(_blocklist[account], "Address not blocked");

        _blocklist[account] = false;
        emit BlocklistRemoved(account);
    }

    /**
     * @dev Batch add addresses to the blocklist
     * @param accounts Array of addresses to block
     * @notice Can only be called by accounts with DEFAULT_ADMIN_ROLE
     */
    function addToBlocklistBatch(address[] calldata accounts) external onlyRole(DEFAULT_ADMIN_ROLE) {
        for (uint256 i = 0; i < accounts.length; i++) {
            address account = accounts[i];
            if (account != address(0) && !_blocklist[account]) {
                _blocklist[account] = true;
                emit BlocklistAdded(account);
            }
        }
    }

    /**
     * @dev Check if an address is blocked
     * @param account Address to check
     * @return bool True if address is blocked
     */
    function isBlocked(address account) external view returns (bool) {
        return _blocklist[account];
    }

    /**
     * @dev Override _update to add blocklist check
     * @notice Blocked addresses cannot send or receive tokens
     */
    function _update(
        address from,
        address to,
        uint256 value
    ) internal virtual override(ERC20, ERC20Pausable) {
        require(!_blocklist[from], "Sender is blocked");
        require(!_blocklist[to], "Recipient is blocked");

        super._update(from, to, value);
    }
}
