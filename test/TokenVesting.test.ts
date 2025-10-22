import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { TokenVesting, DeepChandToken } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";

describe("TokenVesting", function () {
  const TOTAL_SUPPLY = ethers.parseEther("1000000000"); // 1B
  const VESTING_AMOUNT = ethers.parseEther("1000000"); // 1M

  async function deployVestingFixture() {
    const [owner, treasury, beneficiary1, beneficiary2] = await ethers.getSigners();

    // Deploy token
    const DeepChandToken = await ethers.getContractFactory("DeepChandToken");
    const token = await DeepChandToken.deploy(treasury.address, owner.address);

    // Deploy vesting contract
    const TokenVesting = await ethers.getContractFactory("TokenVesting");
    const vesting = await TokenVesting.deploy(await token.getAddress());

    // Transfer tokens to vesting contract
    await token.connect(treasury).transfer(await vesting.getAddress(), VESTING_AMOUNT);

    return { token, vesting, owner, treasury, beneficiary1, beneficiary2 };
  }

  describe("Deployment", function () {
    it("Should set the correct token address", async function () {
      const { token, vesting } = await loadFixture(deployVestingFixture);
      expect(await vesting.token()).to.equal(await token.getAddress());
    });

    it("Should reject zero address for token", async function () {
      const TokenVesting = await ethers.getContractFactory("TokenVesting");
      await expect(
        TokenVesting.deploy(ethers.ZeroAddress)
      ).to.be.revertedWith("Token address cannot be zero");
    });

    it("Should set owner correctly", async function () {
      const { vesting, owner } = await loadFixture(deployVestingFixture);
      expect(await vesting.owner()).to.equal(owner.address);
    });
  });

  describe("Create Vesting Schedule", function () {
    it("Should create a vesting schedule", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 30 * 24 * 60 * 60; // 30 days
      const duration = 365 * 24 * 60 * 60; // 1 year
      const amount = ethers.parseEther("100000");

      await expect(
        vesting.connect(owner).createVestingSchedule(
          beneficiary1.address,
          start,
          cliff,
          duration,
          amount,
          false
        )
      )
        .to.emit(vesting, "VestingCreated")
        .withArgs(
          await vesting.computeVestingScheduleId(beneficiary1.address, 0),
          beneficiary1.address,
          cliff,
          start,
          duration,
          amount,
          false
        );

      expect(await vesting.vestingSchedulesCount()).to.equal(1);
      expect(await vesting.vestingSchedulesTotalAmount()).to.equal(amount);
    });

    it("Should reject zero beneficiary address", async function () {
      const { vesting, owner } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 30 * 24 * 60 * 60;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await expect(
        vesting.connect(owner).createVestingSchedule(
          ethers.ZeroAddress,
          start,
          cliff,
          duration,
          amount,
          false
        )
      ).to.be.revertedWith("Beneficiary cannot be zero address");
    });

    it("Should reject zero duration", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const amount = ethers.parseEther("100000");

      await expect(
        vesting.connect(owner).createVestingSchedule(
          beneficiary1.address,
          start,
          0,
          0,
          amount,
          false
        )
      ).to.be.revertedWith("Duration must be > 0");
    });

    it("Should reject zero amount", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 30 * 24 * 60 * 60;
      const duration = 365 * 24 * 60 * 60;

      await expect(
        vesting.connect(owner).createVestingSchedule(
          beneficiary1.address,
          start,
          cliff,
          duration,
          0,
          false
        )
      ).to.be.revertedWith("Amount must be > 0");
    });

    it("Should reject cliff longer than duration", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 365 * 24 * 60 * 60;
      const duration = 30 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await expect(
        vesting.connect(owner).createVestingSchedule(
          beneficiary1.address,
          start,
          cliff,
          duration,
          amount,
          false
        )
      ).to.be.revertedWith("Cliff must be <= duration");
    });

    it("Should only allow owner to create vesting schedule", async function () {
      const { vesting, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 30 * 24 * 60 * 60;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await expect(
        vesting.connect(beneficiary1).createVestingSchedule(
          beneficiary1.address,
          start,
          cliff,
          duration,
          amount,
          false
        )
      ).to.be.reverted;
    });
  });

  describe("Release Tokens", function () {
    it("Should not release tokens before cliff", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 30 * 24 * 60 * 60; // 30 days
      const duration = 365 * 24 * 60 * 60; // 1 year
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      // Try to release before cliff
      await expect(
        vesting.connect(beneficiary1).release(scheduleId)
      ).to.be.revertedWith("No tokens available for release");
    });

    it("Should release tokens after cliff", async function () {
      const { vesting, owner, beneficiary1, token } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 30 * 24 * 60 * 60; // 30 days
      const duration = 365 * 24 * 60 * 60; // 1 year
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      // Move past cliff
      await time.increase(cliff + 1);

      const releasable = await vesting.computeReleasableAmount(scheduleId);
      expect(releasable).to.be.gt(0);

      await expect(vesting.connect(beneficiary1).release(scheduleId))
        .to.emit(vesting, "TokensReleased")
        .withArgs(scheduleId, beneficiary1.address, releasable);

      expect(await token.balanceOf(beneficiary1.address)).to.equal(releasable);
    });

    it("Should release all tokens after vesting period", async function () {
      const { vesting, owner, beneficiary1, token } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60; // 1 year
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      // Move past vesting period
      await time.increase(duration + 1);

      await vesting.connect(beneficiary1).release(scheduleId);

      expect(await token.balanceOf(beneficiary1.address)).to.equal(amount);
    });

    it("Should release tokens linearly", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 100; // 100 seconds for easy calculation
      const amount = ethers.parseEther("100");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      // Move to 50% of duration
      await time.increase(50);

      const releasable = await vesting.computeReleasableAmount(scheduleId);

      // Should be approximately 50 tokens (allowing for small rounding)
      expect(releasable).to.be.closeTo(ethers.parseEther("50"), ethers.parseEther("1"));
    });

    it("Should only allow beneficiary to release", async function () {
      const { vesting, owner, beneficiary1, beneficiary2 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      await time.increase(duration + 1);

      await expect(
        vesting.connect(beneficiary2).release(scheduleId)
      ).to.be.revertedWith("Only beneficiary can release");
    });

    it("Should not release tokens from revoked schedule", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        true // revocable
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      await vesting.connect(owner).revoke(scheduleId);

      await expect(
        vesting.connect(beneficiary1).release(scheduleId)
      ).to.be.revertedWith("Vesting has been revoked");
    });
  });

  describe("Revoke Vesting", function () {
    it("Should revoke revocable vesting schedule", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        true // revocable
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      await time.increase(duration / 2); // 50% vested

      await expect(vesting.connect(owner).revoke(scheduleId))
        .to.emit(vesting, "VestingRevoked");

      const schedule = await vesting.getVestingSchedule(scheduleId);
      expect(schedule.revoked).to.be.true;
    });

    it("Should not revoke non-revocable vesting schedule", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false // not revocable
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      await expect(
        vesting.connect(owner).revoke(scheduleId)
      ).to.be.revertedWith("Vesting is not revocable");
    });

    it("Should not revoke already revoked schedule", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        true
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      await vesting.connect(owner).revoke(scheduleId);

      await expect(
        vesting.connect(owner).revoke(scheduleId)
      ).to.be.revertedWith("Vesting already revoked");
    });

    it("Should only allow owner to revoke", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("100000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        true
      );

      const scheduleId = await vesting.computeVestingScheduleId(beneficiary1.address, 0);

      await expect(
        vesting.connect(beneficiary1).revoke(scheduleId)
      ).to.be.reverted;
    });
  });

  describe("View Functions", function () {
    it("Should get vesting schedule IDs for beneficiary", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("50000");

      // Create two schedules
      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      const scheduleIds = await vesting.getVestingScheduleIds(beneficiary1.address);
      expect(scheduleIds.length).to.equal(2);
    });

    it("Should get total vested amount for beneficiary", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 100; // 100 seconds
      const amount = ethers.parseEther("100");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      await time.increase(50); // 50% vested

      const totalVested = await vesting.getTotalVestedAmount(beneficiary1.address);
      expect(totalVested).to.be.closeTo(ethers.parseEther("50"), ethers.parseEther("1"));
    });

    it("Should get total claimable amount for beneficiary", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 100;
      const amount = ethers.parseEther("100");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      await time.increase(50);

      const totalClaimable = await vesting.getTotalClaimableAmount(beneficiary1.address);
      expect(totalClaimable).to.be.closeTo(ethers.parseEther("50"), ethers.parseEther("1"));
    });
  });

  describe("Withdraw Surplus", function () {
    it("Should withdraw surplus tokens", async function () {
      const { vesting, owner, token } = await loadFixture(deployVestingFixture);

      const surplus = ethers.parseEther("500000");
      const vestingBalance = await token.balanceOf(await vesting.getAddress());
      const totalLocked = await vesting.vestingSchedulesTotalAmount();

      const availableSurplus = vestingBalance - totalLocked;

      if (availableSurplus > 0) {
        const withdrawAmount = availableSurplus;
        await vesting.connect(owner).withdrawSurplus(withdrawAmount);

        expect(await token.balanceOf(owner.address)).to.equal(withdrawAmount);
      }
    });

    it("Should not withdraw more than surplus", async function () {
      const { vesting, owner, beneficiary1 } = await loadFixture(deployVestingFixture);

      const start = await time.latest();
      const cliff = 0;
      const duration = 365 * 24 * 60 * 60;
      const amount = ethers.parseEther("1000000");

      await vesting.connect(owner).createVestingSchedule(
        beneficiary1.address,
        start,
        cliff,
        duration,
        amount,
        false
      );

      // Try to withdraw more than available
      await expect(
        vesting.connect(owner).withdrawSurplus(ethers.parseEther("1"))
      ).to.be.revertedWith("Insufficient surplus");
    });
  });
});
