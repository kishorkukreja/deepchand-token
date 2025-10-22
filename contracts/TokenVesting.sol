// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title TokenVesting
 * @dev Token vesting contract that supports:
 * - Cliff period before vesting starts
 * - Linear vesting over a specified duration
 * - Revocable vesting schedules (for advisors)
 * - Multiple beneficiaries with individual schedules
 */
contract TokenVesting is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct VestingSchedule {
        // Beneficiary of tokens after they are released
        address beneficiary;
        // Cliff period in seconds
        uint256 cliff;
        // Start time of the vesting period
        uint256 start;
        // Duration of the vesting period in seconds
        uint256 duration;
        // Total amount of tokens to be released at the end of the vesting
        uint256 amountTotal;
        // Amount of tokens released
        uint256 amountReleased;
        // Whether the vesting is revocable
        bool revocable;
        // Whether the vesting has been revoked
        bool revoked;
    }

    // The ERC20 token being vested
    IERC20 public immutable token;

    // Mapping from vesting schedule ID to VestingSchedule
    mapping(bytes32 => VestingSchedule) public vestingSchedules;

    // Mapping from beneficiary to list of vesting schedule IDs
    mapping(address => bytes32[]) private beneficiarySchedules;

    // Total number of vesting schedules
    uint256 public vestingSchedulesCount;

    // Total amount of tokens locked in all vesting schedules
    uint256 public vestingSchedulesTotalAmount;

    /// @notice Emitted when a new vesting schedule is created
    event VestingCreated(
        bytes32 indexed vestingScheduleId,
        address indexed beneficiary,
        uint256 cliff,
        uint256 start,
        uint256 duration,
        uint256 amount,
        bool revocable
    );

    /// @notice Emitted when tokens are released to a beneficiary
    event TokensReleased(bytes32 indexed vestingScheduleId, address indexed beneficiary, uint256 amount);

    /// @notice Emitted when a vesting schedule is revoked
    event VestingRevoked(bytes32 indexed vestingScheduleId, address indexed beneficiary, uint256 amountRevoked);

    /**
     * @dev Constructor
     * @param tokenAddress Address of the ERC20 token to be vested
     */
    constructor(address tokenAddress) Ownable(msg.sender) {
        require(tokenAddress != address(0), "Token address cannot be zero");
        token = IERC20(tokenAddress);
    }

    /**
     * @dev Creates a new vesting schedule
     * @param beneficiary Address of the beneficiary
     * @param start Start time of vesting period
     * @param cliff Cliff duration in seconds
     * @param duration Total duration of vesting in seconds
     * @param amount Total amount of tokens to vest
     * @param revocable Whether the vesting is revocable
     */
    function createVestingSchedule(
        address beneficiary,
        uint256 start,
        uint256 cliff,
        uint256 duration,
        uint256 amount,
        bool revocable
    ) external onlyOwner {
        require(beneficiary != address(0), "Beneficiary cannot be zero address");
        require(duration > 0, "Duration must be > 0");
        require(amount > 0, "Amount must be > 0");
        require(cliff <= duration, "Cliff must be <= duration");

        bytes32 vestingScheduleId = computeVestingScheduleId(beneficiary, vestingSchedulesCount);

        vestingSchedules[vestingScheduleId] = VestingSchedule({
            beneficiary: beneficiary,
            cliff: start + cliff,
            start: start,
            duration: duration,
            amountTotal: amount,
            amountReleased: 0,
            revocable: revocable,
            revoked: false
        });

        vestingSchedulesTotalAmount += amount;
        beneficiarySchedules[beneficiary].push(vestingScheduleId);
        vestingSchedulesCount++;

        emit VestingCreated(vestingScheduleId, beneficiary, cliff, start, duration, amount, revocable);
    }

    /**
     * @dev Release vested tokens to beneficiary
     * @param vestingScheduleId ID of the vesting schedule
     */
    function release(bytes32 vestingScheduleId) external nonReentrant {
        VestingSchedule storage schedule = vestingSchedules[vestingScheduleId];
        require(schedule.beneficiary == msg.sender, "Only beneficiary can release");
        require(!schedule.revoked, "Vesting has been revoked");

        uint256 releasable = _computeReleasableAmount(schedule);
        require(releasable > 0, "No tokens available for release");

        schedule.amountReleased += releasable;
        vestingSchedulesTotalAmount -= releasable;

        token.safeTransfer(schedule.beneficiary, releasable);

        emit TokensReleased(vestingScheduleId, schedule.beneficiary, releasable);
    }

    /**
     * @dev Revoke a vesting schedule
     * @param vestingScheduleId ID of the vesting schedule
     */
    function revoke(bytes32 vestingScheduleId) external onlyOwner {
        VestingSchedule storage schedule = vestingSchedules[vestingScheduleId];
        require(schedule.revocable, "Vesting is not revocable");
        require(!schedule.revoked, "Vesting already revoked");

        uint256 vestedAmount = _computeReleasableAmount(schedule);
        uint256 unreleased = schedule.amountTotal - schedule.amountReleased;
        uint256 refund = unreleased - vestedAmount;

        schedule.revoked = true;

        if (vestedAmount > 0) {
            schedule.amountReleased += vestedAmount;
            token.safeTransfer(schedule.beneficiary, vestedAmount);
        }

        if (refund > 0) {
            vestingSchedulesTotalAmount -= refund;
            token.safeTransfer(owner(), refund);
        }

        emit VestingRevoked(vestingScheduleId, schedule.beneficiary, refund);
    }

    /**
     * @dev Compute vesting schedule ID
     * @param beneficiary Address of beneficiary
     * @param index Index of vesting schedule
     */
    function computeVestingScheduleId(address beneficiary, uint256 index) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(beneficiary, index));
    }

    /**
     * @dev Get vesting schedule IDs for a beneficiary
     * @param beneficiary Address of beneficiary
     */
    function getVestingScheduleIds(address beneficiary) external view returns (bytes32[] memory) {
        return beneficiarySchedules[beneficiary];
    }

    /**
     * @dev Get vesting schedule by ID
     * @param vestingScheduleId ID of the vesting schedule
     */
    function getVestingSchedule(bytes32 vestingScheduleId) external view returns (VestingSchedule memory) {
        return vestingSchedules[vestingScheduleId];
    }

    /**
     * @dev Compute releasable amount for a vesting schedule
     * @param vestingScheduleId ID of the vesting schedule
     */
    function computeReleasableAmount(bytes32 vestingScheduleId) external view returns (uint256) {
        VestingSchedule storage schedule = vestingSchedules[vestingScheduleId];
        return _computeReleasableAmount(schedule);
    }

    /**
     * @dev Get total vested amount for a beneficiary (including released)
     * @param beneficiary Address of beneficiary
     */
    function getTotalVestedAmount(address beneficiary) external view returns (uint256) {
        bytes32[] memory scheduleIds = beneficiarySchedules[beneficiary];
        uint256 total = 0;

        for (uint256 i = 0; i < scheduleIds.length; i++) {
            VestingSchedule storage schedule = vestingSchedules[scheduleIds[i]];
            if (!schedule.revoked) {
                total += _computeVestedAmount(schedule);
            }
        }

        return total;
    }

    /**
     * @dev Get total claimable amount for a beneficiary
     * @param beneficiary Address of beneficiary
     */
    function getTotalClaimableAmount(address beneficiary) external view returns (uint256) {
        bytes32[] memory scheduleIds = beneficiarySchedules[beneficiary];
        uint256 total = 0;

        for (uint256 i = 0; i < scheduleIds.length; i++) {
            VestingSchedule storage schedule = vestingSchedules[scheduleIds[i]];
            if (!schedule.revoked) {
                total += _computeReleasableAmount(schedule);
            }
        }

        return total;
    }

    /**
     * @dev Withdraw tokens that are not part of any vesting schedule
     * @param amount Amount to withdraw
     */
    function withdrawSurplus(uint256 amount) external onlyOwner {
        uint256 balance = token.balanceOf(address(this));
        uint256 surplus = balance - vestingSchedulesTotalAmount;
        require(amount <= surplus, "Insufficient surplus");
        token.safeTransfer(owner(), amount);
    }

    /**
     * @dev Internal function to compute releasable amount
     */
    function _computeReleasableAmount(VestingSchedule storage schedule) internal view returns (uint256) {
        uint256 vestedAmount = _computeVestedAmount(schedule);
        return vestedAmount - schedule.amountReleased;
    }

    /**
     * @dev Internal function to compute vested amount
     */
    function _computeVestedAmount(VestingSchedule storage schedule) internal view returns (uint256) {
        uint256 currentTime = block.timestamp;

        if (currentTime < schedule.cliff) {
            return 0;
        } else if (currentTime >= schedule.start + schedule.duration) {
            return schedule.amountTotal;
        } else {
            uint256 timeFromStart = currentTime - schedule.start;
            uint256 vestedAmount = (schedule.amountTotal * timeFromStart) / schedule.duration;
            return vestedAmount;
        }
    }
}
