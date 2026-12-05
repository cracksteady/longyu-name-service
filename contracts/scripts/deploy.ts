import { network } from "hardhat";

const { ethers } = await network.create();

console.log("Deploying LongyuNameService...");

const nameService = await ethers.deployContract("LongyuNameService");

await nameService.waitForDeployment();

const contractAddress = await nameService.getAddress();

console.log("Deployment successful!");
console.log("Contract address:", contractAddress);