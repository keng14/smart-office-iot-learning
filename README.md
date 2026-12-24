# Smart office IoT lessons

เว็บแอปสองภาษา (ไทย/อังกฤษ) สำหรับเรียนรู้ระบบ IoT ในออฟฟิศอัจฉริยะ
A bilingual (Thai/English) web app for learning how smart office IoT systems work.

## มีอะไรบ้าง / What is inside

- 20 บทเรียน บทละ 3 หน้า: ระบบทำอะไร ทำงานอย่างไร และคำถาม / 20 lessons of three pages each
- ตัวจำลองออฟฟิศ ปรับเวลา จำนวนคน แดด และเหตุการณ์ได้ / An office automation simulator
- BACnet, MQTT, KNX, DALI-2, API และตัวลองหัวข้อ MQTT / Protocol guide with an MQTT topic tester
- แบบทดสอบ 10 ข้อ / A ten-question final test
- ออฟฟิศ 3 มิติ เข้าดูได้ทันที / A 3D office, open from the start
- สั่งงานด้วยการพิมพ์หรือเสียง อ่านออกเสียง ขยายตัวหนังสือ สีตัดกันชัด / Typed and voice commands, reading aloud, large text, high contrast

## เปิดใช้งาน / Run it

ไม่ต้อง build หรือติดตั้งแพ็กเกจ เปิดเซิร์ฟเวอร์ในโฟลเดอร์นี้ แล้วเข้า http://localhost:8000
No build step and no packages. Serve this folder, then open http://localhost:8000

```
python -m http.server 8000
```

ต้องต่ออินเทอร์เน็ตเพื่อโหลดฟอนต์และ Three.js / Fonts and Three.js r128 load from public CDNs.

## ไฟล์ / Files

| File | Purpose |
| --- | --- |
| `index.html` | หน้าเว็บ สไตล์ และตรรกะ / Page, styles and app logic |
| `th.js` | ข้อความภาษาไทย / Thai text |
| `office3d.js` | ฉาก 3 มิติ / The 3D office scene |

## ข้อจำกัด / Limits

- ปุ่มไมค์ใช้ได้เฉพาะเมื่อเปิดเป็น artifact บน claude.ai ที่อื่นให้พิมพ์คำสั่งแทน / The microphone works only when the page runs as a claude.ai artifact. Elsewhere, type the commands.
- ตัวเลขในตัวจำลองมาจากแบบจำลองเพื่อการเรียน ไม่ใช่การคำนวณออกแบบอาคาร / Simulator numbers come from a simplified teaching model, not a building design calculation.
