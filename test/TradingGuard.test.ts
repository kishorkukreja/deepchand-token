import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { TradingGuard } from "../typechain-types";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";

describe("TradingGuard", function () {
  const PROTECTION_WINDOW = 30 * 60; // 30 minutes

  async function deployTradingGuardFixture() {
    const [owner, user1, user2, bot1, bot2] = await ethers.getSigners();

    const TradingGuard = await ethers.getContractFactory("TradingGuard");
    const guard = await TradingGuard.deploy(PROTECTION_WINDOW);

    return { guard, owner, user1, user2, bot1, bot2 };
  }

  describe("Deployment", function () {
    it("Should set correct protection window", async function () {
      const { guard } = await loadFixture(deployTradingGuardFixture);
      expect(await guard.protectionWindow()).to.equal(PROTECTION_WINDOW);
    });

    it("Should start with trading disabled", async function () {
      const { guard } = await loadFixture(deployTradingGuardFixture);
      expect(await guard.tradingEnabled()).to.be.false;
      expect(await guard.isTradingActive()).to.be.false;
    });

    it("Should use default protection window if zero provided", async function () {
      const TradingGuard = await ethers.getContractFactory("TradingGuard");
      const guard = await TradingGuard.deploy(0);
      expect(await guard.protectionWindow()).to.equal(1800); // 30 minutes default
    });
  });

  describe("Enable Trading", function () {
    it("Should enable trading immediately", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await expect(guard.connect(owner).enableTrading())
        .to.emit(guard, "TradingEnabled");

      expect(await guard.tradingEnabled()).to.be.true;
      expect(await guard.isTradingActive()).to.be.true;

      const enabledTime = await guard.tradingEnabledTime();
      const currentTime = await time.latest();
      expect(enabledTime).to.be.closeTo(currentTime, 2);
    });

    it("Should schedule trading for future time", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      const futureTime = (await time.latest()) + 3600; // 1 hour from now

      await expect(guard.connect(owner).scheduleTradingEnable(futureTime))
        .to.emit(guard, "TradingEnabled")
        .withArgs(futureTime);

      expect(await guard.tradingEnabledTime()).to.equal(futureTime);
      expect(await guard.isTradingActive()).to.be.false; // Not active yet

      // Move to future time
      await time.increaseTo(futureTime);
      expect(await guard.isTradingActive()).to.be.true;
    });

    it("Should not enable trading twice", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();

      await expect(
        guard.connect(owner).enableTrading()
      ).to.be.revertedWith("Trading already enabled");
    });

    it("Should reject past timestamp for scheduled enable", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      const pastTime = (await time.latest()) - 1;

      await expect(
        guard.connect(owner).scheduleTradingEnable(pastTime)
      ).to.be.revertedWith("Timestamp must be in future");
    });

    it("Should only allow owner to enable trading", async function () {
      const { guard, user1 } = await loadFixture(deployTradingGuardFixture);

      await expect(guard.connect(user1).enableTrading()).to.be.reverted;
    });
  });

  describe("Protection Window", function () {
    it("Should be active during protection period", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();

      expect(await guard.isProtectionActive()).to.be.true;
    });

    it("Should expire after protection period", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();

      // Move past protection window
      await time.increase(PROTECTION_WINDOW + 1);

      expect(await guard.isProtectionActive()).to.be.false;
    });

    it("Should update protection window", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      const newWindow = 60 * 60; // 1 hour

      await expect(guard.connect(owner).updateProtectionWindow(newWindow))
        .to.emit(guard, "ProtectionWindowUpdated")
        .withArgs(PROTECTION_WINDOW, newWindow);

      expect(await guard.protectionWindow()).to.equal(newWindow);
    });

    it("Should reject zero protection window", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await expect(
        guard.connect(owner).updateProtectionWindow(0)
      ).to.be.revertedWith("Protection window must be > 0");
    });

    it("Should only allow owner to update protection window", async function () {
      const { guard, user1 } = await loadFixture(deployTradingGuardFixture);

      await expect(
        guard.connect(user1).updateProtectionWindow(3600)
      ).to.be.reverted;
    });

    it("Should get remaining protection time", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();

      const remaining = await guard.getRemainingProtectionTime();
      expect(remaining).to.be.closeTo(PROTECTION_WINDOW, 2);

      // Move forward
      await time.increase(15 * 60); // 15 minutes

      const remainingAfter = await guard.getRemainingProtectionTime();
      expect(remainingAfter).to.be.closeTo(15 * 60, 2);
    });

    it("Should return zero remaining time after window expires", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();

      await time.increase(PROTECTION_WINDOW + 1);

      expect(await guard.getRemainingProtectionTime()).to.equal(0);
    });
  });

  describe("Bot Management", function () {
    it("Should add bot to list", async function () {
      const { guard, owner, bot1 } = await loadFixture(deployTradingGuardFixture);

      await expect(guard.connect(owner).addBot(bot1.address))
        .to.emit(guard, "BotAdded")
        .withArgs(bot1.address);

      expect(await guard.isBot(bot1.address)).to.be.true;
    });

    it("Should remove bot from list", async function () {
      const { guard, owner, bot1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).addBot(bot1.address);

      await expect(guard.connect(owner).removeBot(bot1.address))
        .to.emit(guard, "BotRemoved")
        .withArgs(bot1.address);

      expect(await guard.isBot(bot1.address)).to.be.false;
    });

    it("Should batch add bots", async function () {
      const { guard, owner, bot1, bot2 } = await loadFixture(deployTradingGuardFixture);

      const bots = [bot1.address, bot2.address];
      await guard.connect(owner).addBotBatch(bots);

      expect(await guard.isBot(bot1.address)).to.be.true;
      expect(await guard.isBot(bot2.address)).to.be.true;
    });

    it("Should skip zero addresses and duplicates in batch", async function () {
      const { guard, owner, bot1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).addBot(bot1.address);

      const bots = [ethers.ZeroAddress, bot1.address];
      await guard.connect(owner).addBotBatch(bots);

      expect(await guard.isBot(bot1.address)).to.be.true;
    });

    it("Should reject zero address for bot", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await expect(
        guard.connect(owner).addBot(ethers.ZeroAddress)
      ).to.be.revertedWith("Cannot add zero address");
    });

    it("Should reject adding already marked bot", async function () {
      const { guard, owner, bot1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).addBot(bot1.address);

      await expect(
        guard.connect(owner).addBot(bot1.address)
      ).to.be.revertedWith("Already marked as bot");
    });

    it("Should reject removing non-bot address", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await expect(
        guard.connect(owner).removeBot(user1.address)
      ).to.be.revertedWith("Not marked as bot");
    });

    it("Should only allow owner to manage bots", async function () {
      const { guard, user1, bot1 } = await loadFixture(deployTradingGuardFixture);

      await expect(guard.connect(user1).addBot(bot1.address)).to.be.reverted;
      await expect(guard.connect(user1).removeBot(bot1.address)).to.be.reverted;
    });
  });

  describe("Whitelist Management", function () {
    it("Should add address to whitelist", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await expect(guard.connect(owner).addToWhitelist(user1.address))
        .to.emit(guard, "Whitelisted")
        .withArgs(user1.address);

      expect(await guard.isWhitelisted(user1.address)).to.be.true;
    });

    it("Should remove address from whitelist", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).addToWhitelist(user1.address);

      await expect(guard.connect(owner).removeFromWhitelist(user1.address))
        .to.emit(guard, "WhitelistRemoved")
        .withArgs(user1.address);

      expect(await guard.isWhitelisted(user1.address)).to.be.false;
    });

    it("Should batch add to whitelist", async function () {
      const { guard, owner, user1, user2 } = await loadFixture(deployTradingGuardFixture);

      const addresses = [user1.address, user2.address];
      await guard.connect(owner).addToWhitelistBatch(addresses);

      expect(await guard.isWhitelisted(user1.address)).to.be.true;
      expect(await guard.isWhitelisted(user2.address)).to.be.true;
    });

    it("Should reject zero address for whitelist", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      await expect(
        guard.connect(owner).addToWhitelist(ethers.ZeroAddress)
      ).to.be.revertedWith("Cannot whitelist zero address");
    });

    it("Should reject adding already whitelisted address", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).addToWhitelist(user1.address);

      await expect(
        guard.connect(owner).addToWhitelist(user1.address)
      ).to.be.revertedWith("Already whitelisted");
    });

    it("Should reject removing non-whitelisted address", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await expect(
        guard.connect(owner).removeFromWhitelist(user1.address)
      ).to.be.revertedWith("Not whitelisted");
    });

    it("Should only allow owner to manage whitelist", async function () {
      const { guard, user1, user2 } = await loadFixture(deployTradingGuardFixture);

      await expect(guard.connect(user1).addToWhitelist(user2.address)).to.be.reverted;
      await expect(guard.connect(user1).removeFromWhitelist(user2.address)).to.be.reverted;
    });
  });

  describe("Can Trade", function () {
    it("Should allow whitelisted addresses to trade before TGE", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).addToWhitelist(user1.address);

      expect(await guard.canTrade(user1.address)).to.be.true;
    });

    it("Should not allow non-whitelisted addresses to trade before TGE", async function () {
      const { guard, user1 } = await loadFixture(deployTradingGuardFixture);

      expect(await guard.canTrade(user1.address)).to.be.false;
    });

    it("Should allow normal addresses to trade after TGE", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();

      expect(await guard.canTrade(user1.address)).to.be.true;
    });

    it("Should not allow bots to trade", async function () {
      const { guard, owner, bot1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();
      await guard.connect(owner).addBot(bot1.address);

      expect(await guard.canTrade(bot1.address)).to.be.false;
    });

    it("Should allow whitelisted bots to trade", async function () {
      const { guard, owner, bot1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).addBot(bot1.address);
      await guard.connect(owner).addToWhitelist(bot1.address);

      expect(await guard.canTrade(bot1.address)).to.be.true;
    });

    it("Should allow trading after protection window expires", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      await guard.connect(owner).enableTrading();
      await time.increase(PROTECTION_WINDOW + 1);

      expect(await guard.canTrade(user1.address)).to.be.true;
    });
  });

  describe("Edge Cases", function () {
    it("Should handle scheduled trading correctly", async function () {
      const { guard, owner, user1 } = await loadFixture(deployTradingGuardFixture);

      const futureTime = (await time.latest()) + 3600;
      await guard.connect(owner).scheduleTradingEnable(futureTime);

      // Before scheduled time
      expect(await guard.isTradingActive()).to.be.false;
      expect(await guard.canTrade(user1.address)).to.be.false;

      // After scheduled time
      await time.increaseTo(futureTime);
      expect(await guard.isTradingActive()).to.be.true;
      expect(await guard.canTrade(user1.address)).to.be.true;
    });

    it("Should handle protection window with scheduled trading", async function () {
      const { guard, owner } = await loadFixture(deployTradingGuardFixture);

      const futureTime = (await time.latest()) + 3600;
      await guard.connect(owner).scheduleTradingEnable(futureTime);

      // Before trading enabled
      expect(await guard.isProtectionActive()).to.be.true;

      // Right at trading enabled time
      await time.increaseTo(futureTime);
      expect(await guard.isProtectionActive()).to.be.true;

      // After protection window
      await time.increase(PROTECTION_WINDOW + 1);
      expect(await guard.isProtectionActive()).to.be.false;
    });
  });
});
