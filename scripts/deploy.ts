import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

interface DeploymentConfig {
  treasuryAddress: string;
  adminAddress: string;
  protectionWindow: number;
  timelockDelay: number;
  proposers: string[];
  executors: string[];
}

interface DeployedContracts {
  token: string;
  vesting: string;
  airdrop?: string;
  tradingGuard: string;
  timelock: string;
  network: string;
  blockNumber: number;
  timestamp: number;
}

async function main() {
  console.log("Starting Deepchand Token deployment...\n");

  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)));
  console.log("Network:", network.name, "Chain ID:", network.chainId, "\n");

  // Configuration - adjust these for your deployment
  const config: DeploymentConfig = {
    treasuryAddress: process.env.MULTISIG_ADDRESS || deployer.address,
    adminAddress: process.env.ADMIN_ADDRESS || deployer.address,
    protectionWindow: 30 * 60, // 30 minutes
    timelockDelay: 24 * 60 * 60, // 24 hours
    proposers: [deployer.address],
    executors: [deployer.address],
  };

  console.log("Deployment Configuration:");
  console.log("- Treasury:", config.treasuryAddress);
  console.log("- Admin:", config.adminAddress);
  console.log("- Protection Window:", config.protectionWindow / 60, "minutes");
  console.log("- Timelock Delay:", config.timelockDelay / 3600, "hours\n");

  // Deploy DeepChandToken
  console.log("1. Deploying DeepChandToken...");
  const DeepChandToken = await ethers.getContractFactory("DeepChandToken");
  const token = await DeepChandToken.deploy(config.treasuryAddress, config.adminAddress);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("✓ DeepChandToken deployed to:", tokenAddress);

  // Verify token supply
  const totalSupply = await token.totalSupply();
  console.log("  Total Supply:", ethers.formatEther(totalSupply), "DCT");
  console.log("  Treasury Balance:", ethers.formatEther(await token.balanceOf(config.treasuryAddress)), "DCT\n");

  // Deploy TokenVesting
  console.log("2. Deploying TokenVesting...");
  const TokenVesting = await ethers.getContractFactory("TokenVesting");
  const vesting = await TokenVesting.deploy(tokenAddress);
  await vesting.waitForDeployment();
  const vestingAddress = await vesting.getAddress();
  console.log("✓ TokenVesting deployed to:", vestingAddress, "\n");

  // Deploy TradingGuard
  console.log("3. Deploying TradingGuard...");
  const TradingGuard = await ethers.getContractFactory("TradingGuard");
  const tradingGuard = await TradingGuard.deploy(config.protectionWindow);
  await tradingGuard.waitForDeployment();
  const tradingGuardAddress = await tradingGuard.getAddress();
  console.log("✓ TradingGuard deployed to:", tradingGuardAddress, "\n");

  // Deploy TimelockController
  console.log("4. Deploying TimelockController...");
  const DCTTimelockController = await ethers.getContractFactory("DCTTimelockController");
  const timelock = await DCTTimelockController.deploy(
    config.timelockDelay,
    config.proposers,
    config.executors,
    ethers.ZeroAddress // No admin
  );
  await timelock.waitForDeployment();
  const timelockAddress = await timelock.getAddress();
  console.log("✓ TimelockController deployed to:", timelockAddress, "\n");

  // Get deployment info
  const blockNumber = await ethers.provider.getBlockNumber();
  const block = await ethers.provider.getBlock(blockNumber);
  const timestamp = block ? block.timestamp : 0;

  // Save deployment addresses
  const deployedContracts: DeployedContracts = {
    token: tokenAddress,
    vesting: vestingAddress,
    tradingGuard: tradingGuardAddress,
    timelock: timelockAddress,
    network: network.name,
    blockNumber,
    timestamp,
  };

  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const filename = `${network.name}-${network.chainId}.json`;
  const filepath = path.join(deploymentsDir, filename);

  fs.writeFileSync(filepath, JSON.stringify(deployedContracts, null, 2));

  console.log("=".repeat(60));
  console.log("Deployment Summary");
  console.log("=".repeat(60));
  console.log("DeepChandToken:", tokenAddress);
  console.log("TokenVesting:", vestingAddress);
  console.log("TradingGuard:", tradingGuardAddress);
  console.log("TimelockController:", timelockAddress);
  console.log("=".repeat(60));
  console.log("\nDeployment info saved to:", filepath);
  console.log("\n⚠️  IMPORTANT POST-DEPLOYMENT STEPS:");
  console.log("1. Verify contracts on Etherscan");
  console.log("2. Transfer tokens to vesting contract if needed");
  console.log("3. Create vesting schedules");
  console.log("4. Deploy and configure MerkleAirdrop with claim list");
  console.log("5. Configure TradingGuard (whitelist DEX, set bot addresses)");
  console.log("6. Enable trading via TradingGuard before TGE");
  console.log("7. Transfer admin roles to multisig/timelock if needed");
  console.log("8. Announce contract addresses publicly");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
