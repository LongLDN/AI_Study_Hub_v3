# AI Study Hub · Nghiệp vụ và luồng xử lý

[Hướng dẫn chạy](../README.md) · [Sơ đồ kiến trúc](kien-truc.svg) · [Kiểm tra xuyên suốt](#kiem-tra)

Ví dụ xuyên suốt là một sinh viên tải giáo trình lên thư viện, hỏi về nội dung, làm đề ôn tập rồi chia sẻ cho bạn. Các đường dẫn API bên dưới đã gồm tiền tố `/api`.

![Kiến trúc hệ thống và các dịch vụ kết nối](kien-truc.svg)

> **Cách đọc tài liệu**
> Mỗi sơ đồ trình tự đi từ trên xuống. Tên API ngắn trong sơ đồ ghép với tiền tố ghi trên controller. Các mũi tên phản hồi có thể lược bớt lớp trung gian. Đối chiếu với [dịch vụ React](../frontend/src/services), [controller Java](../backend-java/src/main/java/com/aistudyhub/controller) và [schema PostgreSQL](../database/schema.sql).

## 1. Ai thực hiện được việc gì?

| Vai trò | Màn hình và nhu cầu | Điểm kiểm tra trong mã |
| --- | --- | --- |
| Khách | Đăng ký, xác minh email, xem gói, mở liên kết `/share/:shareToken` | [AppRouter](../frontend/src/routes/AppRouter.jsx) và [SecurityConfig](../backend-java/src/main/java/com/aistudyhub/config/SecurityConfig.java) |
| Sinh viên | Quản lý thư viện, đọc, chat, làm đề, chia sẻ, nâng cấp | [Các trang sinh viên](../frontend/src/pages/student) và [PlanQuotaService](../backend-java/src/main/java/com/aistudyhub/service/PlanQuotaService.java) |
| Quản trị viên | Quản lý người dùng, duyệt tài liệu và câu hỏi, cấu hình AI, kho tệp, gói và thanh toán | [Các trang quản trị](../frontend/src/pages/admin) và [controller Java](../backend-java/src/main/java/com/aistudyhub/controller) |

### Đăng ký và đăng nhập

[authService.js](../frontend/src/services/authService.js) gửi yêu cầu đến [AuthController](../backend-java/src/main/java/com/aistudyhub/controller/AuthController.java). [AuthServiceImpl](../backend-java/src/main/java/com/aistudyhub/service/impl/AuthServiceImpl.java) xử lý tài khoản và xác minh.

1. `POST /api/auth/register` khởi tạo tài khoản và gửi thư xác minh. Trạng thái tài khoản có thể đã là `Active` khi email vẫn chưa được xác minh.
2. Khi người dùng mở liên kết trong thư, giao diện gọi `GET /api/auth/verify-email` với token. Đăng nhập bằng mật khẩu trước bước này bị từ chối.
3. `POST /api/auth/login` trả thông tin xác thực khi hợp lệ. Java yêu cầu vai trò ADMIN cho `/api/admin/**` theo thứ tự các quy tắc trong SecurityConfig, có ngoại lệ riêng cho callback Google của kho lưu trữ.
4. Nếu quên mật khẩu, người dùng gửi email qua `POST /api/auth/forgot-password`, sau đó dùng token trong thư để đặt lại mật khẩu qua `POST /api/auth/reset-password`.

### Luồng mã nguồn · Xác minh và tạo phiên

```mermaid
sequenceDiagram
    autonumber
    participant F as React
    participant C as AuthController (/api/auth)
    participant S as AuthServiceImpl
    participant D as PostgreSQL
    F->>C: RegisterPage · authService.register → POST /register
    C->>S: register
    S->>D: Tìm email trong user, lưu tài khoản và token vào verify
    S-->>F: Gửi liên kết xác minh qua email
    F->>C: VerifyEmailPage · GET /verify-email?token=…
    C->>S: verifyEmail
    S->>D: Kiểm tra verify, cập nhật user.is_verified
    F->>C: LoginPage · authService.login → POST /login
    C->>S: login
    S->>D: Đọc user và thông tin vai trò
    alt Email chưa xác minh
    S-->>F: Yêu cầu xác minh trước khi đăng nhập
    else Thông tin hợp lệ
    S->>D: Ghi login_session
    S-->>C: AuthResponse
    C-->>F: Token và thông tin tài khoản
    end
```

## 2. Tải giáo trình và đọc tóm tắt

![Luồng tải lên và xử lý nền cho tài liệu hỗ trợ tóm tắt](tai-lieu.svg)

Từ `/student/library`, sinh viên chọn môn và tệp. Theo dõi yêu cầu từ [libraryApi.js](../frontend/src/services/libraryApi.js) qua [DocumentController](../backend-java/src/main/java/com/aistudyhub/controller/DocumentController.java) đến [DocumentService.upload](../backend-java/src/main/java/com/aistudyhub/service/DocumentService.java).

- **Trước khi ghi tệp**, Java kiểm tra dung lượng gốc, chuẩn bị bản PDF rồi kiểm tra lại số byte thực tế. Một bản trình chiếu vừa hạn mức vẫn có thể bị từ chối nếu PDF lớn hơn.
- **Khi lưu**, Java chọn kho theo cấu hình, ghi tệp rồi lưu chủ sở hữu, môn, kích thước, đường dẫn và mã băm trong PostgreSQL. Quyền hiển thị mặc định là `PRIVATE` nếu không truyền trạng thái. Hệ thống cũng bổ sung môn vào danh sách của sinh viên nếu cần.
- **Sau khi lưu**, tài liệu hỗ trợ tóm tắt có trạng thái `PENDING` và phát sự kiện `DocumentUploadedEvent`. [DocumentSummaryJobService](../backend-java/src/main/java/com/aistudyhub/service/DocumentSummaryJobService.java) nhận sự kiện sau khi giao dịch commit, chạy bất đồng bộ và gọi `DocumentService.summarize`. Loại không hỗ trợ mang trạng thái `UNSUPPORTED` và bỏ qua bước nền.

| Thao tác | API | Kết quả cần quan sát |
| --- | --- | --- |
| Mở tài liệu | `GET /api/documents/{id}/preview` | Nội dung tệp có thể xem trước khi tóm tắt xong |
| Đọc tóm tắt | `GET /api/documents/{id}/summary` | Kiểm tra trạng thái và nội dung đã tạo |
| Yêu cầu tóm tắt lại | `POST /api/documents/{id}/summarize` | Dùng sau khi xử lý nguyên nhân gây `FAILED` |
| Ghi tiến độ | `POST /api/documents/{id}/reading-progress` | Theo dõi riêng tiến độ đọc của sinh viên |

Sơ đồ tách riêng công việc nền để dễ theo dõi. Tác vụ có thể bắt đầu ngay sau khi commit, trước khi trình duyệt nhận được phản hồi tải lên.

### Luồng mã nguồn · Ghi tệp và xử lý nền

```mermaid
sequenceDiagram
    autonumber
    participant F as React
    participant C as DocumentController (/api/documents)
    participant S as DocumentService
    participant D as PostgreSQL
    participant X as Kho tệp và AI
    F->>C: StudentUploadDocumentPage · documentApi.upload → POST /upload
    C->>S: upload với file, môn, chủ sở hữu
    S->>D: Đọc hạn mức gói và dung lượng document
    alt Tệp gốc hoặc bản PDF vượt hạn mức
    S-->>F: Từ chối trước khi ghi tệp
    else Đủ dung lượng
    S->>X: Ghi PDF vào Supabase hoặc R2
    X-->>S: Ghi thành công
    S->>D: Lưu document, bảo đảm có user_subject
    S-->>C: DocumentResponse
    C-->>F: Hiển thị tài liệu
    opt Hỗ trợ tóm tắt và giao dịch đã commit
    S->>S: DocumentSummaryJobService → summarize
    S->>D: Tìm bản tóm tắt trong ai_summary
    opt Cần tạo mới
    S->>X: AiGateway → FastAPI /internal/v2/ai/summary
    X-->>S: Nội dung hoặc lỗi
    S->>D: Lưu ai_summary khi thành công, cập nhật document.summary_status
    end
    end
    F->>C: StudentDocumentViewPage · GET /{id}/summary
    C->>S: Đọc bản tóm tắt
    S->>D: Tìm ai_summary theo document_id
    S-->>F: Trả bản tóm tắt nếu có
    end
```

## 3. Chia sẻ và duyệt công khai

Chủ tài liệu chọn phạm vi theo người nhận. Các API trong bảng dùng chung tiền tố `/api/documents`.

| Mục đích | Thực hiện | Thu hồi hoặc thay đổi |
| --- | --- | --- |
| Gửi liên kết | `POST /{id}/share` tạo token cho trang `/share/:shareToken` | `DELETE /{id}/share` |
| Gửi cho một tài khoản | `POST /{id}/share/user`. Người nhận xem qua `GET /shared-with-me` | `PATCH /share/user/{shareId}/permission` hoặc `DELETE /share/user/{shareId}` |
| Đưa vào thư viện công khai | `PATCH /{id}/visibility` để gửi duyệt | Theo dõi trạng thái hiển thị và nhật ký duyệt |

Trong [DocumentService](../backend-java/src/main/java/com/aistudyhub/service/DocumentService.java), điểm duyệt và cờ dùng AI mô phỏng quyết định nhánh xử lý. Ví dụ, 80 điểm được tự duyệt nếu là kết quả thật. Cùng điểm đó với kết quả mô phỏng vẫn cần người duyệt.

```mermaid
flowchart TD
    A[PRIVATE] -->|Gửi duyệt| B[PENDING_REVIEW]
    B --> C{Kết quả AI}
    C -->|Điểm từ 80| D[PUBLIC]
    C -->|Điểm dưới 50| E[PRIVATE]
    C -->|Từ 50 đến dưới 80 hoặc mô phỏng| F[Chờ quản trị viên]
    F -->|Duyệt| D
    F -->|Từ chối| E
```

Quản trị viên mở `/admin/documents`, lấy danh sách qua `GET /api/admin/documents/pending` rồi gửi `POST /api/admin/documents/{id}/approve` hoặc `reject`. Nhật ký ghi `ADMIN_APPROVED` hoặc `ADMIN_REJECTED`. Trạng thái duyệt độc lập với trạng thái tóm tắt.

**Thùng rác.** `DELETE /api/documents/{id}` chuyển tài liệu vào thùng rác. Khi gọi `POST /api/documents/trash/{id}/restore`, dịch vụ kiểm tra lại dung lượng của chủ sở hữu. `DELETE /api/documents/trash/{id}` là thao tác xóa vĩnh viễn.

### Luồng mã nguồn · Phân quyền và kiểm duyệt

```mermaid
sequenceDiagram
    autonumber
    participant F as React
    participant C as DocumentController (/api/documents)
    participant A as AdminDocumentController (/api/admin/documents)
    participant S as DocumentService
    participant D as PostgreSQL
    participant X as FastAPI
    alt Chia sẻ trực tiếp
    F->>C: ShareDocumentModal · POST /{id}/share/user
    C->>S: shareWithUser
    S->>D: Tra email trong user, ghi quyền vào document_share
    F->>C: StudentSharedWithMePage · GET /shared-with-me
    C->>S: getSharedWithMe
    S->>D: Đọc document_share và document
    S-->>F: Danh sách tài liệu được chia sẻ
    else Chia sẻ liên kết
    F->>C: documentApi.createShareLink → POST /{id}/share
    C->>S: createOrGetShareLink
    S->>D: Tìm hoặc tạo token trong document_share
    S-->>F: URL /share/{shareToken}
    else Xin công khai
    F->>C: documentApi.updateVisibility → PATCH /{id}/visibility
    C->>S: updateVisibility
    S->>D: Ghi PENDING_REVIEW trên document
    S->>X: AiGateway → /internal/v2/ai/moderation
    X-->>S: Điểm và cờ mô phỏng
    S->>D: Ghi public_review_log và trạng thái document
    opt Cần duyệt thủ công
    F->>A: AdminDocumentManagementPage · POST /{id}/approve hoặc /reject
    A->>S: Kiểm tra tài liệu đang chờ duyệt
    S->>D: Cập nhật document và public_review_log
    end
    end
```

## 4. Hỏi AI về giáo trình

[aiChatService.js](../frontend/src/services/aiChatService.js) → [ChatController](../backend-java/src/main/java/com/aistudyhub/controller/ChatController.java) → [ChatService.ask](../backend-java/src/main/java/com/aistudyhub/service/ChatService.java).

Khi cần mô hình, [AiGateway](../backend-java/src/main/java/com/aistudyhub/service/AiGateway.java) dùng cấu hình định tuyến cho tác vụ. [Middleware Python](../backend-python/main.py) kiểm tra `X-Internal-API-Key` khi khóa được cấu hình. [routed_routes.py](../backend-python/src/api/routed_routes.py) tiếp nhận `/internal/v2/ai/{task}`. Mở lại cuộc trò chuyện bằng `GET /api/chat/sessions/{sessionId}/messages`. Khi kiểm tra log, lưu ý một câu hỏi được trả lời từ bộ nhớ đệm có thể không phát sinh lượt gọi mô hình chat.

### Luồng mã nguồn · Trả lời và khôi phục phiên

```mermaid
sequenceDiagram
    autonumber
    participant F as React
    participant C as ChatController (/api/chat)
    participant S as ChatService
    participant D as PostgreSQL
    participant X as FastAPI
    F->>C: StudentAIChatPage · askAiChat → POST /ask
    C->>S: ask với sessionId, message, documentIds
    S->>D: Tìm hoặc tạo chat_session, thêm chat_message của người hỏi
    alt Có thể trả lời trực tiếp
    S->>S: Tạo phản hồi từ dữ liệu sẵn có
    else Cần tra cứu câu trả lời
    S->>D: Tra ai_chat_cache
    alt Có kết quả phù hợp
    D-->>S: Câu trả lời và nguồn đã lưu
    else Cần mô hình
    S->>X: AiGateway.invoke → /internal/v2/ai/chat
    X-->>S: Câu trả lời và nguồn
    opt Đủ điều kiện lưu đệm
    S->>D: Ghi ai_chat_cache
    end
    end
    end
    S->>D: Lưu chat_message của trợ lý kèm nguồn
    S-->>C: ChatAskResponse
    C-->>F: Hiển thị phản hồi và tài liệu trích dẫn
    F->>C: listAiChatMessages → GET /sessions/{sessionId}/messages
    C->>S: listMessages
    S->>D: Đọc chat_message của phiên
    S-->>F: Khôi phục hội thoại
```

## 5. Tạo đề, lưu bài và chấm điểm

[practiceTestApi.js](../frontend/src/services/practiceTestApi.js) → [PracticeTestController](../backend-java/src/main/java/com/aistudyhub/controller/PracticeTestController.java) → [PracticeTestService](../backend-java/src/main/java/com/aistudyhub/service/PracticeTestService.java). Các API sau dùng tiền tố `/api/practice-tests`.

| Bước | API | Xử lý phía Java |
| --- | --- | --- |
| Tạo đề | `POST /generate` | Kiểm tra giới hạn đề theo tháng, chuẩn bị nội dung và gọi tác vụ `quiz`. Lưu đề, câu hỏi và các lựa chọn. |
| Tạm dừng | `PATCH /{id}/progress` | Ghi vị trí câu hiện tại và bản chụp câu trả lời vào `TEST_ATTEMPT` với trạng thái `In Progress`. |
| Tiếp tục | `GET /in-progress` | Tìm lượt làm dở để khôi phục lựa chọn. |
| Nộp bài | `POST /{id}/submit` | Chấm câu trả lời, hoàn tất lượt đang làm hoặc tạo lượt đã hoàn tất, ghi `USER_ANSWER` và `TEST_RESULT`. |
| Xem lại | `GET /attempts/{attemptId}/result` | Tra cứu đúng lượt nộp. Phân biệt `attemptId` với mã đề `id`. |

Điểm bằng số câu đúng chia tổng số câu rồi nhân 100, làm tròn hai chữ số thập phân. Ví dụ đúng 7/9 câu được **77,78 điểm**, xếp loại **Good**. Các mốc là `Excellent` từ 85, `Good` từ 70 đến dưới 85, `Review` từ 50 đến dưới 70 và `Needs Practice` dưới 50.

### Luồng mã nguồn · Từ đề thi đến kết quả

```mermaid
sequenceDiagram
    autonumber
    participant F as React
    participant C as PracticeTestController (/api/practice-tests)
    participant S as PracticeTestService
    participant D as PostgreSQL
    participant X as FastAPI
    F->>C: StudentGeneratePracticeTestPage · POST /generate
    C->>S: generate → checkQuizLimit
    S->>D: Kiểm tra hạn mức, tra document và ai_summary
    S->>X: AiGateway.invoke → /internal/v2/ai/quiz
    X-->>S: Câu hỏi và đáp án
    S->>D: Ghi ai_question, quiz_test và answer_option
    S-->>F: Trả đề và testId
    F->>C: StudentQuizTakingPage · PATCH /{id}/progress
    C->>S: saveProgress
    S->>D: Tạo hoặc cập nhật test_attempt và answers_snapshot
    F->>C: practiceTestApi.submit → POST /{id}/submit
    C->>S: submit
    S->>D: Đọc câu hỏi, đáp án và lượt đang làm
    S->>S: Tính số câu đúng, điểm và xếp loại
    S->>D: Hoàn tất test_attempt, ghi user_answer và test_result
    S-->>F: Trả attemptId
    F->>C: StudentQuizResultPage · GET /attempts/{attemptId}/result
    C->>S: getResult
    S->>D: Đọc kết quả và câu trả lời của lượt nộp
    S-->>F: Điểm và chi tiết đúng sai
```

## 6. Nâng cấp gói qua payOS

Khách xem các gói tại `/pricing`. Sau khi đăng nhập, sinh viên mở **Upgrade** để chọn gói.

[payosService.js](../frontend/src/services/payosService.js) → [PaymentController](../backend-java/src/main/java/com/aistudyhub/controller/PaymentController.java) → [PaymentService](../backend-java/src/main/java/com/aistudyhub/service/PaymentService.java).

1. Sinh viên xem `GET /api/payments/plans` và chọn gói. `POST /api/payments/payos/create-link` tạo liên kết thanh toán và ghi đơn `PENDING`.
2. Khi quay lại trang `/payment/result`, ứng dụng có thể truy vấn `GET /api/payments/payos/status/{orderCode}`. Java dùng `checkAndActivate` để kiểm tra với payOS.
3. payOS cũng có thể gửi `POST /api/payments/payos/webhook`. Java kiểm tra chữ ký và xử lý xác nhận qua `handleWebhookConfirmed`. Đơn đã `PAID` được bỏ qua khi nhận lại xác nhận.
4. Đối chiếu đơn trong `/admin/payments` và hạn mức gói của người dùng. Việc trình duyệt quay về trang kết quả chưa đủ để xác nhận đã thu tiền.

### Luồng mã nguồn · Xác nhận đơn và cấp gói

```mermaid
sequenceDiagram
    autonumber
    participant F as React
    participant C as PaymentController (/api/payments)
    participant S as PaymentService
    participant D as PostgreSQL
    participant X as payOS
    F->>C: UpgradePricingModal · payosService.createPaymentLink
    C->>S: POST /payos/create-link → createPaymentLink
    S->>D: Tra gói và phiên bản áp dụng
    S->>X: Yêu cầu liên kết cho orderCode
    X-->>S: checkoutUrl
    S->>D: Lưu payment ở trạng thái PENDING
    S-->>F: Mở checkoutUrl
    alt Người dùng quay lại PaymentResultPage
    F->>C: GET /payos/status/{orderCode}
    C->>S: checkAndActivate
    S->>X: Tra trạng thái đơn
    X-->>S: Trạng thái thanh toán
    else payOS gửi thông báo
    X->>C: POST /payos/webhook
    C->>S: isValidWebhook và xử lý xác nhận hợp lệ
    end
    S->>D: Tra payment theo orderCode
    opt Đã xác nhận và đơn chưa được đánh dấu PAID
    S->>D: Cập nhật payment thành PAID
    S->>S: activateSubscription
    S->>D: Ghi user_subscription theo phiên bản gói
    S->>D: Ghi payment_history và subscription_history
    end
```

<a id="kiem-tra"></a>
## 7. Kịch bản kiểm tra xuyên suốt

Dùng dữ liệu thử nghiệm, hai tài khoản sinh viên A và B cùng một tài khoản quản trị. Đây là danh sách kết quả mong đợi để kiểm thử thủ công.

| Tình huống | Kết quả mong đợi |
| --- | --- |
| A tải PDF riêng tư rồi chờ tóm tắt | Tệp xuất hiện trong đúng môn. Tóm tắt hoàn tất khi cấu hình AI và nội dung hợp lệ. |
| A chia sẻ trực tiếp cho B rồi thu hồi | B thấy tài liệu trong mục được chia sẻ. Sau thu hồi và tải lại, B mất quyền qua lượt chia sẻ đó. |
| A gửi duyệt, kết quả cần người xử lý | Admin thấy yêu cầu chờ. Duyệt chuyển sang công khai, từ chối trả về riêng tư. |
| A hỏi về giáo trình rồi mở lại phiên | Lịch sử hiển thị đúng câu hỏi, phản hồi và nguồn nếu có. |
| A làm dở, mở lại rồi nộp đề | Lựa chọn được khôi phục. Điểm và số câu đúng khớp với lượt nộp. |
| Kiểm tra đơn thử nghiệm đã được xác nhận | Tra cứu lại cùng mã đơn vẫn trả trạng thái đã thanh toán và không cấp thêm lượt nâng gói. |
