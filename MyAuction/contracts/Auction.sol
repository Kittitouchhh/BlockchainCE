// SPDX-License-Identifier: UNLICENSED
pragma solidity >=0.8.0 < 0.9.0; // กำหนดเวอร์ชัน compiler: ใช้ได้ตั้งแต่ 0.8.0 แต่ต้องต่ำกว่า 0.9.0


// abstract contract = contract ที่ "ยังไม่สมบูรณ์"
// มีแค่ชื่อฟังก์ชัน (หัวฟังก์ชัน) แต่ยังไม่มีเนื้อใน จึง deploy เองไม่ได้
// มีไว้เป็น "แบบแปลน" ว่าการประมูลต้องมีอะไรบ้าง แล้วให้ contract อื่น (MyAuction) มาสืบทอดไปเขียนเนื้อในต่อ
abstract contract Auction {
    // owner = เจ้าของการประมูล
    // address = ชนิดตัวแปรที่เก็บ "ที่อยู่บัญชี" เช่น 0xf39F...
    // payable = ที่อยู่นี้ "รับเงินได้" (เจ้าของต้องรับเงินค่าประมูล)
    // public  = คนข้างนอกเรียกดูได้ว่าใครเป็นเจ้าของ
    address payable public owner;

    // struct = การรวมข้อมูลหลายตัวเป็นก้อนเดียว (เหมือนแบบฟอร์ม 1 ใบ)
    // สินค้า 1 ชิ้นมี 2 ข้อมูล: ยี่ห้อ (Brand) และหมายเลขเครื่อง (SerialNumber)
    // ออกสอบแน่นอน: การใช้งาน struct
    struct Product {
        string Brand;
        string SerialNumber;
    }

    // สถานะการประมูล
    // enum = ชุดค่าคงที่ที่มีชื่อ มี 3 สถานะ: STARTED (กำลังประมูล), ENDED (จบแล้ว), CANCELLED (ยกเลิก)
    // ข้างในเก็บเป็นเลข 0, 1, 2 ตามลำดับ
    // ใช้ enum เพราะเห็นชื่อแล้วรู้ความหมายทันที และถ้าพิมพ์ชื่อผิด compiler จะฟ้องเลย (ถ้าใช้เลขตรงๆ ใส่เลขมั่วก็ไม่ฟ้อง)
    enum AuctionState { STARTED, ENDED, CANCELLED }

    // ===== รายการฟังก์ชันที่การประมูลต้องมี =====
    // เขียนไว้แค่ "หัวฟังก์ชัน" จบด้วย ; ไม่มี { } เนื้อใน
    // ทุกตัวเป็น virtual = เดี๋ยวลูก (MyAuction.sol) ต้องมา override เขียนการทำงานข้างในเอง

    // --- client functions (ฟังก์ชันของผู้ประมูล) ---

    // bid = ยื่นประมูล
    // external = เรียกได้จากข้างนอก เช่น หน้าเว็บ (เสียค่า gas ถูกกว่า public)
    // payable  = แนบเงิน ETH มาพร้อมการเรียกได้ เพราะการประมูลต้องส่งเงินมาด้วย
    // (bid มีไว้ "รับเงินเข้า" อย่างเดียว ถ้าแพ้แล้วอยากได้เงินคืน ต้องเรียก withdraw)
    function bid() virtual external payable;

    // getMyBid = ดูยอดเงินที่ประมูลไว้ ของตัวเองหรือของคนอื่นก็ได้
    // รับ address ของผู้ประมูล แล้วคืนยอดเงินของคนนั้นเป็น uint256 (หน่วย wei)
    // view = อ่านข้อมูล (state) อย่างเดียว ไม่แก้ไขอะไร จึงเรียกดูได้โดยไม่เสีย gas
    function getMyBid(address bidder) virtual external view returns(uint256);

    // --- owner functions (ฟังก์ชันของเจ้าของ ไว้ควบคุมการประมูล) ---

    // endAuction = จบการประมูล
    function endAuction() virtual external;
    // cancelAuction = ยกเลิกการประมูล
    function cancelAuction() virtual external;

    // --- shared functions (ใช้ได้ทั้งเจ้าของและผู้ประมูล) ---

    // withdraw = ถอนเงินออกจาก contract
    // ใช้ได้ทั้งเจ้าของและผู้ประมูล แต่มีกฎต่างกัน (เขียนกฎไว้ใน MyAuction.sol)
    // ไม่ต้องมี payable เพราะเป็นการ "ส่งเงินออก" ไม่ใช่รับเงินเข้า
    function withdraw() virtual external;

    // getProductInfo = ดูรายละเอียดสินค้า คืนค่า 2 ตัวพร้อมกัน: Brand กับ SerialNumber
    // string memory = ข้อความชั่วคราวที่ส่งกลับไป ไม่ได้เก็บถาวรบนบล็อกเชน
    function getProductInfo() virtual external view returns(string memory, string memory);

    // ===== events =====
    // event = "ประกาศเสียงตามสาย" บันทึกลงบล็อกเชน
    // ตัว contract อ่านเองไม่ได้ แต่หน้าเว็บ "ฟัง" ได้ แล้วอัปเดตหน้าจอทันที
    // ประกาศด้วย event แล้วสั่งยิงด้วย emit (อยู่ใน MyAuction.sol)

    // มีการประมูล ยิงตอน bid (ผู้ประมูล = bidder, จำนวนเงินที่ประมูล = amount, เวลาที่ประมูล = timestamp)
    event BidEvent(address bidder, uint256 amount, uint256 timestamp);
    // จบประมูล ยิงตอน endAuction (ข้อความ = message, เวลาที่จบ = timestamp)
    event EndedEvent(string message, uint256 timestamp);
    // ยกเลิกประมูล ยิงตอน cancelAuction (ข้อความ = message, เวลาที่ยกเลิก = timestamp)
    event CancelledEvent(string message, uint256 timestamp);
    // มีการถอนเงิน ยิงตอน withdraw (ผู้ถอน = withdrawer, จำนวนเงินที่ถอน = amount, เวลาที่ถอน = timestamp)
    event WithdrawnEvent(address withdrawer, uint256 amount, uint256 timestamp);
}
