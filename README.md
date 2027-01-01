# Cần Câu Tri Thức — JADE_DoNa LEARNING MASTERY 360° (Bản V3)

Ứng dụng web độc lập (SPA / PWA) chạy mượt mà trên iPhone/iPad (Safari), Samsung/Android (Chrome), MacBook, Windows và PC mà **không cần backend**. Toàn bộ dữ liệu người dùng được lưu cục bộ bằng `localStorage`.

## Triết lý cốt lõi
**"Đưa đúng cần câu trước khi đi câu"** — phân tách rõ:
- **Sách dạy cách học ("cần câu"):** 12 phương pháp học tập hiệu quả + 30 quyển sách gốc nền tảng (Nhóm A → F).
- **Sách chuyên ngành ("con cá"):** Do người dùng tự tìm/mua và nhập vào **Xưởng đào sâu 7 tầng** để chuyển hóa trực tiếp thành năng lực công việc.

## Cấu trúc thư mục
```text
D:\AntiGravity\LearningMastery360\
├── index.html            # Ứng dụng chính 4 Tab (Router, Studio 7 tầng, Thư viện, Hồ sơ)
├── styles.css            # Hệ thống giao diện Pastel Luxury & responsive 360px → Desktop
├── data.js               # 12 phương pháp, 30 sách nền tảng (A→F), 7 tầng, 10 lĩnh vực mẫu
├── qr.js                 # Bộ sinh mã QR cục bộ Pure JS (offline, ISO/IEC 18004 EC-M V1..V10)
├── app.js                # Smart Matching Engine, Studio 7 tầng, localStorage, Confetti & Âm thanh
├── huong-dan.html        # Cẩm nang hướng dẫn sử dụng HTML độc lập (in/tải offline)
├── manifest.json         # Cấu hình PWA (đường dẫn tương đối ./)
├── sw.js                 # Service Worker hỗ trợ hoạt động offline
├── .nojekyll             # Tắt Jekyll để GitHub Pages phục vụ tĩnh trực tiếp
├── Chay_Ung_Dung.bat     # Chạy máy chủ cục bộ Python http.server:8360 & mở trình duyệt
├── Deploy_GitHub.ps1     # Xuất bản thẳng lên GitHub Pages qua gh CLI (không cần git.exe)
└── icons/
    ├── icon-192.png
    ├── icon-512.png
    └── apple-touch-icon.png
```

## Cách chạy cục bộ trên Windows
1. Nhấp đúp `Chay_Ung_Dung.bat` để khởi động máy chủ nội bộ `http://localhost:8360/`.
2. Trình duyệt mặc định sẽ mở ứng dụng với đầy đủ tính năng PWA, Service Worker, tải HDSD và QR cục bộ.

## Xuất bản lên GitHub Pages
Chạy script sau trong PowerShell (đã đăng nhập `gh auth login`):
```powershell
powershell -ExecutionPolicy Bypass -File "D:\AntiGravity\LearningMastery360\Deploy_GitHub.ps1"
```
Script sẽ tự tạo repository `jade-dona-learning-mastery-360` (nếu chưa có), tải toàn bộ file (kể cả icon PNG & `.nojekyll`), bật GitHub Pages và trả về đường dẫn công khai:
`https://dothibichngan1403-netizen.github.io/jade-dona-learning-mastery-360/`

## Cài đặt PWA trên thiết bị di động & máy tính
- **iPhone / iPad (Safari):** Nút Chia sẻ → *Thêm vào Màn hình chính*.
- **Samsung / Android (Chrome):** Menu `⋮` → *Cài đặt ứng dụng*.
- **MacBook / Windows (Chrome, Edge):** Biểu tượng *Cài đặt* trên thanh địa chỉ.
