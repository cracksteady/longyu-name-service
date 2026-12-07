
import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import {
  connectWallet,
  getNameService,
  getReadOnlyNameService,
  getTotalRegisteredNames
} from "./blockchain/contract";
import "./App.css";

function App() {
  const [wallet, setWallet] = useState("");
  const [totalNames, setTotalNames] = useState(0);
  const [name, setName] = useState("");
  const [resolvedAddress, setResolvedAddress] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [availability, setAvailability] = useState("");
  const [transactionHash, setTransactionHash] = useState("");
  const [checking, setChecking] = useState(false);

  const loadTotalNames = useCallback(async () => {
    try {
      const total = await getTotalRegisteredNames();
      setTotalNames(total);
    } catch (error) {
      console.error("Unable to load registered names:", error);
    }
  }, []);

  // Automatically detect and monitor OKX Wallet
  useEffect(() => {
    const okx = window.okxwallet;

    if (!okx) return;

    let active = true;

    async function syncWallet() {
      try {
        const accounts = await okx.request({
          method: "eth_accounts"
        });

        const chainId = await okx.request({
          method: "eth_chainId"
        });

        if (!active) return;

        if (accounts && accounts.length > 0) {
          if (BigInt(chainId) === 668801n) {
            setWallet(accounts[0]);
          } else {
            setWallet("");
          }
        } else {
          setWallet("");
        }
      } catch (error) {
        console.error("Unable to detect wallet:", error);
      }
    }

    function handleAccountsChanged(accounts) {
      if (accounts && accounts.length > 0) {
        syncWallet();
      } else {
        setWallet("");
        setStatus("Wallet disconnected.");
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

    okx.on("accountsChanged", handleAccountsChanged);
    okx.on("chainChanged", handleChainChanged);
    okx.on("disconnect", handleDisconnect);

    return () => {
      active = false;

      okx.removeListener("accountsChanged", handleAccountsChanged);
      okx.removeListener("chainChanged", handleChainChanged);
      okx.removeListener("disconnect", handleDisconnect);
    };
  }, []);

  useEffect(() => {
    loadTotalNames();
  }, [loadTotalNames]);

  async function handleConnect() {
    try {
      setStatus("");

      const connection = await connectWallet();
      const network = await connection.provider.getNetwork();

      if (network.chainId !== 668801n) {
        setWallet("");
        throw new Error("Please switch OKX Wallet to LONGYU Testnet.");
      }

      setWallet(connection.address);
      setStatus("Wallet connected successfully!");
    } catch (error) {
      setStatus(error.shortMessage || error.message);
    }
  }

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

  async function handleRegister() {
    if (!wallet) {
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

      const { signer } = await connectWallet();
      const currentAddress = await signer.getAddress();

      if (currentAddress.toLowerCase() !== wallet.toLowerCase()) {
        throw new Error("Wallet account changed. Please reconnect.");
      }

      const contract = await getNameService(signer);
      const fee = await contract.registrationFee();

      const transaction = await contract.registerName(
        name,
        wallet,
        { value: fee }
      );

      setTransactionHash(transaction.hash);
      setStatus("Transaction submitted. Waiting for confirmation...");

      await transaction.wait();

      setStatus(`${name}.long successfully registered!`);
      setAvailability(`${name}.long is already registered.`);

      await loadTotalNames();
    } catch (error) {
      setStatus(error.shortMessage || error.reason || error.message);
    } finally {
      setLoading(false);
    }
  }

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

  function handleDisconnect() {
    setWallet("");
    setResolvedAddress("");
    setStatus("Wallet disconnected from this website.");
  }

  return (
    <main className="app">
      <header>
        <h1>LONGYU<span>.long</span></h1>
        <p>Decentralized Name Service</p>

        <button
          onClick={wallet ? handleDisconnect : handleConnect}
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
          LONGYU Testnet · Chain ID 668801 · Created by:{" "}
          <a href="https://x.com/RealJaredCrypto">Jared</a>
        </p>
      </footer>
    </main>
  );
}

export default App;
