import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

interface VestingSchedule {
  beneficiary: string;
  category: string;
  amount: string;
  cliffMonths: number;
  durationMonths: number;
  revocable: boolean;
}

async function main() {
  console.log("Creating vesting schedules...\n");

  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("Creating schedules with account:", deployer.address);
  console.log("Network:", network.name, "\n");

  // Load deployment info
  const deploymentsDir = path.join(__dirname, "..", "deployments");
  const deploymentFile = path.join(deploymentsDir, `${network.name}-${network.chainId}.json`);

  if (!fs.existsSync(deploymentFile)) {
    throw new Error("Deployment file not found. Please deploy contracts first.");
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  const vestingAddress = deployment.vesting;

  // Get contracts
  const vesting = await ethers.getContractAt("TokenVesting", vestingAddress);
  const token = await ethers.getContractAt("DeepChandToken", deployment.token);

  // Load vesting schedules from file
  const vestingFile = path.join(__dirname, "..", "data", "vesting-schedules.json");

  if (!fs.existsSync(vestingFile)) {
    console.error("Vesting schedules file not found:", vestingFile);
    console.log("\nPlease create a file at data/vesting-schedules.json with format:");
    console.log('[');
    console.log('  {');
    console.log('    "beneficiary": "0x...",');
    console.log('    "category": "Team",');
    console.log('    "amount": "15000000000000000000000000",');
    console.log('    "cliffMonths": 6,');
    console.log('    "durationMonths": 24,');
    console.log('    "revocable": false');
    console.log('  }');
    console.log(']');
    return;
  }

  const schedules: VestingSchedule[] = JSON.parse(fs.readFileSync(vestingFile, "utf8"));
  console.log(`Loaded ${schedules.length} vesting schedules\n`);

  // Calculate total vesting amount
  const totalAmount = schedules.reduce((sum, s) => sum + BigInt(s.amount), BigInt(0));
  console.log("Total Vesting Amount:", ethers.formatEther(totalAmount), "DCT\n");

  // Check if vesting contract has enough balance
  const vestingBalance = await token.balanceOf(vestingAddress);
  console.log("Vesting Contract Balance:", ethers.formatEther(vestingBalance), "DCT");

  if (vestingBalance < totalAmount) {
    console.error("\n⚠️  ERROR: Vesting contract does not have enough tokens!");
    console.error("Required:", ethers.formatEther(totalAmount), "DCT");
    console.error("Available:", ethers.formatEther(vestingBalance), "DCT");
    console.error("Shortfall:", ethers.formatEther(totalAmount - vestingBalance), "DCT");
    return;
  }

  console.log("\nCreating vesting schedules...\n");

  const currentTime = Math.floor(Date.now() / 1000);
  const createdSchedules = [];

  for (let i = 0; i < schedules.length; i++) {
    const schedule = schedules[i];

    const start = currentTime;
    const cliff = schedule.cliffMonths * 30 * 24 * 60 * 60;
    const duration = schedule.durationMonths * 30 * 24 * 60 * 60;

    console.log(`${i + 1}. Creating schedule for ${schedule.beneficiary}`);
    console.log(`   Category: ${schedule.category}`);
    console.log(`   Amount: ${ethers.formatEther(schedule.amount)} DCT`);
    console.log(`   Cliff: ${schedule.cliffMonths} months`);
    console.log(`   Duration: ${schedule.durationMonths} months`);
    console.log(`   Revocable: ${schedule.revocable}`);

    try {
      const tx = await vesting.createVestingSchedule(
        schedule.beneficiary,
        start,
        cliff,
        duration,
        schedule.amount,
        schedule.revocable
      );

      const receipt = await tx.wait();
      console.log(`   ✓ Created (tx: ${receipt?.hash})\n`);

      // Calculate schedule ID
      const scheduleCount = await vesting.vestingSchedulesCount();
      const scheduleId = await vesting.computeVestingScheduleId(
        schedule.beneficiary,
        Number(scheduleCount) - 1
      );

      createdSchedules.push({
        beneficiary: schedule.beneficiary,
        category: schedule.category,
        scheduleId,
        amount: schedule.amount,
        cliff: schedule.cliffMonths,
        duration: schedule.durationMonths,
        revocable: schedule.revocable,
      });
    } catch (error) {
      console.error(`   ✗ Failed:`, error);
    }
  }

  // Save created schedules
  const dataDir = path.join(__dirname, "..", "data");
  const outputFile = path.join(dataDir, `vesting-schedules-created-${network.chainId}.json`);

  fs.writeFileSync(outputFile, JSON.stringify(createdSchedules, null, 2));

  console.log("=".repeat(60));
  console.log("Vesting Schedules Created");
  console.log("=".repeat(60));
  console.log("Total Schedules:", createdSchedules.length);
  console.log("Total Amount:", ethers.formatEther(totalAmount), "DCT");
  console.log("Output File:", outputFile);
  console.log("=".repeat(60));

  console.log("\n⚠️  IMPORTANT:");
  console.log("- Beneficiaries can claim vested tokens after cliff period");
  console.log("- Share schedule IDs with beneficiaries for tracking");
  console.log("- Monitor vesting contract for claims");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
