# Thư viện logo nhà cung cấp AI

Thư mục này lưu 38 logo SVG local (từ `@lobehub/icons-static-svg 1.107.0`, giấy phép MIT tại [LICENSE.txt](./LICENSE.txt)) để sử dụng khi Admin cấu hình model và khi hiển thị ở **AI Models**, **AI Tasks**, **Student AI Tutor**.

## Quy ước thêm / cập nhật logo

1. Đặt file SVG tại `frontend/src/assets/ai-providers/<id>.svg` với `<id>` khớp regex `^[a-z][a-z0-9_-]{0,62}$`.
2. Khai báo `<id>` tương ứng (kèm `name`, `aliases`, `hosts`, `family` tùy chọn) trong [`frontend/src/utils/aiProviders.js`](../../utils/aiProviders.js).
3. Chạy kiểm thử đồng bộ:
   ```powershell
   node --test tests/aiProviders.test.js
   ```
4. Không lưu URL ngoài vào trường `icon` của model — `AiProviderIcon.jsx` chỉ nạp các file `.svg` cục bộ qua `import.meta.glob`.
