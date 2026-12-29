const hre = require("hardhat");
const { writeContractConfig } = require("./export-config");

async function main() {
  const { ethers, network } = hre;
  const [deployer] = await ethers.getSigners();
  const networkInfo = await ethers.provider.getNetwork();
  const chainId = Number(networkInfo.chainId);

  console.log("==============================================================");
  console.log("Deploying LibraryCreditToken (LCT)");
  console.log("==============================================================");
  console.log(`Network Name     : ${network.name}`);
  console.log(`Chain ID         : ${chainId}`);
  console.log(`Deployer Address : ${deployer.address}`);

  const factory = await ethers.getContractFactory("LibraryCreditToken");
  const token = await factory.deploy();
  await token.waitForDeployment();

  const contractAddress = await token.getAddress();
  const deployTx = token.deploymentTransaction();
  const receipt = deployTx ? await deployTx.wait() : null;

  const totalSupplyRaw = await token.totalSupply();
  const decimals = await token.decimals();
  const totalSupplyFormatted = ethers.formatUnits(totalSupplyRaw, decimals);

  console.log("--------------------------------------------------------------");
  console.log(`Contract Address : ${contractAddress}`);
  console.log(`Chain ID         : ${chainId}`);
  console.log(`Deployer Address : ${deployer.address}`);
  console.log(`Transaction Hash : ${receipt ? receipt.hash : deployTx?.hash || "N/A"}`);
  console.log(`Block Number     : ${receipt ? receipt.blockNumber : "N/A"}`);
  console.log(`Gas Used         : ${receipt ? receipt.gasUsed.toString() : "N/A"}`);
  console.log(
    `Total Supply     : ${Number(totalSupplyFormatted).toLocaleString("en-US")} LCT (${totalSupplyRaw.toString()} wei)`
  );
  console.log("--------------------------------------------------------------");

  const isEphemeralHardhat =
    network.name === "hardhat" && process.env.FORCE_WRITE_CONFIG !== "true";
  const chainKey = String(chainId);

  if (isEphemeralHardhat) {
    const { outputPath } = writeContractConfig({});
    console.log(
      "Note: Deployed to ephemeral in-memory 'hardhat' network (state resets on exit)."
    );
    console.log(
      `Updated ABI only in ${outputPath} without overwriting persistent network addresses.`
    );
    console.log(
      "To deploy persistently, run `npx hardhat node` and then `npm run deploy:local`."
    );
  } else if (chainKey === "31337" || chainKey === "11155111") {
    const { configObj, outputPath } = writeContractConfig({
      [chainKey]: {
        contractAddress,
        deployTxHash: receipt ? receipt.hash : deployTx?.hash || "",
        deployedBlock: receipt ? receipt.blockNumber : null,
        deployerAddress: deployer.address,
      },
    });
    console.log(`Updated frontend config: ${outputPath}`);
    console.log(
      `  31337    : ${configObj.networks["31337"].contractAddress || "(not set)"}`
    );
    console.log(
      `  11155111 : ${configObj.networks["11155111"].contractAddress || "(not set)"}`
    );
  } else {
    console.warn(
      `Warning: Chain ID ${chainId} is outside {31337, 11155111}. Config file was not modified.`
    );
  }

  console.log("==============================================================");
}

main().catch((error) => {
  console.error("Deployment failed:", error);
  process.exitCode = 1;
});
