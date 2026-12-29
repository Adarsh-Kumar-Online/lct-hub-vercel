require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const rawPrivateKey = (process.env.SEPOLIA_PRIVATE_KEY || "").trim();
const normalizedPrivateKey = rawPrivateKey
  ? rawPrivateKey.startsWith("0x")
    ? rawPrivateKey
    : `0x${rawPrivateKey}`
  : "";

const hasValidSepoliaKey = /^0x[0-9a-fA-F]{64}$/.test(normalizedPrivateKey);
const sepoliaRpcUrl = (process.env.SEPOLIA_RPC_URL || "").trim();

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  defaultNetwork: "hardhat",
  networks: {
    hardhat: {
      chainId: 31337,
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    sepolia: {
      url: sepoliaRpcUrl || "https://rpc.sepolia.org",
      chainId: 11155111,
      accounts: hasValidSepoliaKey ? [normalizedPrivateKey] : [],
    },
  },
  etherscan: {
    apiKey: (process.env.ETHERSCAN_API_KEY || "").trim(),
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
};
