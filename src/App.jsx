
import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import {
  connectWallet,
  getWalletProvider,
  getAvailableWallets,
  getNameService,
  getReadOnlyNameService,
  getTotalRegisteredNames
} from "./blockchain/contract";
import "./App.css";

function App() {
  const [wallet, setWallet] = useState("");
  const [selectedWallet, setSelectedWallet] = useState("");
  const [availableWallets, setAvailableWallets] = useState([]);
  const [walletsLoading, setWalletsLoading] = useState(true);
  const [showWalletSelector, setShowWalletSelector] = useState(false);

  const [totalNames, setTotalNames] = useState(0);
  const [name, setName] = useState("");
  const [resolvedAddress, setResolvedAddress] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [availability, setAvailability] = useState("");
  const [transactionHash, setTransactionHash] = useState("");
  const [checking, setChecking] = useState(false);

  // Debug wallet state
  useEffect(() => {
    console.log("LONGYU wallet state:", wallet);
    console.log("Selected wallet:", selectedWallet);
  }, [wallet, selectedWallet]);

  // Load registered names counter
  const loadTotalNames = useCallback(async () => {
    try {
      const total = await getTotalRegisteredNames();
      setTotalNames(total);
    } catch (error) {
      console.error("Unable to load registered names:", error);
    }
  }, []);

  // Discover supported wallets
  useEffect(() => {
    let active = true;

    async function detectWallets() {
      try {
        const wallets = await getAvailableWallets();

        if (active) {
          setAvailableWallets(wallets);

          if (wallets.length === 1) {
            setSelectedWallet(wallets[0].id);
          }
        }
      } catch (error) {
        console.error("Unable to detect wallets:", error);
      } finally {
        if (active) {
          setWalletsLoading(false);
        }
      }
    }

    detectWallets();

    return () => {
      active = false;
    };
  }, []);

  // Monitor the selected wallet and synchronize its state
  useEffect(() => {
    if (!selectedWallet) return;

    const provider = getWalletProvider(selectedWallet);

    if (!provider) return;

    let active = true;

    async function syncWallet() {
      try {
        const accounts = await provider.request({
          method: "eth_accounts"
        });

        const chainId = await provider.request({
          method: "eth_chainId"
        });

        if (!active) return;

        if (accounts && accounts.length > 0) {
          // Always display the connected wallet address,
          // even when the wallet is on the wrong network.
          setWallet(accounts[0]);

          if (BigInt(chainId) === 668801n) {
            setStatus("");
          } else {
            setStatus(
              `Please switch ${
                selectedWallet === "metamask"
                  ? "MetaMask"
                  : "OKX Wallet"
              } to LONGYU Testnet.`
            );
          }
        } else {
          setWallet("");
          setStatus("Wallet is not connected.");
        }
      } catch (error) {
        console.error("Unable to synchronize wallet:", error);

        if (active) {
          setWallet("");
        }
      }
    }

    function handleAccountsChanged(accounts) {
      if (!accounts || accounts.length === 0) {
        setWallet("");
        setStatus("Wallet disconnected.");
      } else {
        syncWallet();
      }
    }

    function handleChainChanged() {
      syncWallet();
    }

    function handleDisconnect() {
      setWallet("");
      setStatus("Wallet disconnected.");
    }

    syncWallet();

    provider.on("accountsChanged", handleAccountsChanged);
    provider.on("chainChanged", handleChainChanged);
    provider.on("disconnect", handleDisconnect);

    return () => {
      active = false;

      provider.removeListener("accountsChanged", handleAccountsChanged);
      provider.removeListener("chainChanged", handleChainChanged);
      provider.removeListener("disconnect", handleDisconnect);
    };
  }, [selectedWallet]);

  // Load total registered names
  useEffect(() => {
    loadTotalNames();
  }, [loadTotalNames]);

  // Connect selected wallet
  async function handleConnect(walletType) {
    try {
      setStatus("");

      const connection = await connectWallet(walletType);

      // Immediately update the interface after wallet approval
      setSelectedWallet(walletType);
      setWallet(connection.address);
      setShowWalletSelector(false);

      const network = await connection.provider.getNetwork();

      if (network.chainId !== 668801n) {
        setStatus(
          `Please switch ${
            walletType === "metamask"
              ? "MetaMask"
              : "OKX Wallet"
          } to LONGYU Testnet.`
        );
        return;
      }

      setStatus("Wallet connected successfully!");
    } catch (error) {
      console.error("Wallet connection error:", error);
      setStatus(error.shortMessage || error.message);
    }
  }

  // Disconnect wallet from this website's interface
  function handleDisconnect() {
    setWallet("");
    setSelectedWallet("");
    setResolvedAddress("");
    setStatus("Wallet disconnected from this website.");
    setShowWalletSelector(false);
  }

  // Check name availability
  async function handleCheckAvailability() {
    if (!/^[a-z0-9]{1,32}$/.test(name)) {
      setAvailability("Use 1-32 lowercase letters or numbers.");
      return;
    }

    try {
      setChecking(true);
      setAvailability("Checking LONGYU blockchain...");

      const contract = await getReadOnlyNameService();
      const owner = await contract.getNameOwner(name);

      if (owner === ethers.ZeroAddress) {
        setAvailability(`${name}.long is available!`);
      } else {
        setAvailability(`${name}.long is already registered.`);
      }
    } catch (error) {
      console.error(error);
      setAvailability("Unable to check availability. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  // Register a name
  async function handleRegister() {
    if (!wallet || !selectedWallet) {
      setStatus("Please connect your wallet first.");
      return;
    }

    if (!/^[a-z0-9]{1,32}$/.test(name)) {
      setStatus("Use 1-32 lowercase letters or numbers.");
      return;
    }

    try {
      setLoading(true);
      setStatus("Preparing registration...");
      setTransactionHash("");

      const { signer, provider } = await connectWallet(selectedWallet);
      const network = await provider.getNetwork();

      if (network.chainId !== 668801n) {
        throw new Error("Please switch your wallet to LONGYU Testnet.");
      }

      const currentAddress = await signer.getAddress();

      if (currentAddress.toLowerCase() !== wallet.toLowerCase()) {
        throw new Error("Wallet account changed. Please reconnect.");
      }

      const contract = await getNameService(signer);
      const fee = await contract.registrationFee();

      const transaction = await contract.registerName(
        name,
        currentAddress,
        { value: fee }
      );

      setTransactionHash(transaction.hash);
      setStatus("Transaction submitted. Waiting for confirmation...");

      await transaction.wait();

      setStatus(`${name}.long successfully registered!`);
      setAvailability(`${name}.long is already registered.`);

      await loadTotalNames();
    } catch (error) {
      console.error("Registration error:", error);
      setStatus(error.shortMessage || error.reason || error.message);
    } finally {
      setLoading(false);
    }
  }

  // Resolve a name
  async function handleResolve() {
    if (!/^[a-z0-9]{1,32}$/.test(name)) {
      setStatus("Use 1-32 lowercase letters or numbers.");
      return;
    }

    try {
      setLoading(true);
      setStatus("Searching blockchain...");

      const contract = await getReadOnlyNameService();
      const address = await contract.resolveName(name);

      setResolvedAddress(address);
      setStatus("Name found!");
    } catch (error) {
      setResolvedAddress("");
      setStatus(error.reason || error.shortMessage || error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app">
      <header>
        <h1>
          LONGYU<span>.long</span>
        </h1>

        <p>Decentralized Name Service</p>

        <button
          onClick={() => {
            if (wallet) {
              handleDisconnect();
            } else {
              setShowWalletSelector(true);
            }
          }}
        >
          {wallet
            ? `${wallet.slice(0, 6)}...${wallet.slice(-4)}`
            : "Connect Wallet"}
        </button>
      </header>

      <section className="main-content">
        <div className="name-counter">
          <h1>{totalNames}</h1>
          <p>Names registered on LONGYU</p>
        </div>

        <h2>Your identity on LONGYU.</h2>
        <p>Register a name. Make your wallet easier to remember.</p>

        <div className="name-box">
          <input
            type="text"
            placeholder="Enter your name"
            value={name}
            onChange={(e) => {
              setName(e.target.value.toLowerCase());
              setResolvedAddress("");
              setAvailability("");
            }}
            maxLength={32}
          />

          <span>.long</span>
        </div>

        <div className="fee-info">
          <span>Registration Fee</span>
          <strong>0.001 tBNB</strong>
          <small>One-time fee on LONGYU Testnet</small>
        </div>

        <div className="actions">
          <button
            onClick={handleCheckAvailability}
            disabled={checking || loading || !name}
          >
            {checking ? "Checking..." : "Check Availability"}
          </button>

          <button
            onClick={handleRegister}
            disabled={loading || !wallet}
          >
            Register Name
          </button>

          <button
            onClick={handleResolve}
            disabled={loading || !name}
          >
            Resolve Name
          </button>
        </div>

        {availability && (
          <p className="status">{availability}</p>
        )}

        {loading && <p>Processing...</p>}

        {status && <p className="status">{status}</p>}

        {transactionHash && (
          <p className="status">
            <a
              href={`https://scan-testnet.longyu.network/tx/${transactionHash}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              View Transaction on LONGYU Explorer ↗
            </a>
          </p>
        )}

        {resolvedAddress && (
          <div className="result">
            <h3>{name}.long</h3>
            <p>{resolvedAddress}</p>
          </div>
        )}
      </section>

      <footer>
        <p>Powered by LONGYU Network</p>

        <p>
          LONGYU Testnet · Chain ID 668801  · RPC https://rpc-testnet.longyu.network · Created by:{" "}
          <a href="https://x.com/RealJaredCrypto">
            Jared
          </a>
        </p>
      </footer>

      {showWalletSelector && (
        <div
          className="wallet-modal-overlay"
          onClick={() => setShowWalletSelector(false)}
        >
          <div
            className="wallet-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="wallet-modal-close"
              onClick={() => setShowWalletSelector(false)}
              aria-label="Close wallet selector"
            >
              ×
            </button>

            <h2>Connect a Wallet</h2>

            <p>
              Choose your preferred wallet to connect to LONGYU.
            </p>

            {walletsLoading ? (
              <p className="wallet-empty">
                Detecting supported wallets...
              </p>
            ) : availableWallets.length > 0 ? (
              <div className="wallet-options">
                {availableWallets.map((item) => (
                  <button
                    key={item.id}
                    className="wallet-option"
                    onClick={() => handleConnect(item.id)}
                  >
                    <span className={`wallet-icon ${item.id}`}>
                      {item.id === "metamask" ? "M" : "OKX"}
                    </span>

                    <span className="wallet-option-name">
                      {item.name}
                      <small>Connect using {item.name}</small>
                    </span>

                    <span className="wallet-arrow">›</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="wallet-empty">
                No supported wallet detected. Please install MetaMask or OKX Wallet.
              </p>
            )}

            <small className="wallet-modal-note">
              Your wallet stays in your control. LONGYU never stores your private keys.
            </small>
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
