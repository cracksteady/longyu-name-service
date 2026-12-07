
import { ethers } from "ethers";
import contractArtifact from "../contracts/LongyuNameService.json";

export const CONTRACT_ADDRESS =
  "0x6d92a8C82fdD9283a41614F20dFCe8ec836308AD";

export const CONTRACT_ABI = contractArtifact.abi;

// Supported wallets and their EIP-6963 identifiers
const SUPPORTED_WALLETS = {
  metamask: {
    name: "MetaMask",
    rdns: "io.metamask"
  },
  okx: {
    name: "OKX Wallet",
    rdns: "com.okex.wallet"
  }
};

// Store each wallet's actual provider separately
const walletProviders = new Map();

let discoveryPromise = null;

// Discover installed wallets using EIP-6963
function discoverWallets() {
  if (typeof window === "undefined") {
    return Promise.resolve([]);
  }

  if (discoveryPromise) {
    return discoveryPromise;
  }

  discoveryPromise = new Promise((resolve) => {
    function handleAnnounceProvider(event) {
      const { info, provider } = event.detail || {};

      if (!info || !provider || typeof provider.request !== "function") {
        return;
      }

      for (const [walletType, walletInfo] of Object.entries(
        SUPPORTED_WALLETS
      )) {
        if (info.rdns === walletInfo.rdns) {
          walletProviders.set(walletType, provider);
        }
      }
    }

    window.addEventListener(
      "eip6963:announceProvider",
      handleAnnounceProvider
    );

    // Ask installed wallet extensions to announce themselves
    window.dispatchEvent(
      new Event("eip6963:requestProvider")
    );

    // Allow time for wallet extensions to respond
    window.setTimeout(() => {
      window.removeEventListener(
        "eip6963:announceProvider",
        handleAnnounceProvider
      );

      resolve(getAvailableWalletsFromCache());
    }, 500);
  });

  return discoveryPromise;
}

// Return the provider belonging to the selected wallet
export function getWalletProvider(walletType) {
  return walletProviders.get(walletType) || null;
}

// Build the wallet selector options from discovered wallets
function getAvailableWalletsFromCache() {
  return Object.entries(SUPPORTED_WALLETS)
    .filter(([walletType]) => walletProviders.has(walletType))
    .map(([walletType, walletInfo]) => ({
      id: walletType,
      name: walletInfo.name
    }));
}

// Detect available supported wallets
export async function getAvailableWallets() {
  return await discoverWallets();
}

// Connect to the wallet selected by the user
export async function connectWallet(walletType) {
  await discoverWallets();

  const selectedProvider = getWalletProvider(walletType);
  const walletInfo = SUPPORTED_WALLETS[walletType];

  if (!walletInfo) {
    throw new Error("Unsupported wallet selected.");
  }

  if (!selectedProvider) {
    throw new Error(`${walletInfo.name} not detected.`);
  }

  const accounts = await selectedProvider.request({
    method: "eth_requestAccounts"
  });

  if (!accounts || accounts.length === 0) {
    throw new Error("No wallet account selected.");
  }

  const provider = new ethers.BrowserProvider(selectedProvider);
  const signer = await provider.getSigner();

  return {
    provider,
    signer,
    address: await signer.getAddress()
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
