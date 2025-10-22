// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title TradingGuard
 * @dev Anti-bot protection contract for token launch
 * Features:
 * - Enable trading at specific time (TGE)
 * - Protection window for detecting and blocking bots
 * - Automatic expiry of protection after window closes
 * - Emergency controls
 */
contract TradingGuard is Ownable {
    // Timestamp when trading is enabled
    uint256 public tradingEnabledTime;

    // Duration of the protection window (default 30 minutes)
    uint256 public protectionWindow;

    // Whether trading has been manually enabled
    bool public tradingEnabled;

    // Known bot/sniper addresses
    mapping(address => bool) public isBot;

    // Whitelisted addresses (can trade before TGE, e.g., DEX, vesting contracts)
    mapping(address => bool) public isWhitelisted;

    /// @notice Emitted when trading is enabled
    event TradingEnabled(uint256 timestamp);

    /// @notice Emitted when protection window is updated
    event ProtectionWindowUpdated(uint256 oldWindow, uint256 newWindow);

    /// @notice Emitted when an address is marked as bot
    event BotAdded(address indexed bot);

    /// @notice Emitted when an address is removed from bot list
    event BotRemoved(address indexed bot);

    /// @notice Emitted when an address is whitelisted
    event Whitelisted(address indexed account);

    /// @notice Emitted when an address is removed from whitelist
    event WhitelistRemoved(address indexed account);

    /**
     * @dev Constructor
     * @param _protectionWindow Duration of protection window in seconds (default 1800 = 30 minutes)
     */
    constructor(uint256 _protectionWindow) Ownable(msg.sender) {
        protectionWindow = _protectionWindow > 0 ? _protectionWindow : 1800;
        tradingEnabled = false;
    }

    /**
     * @dev Enable trading at current timestamp
     */
    function enableTrading() external onlyOwner {
        require(!tradingEnabled, "Trading already enabled");

        tradingEnabled = true;
        tradingEnabledTime = block.timestamp;

        emit TradingEnabled(block.timestamp);
    }

    /**
     * @dev Enable trading at specific future timestamp
     * @param timestamp Future timestamp when trading should be enabled
     */
    function scheduleTradingEnable(uint256 timestamp) external onlyOwner {
        require(!tradingEnabled, "Trading already enabled");
        require(timestamp > block.timestamp, "Timestamp must be in future");

        tradingEnabledTime = timestamp;

        emit TradingEnabled(timestamp);
    }

    /**
     * @dev Update protection window duration
     * @param _protectionWindow New protection window in seconds
     */
    function updateProtectionWindow(uint256 _protectionWindow) external onlyOwner {
        require(_protectionWindow > 0, "Protection window must be > 0");

        uint256 oldWindow = protectionWindow;
        protectionWindow = _protectionWindow;

        emit ProtectionWindowUpdated(oldWindow, _protectionWindow);
    }

    /**
     * @dev Add address to bot list
     * @param bot Address to mark as bot
     */
    function addBot(address bot) external onlyOwner {
        require(bot != address(0), "Cannot add zero address");
        require(!isBot[bot], "Already marked as bot");

        isBot[bot] = true;

        emit BotAdded(bot);
    }

    /**
     * @dev Add multiple addresses to bot list
     * @param bots Array of addresses to mark as bots
     */
    function addBotBatch(address[] calldata bots) external onlyOwner {
        for (uint256 i = 0; i < bots.length; i++) {
            address bot = bots[i];
            if (bot != address(0) && !isBot[bot]) {
                isBot[bot] = true;
                emit BotAdded(bot);
            }
        }
    }

    /**
     * @dev Remove address from bot list
     * @param bot Address to remove from bot list
     */
    function removeBot(address bot) external onlyOwner {
        require(isBot[bot], "Not marked as bot");

        isBot[bot] = false;

        emit BotRemoved(bot);
    }

    /**
     * @dev Add address to whitelist
     * @param account Address to whitelist
     */
    function addToWhitelist(address account) external onlyOwner {
        require(account != address(0), "Cannot whitelist zero address");
        require(!isWhitelisted[account], "Already whitelisted");

        isWhitelisted[account] = true;

        emit Whitelisted(account);
    }

    /**
     * @dev Add multiple addresses to whitelist
     * @param accounts Array of addresses to whitelist
     */
    function addToWhitelistBatch(address[] calldata accounts) external onlyOwner {
        for (uint256 i = 0; i < accounts.length; i++) {
            address account = accounts[i];
            if (account != address(0) && !isWhitelisted[account]) {
                isWhitelisted[account] = true;
                emit Whitelisted(account);
            }
        }
    }

    /**
     * @dev Remove address from whitelist
     * @param account Address to remove from whitelist
     */
    function removeFromWhitelist(address account) external onlyOwner {
        require(isWhitelisted[account], "Not whitelisted");

        isWhitelisted[account] = false;

        emit WhitelistRemoved(account);
    }

    /**
     * @dev Check if trading is currently active
     * @return Whether trading is active
     */
    function isTradingActive() public view returns (bool) {
        if (!tradingEnabled && tradingEnabledTime == 0) {
            return false;
        }

        if (tradingEnabled) {
            return true;
        }

        return block.timestamp >= tradingEnabledTime;
    }

    /**
     * @dev Check if protection window is active
     * @return Whether protection window is still active
     */
    function isProtectionActive() public view returns (bool) {
        if (!isTradingActive()) {
            return true;
        }

        uint256 enableTime = tradingEnabled ? tradingEnabledTime : tradingEnabledTime;
        return block.timestamp < enableTime + protectionWindow;
    }

    /**
     * @dev Check if an address can trade
     * @param account Address to check
     * @return Whether the address can trade
     */
    function canTrade(address account) external view returns (bool) {
        // Whitelisted addresses can always trade
        if (isWhitelisted[account]) {
            return true;
        }

        // If trading not active, no one can trade (except whitelisted)
        if (!isTradingActive()) {
            return false;
        }

        // Bots cannot trade
        if (isBot[account]) {
            return false;
        }

        return true;
    }

    /**
     * @dev Get remaining protection time
     * @return Remaining seconds of protection, 0 if protection ended
     */
    function getRemainingProtectionTime() external view returns (uint256) {
        if (!isProtectionActive()) {
            return 0;
        }

        uint256 enableTime = tradingEnabled ? tradingEnabledTime : tradingEnabledTime;
        uint256 endTime = enableTime + protectionWindow;

        if (block.timestamp >= endTime) {
            return 0;
        }

        return endTime - block.timestamp;
    }
}
