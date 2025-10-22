import { run } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const network = process.env.HARDHAT_NETWORK || "hardhat";
  const chainId = process.env.CHAIN_ID;

  console.log(`Verifying contracts on ${network}...\n`);

  // Load deployment addresses
  const deploymentsDir = path.join(__dirname, "..", "deployments");
  const filename = chainId ? `${network}-${chainId}.json` : `${network}.json`;
  const filepath = path.join(deploymentsDir, filename);

  if (!fs.existsSync(filepath)) {
    console.error(`Deployment file not found: ${filepath}`);
    console.error("Please deploy contracts first.");
    return;
  }

  const deployedContracts = JSON.parse(fs.readFileSync(filepath, "utf8"));

  // Get constructor arguments from environment or use defaults
  const treasuryAddress = process.env.MULTISIG_ADDRESS;
  const adminAddress = process.env.ADMIN_ADDRESS;
  const protectionWindow = 30 * 60; // 30 minutes
  const timelockDelay = 24 * 60 * 60; // 24 hours

  if (!treasuryAddress || !adminAddress) {
    console.error("Please set MULTISIG_ADDRESS and ADMIN_ADDRESS environment variables");
    return;
  }

  try {
    // Verify DeepChandToken
    console.log("1. Verifying DeepChandToken...");
    await run("verify:verify", {
      address: deployedContracts.token,
      constructorArguments: [treasuryAddress, adminAddress],
    });
    console.log("✓ DeepChandToken verified\n");

    // Verify TokenVesting
    console.log("2. Verifying TokenVesting...");
    await run("verify:verify", {
      address: deployedContracts.vesting,
      constructorArguments: [deployedContracts.token],
    });
    console.log("✓ TokenVesting verified\n");

    // Verify TradingGuard
    console.log("3. Verifying TradingGuard...");
    await run("verify:verify", {
      address: deployedContracts.tradingGuard,
      constructorArguments: [protectionWindow],
    });
    console.log("✓ TradingGuard verified\n");

    // Verify TimelockController
    console.log("4. Verifying TimelockController...");
    const proposers = [adminAddress];
    const executors = [adminAddress];
    await run("verify:verify", {
      address: deployedContracts.timelock,
      constructorArguments: [
        timelockDelay,
        proposers,
        executors,
        "0x0000000000000000000000000000000000000000",
      ],
    });
    console.log("✓ TimelockController verified\n");

    // Verify MerkleAirdrop if deployed
    if (deployedContracts.airdrop) {
      console.log("5. Verifying MerkleAirdrop...");
      // Note: You'll need to provide merkleRoot and claimDeadline
      console.log("⚠️  Skipping MerkleAirdrop - provide merkleRoot and claimDeadline manually\n");
    }

    console.log("✅ All contracts verified successfully!");
  } catch (error) {
    console.error("Verification failed:", error);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
