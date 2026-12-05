import { network } from "hardhat";

const { ethers } = await network.create();

const chain = await ethers.provider.getNetwork();
const [signer] = await ethers.getSigners();

const walletAddress = await signer.getAddress();
const balance = await ethers.provider.getBalance(walletAddress);

console.log("Network:", chain.name);
console.log("Chain ID:", Number(chain.chainId));
console.log("Deployment wallet:", walletAddress);
console.log("Wallet balance:", ethers.formatEther(balance), "tBNB");

if (Number(chain.chainId) !== 668801) {
  throw new Error("Wrong network! Expected LONGYU Testnet.");
}

console.log("LONGYU Testnet verification successful!");