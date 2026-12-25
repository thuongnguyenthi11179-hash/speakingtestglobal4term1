# Speaking Test 4 — Tiếng Anh Lớp 4 (Global Success · HK1)

Ứng dụng kiểm tra và luyện nói Tiếng Anh lớp 4 tích hợp **72 slide câu hỏi PPT**, **Trợ lý AI Gemini chấm nói 3 bước** (có cơ chế tự động Fallback & Retry từng bước), **Gamification**, **Biểu đồ phân tích năng lực theo Unit (D3.js)**, và **Xuất phiếu điểm Word (`.docx`) / Bảng điểm lớp (`.csv`)**.

## Tính năng nổi bật

- **Cấu hình Model AI & API Key cá nhân (BYOK):**
  - Hỗ trợ 3 model theo thứ tự thẻ chọn: `gemini-3-flash-preview` *(Default)*, `gemini-3-pro-preview`, `gemini-2.5-flash`.
  - Lưu API key ngay trong `localStorage` của trình duyệt — người dùng tự nhập key lấy miễn phí tại https://aistudio.google.com/api-keys.
  - Tự động chuyển model dự phòng và chỉ chạy lại đúng bước lỗi (giữ nguyên các bước đã hoàn tất).
- **Chấm nói AI 3 bước đa phương thức:**
  1. **Bước 1:** Nghe trực tiếp bài thu âm của học sinh & gỡ băng giọng nói.
  2. **Bước 2:** Chấm điểm theo 3 tiêu chí *Global Success 4* (Nội dung, Ngữ pháp, Phát âm) + Sao.
  3. **Bước 3:** Nhận xét khích lệ cho học sinh lớp 4 & gợi ý mẹo sửa phát âm.
- **2 Chế độ:** *Luyện tập* (tùy chỉnh thời gian `10s / 15s / 20s / Tự do`, tốc độ đọc `0.75x / 0.9x / 1.0x`, xem gợi ý) và *Thi thật* (10s chuẩn, ẩn đáp án mẫu).
- **Phân tích & Báo cáo:** Biểu đồ cột D3.js theo từng Unit, biểu đồ xu hướng điểm, xuất **Phiếu điểm Word (`.docx`)** kèm nhận xét AI và **Bảng điểm lớp (`.csv`)**.

## Chạy thử trên máy cá nhân

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`, dán Gemini API Key của bạn vào hộp thoại thiết lập để bắt đầu.

## Triển khai lên Vercel từ GitHub

1. Đẩy mã nguồn lên GitHub (file `vercel.json` đã được cấu hình sẵn cho SPA routing).
2. Vào Vercel → **Add New Project** → chọn repository GitHub của bạn.
3. Giữ cấu hình mặc định của Vite:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Nhấn **Deploy**. Không bắt buộc cấu hình biến môi trường `GEMINI_API_KEY` trên Vercel vì mỗi giáo viên/học sinh có thể tự nhập API Key riêng ngay trên trình duyệt.
