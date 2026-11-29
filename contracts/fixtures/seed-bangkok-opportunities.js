// Inserts the Bangkok scope as a separate, deterministic DEMO / MOCK source.
// Run: node contracts/fixtures/seed-bangkok-opportunities.js <catalogue.db>
const { createHash } = require('node:crypto');
const { taxonomies, scamRules } = require('./reference.json');
const { districts } = require('./bangkok-district-map.json');
const {
  BANGKOK_DEMO_PROVIDER, BANGKOK_INFO_PATH, openJobDatabase, jobDedupKey, reviewScamSignals
} = require('../adapters/job-catalogue');

const scenarios = {
  welfare: {
    organization: 'ศูนย์บริการชุมชนตัวอย่าง',
    knownText: 'ตัวอย่างการตรวจสิทธิและบริการ ยังไม่ได้ประเมินสิทธิรายบุคคล',
    topics: [
      ['สอบถามเบี้ยยังชีพผู้สูงอายุ', 'เตรียมข้อมูลอายุและทะเบียนบ้านเพื่อสอบถามเงื่อนไข'],
      ['ยืนยันข้อมูลผู้ดูแลผู้พิการ', 'เตรียมข้อมูลผู้รับบริการและหลักฐานการเป็นผู้ดูแล'],
      ['ตรวจหน่วยบริการสุขภาพตามสิทธิ', 'ตรวจที่อยู่และหน่วยบริการที่ลงทะเบียน'],
      ['สอบถามการดูแลผู้สูงอายุที่บ้าน', 'ให้ผู้ประสานงานประเมินความต้องการดูแล'],
      ['ตรวจสิทธิสงเคราะห์บุตร', 'ตรวจสถานะผู้ประกันตนและเอกสารบุตร'],
      ['สอบถามการซ่อมแซมบ้านผู้สูงอายุ', 'เตรียมรูปจุดที่เสี่ยงล้มและข้อมูลผู้พักอาศัย'],
      ['สอบถามบริการอุปกรณ์ช่วยเดิน', 'เตรียมข้อมูลข้อจำกัดในการเคลื่อนไหว'],
      ['ตรวจช่องทางรับความช่วยเหลือครอบครัว', 'เตรียมรายละเอียดปัญหาและจุดติดต่อสะดวก'],
      ['สอบถามบริการเดินทางสำหรับผู้สูงอายุ', 'ตรวจประเภทบริการและเส้นทางที่ครอบคลุม'],
      ['ตรวจสิทธิหลังออกจากงาน', 'เตรียมวันที่สิ้นสุดการจ้างและข้อมูลการสมทบ']
    ]
  },
  refund: {
    organization: 'โต๊ะรับเรื่องคืนเงินตัวอย่าง',
    knownText: 'ยอดตัวอย่างขึ้นกับหลักฐานการชำระและผลตรวจของผู้รับเรื่อง',
    topics: [
      ['ติดตามคืนภาษีเงินได้', 'เตรียมข้อมูลปีภาษีและหลักฐานการยื่นแบบ'],
      ['ตรวจใบเสร็จชำระค่าน้ำซ้ำ', 'เปรียบเทียบใบเสร็จของทั้งสองรายการกับยอดที่เรียกเก็บ'],
      ['ขอคืนเงินประกันเครื่องใช้ไฟฟ้าเช่า', 'ตรวจใบรับอุปกรณ์คืนและยอดหักตามสัญญา'],
      ['ตรวจคืนเงินประกันห้องเช่า', 'เตรียมสัญญาเช่าและบันทึกส่งมอบห้อง'],
      ['ขอคืนค่าสินค้าที่ยกเลิก', 'เก็บเลขคำสั่งซื้อและข้อความยืนยันการยกเลิก'],
      ['ขอคืนค่าบริการที่เรียกเก็บเกิน', 'เทียบใบแจ้งหนี้กับเงื่อนไขที่ตกลงไว้'],
      ['ขอคืนเงินจองสถานที่จัดงาน', 'ตรวจเงื่อนไขยกเลิกและบันทึกการจอง'],
      ['ติดตามคืนเงินประกันอุปกรณ์', 'เตรียมหลักฐานคืนอุปกรณ์และใบรับเงินประกัน'],
      ['สอบถามคืนค่าธรรมเนียมที่ชำระผิด', 'เก็บเลขรายการและชื่อบัญชีผู้รับเงิน'],
      ['ติดตามคืนค่าส่งจากคำสั่งซื้อคืน', 'เก็บใบส่งคืนและตรวจเงื่อนไขค่าจัดส่ง']
    ]
  },
  owed: {
    organization: 'จุดให้คำปรึกษาแรงงานตัวอย่าง',
    knownText: 'ยอดตัวอย่างพิจารณาจากรายละเอียดการจ้างและหลักฐาน',
    topics: [
      ['ติดตามค่าจ้างงวดสุดท้าย', 'รวบรวมสลิปเงินเดือนและวันที่ทำงานวันสุดท้าย'],
      ['ตรวจค่าล่วงเวลาค้างจ่าย', 'เตรียมบันทึกเข้าออกงานและคำสั่งให้ทำงานล่วงเวลา'],
      ['ตรวจค่าจ้างทำงานวันหยุด', 'เทียบตารางวันหยุดกับบันทึกงานที่ได้รับมอบหมาย'],
      ['สอบถามค่าชดเชยเลิกจ้าง', 'เก็บหนังสือเลิกจ้างและหลักฐานอายุงาน'],
      ['ติดตามค่าจ้างรายวันค้างจ่าย', 'รวบรวมรายชื่อวันทำงานและใบรับงาน'],
      ['ติดตามค่าจ้างตามชิ้นงาน', 'รวบรวมขอบเขตงานและหลักฐานส่งมอบ'],
      ['ตรวจเงินค้างตามข้อตกลงจ้างงาน', 'ทบทวนรอบจ่ายที่ระบุในสัญญา'],
      ['สอบถามค่าบอกกล่าวล่วงหน้า', 'ตรวจวันที่แจ้งและวันที่มีผลสิ้นสุดการจ้าง'],
      ['ติดตามยอดที่ผู้ว่าจ้างยืนยันแล้ว', 'เตรียมข้อความรับรองยอดและรายการจ่ายบางส่วน'],
      ['สอบถามขั้นตอนยื่นคำร้องแรงงาน', 'จัดชุดหลักฐานตามสถานที่ปฏิบัติงาน']
    ]
  },
  job_full: {
    organization: 'ทีมปฏิบัติการตัวอย่าง',
    unit: 'บาท/เดือน (สมมติ)',
    topics: [
      ['เจ้าหน้าที่ธุรการสำนักงาน', 'รับเอกสาร จัดแฟ้ม และบันทึกงานเข้า', 'พิมพ์เอกสาร', 15000, 19000],
      ['เจ้าหน้าที่บริการลูกค้า', 'รับคำถามและติดตามงานหลังการขาย', 'แอดมินเพจ/ตอบแชท', 16000, 20500],
      ['เจ้าหน้าที่รับสินค้าเข้าคลัง', 'ตรวจจำนวนและบันทึกเลขล็อตสินค้า', 'Excel/ตาราง', 14500, 18000],
      ['ผู้ช่วยบัญชีเจ้าหนี้', 'จัดชุดใบแจ้งหนี้และเทียบเอกสารรับของ', 'Excel/ตาราง', 16500, 22000],
      ['เจ้าหน้าที่ประสานงานหน้าร้าน', 'ประสานการส่งมอบและปรับข้อมูลสต็อก', 'ขายหน้าร้าน', 15000, 21000],
      ['ช่างดูแลระบบอาคาร', 'ตรวจตารางบำรุงรักษาและบันทึกอาการเสีย', 'ช่างไฟฟ้า', 18000, 25000],
      ['พนักงานเตรียมอาหาร', 'ชั่งวัตถุดิบและเตรียมอาหารตามสูตร', 'ทำอาหาร', 14000, 17500],
      ['พนักงานจัดส่งสินค้าชุมชน', 'ตรวจรายการส่งและวางเส้นทางรายวัน', 'ขับรถยนต์', 15500, 21000],
      ['ผู้ช่วยงานทะเบียนอบรม', 'ลงทะเบียนผู้เข้าอบรมและจัดเอกสารรุ่น', 'กรอกข้อมูล', 14500, 18500],
      ['ช่างดูแลสวนอาคาร', 'ตัดแต่งไม้และจดบันทึกการให้น้ำ', 'ดูแลสวน', 13500, 17500]
    ]
  },
  job_part: {
    organization: 'ทีมจัดกะตัวอย่าง',
    unit: 'บาท/วัน (สมมติ)',
    topics: [
      ['ผู้ช่วยจัดบูทวันงาน', 'จัดอุปกรณ์และนับสินค้าก่อนส่งคืน', 'ขายหน้าร้าน', 480, 650],
      ['พนักงานเสิร์ฟกะเย็น', 'รับรายการอาหารและเก็บโต๊ะเมื่อจบกะ', 'ช่วยงานครัว', 450, 580],
      ['ผู้ช่วยนับสต็อกรายวัน', 'นับสินค้าตามชั้นและบันทึกยอดต่าง', 'กรอกข้อมูล', 460, 600],
      ['ผู้ช่วยแพ็กสินค้า', 'แพ็กพัสดุและตรวจใบปะหน้าก่อนส่ง', 'กรอกข้อมูล', 440, 550],
      ['เจ้าหน้าที่ลงทะเบียนอีเวนต์', 'ค้นรายชื่อและแจกบัตรเข้างาน', 'พิมพ์เอกสาร', 500, 690],
      ['ผู้ช่วยครัวช่วงเย็น', 'ล้างและเตรียมวัตถุดิบให้ทันรอบบริการ', 'ช่วยงานครัว', 450, 590],
      ['ผู้ช่วยจุดรับสินค้าในงาน', 'จับคู่หมายเลขจองกับสิ่งของที่รับฝาก', 'กรอกข้อมูล', 440, 560],
      ['พนักงานขายช่วงวันหยุด', 'แนะนำสินค้าและสรุปยอดปลายกะ', 'ขายหน้าร้าน', 480, 660],
      ['ผู้ช่วยชงเครื่องดื่ม', 'เตรียมวัตถุดิบและล้างอุปกรณ์ประจำจุด', 'ชงกาแฟ/เครื่องดื่ม', 460, 620],
      ['พนักงานจัดโต๊ะชั่วคราว', 'จัดพื้นที่ตามผังและเก็บอุปกรณ์หลังงาน', 'ทำความสะอาด', 440, 570]
    ]
  },
  freelance: {
    organization: 'ทีมผู้ว่าจ้างโครงการตัวอย่าง',
    unit: 'บาท/ชิ้นงาน (สมมติ)',
    topics: [
      ['ออกแบบสื่อกิจกรรมชุมชน', 'ส่งไฟล์ภาพพร้อมไฟล์ต้นฉบับ', 'ออกแบบกราฟิก', 1000, 2400],
      ['ถ่ายภาพสินค้าร้านขนาดเล็ก', 'ถ่ายและส่งภาพที่ปรับแสงแล้ว', 'ถ่ายภาพ', 1500, 3200],
      ['ตัดต่อวิดีโอแนะนำบริการ', 'ส่งวิดีโอแนวตั้งพร้อมคำบรรยาย', 'ตัดต่อวิดีโอ', 1400, 3200],
      ['แปลเอกสารประชาสัมพันธ์', 'ส่งไฟล์แปลและทวนคำเฉพาะกับผู้จ้าง', 'แปลเอกสาร', 650, 1600],
      ['จัดหน้าเอกสารประกอบอบรม', 'จัดหน้าและส่ง PDF พร้อมไฟล์แก้ไข', 'พิมพ์เอกสาร', 800, 1800],
      ['จัดทำตารางสรุปข้อมูลร้านค้า', 'ส่งตารางพร้อมวิธีกรอกข้อมูลในแต่ละคอลัมน์', 'Excel/ตาราง', 1200, 2600],
      ['จัดชุดบทเรียนคณิตศาสตร์', 'ส่งแบบฝึกหัดพร้อมเฉลยสำหรับหนึ่งชุด', 'สอนพิเศษ', 700, 1500],
      ['ตั้งค่าหน้าร้านออนไลน์', 'จัดข้อความร้านและตั้งค่ารายการสินค้า', 'ขายออนไลน์', 1400, 3000],
      ['บันทึกข้อมูลกิจกรรม', 'จัดระเบียบไฟล์และส่งตารางข้อมูลที่ตรวจแล้ว', 'กรอกข้อมูล', 900, 1800],
      ['เย็บผ้าตามแบบตัวอย่าง', 'ตกลงขนาด จำนวน และรูปแบบงานส่งมอบก่อนเริ่ม', 'ตัดเย็บเสื้อผ้า', 850, 2000]
    ]
  },
  sell: {
    organization: 'พื้นที่จำหน่ายสินค้าตัวอย่าง',
    knownText: 'รายรับสมมติขึ้นกับจำนวนสินค้า ราคาขาย และค่าใช้พื้นที่',
    topics: [
      ['ขายเสื้อผ้ามือสอง', 'แยกขนาดและเช็กสภาพก่อนตั้งราคา', 'ขายหน้าร้าน'],
      ['ขายหนังสือมือสอง', 'ตรวจสภาพปกและระบุปีกับฉบับพิมพ์', 'ขายออนไลน์'],
      ['ขายอุปกรณ์ไฟฟ้าใช้แล้ว', 'ทดสอบการทำงานก่อนส่งมอบ', 'ขายหน้าร้าน'],
      ['ขายจักรยานมือสอง', 'ตรวจเบรกและถ่ายภาพจุดที่มีรอย', 'ขายออนไลน์'],
      ['ขายเฟอร์นิเจอร์ใช้แล้ว', 'วัดขนาดและตกลงค่าขนส่งก่อนนัด', 'ขายออนไลน์'],
      ['ขายงานฝีมือ', 'เตรียมสินค้าตัวอย่างพร้อมต้นทุนต่อชิ้น', 'งานฝีมือ/ประดิษฐ์'],
      ['ขายต้นไม้กระถาง', 'แยกชนิดต้นไม้และแจ้งวิธีดูแล', 'ปลูกผัก'],
      ['ขายอุปกรณ์กีฬามือสอง', 'ตรวจวัสดุและความปลอดภัยของอุปกรณ์', 'ขายหน้าร้าน'],
      ['ขายเครื่องครัวมือสอง', 'ตรวจสภาพและจัดชุดตามประเภทการใช้', 'ขายออนไลน์'],
      ['ขายอาหารกล่องตามสั่ง', 'คำนวณต้นทุนและระบุวิธีเก็บรักษา', 'ทำอาหาร']
    ]
  },
  assets: {
    organization: 'ผู้ให้บริการพื้นที่ตัวอย่าง',
    knownText: 'ประเมินค่าเช่าสมมติจากเวลาที่ใช้ทรัพย์สินและค่าใช้จ่าย',
    topics: [
      ['เปิดให้เช่าที่จอดรถ', 'ตรวจสิทธิใช้พื้นที่และช่วงเวลาที่เปิดได้'],
      ['ให้เช่าพื้นที่เก็บของ', 'ระบุขนาดพื้นที่และประเภทสิ่งของที่รับ'],
      ['ให้เช่าห้องว่างรายเดือน', 'ตรวจสัญญาและรายการที่รวมในค่าเช่า'],
      ['ให้เช่าห้องประชุมช่วงนอกเวลา', 'ระบุความจุและบริการที่รวมในราคา'],
      ['ให้เช่าอุปกรณ์ถ่ายภาพ', 'ตรวจสภาพอุปกรณ์ตอนรับและคืน'],
      ['ให้เช่าเครื่องมือช่าง', 'จัดรายการอะไหล่และกติกาความเสียหาย'],
      ['ให้เช่าชุดออกงาน', 'วัดขนาดและกำหนดเงื่อนไขซักทำความสะอาด'],
      ['ให้เช่าโต๊ะพับ', 'ตกลงจุดรับของและค่าขนส่ง'],
      ['ให้เช่าพื้นที่จัดแสดง', 'ตรวจเวลาใช้งานและข้อจำกัดเรื่องเสียง'],
      ['ให้เช่าอุปกรณ์จัดเลี้ยง', 'นับชิ้นส่วนและจัดรายการตรวจรับ']
    ]
  },
  grant: {
    organization: 'ผู้ประสานงานทุนตัวอย่าง',
    knownText: 'วงเงินสมมติตามประเภทความช่วยเหลือและการพิจารณา',
    topics: [
      ['ทุนเรียนต่อสายอาชีพ', 'เตรียมข้อมูลการศึกษาปัจจุบันและสาขาที่สนใจ'],
      ['ทุนอุปกรณ์การเรียน', 'ระบุรายการอุปกรณ์และเหตุผลที่ต้องใช้'],
      ['ทุนเดินทางไปฝึกอาชีพ', 'ประมาณค่าเดินทางตามสถานที่และช่วงอบรม'],
      ['ทุนวัตถุดิบฝึกงานฝีมือ', 'เตรียมแผนกิจกรรมและรายการวัสดุ'],
      ['ทุนต่อยอดกลุ่มอาชีพ', 'อธิบายจำนวนผู้ร่วมและวิธีใช้ทรัพยากร'],
      ['ทุนวางแผนกลับเข้าสู่การศึกษา', 'เตรียมประวัติการเรียนและแผนกลับเข้าเรียน'],
      ['ทุนอุปกรณ์ประกอบอาชีพ', 'ระบุอุปกรณ์และทักษะที่จะใช้'],
      ['ทุนช่วยเหลือครอบครัวเฉพาะกิจ', 'เตรียมข้อมูลความจำเป็นและค่าใช้จ่าย'],
      ['ทุนฝึกทักษะสำหรับผู้ดูแล', 'อธิบายลักษณะการดูแลและเวลาที่เข้าร่วมได้'],
      ['ทุนพัฒนาอาชีพในชุมชน', 'เตรียมเป้าหมายงานและระยะเวลาดำเนินการ']
    ]
  },
  skill: {
    organization: 'ห้องเรียนอาชีพตัวอย่าง',
    knownText: 'ตัวอย่างหลักสูตรและทางต่อยอดทักษะ รายได้ขึ้นกับงานที่รับ',
    topics: [
      ['ฝึกตัดต่อคลิปสำหรับร้านค้า', 'เตรียมคลิปตัวอย่างสำหรับฝึกตัดต่อและทำคำบรรยาย', 'ตัดต่อวิดีโอ'],
      ['ฝึกถ่ายภาพสินค้าด้วยมือถือ', 'ฝึกจัดแสงและลองถ่ายสินค้าจากหลายมุม', 'ถ่ายภาพ'],
      ['ฝึกตรวจระบบไฟฟ้าเบื้องต้น', 'ฝึกอ่านแผนผังและตรวจอุปกรณ์ในพื้นที่ฝึก', 'ช่างไฟฟ้า'],
      ['ฝึกทำขนมเพื่อขาย', 'คำนวณต้นทุนวัตถุดิบและบันทึกน้ำหนักต่อชิ้น', 'ทำขนม/เบเกอรี่'],
      ['ฝึกแก้และซ่อมเสื้อผ้า', 'ฝึกวัดขนาดและแก้ชายเสื้อด้วยชิ้นผ้าตัวอย่าง', 'ตัดเย็บเสื้อผ้า'],
      ['ฝึกใช้ตารางคำนวณสต็อก', 'สร้างตารางรับเข้าและตัดยอดจากข้อมูลสมมติ', 'Excel/ตาราง'],
      ['ฝึกตั้งค่าร้านค้าออนไลน์', 'จัดหมวดสินค้าและเขียนคำอธิบายสินค้า', 'ขายออนไลน์'],
      ['ต่อยอดการสอนพิเศษ', 'วางโครงบทเรียนสั้นและจัดชุดแบบฝึกหัด', 'สอนพิเศษ'],
      ['ฝึกชงเครื่องดื่มสำหรับร้านเล็ก', 'ชั่งวัตถุดิบและทำสูตรให้ทำซ้ำได้', 'ชงกาแฟ/เครื่องดื่ม'],
      ['ฝึกทำสื่อประกาศชุมชน', 'จัดวางตัวหนังสือและทำชิ้นงานสำหรับมือถือ', 'ออกแบบกราฟิก']
    ]
  }
};

const fixedLocations = {
  job_full: ['สำนักงาน', 'จุดปฏิบัติงาน'],
  job_part: ['จุดทำงาน', 'จุดนัดก่อนเริ่มกะ'],
  freelance: ['พื้นที่รับงาน', 'พื้นที่ให้บริการ'],
  sell: ['พื้นที่จำหน่าย', 'จุดส่งมอบ'],
  assets: ['พื้นที่ให้เช่า', 'จุดรับคืน'],
  skill: ['สถานที่ฝึก', 'ศูนย์กิจกรรม']
};
const demoAttribution = 'DEMO / MOCK';
const pad = number => String(number).padStart(2, '0');
const hash = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');

function buildRows(now) {
  // The fixture keeps the original seed order so IDs and Info links stay stable.
  return districts.flatMap(({ name: district, lat, lng }, districtIndex) => taxonomies.categories.flatMap(({ id: category, mapGroup }) => {
    const { topics, organization, unit, knownText } = scenarios[category];
    const total = district === 'บางนา' ? 20 : 10;
    return Array.from({ length: total }, (_, index) => {
      const round = Math.floor(index / topics.length);
      const [topic, detail, skill, min, max] = topics[index % topics.length];
      const part = round ? ['ชุด B', 'รอบนัดหมาย'] : ['ชุด A', 'รอบปกติ'];
      const area = fixedLocations[category]?.[round] || 'พื้นที่ให้บริการ';
      const externalId = 'd' + pad(districtIndex + 1) + '-' + category + '-' + pad(index + 1);
      const id = BANGKOK_DEMO_PROVIDER + '_' + externalId;
      const payAdjustment = round ? (category === 'job_full' ? 500 : 50) : 0;
      const title = topic + ' · เขต' + district + (round ? ' (' + part[1] + ')' : '');
      const record = {
        id, provider: BANGKOK_DEMO_PROVIDER, external_id: externalId, title,
        organization: organization + ' เขต' + district + ' ' + part[0] + ' (สมมติ)',
        category, map_group: mapGroup, loc_precision: 'city',
        loc_text: area + ' เขต' + district + ' กรุงเทพมหานคร (จุดสมมติ)',
        province: 'กรุงเทพมหานคร', district,
        work_mode: mapGroup === 'job' ? 'onsite' : null,
        money_basis: unit ? 'listing' : 'none',
        money_min: unit ? min + payAdjustment : null,
        money_max: unit ? max + payAdjustment : null,
        money_unit: unit ?? null,
        money_known_text: knownText ?? null,
        conditions: JSON.stringify([detail, round
          ? 'ตัวอย่างรอบนัดหมาย เตรียมหลักฐานตามรายละเอียดก่อนนัด'
          : 'ตัวอย่างรอบปกติ ตรวจรายละเอียดกับผู้ประสานงานจำลอง',
        'DEMO / MOCK · ช่องทางดำเนินการอยู่ในเดโม']),
        skills: JSON.stringify(skill ? [skill] : []),
        source_url: 'http://localhost:8080' + BANGKOK_INFO_PATH + '?' + new URLSearchParams({ id }),
        search_text: (title + ' ' + organization).toLowerCase(),
        suspicious_reasons: JSON.stringify(reviewScamSignals(scamRules, topic + ' ' + detail))
      };
      const located = { ...record, lat, lng };
      return { legacyHash: hash(record), row: {
        ...located, dedup_key: jobDedupKey(record), suspicious: Number(record.suspicious_reasons !== '[]'),
        content_hash: hash(located), fetched_at: now, updated_at: now
      } };
    });
  }));
}

function verifyCoverage(db) {
  const groups = db.prepare("SELECT district, category, count(*) AS total FROM job_posting WHERE provider = ? AND external_id NOT LIKE 'pitch-%' GROUP BY district, category")
    .all(BANGKOK_DEMO_PROVIDER);
  const totals = new Map(groups.map(({ district, category, total }) => [district + ':' + category, total]));
  if (totals.size !== districts.length * taxonomies.categories.length || districts.length !== 50 || taxonomies.categories.length !== 10) {
    throw new Error('The Bangkok demo must have 500 district/category pairs');
  }
  for (const district of districts) {
    for (const { id } of taxonomies.categories) {
      const target = district.name === 'บางนา' ? 20 : 10;
      if (totals.get(district.name + ':' + id) !== target) throw new Error('Unexpected Bangkok demo quota: ' + district.name + '/' + id);
    }
  }
}

function seedBangkokOpportunities(file, time = new Date()) {
  const records = buildRows(time.toISOString());
  const db = openJobDatabase(file);
  try {
    const columns = Object.keys(records[0].row);
    const insert = db.prepare('INSERT INTO job_posting (' + columns.join(', ') + ') VALUES ('
      + columns.map(column => ':' + column).join(', ') + ') ON CONFLICT (provider, external_id) DO NOTHING');
    const stored = db.prepare('SELECT content_hash, loc_precision, lat, lng FROM job_posting WHERE provider = ? AND external_id = ?');
    const addCoordinates = db.prepare("UPDATE job_posting SET lat = ?, lng = ?, content_hash = ?"
      + " WHERE provider = ? AND external_id = ? AND content_hash = ? AND loc_precision = 'city' AND lat IS NULL AND lng IS NULL");
    let inserted = 0;
    let located = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare("INSERT INTO job_source (provider, name, kind, direction, attribution, data_status, state)"
        + " VALUES (?, ?, 'demo', 'static', ?, 'mock', 'static') ON CONFLICT (provider) DO NOTHING")
        .run(BANGKOK_DEMO_PROVIDER, 'กรุงเทพมหานคร 50 เขต · ชุดข้อมูลสมมติ', demoAttribution);
      const source = db.prepare('SELECT direction, data_status, approved, attribution FROM job_source WHERE provider = ?')
        .get(BANGKOK_DEMO_PROVIDER);
      if (source.direction !== 'static' || source.data_status !== 'mock' || source.approved !== 0 || source.attribution !== demoAttribution) {
        throw new Error('Expected the Bangkok provider to be a static DEMO / MOCK source');
      }
      for (const { row, legacyHash } of records) {
        if (insert.run(row).changes) {
          inserted++;
          continue;
        }
        const existing = stored.get(row.provider, row.external_id);
        if (existing.content_hash === row.content_hash && existing.loc_precision === 'city' &&
            existing.lat === row.lat && existing.lng === row.lng) continue;
        // Upgrade exactly the earlier seed. Keep the ID, dates, reports and review fields.
        if (!addCoordinates.run(row.lat, row.lng, row.content_hash, row.provider, row.external_id, legacyHash).changes) {
          throw new Error('A Bangkok demo record differs from the seed: ' + row.id);
        }
        located++;
      }
      verifyCoverage(db);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return { districts: districts.length, categories: taxonomies.categories.length, total: records.length, inserted, located };
  } finally {
    db.close();
  }
}

module.exports = { seedBangkokOpportunities };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node contracts/fixtures/seed-bangkok-opportunities.js <catalogue.db>');
    process.exitCode = 1;
  } else {
    console.log('DEMO / MOCK', seedBangkokOpportunities(file));
  }
}
