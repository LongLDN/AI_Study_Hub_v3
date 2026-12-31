# Tìm kiếm ngữ nghĩa cho AI Chat

Chạy `start.bat` ở thư mục gốc để cài model và thư viện. Nếu khởi động Python thủ công, chạy các lệnh sau trong `backend-python` bằng môi trường ảo của dự án.

```powershell
python -m pip install -r requirements.txt
npm ci --prefix models --ignore-scripts --no-fund --no-audit
python -m unittest discover -s tests -p test_semantic.py
```

Gói dữ liệu `researchbook-e5-multi@1.0.0` chứa tokenizer và model ONNX lượng tử hóa từ `Xenova/multilingual-e5-small`. Phiên bản và mã kiểm tra của gói nằm trong `package-lock.json`. Không đưa `node_modules` vào Git.

Java chỉ gọi `POST /internal/v2/semantic` khi địa chỉ dịch vụ Python là loopback. Hai backend cần dùng chung khóa nội bộ như luồng chat. Dịch vụ tính điểm cosine trên CPU và trả điểm theo đúng thứ tự các văn bản đầu vào. Dịch vụ không lưu văn bản vào cache, chỉ giữ tối đa 4.096 vector và mã băm trong RAM.

Mỗi lượt chat dành tối đa khoảng 12 giây chờ embedding. Khi hết thời gian hoặc không có model, hệ thống dùng điểm từ khóa và thống kê đồng xuất hiện. Các đoạn dài bị giới hạn ở 512 token khi tính embedding. Việc tạo câu trả lời và dịch truy vấn vẫn dùng cấu hình AI hiện tại.
