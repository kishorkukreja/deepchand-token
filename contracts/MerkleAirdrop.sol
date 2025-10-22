// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title MerkleAirdrop
 * @dev Merkle tree-based airdrop contract for efficient token distribution
 * Features:
 * - Gas-efficient claims using Merkle proofs
 * - Single claim per address
 * - Pausable claims
 * - Withdrawable unclaimed tokens after deadline
 */
contract MerkleAirdrop is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // The ERC20 token being distributed
    IERC20 public immutable token;

    // Merkle root of the airdrop distribution
    bytes32 public merkleRoot;

    // Timestamp when claims end
    uint256 public claimDeadline;

    // Whether claims are paused
    bool public claimsPaused;

    // Mapping to track claimed addresses
    mapping(address => bool) public hasClaimed;

    // Total amount claimed
    uint256 public totalClaimed;

    // Total number of claims
    uint256 public claimCount;

    /// @notice Emitted when a user successfully claims tokens
    event Claimed(address indexed account, uint256 amount);

    /// @notice Emitted when merkle root is updated
    event MerkleRootUpdated(bytes32 oldRoot, bytes32 newRoot);

    /// @notice Emitted when claim deadline is updated
    event ClaimDeadlineUpdated(uint256 oldDeadline, uint256 newDeadline);

    /// @notice Emitted when claims are paused or unpaused
    event ClaimsPausedUpdated(bool paused);

    /// @notice Emitted when unclaimed tokens are withdrawn
    event UnclaimedWithdrawn(address indexed recipient, uint256 amount);

    /**
     * @dev Constructor
     * @param tokenAddress Address of the ERC20 token to distribute
     * @param _merkleRoot Merkle root of the distribution
     * @param _claimDeadline Timestamp when claims end
     */
    constructor(
        address tokenAddress,
        bytes32 _merkleRoot,
        uint256 _claimDeadline
    ) Ownable(msg.sender) {
        require(tokenAddress != address(0), "Token address cannot be zero");
        require(_merkleRoot != bytes32(0), "Merkle root cannot be zero");
        require(_claimDeadline > block.timestamp, "Deadline must be in future");

        token = IERC20(tokenAddress);
        merkleRoot = _merkleRoot;
        claimDeadline = _claimDeadline;
        claimsPaused = false;
    }

    /**
     * @dev Claim airdrop tokens
     * @param amount Amount of tokens to claim
     * @param merkleProof Merkle proof for the claim
     */
    function claim(uint256 amount, bytes32[] calldata merkleProof) external nonReentrant {
        require(!claimsPaused, "Claims are paused");
        require(block.timestamp <= claimDeadline, "Claim period has ended");
        require(!hasClaimed[msg.sender], "Already claimed");
        require(amount > 0, "Amount must be > 0");

        // Verify the merkle proof
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(msg.sender, amount))));
        require(MerkleProof.verify(merkleProof, merkleRoot, leaf), "Invalid merkle proof");

        // Mark as claimed
        hasClaimed[msg.sender] = true;
        totalClaimed += amount;
        claimCount++;

        // Transfer tokens
        token.safeTransfer(msg.sender, amount);

        emit Claimed(msg.sender, amount);
    }

    /**
     * @dev Batch check if addresses have claimed
     * @param addresses Array of addresses to check
     * @return Array of booleans indicating claim status
     */
    function hasClaimedBatch(address[] calldata addresses) external view returns (bool[] memory) {
        bool[] memory results = new bool[](addresses.length);
        for (uint256 i = 0; i < addresses.length; i++) {
            results[i] = hasClaimed[addresses[i]];
        }
        return results;
    }

    /**
     * @dev Update merkle root (only before any claims)
     * @param _merkleRoot New merkle root
     */
    function updateMerkleRoot(bytes32 _merkleRoot) external onlyOwner {
        require(claimCount == 0, "Cannot update after claims started");
        require(_merkleRoot != bytes32(0), "Merkle root cannot be zero");

        bytes32 oldRoot = merkleRoot;
        merkleRoot = _merkleRoot;

        emit MerkleRootUpdated(oldRoot, _merkleRoot);
    }

    /**
     * @dev Update claim deadline
     * @param _claimDeadline New deadline timestamp
     */
    function updateClaimDeadline(uint256 _claimDeadline) external onlyOwner {
        require(_claimDeadline > block.timestamp, "Deadline must be in future");

        uint256 oldDeadline = claimDeadline;
        claimDeadline = _claimDeadline;

        emit ClaimDeadlineUpdated(oldDeadline, _claimDeadline);
    }

    /**
     * @dev Pause or unpause claims
     * @param paused Whether to pause claims
     */
    function setClaimsPaused(bool paused) external onlyOwner {
        claimsPaused = paused;
        emit ClaimsPausedUpdated(paused);
    }

    /**
     * @dev Withdraw unclaimed tokens after deadline
     * @param recipient Address to receive unclaimed tokens
     * @param amount Amount to withdraw
     */
    function withdrawUnclaimed(address recipient, uint256 amount) external onlyOwner {
        require(block.timestamp > claimDeadline, "Claim period not ended");
        require(recipient != address(0), "Recipient cannot be zero address");

        uint256 balance = token.balanceOf(address(this));
        require(amount <= balance, "Insufficient balance");

        token.safeTransfer(recipient, amount);

        emit UnclaimedWithdrawn(recipient, amount);
    }

    /**
     * @dev Emergency withdraw tokens (only owner)
     * @param recipient Address to receive tokens
     * @param amount Amount to withdraw
     */
    function emergencyWithdraw(address recipient, uint256 amount) external onlyOwner {
        require(recipient != address(0), "Recipient cannot be zero address");

        uint256 balance = token.balanceOf(address(this));
        require(amount <= balance, "Insufficient balance");

        token.safeTransfer(recipient, amount);
    }

    /**
     * @dev Get remaining claimable balance
     * @return Remaining token balance in contract
     */
    function getRemainingBalance() external view returns (uint256) {
        return token.balanceOf(address(this));
    }

    /**
     * @dev Verify a merkle proof for an address and amount
     * @param account Address to verify
     * @param amount Amount to verify
     * @param merkleProof Merkle proof
     * @return Whether the proof is valid
     */
    function verifyProof(
        address account,
        uint256 amount,
        bytes32[] calldata merkleProof
    ) external view returns (bool) {
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
        return MerkleProof.verify(merkleProof, merkleRoot, leaf);
    }
}
