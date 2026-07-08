import { ethers, network, run } from "hardhat";
import * as fs from "node:fs";
import * as path from "node:path";

async function main(): Promise<void> {
  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error(
      [
        "No deployer account found.",
        "For polygonAmoy, set PRIVATE_KEY in blockchain/.env",
        "(use a dedicated test wallet, never your main wallet).",
      ].join(" "),
    );
  }

  const deployer = signers[0];
  const chain = await ethers.provider.getNetwork();

  console.log("Network:", network.name, `(chainId: ${chain.chainId})`);
  console.log("Deployer:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Balance:", ethers.formatEther(balance), "MATIC");

  if (balance === 0n && network.name !== "hardhat") {
    throw new Error(
      "Deployer wallet has zero balance. Fund it with Polygon Amoy testnet MATIC from a faucet.",
    );
  }

  const factory = await ethers.getContractFactory("GameReward");
  const gameReward = await factory.deploy(deployer.address);
  await gameReward.waitForDeployment();

  const address = await gameReward.getAddress();
  console.log("GameReward deployed to:", address);
  console.log("Owner (backend wallet):", deployer.address);

  const deployment = {
    network: network.name,
    chainId: Number(chain.chainId),
    contract: "GameReward",
    address,
    owner: deployer.address,
    deployedAt: new Date().toISOString(),
  };

  const outDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${network.name}.json`);
  fs.writeFileSync(outFile, JSON.stringify(deployment, null, 2));
  console.log("Saved deployment to:", outFile);

  if (network.name === "polygonAmoy" && process.env.POLYGONSCAN_API_KEY?.trim()) {
    console.log("Waiting for confirmations before verification...");
    const tx = gameReward.deploymentTransaction();
    if (tx) {
      await tx.wait(5);
    }

    try {
      await run("verify:verify", {
        address,
        constructorArguments: [deployer.address],
      });
      console.log("Contract verified on Polygonscan Amoy");
    } catch (error) {
      console.warn("Verification skipped or failed:", error);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
