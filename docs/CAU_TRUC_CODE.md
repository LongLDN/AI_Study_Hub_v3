# Đọc mã nguồn AI Study Hub theo luồng chạy

Nếu mới mở dự án, hãy đọc [đăng nhập](#dang-nhap) trước để biết Java nhận diện người dùng thế nào. Sau đó theo [một câu hỏi AI](#chat) qua cả ba ứng dụng. [Bảng tra cứu](#tra-cuu) ở cuối giúp tìm lớp cần sửa theo chức năng.

## 1. Ba ứng dụng bắt đầu ở đâu?

| Ứng dụng | Điểm vào | Việc diễn ra khi chạy |
|---|---|---|
| React | [main.jsx](../frontend/src/main.jsx) → [App.jsx](../frontend/src/App.jsx) → [AppRouter.jsx](../frontend/src/routes/AppRouter.jsx) | Gắn ứng dụng vào DOM, thiết lập router và chọn trang theo URL. Trang gọi hàm trong thư mục services khi người dùng thao tác. |
| Spring Boot | [AiStudyHubApplication](../backend-java/src/main/java/com/aistudyhub/AiStudyHubApplication.java) | Spring tạo các đối tượng do nó quản lý (bean), nối các phụ thuộc và đăng ký đường dẫn HTTP của controller. |
| FastAPI | [main.py](../backend-python/main.py) | Tạo ứng dụng, đăng ký middleware kiểm tra khóa nội bộ và các router. Java gọi đường dẫn nội bộ để chạy tác vụ AI. |

~~~mermaid
flowchart LR
    Page[Trang React] --> JS[Hàm gọi API]
    JS -->|HTTP /api| Security[Spring Security]
    Security --> Controller --> Service
    Service --> Repo[Repository hoặc JDBC]
    Repo --> DB[(PostgreSQL)]
    Service --> Storage[Supabase hoặc R2]
    Service --> Gateway[AiGateway]
    Gateway -->|HTTP nội bộ| Python[FastAPI]
    Python --> Model[Nhà cung cấp AI]
~~~

Mũi tên chỉ bên gọi và bên được gọi. Mỗi yêu cầu chỉ đi qua các nhánh cần thiết. Ví dụ, đọc lịch sử chat đi tới DB, còn tạo câu trả lời mới có thể cần thêm Python. Khi chạy Vite cục bộ, [api.js](../frontend/src/config/api.js) xác định địa chỉ API và [vite.config.js](../frontend/vite.config.js) chuyển tiếp yêu cầu /api tới Java.

### Đọc một lớp Java như thế nào?

Mở [ChatController](../backend-java/src/main/java/com/aistudyhub/controller/ChatController.java) cạnh [ChatService](../backend-java/src/main/java/com/aistudyhub/service/ChatService.java). Trường `private final ChatService chatService` cho biết controller cần một đối tượng ChatService. Lombok tạo constructor qua `@RequiredArgsConstructor`, Spring truyền đối tượng vào khi khởi tạo. Đến lúc nhận yêu cầu, lệnh `chatService.ask(req)` mới chạy nghiệp vụ.

| Dấu hiệu trong code | Cách lần tiếp |
|---|---|
| `@RequestMapping("/api/chat")` và `@PostMapping("/ask")` | Ghép hai phần thành POST /api/chat/ask. |
| `@Valid @RequestBody` | Mở [ChatAskRequest](../backend-java/src/main/java/com/aistudyhub/dto/request/ChatAskRequest.java) để xem dữ liệu JSON được ánh xạ và kiểm tra thế nào. DTO là đối tượng chuyển dữ liệu giữa các tầng. |
| Trường có kiểu interface | Dùng **Go to Implementations** trong IDE. Ví dụ [AuthService](../backend-java/src/main/java/com/aistudyhub/service/AuthService.java) khai báo hợp đồng, [AuthServiceImpl](../backend-java/src/main/java/com/aistudyhub/service/impl/AuthServiceImpl.java) thực thi. |
| `extends JpaRepository` | Spring Data tạo phần triển khai. Ví dụ [UserRepository](../backend-java/src/main/java/com/aistudyhub/repository/UserRepository.java) thao tác với entity [User](../backend-java/src/main/java/com/aistudyhub/entity/User.java). |
| `jdbc`, `namedJdbc` hoặc `JdbcTemplate` | Tìm câu SQL ngay trong lớp. Ví dụ [PracticeTestService](../backend-java/src/main/java/com/aistudyhub/service/PracticeTestService.java) ghi kết quả trực tiếp, không cần tìm một lớp TestResultRepository. |
| `ResponseEntity.ok(...)` | Spring chuyển dữ liệu trả về thành HTTP response. Nếu có ngoại lệ, kiểm tra [GlobalExceptionHandler](../backend-java/src/main/java/com/aistudyhub/exception/GlobalExceptionHandler.java) và các đoạn xử lý lỗi tại chỗ. |

<a id="dang-nhap"></a>
## 2. Đăng nhập và xác định người dùng

1. [LoginPage.jsx](../frontend/src/pages/auth/LoginPage.jsx) gửi email và mật khẩu qua `authService.login` trong [authService.js](../frontend/src/services/authService.js) tới `POST /api/auth/login`.
2. [AuthController](../backend-java/src/main/java/com/aistudyhub/controller/AuthController.java) chuyển yêu cầu sang `AuthServiceImpl.login`. Lớp này tra tài khoản qua [UserRepository](../backend-java/src/main/java/com/aistudyhub/repository/UserRepository.java) và dùng `PasswordEncoder.matches` để so sánh mật khẩu với bản băm.
3. Khi đăng nhập thành công, [JwtTokenProvider](../backend-java/src/main/java/com/aistudyhub/security/JwtTokenProvider.java) tạo JWT. Java trả [AuthResponse](../backend-java/src/main/java/com/aistudyhub/dto/response/AuthResponse.java) cho giao diện.
4. Với yêu cầu cần đăng nhập tiếp theo, [SecurityConfig](../backend-java/src/main/java/com/aistudyhub/config/SecurityConfig.java) quy định quyền truy cập. [JwtAuthenticationFilter](../backend-java/src/main/java/com/aistudyhub/security/JwtAuthenticationFilter.java) đọc token và thiết lập thông tin xác thực. [CurrentUser](../backend-java/src/main/java/com/aistudyhub/security/CurrentUser.java) cung cấp ID cho controller.

**Ví dụ kiểm tra quyền.** Trong `ChatController.ask`, dòng `req.setUserId(currentUser.id())` lấy ID từ phiên đã xác thực. Khi điều tra lỗi xem nhầm lịch sử, hãy theo ID này vào `ChatService.listMessages` cùng với ID cuộc trò chuyện.

<a id="chat"></a>
## 3. Một câu hỏi đi từ giao diện tới model

Ví dụ sinh viên chọn tài liệu và hỏi “Chương 2 nói về gì?”. Mở [StudentAIChatPage.jsx](../frontend/src/pages/student/StudentAIChatPage.jsx), tìm `askAiChat(`, rồi mở [aiChatService.js](../frontend/src/services/aiChatService.js). Hàm này gửi `sessionId`, `message`, `subjectId`, `documentIds` và `topK` tới Java.

~~~mermaid
sequenceDiagram
    participant UI as React
    participant C as ChatController
    participant S as ChatService
    participant D as PostgreSQL
    participant G as AiGateway
    participant P as FastAPI
    UI->>C: POST /api/chat/ask
    C->>S: ask(req) với userId đã xác thực
    S->>D: Lưu tin nhắn, tra dữ liệu liên quan
    alt Có câu trả lời phù hợp trong cache
        D-->>S: Câu trả lời và nguồn
    else Cần sinh câu trả lời
        S->>G: invoke(chatRoute, input)
        G->>P: POST /internal/v2/ai/chat
        P-->>G: Kết quả tác vụ
        G-->>S: Dữ liệu trả lời
    end
    S->>D: Lưu tin nhắn của trợ lý
    S-->>C: ChatAskResponse
    C-->>UI: JSON
~~~

Sơ đồ rút gọn hai nhánh trả lời. Khi đọc `ChatService.ask`, chú ý các lệnh `return` sớm và tác vụ dịch truy vấn riêng. Một lần bấm gửi không nhất thiết tương ứng với một lần gọi model.

| Lớp | Dữ liệu phụ trách |
|---|---|
| [ChatSessionRepository](../backend-java/src/main/java/com/aistudyhub/repository/ChatSessionRepository.java) và [ChatMessageRepository](../backend-java/src/main/java/com/aistudyhub/repository/ChatMessageRepository.java) | Phiên trò chuyện, nội dung từng tin nhắn và nguồn đã lưu. |
| [AiSummaryRepository](../backend-java/src/main/java/com/aistudyhub/repository/AiSummaryRepository.java) và [DocumentService](../backend-java/src/main/java/com/aistudyhub/service/DocumentService.java) | Bản tóm tắt và nội dung tài liệu dùng làm ngữ cảnh. |
| [AiChatCacheRepository](../backend-java/src/main/java/com/aistudyhub/repository/AiChatCacheRepository.java) và [AiQueryTranslationCacheRepository](../backend-java/src/main/java/com/aistudyhub/repository/AiQueryTranslationCacheRepository.java) | Tái sử dụng câu trả lời hoặc bản dịch truy vấn. Đây là hai bộ nhớ đệm riêng. |
| [PythonChatAskRequest](../backend-java/src/main/java/com/aistudyhub/dto/python/PythonChatAskRequest.java) và [ChatAskResponse](../backend-java/src/main/java/com/aistudyhub/dto/response/ChatAskResponse.java) | Dữ liệu Java gửi cho Python và dữ liệu Java trả về cho React. Khi thêm trường, xác định trường đó cần đi qua ranh giới nào. |
| [AiUsageLogRepository](../backend-java/src/main/java/com/aistudyhub/repository/AiUsageLogRepository.java) | Ghi nhận mức sử dụng AI. |

### Java chọn model, Python chạy tác vụ

- **Khi quản trị viên cấu hình**, [AiRoutingController](../backend-java/src/main/java/com/aistudyhub/controller/AiRoutingController.java) gọi [AiRoutingService](../backend-java/src/main/java/com/aistudyhub/service/AiRoutingService.java) để kiểm tra, thử và lưu model hoặc gán model cho tác vụ. [AiRoutingStore](../backend-java/src/main/java/com/aistudyhub/service/AiRoutingStore.java) truy cập cấu hình lưu trữ, [AiConfigCryptoService](../backend-java/src/main/java/com/aistudyhub/service/AiConfigCryptoService.java) xử lý mã hóa khóa. [AiProviderConfigController](../backend-java/src/main/java/com/aistudyhub/controller/AiProviderConfigController.java) là điểm vào cũ đã ngừng sử dụng.
- **Khi sinh viên gửi câu hỏi**, [AiGateway](../backend-java/src/main/java/com/aistudyhub/service/AiGateway.java) gọi `resolve("chat", null)` để xác định tuyến model. `invoke` gửi danh sách đích `runtime` và dữ liệu `input` qua WebClient do [WebClientConfig](../backend-java/src/main/java/com/aistudyhub/config/WebClientConfig.java) tạo.
- **Khi Python nhận yêu cầu**, `routed_request` trong [routed_routes.py](../backend-python/src/api/routed_routes.py) kiểm tra cấu hình, prompt và schema. `_run` thiết lập [routed_client.py](../backend-python/src/llm/routed_client.py) cho yêu cầu hiện tại qua [runtime_ai_config.py](../backend-python/src/core/runtime_ai_config.py) rồi khôi phục ngữ cảnh trong `finally`.

| Hậu tố của /internal/v2/ai/ | Hàm Python được gọi |
|---|---|
| chat, translate | `ask_chatbot`, `translate_query` trong [routes.py](../backend-python/src/api/routes.py) |
| summary, moderation | `summarize_document`, `moderate_document` trong [document_routes.py](../backend-python/src/api/document_routes.py) |
| quiz | `generate_quiz` trong [quiz_routes.py](../backend-python/src/api/quiz_routes.py) |
| test | `_run` gọi `RoutedClient.generate` để thử kết nối. |

**Ba loại khóa có vai trò khác nhau.** JWT xác định người dùng với Java. `PYTHON_INTERNAL_API_KEY` là bí mật dùng chung do người vận hành tạo cho Java và Python, truyền qua header `X-Internal-API-Key`. Khóa của nhà cung cấp AI được cấu hình qua Admin để gọi model. Không ghi toàn bộ `runtime` vào log vì có thể chứa thông tin xác thực.

## 4. Tải tài liệu và tóm tắt nền

[StudentUploadDocumentPage.jsx](../frontend/src/pages/student/StudentUploadDocumentPage.jsx) gọi `documentApi.upload` trong [libraryApi.js](../frontend/src/services/libraryApi.js). Trình duyệt gửi tệp bằng XMLHttpRequest tới `POST /api/documents/upload`. [DocumentController](../backend-java/src/main/java/com/aistudyhub/controller/DocumentController.java) chuyển tệp và thông tin mô tả tới `DocumentService.upload`.

~~~mermaid
flowchart TD
    A[DocumentService.upload] --> B[Chọn nơi lưu và xử lý tệp]
    B --> C[DocumentRepository.save]
    C --> D{Trạng thái SUMMARY_PENDING?}
    D -->|Có| E[Phát DocumentUploadedEvent]
    D -->|Không| F[Hoàn tất giao dịch]
    E --> F
    F --> G[Trả thông tin tài liệu]
    F -. Nếu đã phát sự kiện và commit thành công .-> H[DocumentSummaryJobService]
    H --> I[DocumentService.summarize]
    I --> J[AiGateway gọi tác vụ summary]
~~~

- [StorageSettingsService](../backend-java/src/main/java/com/aistudyhub/service/StorageSettingsService.java) chọn nơi lưu qua `providerForUpload`. PDF dùng `provider()`, các tệp khác dùng `convertedProvider()`. [DocumentConversionService](../backend-java/src/main/java/com/aistudyhub/service/DocumentConversionService.java) thực hiện chuyển đổi sang PDF khi cần. [CloudflareR2StorageService](../backend-java/src/main/java/com/aistudyhub/service/CloudflareR2StorageService.java) xử lý R2, còn nhánh Supabase dùng WebClient trong DocumentService.
- [DocumentRepository](../backend-java/src/main/java/com/aistudyhub/repository/DocumentRepository.java) ghi thông tin tài liệu vào PostgreSQL. DocumentService gọi `ensureAdded` của [UserSubjectService](../backend-java/src/main/java/com/aistudyhub/service/UserSubjectService.java) để gắn môn học với người dùng. Tệp trên kho lưu trữ và bản ghi trong DB là hai nơi cần kiểm tra riêng.
- [DocumentUploadedEvent](../backend-java/src/main/java/com/aistudyhub/event/DocumentUploadedEvent.java) mang ID tài liệu và người dùng. [DocumentSummaryJobService](../backend-java/src/main/java/com/aistudyhub/service/DocumentSummaryJobService.java) nhận sự kiện bằng `@TransactionalEventListener(AFTER_COMMIT)` và chạy `@Async`. Nếu tác vụ nền gặp lỗi, tìm log `Background summary failed` theo ID tài liệu.

**Vì sao đã thấy 100% mà chưa có tóm tắt?** Thanh tiến độ trong libraryApi.js đo việc truyền tệp. Java còn phải xử lý tệp và lưu bản ghi. Tóm tắt có thể hoàn tất sau khi giao diện nhận phản hồi tải lên.

## 5. Tạo đề, lưu tiến độ và nộp bài

[StudentGeneratePracticeTestPage.jsx](../frontend/src/pages/student/StudentGeneratePracticeTestPage.jsx) gọi [practiceTestApi.js](../frontend/src/services/practiceTestApi.js). Các đường dẫn bên dưới đều bắt đầu bằng `/api/practice-tests` và đi qua [PracticeTestController](../backend-java/src/main/java/com/aistudyhub/controller/PracticeTestController.java) tới [PracticeTestService](../backend-java/src/main/java/com/aistudyhub/service/PracticeTestService.java).

| Thao tác | Phương thức Java | Dữ liệu đi đâu? |
|---|---|---|
| POST /generate | `generate` | Kiểm tra hạn mức qua [PlanQuotaService](../backend-java/src/main/java/com/aistudyhub/service/PlanQuotaService.java), lấy văn bản qua `DocumentService.getAiReadableText`, gọi AiGateway với tác vụ quiz. Java lưu đề, câu hỏi và lựa chọn vào AI_QUESTION, QUIZ_TEST và ANSWER_OPTION. |
| PATCH /{id}/progress | `saveProgress` | Ghi tiến độ lượt làm bài để có thể tiếp tục. |
| POST /{id}/submit | `submit` | Java xử lý câu trả lời và điểm, ghi dữ liệu vào TEST_ATTEMPT, USER_ANSWER và TEST_RESULT. |
| GET /attempts/{attemptId}/result | `getResult` | Đọc kết quả theo ID lượt làm bài. |

Khi sửa lỗi điểm số, bắt đầu ở `submit`. Nếu đề sai ngay từ lúc tạo, kiểm tra đầu vào [PythonQuizGenerateRequest](../backend-java/src/main/java/com/aistudyhub/dto/python/PythonQuizGenerateRequest.java), hàm Python `generate_quiz` và đoạn Java lưu đáp án đúng. Phân biệt ID đề với ID lượt làm bài khi truy vấn kết quả.

<a id="tra-cuu"></a>
## 6. Tra cứu các nhóm lớp khác

| Chức năng | Mở lớp nào và xem gì? |
|---|---|
| Cấu hình hệ thống | [AdminSystemSettingsController](../backend-java/src/main/java/com/aistudyhub/controller/AdminSystemSettingsController.java) nhận thao tác quản trị. [SystemConfigService](../backend-java/src/main/java/com/aistudyhub/service/SystemConfigService.java) đọc cấu hình, làm mới cache và che giá trị bí mật khi trả dữ liệu quản trị. |
| Email | [EmailServiceImpl](../backend-java/src/main/java/com/aistudyhub/service/impl/EmailServiceImpl.java) đọc nhóm khóa email.smtp_* từ SystemConfigService để tạo bộ gửi mail. [AuthTokenRepository](../backend-java/src/main/java/com/aistudyhub/repository/AuthTokenRepository.java) lưu token phục vụ các luồng xác thực tài khoản. |
| Thanh toán | [payosService.js](../frontend/src/services/payosService.js) gọi [PaymentController](../backend-java/src/main/java/com/aistudyhub/controller/PaymentController.java) để tạo liên kết hoặc kiểm tra trạng thái. Webhook từ PayOS đi vào `handlePayosWebhook`. Xem [PaymentService](../backend-java/src/main/java/com/aistudyhub/service/PaymentService.java) để theo nghiệp vụ và [PaymentRepository](../backend-java/src/main/java/com/aistudyhub/repository/PaymentRepository.java) để tra giao dịch. |
| Thư viện | [LibraryController](../backend-java/src/main/java/com/aistudyhub/controller/LibraryController.java) và [LibraryService](../backend-java/src/main/java/com/aistudyhub/service/LibraryService.java) tổng hợp dữ liệu thư viện. [LibraryPlacementService](../backend-java/src/main/java/com/aistudyhub/service/LibraryPlacementService.java) xác định môn thuộc học kỳ nào. [SemesterService](../backend-java/src/main/java/com/aistudyhub/service/SemesterService.java) và [SubjectService](../backend-java/src/main/java/com/aistudyhub/service/SubjectService.java) xử lý từng loại dữ liệu. |
| Chia sẻ và kiểm duyệt | Xem `DocumentService.requireReadable` khi kiểm tra quyền đọc, [DocumentShareRepository](../backend-java/src/main/java/com/aistudyhub/repository/DocumentShareRepository.java) khi tra chia sẻ, [AdminDocumentController](../backend-java/src/main/java/com/aistudyhub/controller/AdminDocumentController.java) và [PublicReviewLogRepository](../backend-java/src/main/java/com/aistudyhub/repository/PublicReviewLogRepository.java) khi tra lịch sử duyệt công khai. |
| Thời gian học | [DocumentReadingService](../backend-java/src/main/java/com/aistudyhub/service/DocumentReadingService.java) cộng thời gian đọc theo giây. [StudyTimeService](../backend-java/src/main/java/com/aistudyhub/service/StudyTimeService.java) trả thời gian học theo phút. [UserActivityService](../backend-java/src/main/java/com/aistudyhub/service/UserActivityService.java) phục vụ lịch sử hoạt động. |
| Cấu hình lưu trữ | [StorageSettingsController](../backend-java/src/main/java/com/aistudyhub/controller/StorageSettingsController.java) quản lý lựa chọn kho. StorageSettingsService đọc STORAGE_SETTINGS. Thông số Supabase, R2, SMTP và PayOS được quản lý trong DB. Một số lớp vẫn hỗ trợ giá trị dự phòng từ cấu hình Spring. |

## 7. Cách tự lần theo một lỗi

1. Mở **DevTools → Network**, thực hiện đúng một thao tác. Ghi lại phương thức HTTP, đường dẫn, mã phản hồi và ID liên quan. Tránh sao chép token hoặc khóa bí mật.
2. Tìm phần cuối đường dẫn trong [frontend/src/services](../frontend/src/services) và [controller Java](../backend-java/src/main/java/com/aistudyhub/controller). Đặt breakpoint ở hàm controller, sau đó bước vào service.
3. Nếu không vào controller, kiểm tra URL trong Network, proxy Vite và bộ lọc xác thực. Nếu vào service nhưng không tới Python, xem các nhánh trả sớm, cache và kiểm tra hạn mức.
4. Nếu Java đã gọi Python, xem mã phản hồi **của chặng nội bộ**. Khi Python đã đặt khóa, header sai hoặc thiếu dẫn tới 401. Khóa Python để trống khiến tuyến nội bộ trả 503. Với 422, đối chiếu DTO Java với [schema Python](../backend-python/src/schemas) và kiểm tra `custom_prompt`.
5. Nếu API trả đúng dữ liệu nhưng trang hiển thị sai, quay lại hàm gọi API và nơi trang React cập nhật state. Với tác vụ nền, theo tiếp ID tài liệu trong log sau khi HTTP đã kết thúc.
