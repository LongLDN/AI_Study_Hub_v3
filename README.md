# AI Study Hub

Sinh viên tổ chức tài liệu theo môn học, đọc bản tóm tắt, hỏi AI và luyện tập bằng đề tạo từ học liệu. Quản trị viên duyệt nội dung công khai, quản lý tài khoản, gói dịch vụ, thanh toán và cấu hình AI.

**[Cài đặt lần đầu](#setup)** · **[Chạy lại dự án](#run)** · **[Kiểm thử](#tests)** · **[Giấy phép](#license)**

## Tài liệu nghiệp vụ

| Vai trò | Nội dung và luồng xử lý |
| --- | --- |
| [Sinh viên](docs/NGHIEP_VU_STUDENT.md) | Đăng ký, tải và chia sẻ tài liệu, tóm tắt, hỏi AI, làm bài luyện tập và nâng cấp qua payOS. |
| [Quản trị viên](docs/NGHIEP_VU_ADMIN.md) | [Tài khoản](docs/NGHIEP_VU_ADMIN.md#users), [thư viện](docs/NGHIEP_VU_ADMIN.md#library), [duyệt tài liệu](docs/NGHIEP_VU_ADMIN.md#documents), [sửa đề](docs/NGHIEP_VU_ADMIN.md#quiz), [gói dịch vụ](docs/NGHIEP_VU_ADMIN.md#plans), [cấu hình AI](docs/NGHIEP_VU_ADMIN.md#ai) và [cài đặt hệ thống](docs/NGHIEP_VU_ADMIN.md#settings). |

Hai tài liệu dùng sơ đồ Mermaid để mô tả đường đi của yêu cầu từ giao diện đến API và các bảng dữ liệu. Mở bằng trình xem Markdown hỗ trợ Mermaid để hiển thị sơ đồ.

## Kiến trúc và mã nguồn

Xem [Cấu trúc code và luồng chạy](docs/CAU_TRUC_CODE.md) để tra vai trò từng lớp và lần theo đăng nhập, chat AI, tải tài liệu, tạo đề và nộp bài.

![Kiến trúc AI Study Hub](docs/kien-truc.svg)

| Thành phần | Vai trò | Điểm bắt đầu đọc mã |
| --- | --- | --- |
| React + Vite · 5173 | Điều hướng theo vai trò, hiển thị dữ liệu và gọi API | [AppRouter.jsx](frontend/src/routes/AppRouter.jsx) · [Dịch vụ frontend](frontend/src/services) |
| Spring Boot · 8080 | Xác thực, kiểm tra quyền, xử lý nghiệp vụ và điều phối AI | [Controller](backend-java/src/main/java/com/aistudyhub/controller) · [Service](backend-java/src/main/java/com/aistudyhub/service) |
| FastAPI · 8000 | Nhận tác vụ AI từ Java và gọi mô hình đã cấu hình | [main.py](backend-python/main.py) · [API nội bộ](backend-python/src/api/routed_routes.py) |
| PostgreSQL · 5432 | Lưu tài khoản, thông tin tài liệu, lịch sử chat, đề thi và giao dịch | [Schema](database/schema.sql) · [Dữ liệu mẫu](database/seed.sql) |

**Ví dụ khi tải tài liệu** — Java kiểm tra hạn mức, lưu tệp vào Supabase hoặc Cloudflare R2 rồi ghi thông tin tài liệu vào PostgreSQL. Với tài liệu được hỗ trợ, tác vụ tóm tắt chạy nền sau khi giao dịch hoàn tất. Vì vậy, sinh viên có thể mở tệp trong lúc chờ kết quả AI. [Xem sơ đồ tải tệp và tóm tắt](docs/tai-lieu.svg).

<a id="setup"></a>
## Chạy lần đầu trên Windows

Các lệnh PowerShell dưới đây bắt đầu ở thư mục chứa `start.bat`. Chuẩn bị JDK 25, Maven 3.9+, Node.js 22 kèm npm, Python 3.12 và PostgreSQL **18 trở lên**. Đây là bộ phiên bản đề xuất cho máy phát triển. Script tạo cơ sở dữ liệu kiểm tra phiên bản PostgreSQL trước khi chạy.

### 1. Khởi tạo dữ liệu

Dùng tài khoản PostgreSQL có quyền tạo database. Nếu đã có `ai_study_hub`, bỏ qua lệnh tạo và kiểm tra schema hiện có trước khi chạy ứng dụng.

```powershell
psql -U postgres -d postgres -f database/schema.sql
# Tùy chọn, chỉ dùng trên máy thử nghiệm
psql -U postgres -d ai_study_hub -f database/seed.sql
```

Với pgAdmin, tạo database trống tên `ai_study_hub`, mở Query Tool tại đó và chạy đoạn từ `BEGIN;` đến hết `COMMIT;` của schema. Chạy riêng [seed.sql](database/seed.sql) nếu cần tài khoản mẫu `admin@aistudyhub.com` và `user@aistudyhub.com`.

### 2. Cấu hình dịch vụ

```powershell
foreach ($dir in 'backend-java','backend-python') {
    if (!(Test-Path "$dir/.env")) { Copy-Item "$dir/.env.example" "$dir/.env" }
}
```

Điền giá trị thật theo [mẫu Java](backend-java/.env.example) và [mẫu Python](backend-python/.env.example). Giữ các tệp `.env` trên máy chạy dịch vụ.

| Phạm vi | Việc cần làm |
| --- | --- |
| PostgreSQL | Trong `backend-java/.env`, đặt `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`. Nếu đã đặt `DB_URL`, Java ưu tiên URL này thay cho host, cổng và tên database. |
| Java | Tạo hai khóa riêng cho `JWT_SECRET` và `AI_CONFIG_MASTER_KEY`, mỗi khóa ít nhất 32 ký tự. Giữ ổn định khóa mã hóa cấu hình AI. |
| Java và Python | Đặt cùng một giá trị bí mật cho `PYTHON_INTERNAL_API_KEY` ở cả hai tệp. Java gọi `PYTHON_AI_BASE_URL=http://127.0.0.1:8000`. |
| Tải tài liệu | Chọn `STORAGE_PROVIDER` và cấu hình bucket cùng thông tin truy cập Supabase hoặc Cloudflare R2. Kiểm tra lại tại `/admin/storage`. Cài LibreOffice và chỉnh `DOCUMENT_CONVERSION_OFFICE_HOME` nếu chuyển tệp Office sang PDF. |
| Đăng ký và khôi phục mật khẩu | Điền nhóm `MAIL_*` và kiểm tra `EMAIL_VERIFY_URL`, `PASSWORD_RESET_URL` trỏ đến đúng frontend. |
| Tích hợp tùy chọn | Đặt `GOOGLE_CLIENT_ID` cho đăng nhập Google và nhóm `PAYOS_*` cho thanh toán. |

[Vite](frontend/vite.config.js) chuyển tiếp `/api` sang Java tại cổng 8080. Khi dùng API khác, đặt `VITE_API_BASE_URL` trong `frontend/.env` gồm cả hậu tố `/api`, kiểm tra CORS phía Java rồi khởi động lại Vite. Mọi biến `VITE_*` đều có thể xuất hiện trong mã trình duyệt.

<a id="run"></a>
### 3. Khởi động và chạy lại

Sau khi cấu hình xong, bật PostgreSQL và chạy lệnh sau tại thư mục gốc. Những lần sau có thể bắt đầu ngay từ bước này.

```powershell
.\start.bat
```

[Script](start.bat) mở ba cửa sổ dịch vụ, tạo môi trường Python khi thiếu và cài thư viện cần thiết. Để chạy riêng một thành phần, dùng `.\start.bat java`, `.\start.bat python` hoặc `.\start.bat frontend`. Dừng dịch vụ bằng `Ctrl+C` trong cửa sổ tương ứng.

<details>
<summary>Chạy thủ công trong ba terminal riêng</summary>

Mở từng terminal ở thư mục gốc và chạy một khối lệnh bên dưới.

**Java**

```powershell
cd backend-java
mvn spring-boot:run
```

**Python**

```powershell
cd backend-python
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

**React**

```powershell
cd frontend
npm ci
npm run dev
```

Trên macOS/Linux, dùng `python3.12` để tạo môi trường và `.venv/bin/python` cho hai lệnh tiếp theo.

</details>

### 4. Kiểm tra và bật AI

1. Mở [Java health](http://localhost:8080/api/health) và [Python health](http://127.0.0.1:8000/health), sau đó mở [giao diện](http://localhost:5173).
2. Đăng nhập quản trị, vào [Cấu hình AI](http://localhost:5173/admin/ai-config), khai báo nhà cung cấp, khóa truy cập và mô hình. Gán mô hình cho từng tác vụ cần dùng trong [Tasks](http://localhost:5173/admin/ai-config/tasks).
3. Dùng tài khoản sinh viên tải một PDF có văn bản, mở lại tài liệu, kiểm tra tóm tắt rồi tạo và nộp một đề. Xem [các tình huống kiểm tra](docs/NGHIEP_VU_STUDENT.md#kiem-tra) để đối chiếu kết quả.

## Khoanh vùng lỗi

| Hiện tượng | Kiểm tra đầu tiên |
| --- | --- |
| Java dừng khi khởi động | Đối chiếu `mvn -version` với JDK 25, kết nối PostgreSQL và tên database. |
| Trang web mở được nhưng API lỗi | Kiểm tra Java health và địa chỉ API trong [api.js](frontend/src/config/api.js). |
| Python health thành công nhưng gọi AI bị 401 | Health được miễn kiểm tra khóa. So sánh khóa nội bộ hai dịch vụ rồi khởi động lại cả hai. |
| Tải PDF được nhưng tệp Office lỗi | Kiểm tra đường dẫn cài LibreOffice và dung lượng còn lại sau chuyển đổi. |
| Tài liệu đã xuất hiện nhưng chưa có tóm tắt | Xem trạng thái tóm tắt, log Java của tác vụ nền và cấu hình mô hình. Tránh tải lại tệp khi tác vụ còn chờ. |

<a id="tests"></a>
## Kiểm thử và đóng gói

Chạy từng lệnh trong thư mục tương ứng sau khi cài các thư viện.

| Thư mục | Lệnh | Phạm vi |
| --- | --- | --- |
| `frontend` | `npm test` | Gợi ý môn học và chương trình học |
| `frontend` | `npm run test:ui` | [Kiểm thử trình duyệt](frontend/tests) cho tải tài liệu, bố cục quản trị và mô hình AI. Mặc định dùng Chrome. |
| `frontend` | `npm run build` | Tạo bản dựng trong `frontend/dist` |
| `backend-java` | `mvn test` | [Kiểm thử Spring Boot](backend-java/src/test) |
| `backend-python` | `.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_routing.py` | [Kiểm thử định tuyến AI](backend-python/tests/test_routing.py) |

Để kiểm tra liên thông, dùng [kịch bản sinh viên](docs/NGHIEP_VU_STUDENT.md#kiem-tra) và [kịch bản quản trị viên ở mục 8](docs/NGHIEP_VU_ADMIN.md). Ví dụ, sinh viên gửi tài liệu chờ duyệt, quản trị viên phê duyệt rồi sinh viên kiểm tra lại trạng thái công khai.

Khi đóng gói mã nguồn, giữ các tệp mẫu cấu hình và script SQL. Loại trừ `.env`, `logs/`, `node_modules/`, `.venv/`, `target/` và `dist/`.

<a id="license"></a>
## Giấy phép

Mã nguồn do dự án AI Study Hub phát triển được cấp phép theo [PolyForm Noncommercial License 1.0.0](LICENSE). Bạn có thể tải, chạy, chỉnh sửa và chia sẻ mã nguồn cho các mục đích phi thương mại như tự học hoặc làm đồ án.

- **Khi chia sẻ** toàn bộ hoặc một phần mã nguồn, kể cả bản đã sửa, bạn phải gửi kèm [giấy phép](LICENSE) hoặc [đường dẫn đến điều khoản](https://polyformproject.org/licenses/noncommercial/1.0.0) và giữ lại mọi dòng bắt đầu bằng `Required Notice:` nếu có.
- **Khi dùng cho mục đích thương mại** ngoài phạm vi giấy phép, bạn cần xin phép riêng từ chủ sở hữu quyền tác giả. Mục `Noncommercial Organizations` quy định quyền sử dụng của các cơ sở giáo dục và một số tổ chức khác, bất kể nguồn tài trợ.

Các thư viện và tài nguyên của bên thứ ba vẫn áp dụng giấy phép riêng, chẳng hạn như [giấy phép MIT của bộ biểu tượng nhà cung cấp AI](frontend/src/assets/ai-providers/LICENSE.txt).
