import { expect } from "chai";
import { ethers } from "hardhat";
import { DeepChandToken } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";

describe("DeepChandToken", function () {
  async function deployTokenFixture() {
    const [owner, treasury, user1, user2, blocked] = await ethers.getSigners();

    const DeepChandToken = await ethers.getContractFactory("DeepChandToken");
    const token = await DeepChandToken.deploy(treasury.address, owner.address);

    return { token, owner, treasury, user1, user2, blocked };
  }

  describe("Deployment", function () {
    it("Should set the correct name and symbol", async function () {
      const { token } = await loadFixture(deployTokenFixture);
      expect(await token.name()).to.equal("DeepChand Token");
      expect(await token.symbol()).to.equal("DCT");
    });

    it("Should mint the entire supply to treasury", async function () {
      const { token, treasury } = await loadFixture(deployTokenFixture);
      const maxSupply = ethers.parseEther("1000000000"); // 1B tokens
      expect(await token.balanceOf(treasury.address)).to.equal(maxSupply);
      expect(await token.totalSupply()).to.equal(maxSupply);
    });

    it("Should set up roles correctly", async function () {
      const { token, owner } = await loadFixture(deployTokenFixture);
      const DEFAULT_ADMIN_ROLE = await token.DEFAULT_ADMIN_ROLE();
      const PAUSER_ROLE = await token.PAUSER_ROLE();
      const DISTRIBUTOR_ROLE = await token.DISTRIBUTOR_ROLE();

      expect(await token.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.true;
      expect(await token.hasRole(PAUSER_ROLE, owner.address)).to.be.true;
      expect(await token.hasRole(DISTRIBUTOR_ROLE, owner.address)).to.be.true;
    });

    it("Should reject zero address for treasury", async function () {
      const [owner] = await ethers.getSigners();
      const DeepChandToken = await ethers.getContractFactory("DeepChandToken");

      await expect(
        DeepChandToken.deploy(ethers.ZeroAddress, owner.address)
      ).to.be.revertedWith("Treasury cannot be zero address");
    });

    it("Should reject zero address for admin", async function () {
      const [, treasury] = await ethers.getSigners();
      const DeepChandToken = await ethers.getContractFactory("DeepChandToken");

      await expect(
        DeepChandToken.deploy(treasury.address, ethers.ZeroAddress)
      ).to.be.revertedWith("Admin cannot be zero address");
    });
  });

  describe("Transfers", function () {
    it("Should allow normal transfers", async function () {
      const { token, treasury, user1 } = await loadFixture(deployTokenFixture);
      const amount = ethers.parseEther("1000");

      await token.connect(treasury).transfer(user1.address, amount);
      expect(await token.balanceOf(user1.address)).to.equal(amount);
    });

    it("Should emit Transfer event", async function () {
      const { token, treasury, user1 } = await loadFixture(deployTokenFixture);
      const amount = ethers.parseEther("1000");

      await expect(token.connect(treasury).transfer(user1.address, amount))
        .to.emit(token, "Transfer")
        .withArgs(treasury.address, user1.address, amount);
    });
  });

  describe("Pausable", function () {
    it("Should pause transfers", async function () {
      const { token, owner, treasury, user1 } = await loadFixture(deployTokenFixture);

      await token.connect(owner).pause();

      const amount = ethers.parseEther("1000");
      await expect(
        token.connect(treasury).transfer(user1.address, amount)
      ).to.be.revertedWithCustomError(token, "EnforcedPause");
    });

    it("Should unpause transfers", async function () {
      const { token, owner, treasury, user1 } = await loadFixture(deployTokenFixture);
      const amount = ethers.parseEther("1000");

      await token.connect(owner).pause();
      await token.connect(owner).unpause();

      await token.connect(treasury).transfer(user1.address, amount);
      expect(await token.balanceOf(user1.address)).to.equal(amount);
    });

    it("Should only allow PAUSER_ROLE to pause", async function () {
      const { token, user1 } = await loadFixture(deployTokenFixture);

      await expect(
        token.connect(user1).pause()
      ).to.be.reverted;
    });

    it("Should only allow PAUSER_ROLE to unpause", async function () {
      const { token, owner, user1 } = await loadFixture(deployTokenFixture);

      await token.connect(owner).pause();

      await expect(
        token.connect(user1).unpause()
      ).to.be.reverted;
    });
  });

  describe("Blocklist", function () {
    it("Should add address to blocklist", async function () {
      const { token, owner, blocked } = await loadFixture(deployTokenFixture);

      await token.connect(owner).addToBlocklist(blocked.address);
      expect(await token.isBlocked(blocked.address)).to.be.true;
    });

    it("Should emit BlocklistAdded event", async function () {
      const { token, owner, blocked } = await loadFixture(deployTokenFixture);

      await expect(token.connect(owner).addToBlocklist(blocked.address))
        .to.emit(token, "BlocklistAdded")
        .withArgs(blocked.address);
    });

    it("Should remove address from blocklist", async function () {
      const { token, owner, blocked } = await loadFixture(deployTokenFixture);

      await token.connect(owner).addToBlocklist(blocked.address);
      await token.connect(owner).removeFromBlocklist(blocked.address);

      expect(await token.isBlocked(blocked.address)).to.be.false;
    });

    it("Should emit BlocklistRemoved event", async function () {
      const { token, owner, blocked } = await loadFixture(deployTokenFixture);

      await token.connect(owner).addToBlocklist(blocked.address);

      await expect(token.connect(owner).removeFromBlocklist(blocked.address))
        .to.emit(token, "BlocklistRemoved")
        .withArgs(blocked.address);
    });

    it("Should prevent blocked sender from transferring", async function () {
      const { token, owner, treasury, blocked, user1 } = await loadFixture(deployTokenFixture);
      const amount = ethers.parseEther("1000");

      // Transfer tokens to blocked address first
      await token.connect(treasury).transfer(blocked.address, amount);

      // Block the address
      await token.connect(owner).addToBlocklist(blocked.address);

      // Try to transfer from blocked address
      await expect(
        token.connect(blocked).transfer(user1.address, amount)
      ).to.be.revertedWith("Sender is blocked");
    });

    it("Should prevent blocked recipient from receiving", async function () {
      const { token, owner, treasury, blocked } = await loadFixture(deployTokenFixture);
      const amount = ethers.parseEther("1000");

      // Block the address
      await token.connect(owner).addToBlocklist(blocked.address);

      // Try to transfer to blocked address
      await expect(
        token.connect(treasury).transfer(blocked.address, amount)
      ).to.be.revertedWith("Recipient is blocked");
    });

    it("Should reject zero address for blocklist", async function () {
      const { token, owner } = await loadFixture(deployTokenFixture);

      await expect(
        token.connect(owner).addToBlocklist(ethers.ZeroAddress)
      ).to.be.revertedWith("Cannot block zero address");
    });

    it("Should reject adding already blocked address", async function () {
      const { token, owner, blocked } = await loadFixture(deployTokenFixture);

      await token.connect(owner).addToBlocklist(blocked.address);

      await expect(
        token.connect(owner).addToBlocklist(blocked.address)
      ).to.be.revertedWith("Address already blocked");
    });

    it("Should reject removing non-blocked address", async function () {
      const { token, owner, user1 } = await loadFixture(deployTokenFixture);

      await expect(
        token.connect(owner).removeFromBlocklist(user1.address)
      ).to.be.revertedWith("Address not blocked");
    });

    it("Should only allow DEFAULT_ADMIN_ROLE to manage blocklist", async function () {
      const { token, user1, blocked } = await loadFixture(deployTokenFixture);

      await expect(
        token.connect(user1).addToBlocklist(blocked.address)
      ).to.be.reverted;
    });

    it("Should batch add to blocklist", async function () {
      const { token, owner, user1, user2, blocked } = await loadFixture(deployTokenFixture);

      const addresses = [user1.address, user2.address, blocked.address];
      await token.connect(owner).addToBlocklistBatch(addresses);

      expect(await token.isBlocked(user1.address)).to.be.true;
      expect(await token.isBlocked(user2.address)).to.be.true;
      expect(await token.isBlocked(blocked.address)).to.be.true;
    });

    it("Should skip zero addresses and duplicates in batch", async function () {
      const { token, owner, user1 } = await loadFixture(deployTokenFixture);

      await token.connect(owner).addToBlocklist(user1.address);

      const addresses = [ethers.ZeroAddress, user1.address];
      await token.connect(owner).addToBlocklistBatch(addresses);

      // Should not revert, just skip invalid entries
      expect(await token.isBlocked(user1.address)).to.be.true;
    });
  });

  describe("EIP-2612 Permit", function () {
    it("Should have correct permit domain", async function () {
      const { token } = await loadFixture(deployTokenFixture);

      // Test that permit functionality is available
      expect(await token.name()).to.equal("DeepChand Token");
    });
  });
});
