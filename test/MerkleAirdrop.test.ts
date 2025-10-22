import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { MerkleAirdrop, DeepChandToken } from "../typechain-types";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { MerkleTree } from "merkletreejs";

describe("MerkleAirdrop", function () {
  const AIRDROP_AMOUNT = ethers.parseEther("1000000"); // 1M tokens

  // Helper function to generate merkle tree
  function generateMerkleTree(recipients: { address: string; amount: bigint }[]) {
    const leaves = recipients.map((r) =>
      ethers.solidityPackedKeccak256(
        ["address", "uint256"],
        [r.address, r.amount]
      )
    );
    const tree = new MerkleTree(leaves, ethers.keccak256, { sortPairs: true });
    return tree;
  }

  async function deployAirdropFixture() {
    const [owner, treasury, user1, user2, user3] = await ethers.getSigners();

    // Deploy token
    const DeepChandToken = await ethers.getContractFactory("DeepChandToken");
    const token = await DeepChandToken.deploy(treasury.address, owner.address);

    // Setup merkle tree with test data
    const recipients = [
      { address: user1.address, amount: ethers.parseEther("1000") },
      { address: user2.address, amount: ethers.parseEther("2000") },
      { address: user3.address, amount: ethers.parseEther("3000") },
    ];

    const merkleTree = generateMerkleTree(recipients);
    const merkleRoot = merkleTree.getHexRoot();

    // Deploy airdrop contract
    const claimDeadline = (await time.latest()) + 30 * 24 * 60 * 60; // 30 days
    const MerkleAirdrop = await ethers.getContractFactory("MerkleAirdrop");
    const airdrop = await MerkleAirdrop.deploy(
      await token.getAddress(),
      merkleRoot,
      claimDeadline
    );

    // Transfer tokens to airdrop contract
    await token.connect(treasury).transfer(await airdrop.getAddress(), AIRDROP_AMOUNT);

    return { token, airdrop, owner, treasury, user1, user2, user3, recipients, merkleTree };
  }

  describe("Deployment", function () {
    it("Should set correct token address", async function () {
      const { token, airdrop } = await loadFixture(deployAirdropFixture);
      expect(await airdrop.token()).to.equal(await token.getAddress());
    });

    it("Should set correct merkle root", async function () {
      const { airdrop, merkleTree } = await loadFixture(deployAirdropFixture);
      expect(await airdrop.merkleRoot()).to.equal(merkleTree.getHexRoot());
    });

    it("Should set correct claim deadline", async function () {
      const { airdrop } = await loadFixture(deployAirdropFixture);
      const deadline = await airdrop.claimDeadline();
      const now = await time.latest();
      expect(deadline).to.be.gt(now);
    });

    it("Should reject zero token address", async function () {
      const claimDeadline = (await time.latest()) + 30 * 24 * 60 * 60;
      const merkleRoot = ethers.keccak256(ethers.toUtf8Bytes("test"));

      const MerkleAirdrop = await ethers.getContractFactory("MerkleAirdrop");
      await expect(
        MerkleAirdrop.deploy(ethers.ZeroAddress, merkleRoot, claimDeadline)
      ).to.be.revertedWith("Token address cannot be zero");
    });

    it("Should reject zero merkle root", async function () {
      const [owner, treasury] = await ethers.getSigners();
      const DeepChandToken = await ethers.getContractFactory("DeepChandToken");
      const token = await DeepChandToken.deploy(treasury.address, owner.address);

      const claimDeadline = (await time.latest()) + 30 * 24 * 60 * 60;

      const MerkleAirdrop = await ethers.getContractFactory("MerkleAirdrop");
      await expect(
        MerkleAirdrop.deploy(await token.getAddress(), ethers.ZeroHash, claimDeadline)
      ).to.be.revertedWith("Merkle root cannot be zero");
    });

    it("Should reject deadline in the past", async function () {
      const [owner, treasury] = await ethers.getSigners();
      const DeepChandToken = await ethers.getContractFactory("DeepChandToken");
      const token = await DeepChandToken.deploy(treasury.address, owner.address);

      const merkleRoot = ethers.keccak256(ethers.toUtf8Bytes("test"));
      const pastDeadline = (await time.latest()) - 1;

      const MerkleAirdrop = await ethers.getContractFactory("MerkleAirdrop");
      await expect(
        MerkleAirdrop.deploy(await token.getAddress(), merkleRoot, pastDeadline)
      ).to.be.revertedWith("Deadline must be in future");
    });
  });

  describe("Claiming", function () {
    it("Should allow valid claim", async function () {
      const { airdrop, token, user1, recipients, merkleTree } = await loadFixture(deployAirdropFixture);

      const recipient = recipients[0];
      const proof = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient.address, recipient.amount]
        )
      );

      await expect(airdrop.connect(user1).claim(recipient.amount, proof))
        .to.emit(airdrop, "Claimed")
        .withArgs(user1.address, recipient.amount);

      expect(await token.balanceOf(user1.address)).to.equal(recipient.amount);
      expect(await airdrop.hasClaimed(user1.address)).to.be.true;
      expect(await airdrop.totalClaimed()).to.equal(recipient.amount);
      expect(await airdrop.claimCount()).to.equal(1);
    });

    it("Should reject invalid proof", async function () {
      const { airdrop, user1 } = await loadFixture(deployAirdropFixture);

      const invalidProof = [ethers.keccak256(ethers.toUtf8Bytes("invalid"))];

      await expect(
        airdrop.connect(user1).claim(ethers.parseEther("1000"), invalidProof)
      ).to.be.revertedWith("Invalid merkle proof");
    });

    it("Should reject double claim", async function () {
      const { airdrop, user1, recipients, merkleTree } = await loadFixture(deployAirdropFixture);

      const recipient = recipients[0];
      const proof = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient.address, recipient.amount]
        )
      );

      await airdrop.connect(user1).claim(recipient.amount, proof);

      await expect(
        airdrop.connect(user1).claim(recipient.amount, proof)
      ).to.be.revertedWith("Already claimed");
    });

    it("Should reject claim after deadline", async function () {
      const { airdrop, user1, recipients, merkleTree } = await loadFixture(deployAirdropFixture);

      const recipient = recipients[0];
      const proof = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient.address, recipient.amount]
        )
      );

      // Move past deadline
      await time.increase(31 * 24 * 60 * 60);

      await expect(
        airdrop.connect(user1).claim(recipient.amount, proof)
      ).to.be.revertedWith("Claim period has ended");
    });

    it("Should reject claim when paused", async function () {
      const { airdrop, owner, user1, recipients, merkleTree } = await loadFixture(deployAirdropFixture);

      await airdrop.connect(owner).setClaimsPaused(true);

      const recipient = recipients[0];
      const proof = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient.address, recipient.amount]
        )
      );

      await expect(
        airdrop.connect(user1).claim(recipient.amount, proof)
      ).to.be.revertedWith("Claims are paused");
    });

    it("Should reject zero amount", async function () {
      const { airdrop, user1 } = await loadFixture(deployAirdropFixture);

      const proof = [ethers.keccak256(ethers.toUtf8Bytes("test"))];

      await expect(
        airdrop.connect(user1).claim(0, proof)
      ).to.be.revertedWith("Amount must be > 0");
    });

    it("Should allow multiple users to claim", async function () {
      const { airdrop, token, user1, user2, recipients, merkleTree } =
        await loadFixture(deployAirdropFixture);

      // User1 claims
      const recipient1 = recipients[0];
      const proof1 = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient1.address, recipient1.amount]
        )
      );
      await airdrop.connect(user1).claim(recipient1.amount, proof1);

      // User2 claims
      const recipient2 = recipients[1];
      const proof2 = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient2.address, recipient2.amount]
        )
      );
      await airdrop.connect(user2).claim(recipient2.amount, proof2);

      expect(await token.balanceOf(user1.address)).to.equal(recipient1.amount);
      expect(await token.balanceOf(user2.address)).to.equal(recipient2.amount);
      expect(await airdrop.claimCount()).to.equal(2);
    });
  });

  describe("Admin Functions", function () {
    it("Should update merkle root before claims", async function () {
      const { airdrop, owner } = await loadFixture(deployAirdropFixture);

      const newRoot = ethers.keccak256(ethers.toUtf8Bytes("newroot"));

      await expect(airdrop.connect(owner).updateMerkleRoot(newRoot))
        .to.emit(airdrop, "MerkleRootUpdated");

      expect(await airdrop.merkleRoot()).to.equal(newRoot);
    });

    it("Should not update merkle root after claims started", async function () {
      const { airdrop, owner, user1, recipients, merkleTree } = await loadFixture(deployAirdropFixture);

      // Make a claim
      const recipient = recipients[0];
      const proof = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient.address, recipient.amount]
        )
      );
      await airdrop.connect(user1).claim(recipient.amount, proof);

      const newRoot = ethers.keccak256(ethers.toUtf8Bytes("newroot"));

      await expect(
        airdrop.connect(owner).updateMerkleRoot(newRoot)
      ).to.be.revertedWith("Cannot update after claims started");
    });

    it("Should update claim deadline", async function () {
      const { airdrop, owner } = await loadFixture(deployAirdropFixture);

      const newDeadline = (await time.latest()) + 60 * 24 * 60 * 60; // 60 days

      await expect(airdrop.connect(owner).updateClaimDeadline(newDeadline))
        .to.emit(airdrop, "ClaimDeadlineUpdated");

      expect(await airdrop.claimDeadline()).to.equal(newDeadline);
    });

    it("Should not update deadline to past time", async function () {
      const { airdrop, owner } = await loadFixture(deployAirdropFixture);

      const pastDeadline = (await time.latest()) - 1;

      await expect(
        airdrop.connect(owner).updateClaimDeadline(pastDeadline)
      ).to.be.revertedWith("Deadline must be in future");
    });

    it("Should pause and unpause claims", async function () {
      const { airdrop, owner } = await loadFixture(deployAirdropFixture);

      await expect(airdrop.connect(owner).setClaimsPaused(true))
        .to.emit(airdrop, "ClaimsPausedUpdated")
        .withArgs(true);

      expect(await airdrop.claimsPaused()).to.be.true;

      await expect(airdrop.connect(owner).setClaimsPaused(false))
        .to.emit(airdrop, "ClaimsPausedUpdated")
        .withArgs(false);

      expect(await airdrop.claimsPaused()).to.be.false;
    });

    it("Should withdraw unclaimed tokens after deadline", async function () {
      const { airdrop, owner, token } = await loadFixture(deployAirdropFixture);

      // Move past deadline
      await time.increase(31 * 24 * 60 * 60);

      const balance = await token.balanceOf(await airdrop.getAddress());

      await expect(airdrop.connect(owner).withdrawUnclaimed(owner.address, balance))
        .to.emit(airdrop, "UnclaimedWithdrawn")
        .withArgs(owner.address, balance);

      expect(await token.balanceOf(owner.address)).to.equal(balance);
    });

    it("Should not withdraw before deadline", async function () {
      const { airdrop, owner, token } = await loadFixture(deployAirdropFixture);

      const balance = await token.balanceOf(await airdrop.getAddress());

      await expect(
        airdrop.connect(owner).withdrawUnclaimed(owner.address, balance)
      ).to.be.revertedWith("Claim period not ended");
    });

    it("Should emergency withdraw", async function () {
      const { airdrop, owner, token } = await loadFixture(deployAirdropFixture);

      const balance = await token.balanceOf(await airdrop.getAddress());

      await airdrop.connect(owner).emergencyWithdraw(owner.address, balance);

      expect(await token.balanceOf(owner.address)).to.equal(balance);
    });

    it("Should only allow owner to call admin functions", async function () {
      const { airdrop, user1 } = await loadFixture(deployAirdropFixture);

      const newRoot = ethers.keccak256(ethers.toUtf8Bytes("newroot"));
      const newDeadline = (await time.latest()) + 60 * 24 * 60 * 60;

      await expect(airdrop.connect(user1).updateMerkleRoot(newRoot)).to.be.reverted;
      await expect(airdrop.connect(user1).updateClaimDeadline(newDeadline)).to.be.reverted;
      await expect(airdrop.connect(user1).setClaimsPaused(true)).to.be.reverted;
      await expect(airdrop.connect(user1).withdrawUnclaimed(user1.address, 1000)).to.be.reverted;
      await expect(airdrop.connect(user1).emergencyWithdraw(user1.address, 1000)).to.be.reverted;
    });
  });

  describe("View Functions", function () {
    it("Should check claimed status batch", async function () {
      const { airdrop, user1, user2, user3, recipients, merkleTree } =
        await loadFixture(deployAirdropFixture);

      // User1 claims
      const recipient1 = recipients[0];
      const proof1 = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient1.address, recipient1.amount]
        )
      );
      await airdrop.connect(user1).claim(recipient1.amount, proof1);

      const addresses = [user1.address, user2.address, user3.address];
      const results = await airdrop.hasClaimedBatch(addresses);

      expect(results[0]).to.be.true;
      expect(results[1]).to.be.false;
      expect(results[2]).to.be.false;
    });

    it("Should get remaining balance", async function () {
      const { airdrop, token } = await loadFixture(deployAirdropFixture);

      const remaining = await airdrop.getRemainingBalance();
      expect(remaining).to.equal(await token.balanceOf(await airdrop.getAddress()));
    });

    it("Should verify proof", async function () {
      const { airdrop, recipients, merkleTree } = await loadFixture(deployAirdropFixture);

      const recipient = recipients[0];
      const proof = merkleTree.getHexProof(
        ethers.solidityPackedKeccak256(
          ["address", "uint256"],
          [recipient.address, recipient.amount]
        )
      );

      const isValid = await airdrop.verifyProof(recipient.address, recipient.amount, proof);
      expect(isValid).to.be.true;
    });

    it("Should return false for invalid proof", async function () {
      const { airdrop, user1 } = await loadFixture(deployAirdropFixture);

      const invalidProof = [ethers.keccak256(ethers.toUtf8Bytes("invalid"))];
      const isValid = await airdrop.verifyProof(
        user1.address,
        ethers.parseEther("1000"),
        invalidProof
      );

      expect(isValid).to.be.false;
    });
  });
});
