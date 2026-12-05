
import { ethers } from "ethers";
import contractArtifact from "../contracts/LongyuNameService.json";

export const CONTRACT_ADDRESS =
  "0x6d92a8C82fdD9283a41614F20dFCe8ec836308AD";

export const CONTRACT_ABI = contractArtifact.abi;

export async function connectWallet() {
  const okx = window.okxwallet;

  if (!okx) {
    throw new Error(
      "OKX Wallet not detected. Please unlock your OKX Wallet extension."
    );
  }

  const accounts = await okx.request({
    method: "eth_requestAccounts",
  });

  if (!accounts || accounts.length === 0) {
    throw new Error("No wallet account selected.");
  }

  const provider = new ethers.BrowserProvider(okx);
  const signer = await provider.getSigner();

  return {
    provider,
    signer,
    address: accounts[0],
  };
}

export async function getNameService(signerOrProvider) {
  return new ethers.Contract(
    CONTRACT_ADDRESS,
    CONTRACT_ABI,
    signerOrProvider
  );
}

export async function getReadOnlyNameService() {
  const provider = new ethers.JsonRpcProvider(
    "https://rpc-testnet.longyu.network"
  );

  return new ethers.Contract(
    CONTRACT_ADDRESS,
    CONTRACT_ABI,
    provider
  );
}

export async function getTotalRegisteredNames() {
  const params = new URLSearchParams({
    module: "account",
    action: "txlist",
    address: CONTRACT_ADDRESS,
    page: "1",
    offset: "10000",
    sort: "asc"
  });

  const response = await fetch(
    `https://scan-testnet.longyu.network/api?${params}`
  );

  if (!response.ok) {
    throw new Error("Unable to retrieve contract transactions.");
  }

  const data = await response.json();

  if (data.message === "No transactions found") {
    return 0;
  }

  if (data.status !== "1" || !Array.isArray(data.result)) {
    throw new Error("Explorer API returned an invalid response.");
  }

  const registrations = data.result.filter((tx) =>
    tx.to?.toLowerCase() === CONTRACT_ADDRESS.toLowerCase() &&
    tx.methodId?.toLowerCase() === "0x7b59af16" &&
    tx.isError === "0" &&
    tx.txreceipt_status === "1"
  );

  console.log("Total registered names:", registrations.length);

  return registrations.length;
}
