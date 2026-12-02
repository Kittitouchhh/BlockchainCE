// ReactJS frontend with Hardhat API to interact with the MyAuction Solidity smart contract
// 🔨 หน้าเว็บ "ห้องประมูล" ที่คุยกับ Smart Contract MyAuction บน Blockchain
//    ผู้เข้าประมูลเลือกบัญชี -> เสนอราคา -> ดูใครนำอยู่ -> จบประมูลแล้วถอนเงินคืน

// Step 1: Install the required packages
// npm install --save ethers hardhat react-bootstrap web3

// Step 2: Set up Hardhat
// Initialize your hardhat project and compile the contract.
// Run "npx hardhat compile"

// Step 3: Create the React Frontend

// src/components/MyAuction.jsx
// ===== นำเข้าเครื่องมือที่ต้องใช้ในห้องประมูล =====
import React, { useEffect, useState } from "react";
import { ethers } from "ethers"; // ตัวกลางคุยกับ Blockchain (ส่งธุรกรรม, อ่านค่า)
import { ErrorDecoder } from "ethers-decode-error"; // แปล error จาก contract ให้คนอ่านรู้เรื่อง
import AuctionContract from "./artifacts/contracts/MyAuction.sol/MyAuction.json"; // ABI = "สมุดกฎ" ของ contract ประมูล
import { Button, Card, Container } from "react-bootstrap";
// ชิ้นส่วนหน้าจอแต่ละโซนของห้องประมูล
import BiddingForm from "./components/BiddingForm"; // โต๊ะเสนอราคา + ปุ่มยกเลิก/ปิดประมูล
import EventHistory from "./components/EventHistory"; // กระดานประกาศเหตุการณ์ทั้งหมด
import WithdrawForm from "./components/WithdrawForm"; // ช่องถอนเงินคืน (โผล่หลังประมูลจบ)
import BidHistory from "./components/BidHistory"; // ประวัติการเคาะราคา
import AccountList from "./components/AccountList"; // รายชื่อผู้เข้าประมูล (บัญชีบน Hardhat)
import AuctionInfo from "./components/AuctionInfo"; // ป้ายรายละเอียดสินค้าที่นำมาประมูล
import MessageBox from "./components/MessageBox"; // กล่องข้อความแจ้งเตือนจากพิธีกร

// ===== ค่าคงที่ =====
const WEB3_URL = "ws://127.0.0.1:8545"; // ที่อยู่ของ Hardhat node ในเครื่อง (ห้องประมูลจำลอง)
// ชื่อ Event ที่ contract จะ "ประกาศ" ออกมา ให้หน้าเว็บคอยฟัง
const BID_EVENT = "BidEvent"; // มีคนเคาะราคา
const WITHDRAWN_EVENT = "WithdrawnEvent"; // มีคนถอนเงินคืน
const CANCELLED_EVENT = "CancelledEvent"; // ประมูลถูกยกเลิก
// const DESTRUCTED_EVENT = "DestructedEvent";
const ENDED_EVENT = "EndedEvent"; // ปิดการประมูล (ทุบค้อน!)
// const ALL_EVENTS = [BID_EVENT, WITHDRAWN_EVENT, CANCELLED_EVENT, ENDED_EVENT, DESTRUCTED_EVENT];

const MyAuction = () => {
  // ===== State ของห้องประมูล =====
  const [provider, setProvider] = useState(null); // ช่องทางเชื่อมต่อ Blockchain (MetaMask หรือ Hardhat)
  const [signer, setSigner] = useState(null); // ผู้ประมูลที่กำลังถือป้ายอยู่ (ใช้เซ็นธุรกรรม)
  const [contract, setContract] = useState(null); // ตัว contract ประมูลที่เชื่อมแล้ว
  const [connected, setConnected] = useState(false); // เข้าห้องประมูลแล้วหรือยัง
  const [auctionInfo, setAuctionInfo] = useState({}); // ข้อมูลสินค้า (ยี่ห้อ, Serial Number)
  const [bidValue, setBidValue] = useState(""); // ราคาที่กำลังจะเสนอ (พิมพ์ในช่อง)
  const [currentBid, setCurrentBid] = useState("0"); // ราคาที่บัญชีนี้เสนอไว้แล้ว
  const [highestBid, setHighestBid] = useState(0); // ราคาสูงสุดตอนนี้
  const [highestBidder, setHighestBidder] = useState("N/A"); // ใครนำอยู่
  const [message, setMessage] = useState(""); // ข้อความแจ้งเตือน
  const [accounts, setAccounts] = useState([]); // รายชื่อผู้เข้าประมูลทั้งหมด + ยอดเงิน
  const [bidHistory, setBidHistory] = useState([]); // ประวัติการเคาะราคา
  const [withdrawValue, setWithdrawValue] = useState(""); // จำนวนเงินที่จะถอน
  const [events, setEvents] = useState([]); // รายการเหตุการณ์ที่เกิดขึ้น
  const [lock, setLock] = useState(false); // กันกดเสนอราคาซ้ำระหว่างรอธุรกรรม
  const [selectedId, setSelectedId] = useState(-1); // index บัญชีที่เลือก (-1 = ยังไม่เลือก)
  const [errorDecoder, setErrorDecoder] = useState(null); // ตัวแปล error ของ contract
  const [auctionState, setAuctionState] = useState(""); // สถานะประมูล (STARTED/ENDED/...)
  const [contractBalance, setContractBalance] = useState(""); // เงินที่ถูกพักไว้ใน contract ทั้งหมด


  // สถานะของประมูล เรียงตาม enum ใน Solidity (0=เริ่ม, 1=จบ, 2=ยกเลิก, 3=ทำลาย contract)
  const AUCTION_STATE = ["STARTED", "ENDED", "CANCELLED", "DESTRUCTED"];
  const contractAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3"; // Replace with deployed contract address
  // ☝️ ที่อยู่ของ contract ประมูลหลัง deploy (deploy ใหม่ต้องมาแก้ตรงนี้)

  // ===== เปิดห้องประมูล: เลือกช่องทางเชื่อมต่อตอนโหลดหน้าเว็บครั้งแรก =====
  useEffect(() => {
    let providerInstance;
    if (window.ethereum) {
      // มี MetaMask -> ใช้กระเป๋าเงินของผู้ใช้
      // console.log('ethers', ethers)
      // const providerInstance = new ethers.providers.Web3Provider(window.ethereum);
      providerInstance = new ethers.BrowserProvider(window.ethereum);
      // alert ("Using metamask wallet");
    } else {
      // ไม่มี MetaMask -> ต่อตรงกับ Hardhat node ในเครื่องผ่าน WebSocket
      // alert('Please install MetaMask!');
      // providerInstance = new ethers.JsonRpcProvider(WEB3_URL);
      providerInstance = new ethers.WebSocketProvider(WEB3_URL);
      // alert ("Using local hardhat node");
    }
    setProvider(providerInstance);
  }, []);

  // ===== เข้าห้องประมูล: เชื่อมกระเป๋า + โหลดข้อมูลทั้งหมด + เริ่มฟังประกาศจาก contract =====
  const connectWallet = async () => {
    if (connected) return; // เข้าห้องแล้ว ไม่ต้องเข้าซ้ำ
    try {
      // console.log('provider', provider);
      // await provider.send("eth_requestAccounts", []);
      const signerInstance = await provider.getSigner(); // ผู้ประมูลคนแรก (ค่าเริ่มต้น)
      // console.log(signerInstance);
      setSigner(signerInstance);
      console.log("Owner address", await signerInstance.getAddress());
      // สร้างตัวแทน contract ประมูล เพื่อเรียกฟังก์ชันใน Solidity ได้
      const auctionContract = new ethers.Contract(
        contractAddress,
        AuctionContract.abi,
        signerInstance
      );
      setErrorDecoder(ErrorDecoder.create([AuctionContract.abi]));
      // console.log('contract', auctionContract);
      setContract(auctionContract);
      await getAuctionInfo(auctionContract); // ดึงข้อมูลสินค้า + สถานะประมูล
      // const state = await auctionContract.STATE();
      // setAuctionState(AUCTION_STATE[state]);

      console.log(provider.websocket.url);
      // เช็คว่ามีใครเคาะราคาไว้ก่อนหรือยัง ถ้ามีก็โชว์ราคาสูงสุด + ผู้นำ
      const newHighestBid = await auctionContract.highestBid();
      if (newHighestBid > 0) {
        setHighestBid(formatBalance(newHighestBid));
        const newHighestBidder = await auctionContract.highestBidder();
        setHighestBidder(newHighestBidder);
      }
      // ถ้าเป็น Hardhat ในเครื่อง ดึงรายชื่อบัญชีทดสอบทั้งหมดมาเป็นผู้เข้าประมูล
      if (isLocalProvider(provider)) {
        await updateAllAccounts();
      }
      // ยอดเงินที่ contract ถือไว้ (เงินประมูลของทุกคนรวมกัน)
      const _balance = formatBalance(await provider.getBalance(contractAddress));
      setContractBalance(_balance);
      console.log("Contract Balance:", _balance);
      // await updateState();
      // 📢 เริ่มฟังประกาศจาก contract แบบ real-time
      auctionContract.on(BID_EVENT, handleBidEvent);
      auctionContract.on(WITHDRAWN_EVENT, handleWithdrawnEvent);
      auctionContract.on(CANCELLED_EVENT, handleCancelledAuctionEvent);
      auctionContract.on(ENDED_EVENT, handleEndedAuctionEvent);
      // auctionContract.on(DESTRUCTED_EVENT, handleEvent);
    } catch (err) {
      await handleContractError(err);
    }
    setConnected(true);
  };

  // ===== แปล error จาก contract (เช่น "ราคาต่ำกว่าราคาสูงสุด") แล้วโชว์ในกล่องข้อความ =====
  const handleContractError = async (error) => {
    try {
      const decodedError = await errorDecoder.decode(error);
      // const { name, args } = decodedError;
      const { name, reason } = decodedError;
      // console.log(decodedError)
      // const _name = "name" in decodedError;
      // const _args = "args" in decodedError;
      // if (typeof _name !== "undefined" && _name !== "")
      // console.log("name", _name);
      // if (typeof _args != "undefined" && typeof _args[0] != "undefined") {
      //   console.log("Error:", _args[0]);
      setMessage(name + ": " + reason);
    } catch (error) {
      console.log("HandleContractError", error);
    }
  };

  // เช็คว่ากำลังต่อกับ Hardhat node ในเครื่องอยู่ไหม (ไม่ใช่ MetaMask)
  const isLocalProvider = (provider) =>
    provider.websocket &&
    provider.websocket.url &&
    provider.websocket.url.startsWith(WEB3_URL);

  // ===== อัปเดตรายชื่อผู้เข้าประมูล + เงินในกระเป๋าแต่ละคน =====
  const updateAllAccounts = async () => {
    // Fetch all accounts from the Hardhat network
    const _accounts = await provider.send("eth_accounts", []);
    // Iterate through each account and get the balance
    const accountWithBalances = await Promise.all(
      _accounts.map(async (account) => ({
        account,
        balance: await provider.getBalance(account),
      }))
    );
    setAccounts(accountWithBalances);
  };

  // ===== อ่านป้ายสินค้า: ยี่ห้อ, Serial Number และสถานะประมูล =====
  const getAuctionInfo = async (auctionContract) => {
    // const getAuctionInfo = async () => {
    try {
      const info = await auctionContract.getProductInfo();
      setAuctionInfo({ brand: info[0], serialNumber: info[1] });
      console.log(info);
      const state = await auctionContract.STATE();
      setAuctionState(AUCTION_STATE[state]); // แปลงตัวเลข enum เป็นข้อความ
    } catch (err) {
      console.error("Failed to fetch auction info: ", err);
      await handleContractError(err);
    }
  };

  // ===== 📢 มีคนเคาะราคา! อัปเดตผู้นำ ราคาสูงสุด ยอดเงิน และประวัติ =====
  const handleBidEvent = async (_bidder, _bidAmount, _timestamp, ...args) => {
    const eventInfo = {
      name: BID_EVENT,
      address: _bidder,
      amount: _bidAmount,
      timestamp: getTimestampStr(_timestamp),
    };
    console.log(eventInfo);
    setSelectedId(-1); // clear selected account id
    setCurrentBid(ethers.formatEther(_bidAmount));
    setHighestBid(ethers.formatEther(_bidAmount)); // ราคาใหม่ = ราคาสูงสุด
    setHighestBidder(_bidder); // คนนี้ขึ้นนำ
    await updateAllAccounts(); // เงินในกระเป๋าผู้ประมูลลดลง
    const _balance = formatBalance(await provider.getBalance(contractAddress));
    setContractBalance(_balance); // เงินใน contract เพิ่มขึ้น
    // เพิ่มลงประวัติการเคาะ (ล่าสุดอยู่บนสุด)
    setBidHistory((prevHistory) => [
      { bidder: _bidder, amount: _bidAmount },
      ...prevHistory,
    ]);
    setEvents((prevEvents) => [eventInfo, ...prevEvents]);
  };

  // แปลงเวลาจาก Blockchain (วินาที) เป็นวันเวลาที่อ่านง่าย
  const getTimestampStr = timestamp => new Date(ethers.toNumber(timestamp) * 1000).toLocaleString();

  // ===== 📢 ประมูลถูกยกเลิก! ทุกคนถอนเงินคืนได้ =====
  const handleCancelledAuctionEvent = async (_message, _timestamp, ...args) => {
    const eventInfo = {
      name: CANCELLED_EVENT,
      message: _message,
      timestamp: getTimestampStr(_timestamp),
    };
    console.log(eventInfo);
    try {
      setAuctionState("CANCELLED");
      setMessage("Auction is cancelled!");
      setEvents((prevEvents) => [eventInfo, ...prevEvents]);
    } catch (error) {
      console.log("handleCancelledAuction Error:", error);
    }
  };

  // ===== 📢 ทุบค้อน! ปิดการประมูล ได้ผู้ชนะแล้ว =====
  const handleEndedAuctionEvent = async (_message, _timestamp, ...args) => {
    const eventInfo = {
      name: ENDED_EVENT,
      message: _message,
      timestamp: getTimestampStr(_timestamp),
    };
    console.log(eventInfo);
    try {
      setAuctionState("ENDED");
      setMessage("Auction is ended!");
      setEvents((prevEvents) => [eventInfo, ...prevEvents]);
    } catch (error) {
      console.log("handleEndedAuction Error:", error);
    }
  };

  // ===== 📢 มีคนถอนเงินคืน! (คนที่แพ้ประมูล รับเงินมัดจำกลับ) =====
  const handleWithdrawnEvent = async (
    _withdrawer,
    _amount,
    _timestamp,
    ...args
  ) => {
    const eventInfo = {
      name: WITHDRAWN_EVENT,
      address: _withdrawer,
      amount: _amount,
      timestamp: getTimestampStr(_timestamp),
    };
    console.log(eventInfo);
    setSelectedId(-1); // clear selected account id
    await updateAllAccounts(); // เงินกลับเข้ากระเป๋าผู้ถอน
    const _balance = formatBalance(await provider.getBalance(contractAddress));
    setContractBalance(_balance); // เงินใน contract ลดลง
    setMessage("Withdrawal successful!");
    setEvents((prevEvents) => [eventInfo, ...prevEvents]);
  };

  // ===== 🙋 ยกป้ายเสนอราคา =====
  // หมายเหตุ: ราคาที่พิมพ์คือ "ราคารวม" ระบบจะส่งเฉพาะส่วนต่างจากที่เคยเสนอไว้
  const placeBid = async () => {
    // if (!signer) {
    console.log("begin bid");
    // ตรวจความพร้อมก่อนเคาะ: เลือกบัญชีหรือยัง / เชื่อม contract หรือยัง / ใส่ราคาหรือยัง
    if (lock) {
    } else if (selectedId < 0) {
      setMessage("Please select Account !");
      return;
    } else if (!contract) {
      setMessage("Please connect wallet");
      return;
    } else if (!bidValue) {
      setMessage("Please enter your bid amount");
      return;
    }
    setLock(true); // ล็อกปุ่ม กันกดซ้ำ
    setMessage("");
    let _myBid;
    console.log("before  try");
    try {
      const _contract = await contract.connect(signer); // ให้ผู้ประมูลที่เลือกเป็นคนเซ็น
      // setContract(_contract);
      const _bidderAddr = await signer.getAddress();
      _myBid = await _contract.getMyBid(_bidderAddr); // ราคาที่เคยเสนอไว้แล้ว
      let _bidValue = ethers.parseEther(bidValue) - _myBid; // จ่ายเพิ่มเฉพาะส่วนต่าง
      console.log(bidValue);
      console.log(_bidValue);
      console.log(_myBid);
      // ถ้าราคาใหม่ไม่สูงกว่าของเดิม ไม่ต้องส่งธุรกรรม
      if (_bidValue <= 0) {
        setBidValue(ethers.formatEther(_myBid));
        setLock(false);
        return;
      }
      const tx = await _contract.bid({ value: _bidValue }); // ส่งเงินเข้า contract เพื่อเสนอราคา
      await tx.wait(); // รอให้ธุรกรรมถูกบันทึกลง block
      setLock(false);
    } catch (err) {
      // เสนอราคาไม่ผ่าน (เช่น ต่ำกว่าราคาสูงสุด) -> คืนค่าช่องราคาเป็นของเดิม
      setLock(false);
      setBidValue(ethers.formatEther(_myBid));
      await handleContractError(err);
      // setMessage(
      //   "Failed to place bid. Make sure you bid a higher value than the current highest bid."
      // );
      // console.error(err);
    }
  };

  // ===== ❌ ยกเลิกการประมูล (contract จะเช็คว่าต้องเป็นเจ้าของเท่านั้น) =====
  const cancelAuction = async () => {
    if (!signer) {
      setMessage("Please select account");
      return;
    }
    try {
      const _contract = await contract.connect(signer);
      // setContract(_contract);
      const tx = await _contract.cancelAuction();
      await tx.wait();
    } catch (error) {
      console.log(error);
      await handleContractError(error);
    }
  };

  // ===== 🔨 ปิดการประมูล (ทุบค้อน) =====
  const endAuction = async () => {
    if (!signer) {
      setMessage("Please select account");
      return;
    }
    try {
      const _contract = await contract.connect(signer);
      // setContract(_contract);
      const tx = await _contract.endAuction();
      await tx.wait();
    } catch (error) {
      console.log(error);
      await handleContractError(error);
    }
  };

  // ===== 💰 ถอนเงินคืน (ใช้ได้หลังประมูลจบหรือถูกยกเลิก) =====
  const withdrawFunds = async () => {
    console.log("withdrawing");
    if (!signer) {
      setMessage("Please connect wallet first!");
      return;
    }
    try {
      const _contract = await contract.connect(signer);
      const tx = await _contract.withdraw();
      await tx.wait();
    } catch (err) {
      // console.error("Failed to withdraw: ", err);
      handleContractError(err);
      setMessage("Failed to withdraw funds. Please check the auction status.");
    }
  };

  // ===== เลือกผู้ประมูล: สลับบัญชีที่ถือป้าย แล้วโชว์ราคาที่บัญชีนั้นเคยเสนอไว้ =====
  const handleAccountSelect = async (idx) => {
    try {
      setSelectedId(idx);
      const _signer = await provider.getSigner(accounts[idx].account);
      const _signerAddr = await _signer.getAddress();
      console.log("Signer Address:", _signerAddr);
      setSigner(_signer);
      setMessage("");
      const _myBid = await contract.getMyBid(_signerAddr);
      setCurrentBid(ethers.formatEther(_myBid));
      setBidValue(ethers.formatEther(_myBid));
    } catch (error) {
      console.log(error);
    }
  };

  // แปลงหน่วย wei -> ETH และปัดทศนิยม 6 ตำแหน่งให้อ่านง่าย
  const formatBalance = (balance) => {
    // console.log('balance', balance);
    return Number(ethers.formatEther(balance)).toFixed(6);
  };

  // ===== 🖥️ หน้าจอห้องประมูล =====
  return (
    <Container fluid className="mt-5">
      <Card className="p-4">
        <h2 className="text-center mb-4">Welcome to My Auction!</h2>
        {/* เงินกองกลางที่ contract ถือไว้ */}
        <h5 className="text-center mb-4">Auction Contract Balance:&nbsp;
          <span className="text-info">{contractBalance} ETH</span>
        </h5>
        {/* ป้ายสินค้า + สถานะประมูล */}
        <AuctionInfo
          context={[auctionInfo.brand, auctionInfo.serialNumber, auctionState]}
        />
        {/* รายชื่อผู้เข้าประมูล คลิกเพื่อเลือกคนถือป้าย */}
        <AccountList
          context={[
            provider,
            isLocalProvider,
            accounts,
            connected,
            selectedId,
            formatBalance,
            handleAccountSelect,
            highestBidder,
          ]}
        />
        {/* ปุ่มเข้าห้องประมูล */}
        <Button
          disabled={connected}
          variant={accounts.length ? "danger" : "primary"}
          className="w-100 mb-3"
          onClick={connectWallet}
        >
          {accounts.length ? "Disconnect" : "Connect Wallet"}
        </Button>
        {/* โต๊ะเสนอราคา + ปุ่มยกเลิก/ปิดประมูล */}
        <BiddingForm
          context={[
            bidValue,
            setBidValue,
            placeBid,
            setMessage,
            currentBid,
            cancelAuction,
            endAuction,
          ]}
        />
        {/* กล่องแจ้งเตือน */}
        <MessageBox context={[message]} />
        {/* ช่องถอนเงิน โผล่มาเฉพาะตอนประมูลจบหรือถูกยกเลิก */}
        {auctionState === "CANCELLED" || auctionState === "ENDED" ? (
          <WithdrawForm
            context={[withdrawValue, setWithdrawValue, withdrawFunds]}
          />
        ) : null}
        {/* ประวัติการเคาะราคา + ใครนำอยู่ */}
        <BidHistory
          context={[
            currentBid,
            highestBid,
            highestBidder,
            bidHistory,
            formatBalance,
          ]}
        />
        {/* กระดานประกาศเหตุการณ์ทั้งหมด */}
        <EventHistory context={[events, formatBalance]} />
      </Card>
    </Container>
  );
};

export default MyAuction;

// Step 4: Deploy the smart contract using Hardhat or Ganache
// To deploy with Hardhat, run "npx hardhat run --network localhost scripts/deploy.js" to deploy the contract to a local blockchain.
// To deploy with Ganache, make sure Ganache is running and configured correctly in your hardhat.config.js file.
// Update hardhat.config.js to include:
// networks: {
//   ganache: {
//     url: "http://127.0.0.1:7545",
//     accounts: ["YOUR_PRIVATE_KEY"]
//   }
// }
// Then run "npx hardhat run --network ganache scripts/deploy.js"

// Step 5: Run the Frontend Application
// Make sure you have run your local blockchain first with "npx hardhat node" or start Ganache.
// Run "npm start" to start the React application.
