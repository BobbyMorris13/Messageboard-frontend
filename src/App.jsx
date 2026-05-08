import { useState } from "react";
import {
  createWalletClient,
  createPublicClient,
  custom,
  http,
} from "viem";
import { sepolia } from "viem/chains";
import MessageBoardABI from "./contracts/MessageBoard.json";
import "./App.css";

const CONTRACT_ADDRESS = "0xc961f51d5ce933a98d71e142c1349ed982b8ced2";
const PINATA_JWT = import.meta.env.VITE_PINATA_JWT;
console.log("PINATA JWT loaded?", PINATA_JWT);

function App() {
  const [account, setAccount] = useState("");
  const [newMessage, setNewMessage] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  const publicClient = createPublicClient({
    chain: sepolia,
    transport: http("https://ethereum-sepolia-rpc.publicnode.com"),
  });

  async function connectWallet() {
    if (!window.ethereum) {
      alert("Install MetaMask first");
      return;
    }

    const [address] = await window.ethereum.request({
      method: "eth_requestAccounts",
    });

    setAccount(address);
  }

  async function uploadToIPFS(file) {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PINATA_JWT}`,
      },
      body: formData,
    });

    const data = await res.json();
    return `https://ipfs.io/ipfs/${data.IpfsHash}`;
  }

  async function postMessage() {
    if (!account) {
      alert("Connect MetaMask first");
      return;
    }

    if (!newMessage && !imageFile) {
      alert("Type a message or choose an image");
      return;
    }

    setLoading(true);

    try {
      let imageURI = "";

      if (imageFile) {
        imageURI = await uploadToIPFS(imageFile);
      }

      const walletClient = createWalletClient({
        chain: sepolia,
        transport: custom(window.ethereum),
      });

      const { request } = await publicClient.simulateContract({
        address: CONTRACT_ADDRESS,
        abi: MessageBoardABI.abi,
        functionName: "postMessage",
        args: [newMessage, imageURI],
        account,
      });

      await walletClient.writeContract(request);

      setNewMessage("");
      setImageFile(null);

      alert("Message posted");
      await loadMessages();
    } catch (error) {
      console.error(error);
      alert("Something went wrong. Check the console.");
    } finally {
      setLoading(false);
    }
  }

 async function loadMessages() {
  try {
    const count = await publicClient.readContract({
      address: CONTRACT_ADDRESS,
      abi: MessageBoardABI.abi,
      functionName: "messageCount",
    });

    const loadedMessages = [];

    for (let i = 1; i <= Number(count); i++) {
      const msg = await publicClient.readContract({
        address: CONTRACT_ADDRESS,
        abi: MessageBoardABI.abi,
        functionName: "messages",
        args: [BigInt(i)],
      });

      loadedMessages.push({
        id: msg[0],
        sender: msg[1],
        text: msg[2],
        imageURI: msg[3],
        timestamp: msg[4],
        mintedAsNFT: msg[5],
      });
    }

    setMessages(loadedMessages);
  } catch (error) {
    console.error(error);
    alert("Could not load messages");
  }
}

  return (
    <div className="app">
      <h1>Message Board</h1>

      <button onClick={connectWallet}>
        {account ? `Connected: ${account.slice(0, 6)}...${account.slice(-4)}` : "Connect MetaMask"}
      </button>

      <div className="card">
        <h2>Post a Message</h2>

        <textarea
          placeholder="Write your message..."
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
        />

        <input
          type="file"
          accept="image/*"
          onChange={(e) => setImageFile(e.target.files[0])}
        />

        <button onClick={postMessage} disabled={loading}>
          {loading ? "Posting..." : "Post Message"}
        </button>
      </div>

      <button onClick={loadMessages}>Load Messages</button>

      <div className="messages">
        {messages.map((msg, index) => (
          <div className="card" key={index}>
            <p>{msg.text}</p>

            {msg.imageURI && (
              <img src={msg.imageURI} alt="Uploaded" width="250" />
            )}

            <small>From: {msg.sender}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;