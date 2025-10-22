import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { MerkleTree } from "merkletreejs";

interface AirdropRecipient {
  address: string;
  amount: string;
}

async function main() {
  console.log("Deploying MerkleAirdrop contract...\n");

  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("Deploying with account:", deployer.address);
  console.log("Network:", network.name, "Chain ID:", network.chainId, "\n");

  // Load deployment info to get token address
  const deploymentsDir = path.join(__dirname, "..", "deployments");
  const deploymentFile = path.join(deploymentsDir, `${network.name}-${network.chainId}.json`);

  if (!fs.existsSync(deploymentFile)) {
    throw new Error("Deployment file not found. Please deploy token first.");
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  const tokenAddress = deployment.token;

  // Load airdrop recipients from CSV or JSON
  const airdropFile = path.join(__dirname, "..", "data", "airdrop-recipients.json");

  if (!fs.existsSync(airdropFile)) {
    console.error("Airdrop recipients file not found:", airdropFile);
    console.log("\nPlease create a file at data/airdrop-recipients.json with format:");
    console.log('[');
    console.log('  { "address": "0x...", "amount": "1000000000000000000" },');
    console.log('  { "address": "0x...", "amount": "2000000000000000000" }');
    console.log(']');
    return;
  }

  const recipients: AirdropRecipient[] = JSON.parse(fs.readFileSync(airdropFile, "utf8"));
  console.log(`Loaded ${recipients.length} airdrop recipients`);

  // Generate merkle tree
  console.log("Generating merkle tree...");
  const leaves = recipients.map((r) =>
    ethers.solidityPackedKeccak256(["address", "uint256"], [r.address, r.amount])
  );

  const merkleTree = new MerkleTree(leaves, ethers.keccak256, { sortPairs: true });
  const merkleRoot = merkleTree.getHexRoot();

  console.log("Merkle Root:", merkleRoot);
  console.log(`Merkle Tree has ${leaves.length} leaves\n`);

  // Calculate total airdrop amount
  const totalAmount = recipients.reduce(
    (sum, r) => sum + BigInt(r.amount),
    BigInt(0)
  );
  console.log("Total Airdrop Amount:", ethers.formatEther(totalAmount), "DCT\n");

  // Set claim deadline (e.g., 90 days from now)
  const claimDeadline = Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60;
  const deadlineDate = new Date(claimDeadline * 1000);
  console.log("Claim Deadline:", deadlineDate.toISOString(), "\n");

  // Deploy MerkleAirdrop
  console.log("Deploying MerkleAirdrop contract...");
  const MerkleAirdrop = await ethers.getContractFactory("MerkleAirdrop");
  const airdrop = await MerkleAirdrop.deploy(tokenAddress, merkleRoot, claimDeadline);
  await airdrop.waitForDeployment();

  const airdropAddress = await airdrop.getAddress();
  console.log("✓ MerkleAirdrop deployed to:", airdropAddress, "\n");

  // Save merkle tree proofs for claim portal
  const proofs: { [address: string]: { amount: string; proof: string[] } } = {};

  recipients.forEach((recipient) => {
    const leaf = ethers.solidityPackedKeccak256(
      ["address", "uint256"],
      [recipient.address, recipient.amount]
    );
    const proof = merkleTree.getHexProof(leaf);

    proofs[recipient.address] = {
      amount: recipient.amount,
      proof,
    };
  });

  // Save proofs to file
  const dataDir = path.join(__dirname, "..", "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const proofsFile = path.join(dataDir, `airdrop-proofs-${network.chainId}.json`);
  fs.writeFileSync(
    proofsFile,
    JSON.stringify(
      {
        merkleRoot,
        totalAmount: totalAmount.toString(),
        claimDeadline,
        airdropAddress,
        proofs,
      },
      null,
      2
    )
  );

  console.log("Merkle proofs saved to:", proofsFile);

  // Update deployment file
  deployment.airdrop = airdropAddress;
  fs.writeFileSync(deploymentFile, JSON.stringify(deployment, null, 2));

  console.log("\n=".repeat(60));
  console.log("MerkleAirdrop Deployment Summary");
  console.log("=".repeat(60));
  console.log("Contract Address:", airdropAddress);
  console.log("Token Address:", tokenAddress);
  console.log("Merkle Root:", merkleRoot);
  console.log("Recipients:", recipients.length);
  console.log("Total Amount:", ethers.formatEther(totalAmount), "DCT");
  console.log("Claim Deadline:", deadlineDate.toISOString());
  console.log("=".repeat(60));

  console.log("\n⚠️  NEXT STEPS:");
  console.log("1. Transfer", ethers.formatEther(totalAmount), "DCT to airdrop contract:", airdropAddress);
  console.log("2. Verify contract on Etherscan");
  console.log("3. Upload merkle proofs to claim portal");
  console.log("4. Test claims on testnet before mainnet deployment");
  console.log("5. Announce airdrop to community");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
