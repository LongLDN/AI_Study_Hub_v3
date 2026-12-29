# AI Study Hub · Nghiệp vụ quản trị viên

[README](../README.md) · [Luồng học tập và thanh toán](NGHIEP_VU_STUDENT.md) · [Schema PostgreSQL](../database/schema.sql)

Quản trị viên vận hành thư viện, kiểm duyệt nội dung, quản lý tài khoản và gói dịch vụ, cấu hình các tích hợp. Tài liệu này lần theo thao tác từ trang React đến nơi đọc hoặc ghi dữ liệu.

| Công việc | Màn hình |
| --- | --- |
| [Theo dõi hoạt động và quản lý tài khoản](#users) | `/admin/dashboard`, `/admin/users` |
| [Tổ chức thư viện](#library) | `/admin/majors`, `/admin/library` |
| [Duyệt tài liệu và xử lý thùng rác](#documents) | `/admin/documents` |
| [Sửa đề và xử lý báo cáo](#quiz) | `/admin/practice-tests`, `/admin/question-review` |
| [Đối soát thanh toán và đổi phiên bản gói](#plans) | `/admin/payments`, `/admin/plans` |
| [Cấu hình mô hình, tác vụ và xem hội thoại](#ai) | `/admin/ai-config/:section` |
| [Chọn kho tệp, cấu hình hệ thống và thông báo](#settings) | `/admin/storage`, `/admin/settings` |

## Điểm vào và phân quyền

[AppRouter](../frontend/src/routes/AppRouter.jsx) chuyển `/admin` đến `/admin/dashboard`. Các [trang React](../frontend/src/pages/admin) gọi [adminService.js](../frontend/src/services/adminService.js). Dịch vụ đọc token từ localStorage. [SecurityConfig](../backend-java/src/main/java/com/aistudyhub/config/SecurityConfig.java) yêu cầu vai trò ADMIN trên nhóm API quản trị, với ngoại lệ khai báo riêng cho callback Google của kho tệp.

**Quy ước** — Các đường dẫn HTTP dưới đây có tiền tố `/api/admin`, trừ khi đã ghi đầy đủ `/api/...`. [AdminController](../backend-java/src/main/java/com/aistudyhub/controller/AdminController.java) thực hiện nhiều truy vấn trực tiếp bằng JDBC. Các nghiệp vụ có service riêng được ghi rõ trong từng sơ đồ.

```mermaid
flowchart TD
    F[Trang quản trị React] --> A[adminService.js]
    A --> B{Spring Security cho API quản trị}
    B -->|Thiếu xác thực hoặc quyền| R[Từ chối yêu cầu]
    B -->|Đủ quyền| C[Controller]
    C -->|Truy vấn trực tiếp| D[(PostgreSQL)]
    C -->|Qua service| S[Service nghiệp vụ]
    S --> D
    S --> X[FastAPI hoặc dịch vụ tích hợp]
```

<a id="users"></a>
## 1. Theo dõi hoạt động và quản lý tài khoản

### Đọc số liệu

`AdminDashboardPage → getDashboard → GET /dashboard → AdminController.dashboard` trả về các nhóm chỉ số. Khi số liệu chênh lệch, kiểm tra điều kiện tính trước khi đối chiếu từng bản ghi.

| Chỉ số | Nguồn và cách tính |
| --- | --- |
| Người dùng mới | Đếm `"user".created_at` trong 30 ngày gần nhất. Tên trường `newUsersThisMonth` có thể khiến người đọc hiểu nhầm là tháng dương lịch. |
| Doanh thu | Cộng `payment_history.amount` có `payment_status = 'Success'`. Ghép `user_subscription` và `subscription_plan` để chia theo gói. |
| Tài liệu | Tổng dung lượng tính từ `document_size / 1048576`. Phân loại tài liệu công khai và chờ duyệt theo `visibility_status`. |

### Thay đổi tài khoản

```mermaid
sequenceDiagram
    participant F as AdminUserManagementPage
    participant A as adminService
    participant C as AdminController
    participant D as PostgreSQL
    F->>A: getUsers với từ khóa
    A->>C: GET /users
    C->>D: Tra tài khoản, vai trò và gói
    C-->>F: Danh sách phù hợp
    F->>A: updateUser với hồ sơ đầy đủ
    A->>C: PUT /users/{id}
    C->>D: ensureRole và ensurePlan
    C->>D: UPDATE user theo user_id
    alt Không tìm thấy tài khoản
        C-->>F: 404
    else Đã cập nhật
        C->>D: upsertSubscription ghi user_subscription
        C->>D: userById đọc lại hồ sơ
        C-->>F: Tài khoản sau thay đổi
    end
```

- Tạo mới qua `createUser → POST /users`. Khi sửa, gửi cả tên, email, vai trò, trạng thái và gói. Nếu bỏ qua các trường tương ứng, `updateUser` dùng giá trị mặc định Student, Active và Basic.
- Vai trò điều khiển quyền quản trị. Gói dịch vụ điều khiển hạn mức học tập. Sau khi đổi gói cần kiểm tra cả hồ sơ lẫn thuê bao.
- `deleteUser → DELETE /users/{id}` thực hiện xóa dữ liệu liên quan trong giao dịch. Nếu chỉ cần thay đổi trạng thái tài khoản, dùng luồng cập nhật.

<a id="library"></a>
## 2. Tổ chức ngành, học kỳ và môn học

`AdminMajorManagementPage` quản lý ngành. `AdminLibraryManagementPage` mở danh sách học kỳ, môn học và tài liệu. Trong API, `courses` tương ứng với bảng `subject`.

```mermaid
flowchart TD
    A[Chọn ngành] --> B["GET /majors/{id}/semesters"]
    B --> C[(major và semester)]
    C --> D["getLibraryCourses → GET /library/semesters/{id}/courses"]
    D --> E[(subject và semester_subject)]
    E --> F["GET /library/courses/{id}/documents"]
    F --> G[(document)]
    E --> H["saveLibraryPlacement → PUT /library/placements/{id}"]
    H --> I[LibraryPlacementController → LibraryPlacementService]
    I --> K[(library_placement)]
```

| Thao tác | API và ảnh hưởng |
| --- | --- |
| Tạo hoặc sửa ngành | `POST /majors`, `PUT /majors/{id}` ghi `major`. |
| Tạo hoặc sửa học kỳ | `POST /library/semesters`, `PUT /library/semesters/{id}` ghi `semester`. |
| Tạo hoặc sửa môn | `POST /library/semesters/{id}/courses`, `PUT /library/courses/{id}` quản lý môn và liên kết học kỳ. |
| Điều chỉnh vị trí hiển thị | [LibraryPlacementService](../backend-java/src/main/java/com/aistudyhub/service/LibraryPlacementService.java) tổng hợp liên kết học kỳ, chương trình học và vị trí tùy chỉnh. Khi bỏ tùy chỉnh, bản ghi `library_placement` của môn được xóa. |

**Khi xóa môn**, `AdminController.deleteCourse` kiểm tra tham chiếu từ `curriculum_subject` và `study_adjustment`, rồi đếm tài liệu. Nếu môn còn tài liệu và `deleteDocuments=false`, yêu cầu bị chặn. Giá trị `true` cho phép xử lý cả tài liệu liên quan, nhưng vẫn phải qua kiểm tra chương trình học. Khi xóa học kỳ, mã còn xử lý việc chuyển môn dùng chung sang học kỳ khác.

<a id="documents"></a>
## 3. Duyệt tài liệu và xử lý thùng rác

Ví dụ một tài liệu đạt 65 điểm kiểm duyệt AI sẽ chờ người duyệt. Quản trị viên xem nội dung, lý do AI đưa ra và quyết định cho phép công khai hoặc trả về riêng tư.

```mermaid
sequenceDiagram
    participant F as AdminDocumentManagementPage
    participant A as adminService
    participant C as AdminController
    participant D as PostgreSQL
    F->>A: getDocuments
    A->>C: GET /document-management
    C->>D: Đọc document và lần duyệt gần nhất trong public_review_log
    C-->>F: Tài liệu, trạng thái, điểm và lý do
    F->>A: updateDocumentStatus với id, status, rejectReason
    A->>C: PUT /document-management/{id}/status
    C->>D: Cập nhật document.visibility_status
    opt Quyết định duyệt mới
        C->>D: Ghi public_review_log
    end
    C-->>F: Bản ghi sau cập nhật
```

| Trạng thái gửi từ giao diện | Trạng thái lưu | Kết quả |
| --- | --- | --- |
| Approved | PUBLIC | Tài liệu được công khai |
| Rejected | PRIVATE | Tài liệu trở về riêng tư, có thể tra lý do từ chối |
| Pending | PENDING_REVIEW | Tài liệu chờ quyết định |

[AdminDocumentController](../backend-java/src/main/java/com/aistudyhub/controller/AdminDocumentController.java) còn cung cấp `GET /documents/pending`, `POST /documents/{id}/approve` và `POST /documents/{id}/reject`. Các thao tác duyệt này đi qua [DocumentService](../backend-java/src/main/java/com/aistudyhub/service/DocumentService.java) và yêu cầu trạng thái đang chờ. Chúng là đường gọi riêng với thao tác đổi trạng thái trên trang quản lý.

### Xóa và khôi phục

1. `DELETE /document-management/{id}` tìm tài liệu chưa bị xóa, tạo thông báo cho chủ sở hữu trong `announcement` và `user_announcement`, đưa tài liệu vào thùng rác.
2. Admin mở `GET /documents/trash` và xem trước bằng `GET /documents/trash/{id}/preview`.
3. `POST /documents/trash/{id}/restore` kiểm tra hạn mức dung lượng của chủ tài liệu. Nếu khôi phục thất bại do thiếu dung lượng, kiểm tra gói và mức sử dụng của chủ sở hữu.
4. `DELETE /documents/trash/{id}` xóa vĩnh viễn. Thao tác này kết thúc khả năng khôi phục từ thùng rác.

<a id="quiz"></a>
## 4. Sửa đề luyện tập và xử lý báo cáo

**Ví dụ** — Sinh viên báo đáp án đúng của câu 3 bị đặt sai. Admin cần sửa đáp án trong đề, kiểm tra lại câu hỏi rồi mới đóng báo cáo. Hai màn hình ghi vào hai nhóm bảng khác nhau.

```mermaid
flowchart TD
    F[AdminQuestionReviewQueuePage] --> A["GET /practice-review-queue"]
    A --> B[(report)]
    B --> C{Cần sửa nội dung đề?}
    C -->|Có| D[AdminPracticeTestManagementPage]
    D --> E["GET /practice-tests/{id}/questions"]
    E --> G["PUT /practice-tests/{testId}/questions/{quizId}"]
    G --> H{Có lựa chọn và correctIndex hợp lệ?}
    H -->|Không| I[Trả 400 để sửa dữ liệu]
    H -->|Có| J[(quiz_test và answer_option)]
    J --> K[Kiểm tra lại đáp án]
    K --> L["PUT /practice-review-queue/{queueId}/resolve"]
    C -->|Chỉ cần kết luận| L
    L --> M[(Cập nhật report.status)]
```

- `getPracticeTests → GET /practice-tests` tra danh sách đề. `ai_question` chứa thông tin cấp đề, `quiz_test` chứa từng câu, `answer_option` chứa các lựa chọn.
- `updatePracticeTestQuestion → AdminController.updatePracticeQuestion` yêu cầu nội dung câu hỏi, danh sách lựa chọn và chỉ số đáp án đúng từ 0 đến số lựa chọn trừ 1.
- `updatePracticeReviewQueueItem → PUT /practice-review-queue/{queueId}` sửa `report.reason`, `description` và đặt trạng thái `Edited`. `resolveReview` cập nhật trạng thái báo cáo, mặc định `Approved` nếu thiếu trạng thái. Cả hai thao tác này đều không sửa đáp án trong đề.

<a id="plans"></a>
## 5. Đối soát thanh toán và quản lý phiên bản gói

### Đọc thuê bao và khoản thu

`AdminPaymentManagementPage → getPayments → GET /payments → AdminController.payments` ghép tài khoản, thuê bao, gói, phiên bản và lịch sử thanh toán. Nếu thiếu khoản thanh toán, trường số tiền có thể lấy giá phiên bản, ngày có thể lấy ngày bắt đầu thuê bao. Vì vậy, khi xác nhận doanh thu, cần đối chiếu `payment_history.payment_status` và mã giao dịch. Xem thêm [luồng xác nhận payOS](NGHIEP_VU_STUDENT.md).

### Phát hành phiên bản mới

Ví dụ gói Pro tăng dung lượng từ kỳ sau. Admin xem nhóm đang sử dụng, tạo phiên bản mới và chọn thời điểm áp dụng. [PlanVersionController](../backend-java/src/main/java/com/aistudyhub/controller/PlanVersionController.java) lưu chính sách và cập nhật thuê bao theo từng nhóm.

```mermaid
sequenceDiagram
    participant F as AdminPlanManagementPage
    participant A as adminService
    participant C as PlanVersionController
    participant D as PostgreSQL
    F->>A: getPlanAudiences
    A->>C: GET /plans/{planId}/audiences
    C->>D: Phân nhóm thuê bao theo trạng thái và ngày hết hạn
    C-->>F: Nhóm chịu ảnh hưởng
    F->>A: updatePaymentPlan
    A->>C: POST /plans/{plan}/versions
    C->>D: Đóng phiên bản cũ và tạo subscription_plan_version
    C->>D: Lưu plan_version_policy
    alt NOW cho thuê bao hiện tại
        C->>D: Đổi user_subscription.version_id và ghi plan_version_migration_log
    else AFTER_EXPIRY
        C->>D: Ghi next_version_id và version_switch_on sau ngày hết hạn
    else SIGNUP cho đăng ký mới
        C->>D: Áp dụng chính sách cho người mới
    end
    C-->>F: Trả thông tin phiên bản
```

- `POST /plans` tạo gói. `PUT /plans/starter/{planId}` chọn gói ban đầu trong `signup_plan`.
- `NOW` và `AFTER_EXPIRY` không thể cùng áp dụng cho nhóm hiện tại. [PaymentService.applyDuePlanVersions](../backend-java/src/main/java/com/aistudyhub/service/PaymentService.java) xử lý phiên bản đến hạn và ghi lịch sử chuyển đổi.
- Khi chuyển một số thuê bao, xem `GET /plans/versions/{versionId}/subscribers` rồi gửi danh sách mã thuê bao qua `POST /plans/versions/{versionId}/migrate`. Kiểm tra phiên bản cũ, mới và người thực hiện trong `plan_version_migration_log`.
- `PATCH /plans/subscriptions/{subscriptionId}/renewal-policy` thay đổi chính sách gia hạn của một thuê bao.

<a id="ai"></a>
## 6. Quản lý mô hình AI, tác vụ và lịch sử chat

Trong `AdminAiConfigPage`, admin khai báo mô hình, kiểm tra kết nối rồi chọn mô hình cho từng tác vụ. Các đường gọi dưới đây qua [AiRoutingController](../backend-java/src/main/java/com/aistudyhub/controller/AiRoutingController.java), [AiRoutingService](../backend-java/src/main/java/com/aistudyhub/service/AiRoutingService.java) và [AiRoutingStore](../backend-java/src/main/java/com/aistudyhub/service/AiRoutingStore.java).

```mermaid
sequenceDiagram
    participant F as AdminAiConfigPage
    participant C as AiRoutingController
    participant S as AiRoutingService
    participant D as PostgreSQL
    participant P as FastAPI
    F->>C: GET /ai-routing/models
    C->>S: Đọc cấu hình hiện hành
    S->>D: Đọc ai_provider_config và revision
    S-->>F: Cấu hình và phiên bản đang dùng
    F->>C: POST /ai-routing/models/validate
    C->>S: Kiểm tra bản nháp
    F->>C: POST /ai-routing/models/test
    C->>S: Thử mô hình
    S->>P: AiGateway gọi tác vụ test
    P-->>F: Kết quả qua Java
    F->>C: PUT /ai-routing/models hoặc /ai-routing/tasks
    C->>S: Kiểm tra revision và cấu hình
    alt Phiên bản đã thay đổi
        S-->>F: Từ chối ghi, cần tải lại
    else Hợp lệ
        S->>D: AiRoutingStore.publish ghi config_json, encrypted_keys và revision
        S-->>F: Cấu hình đã lưu
    end
```

**Sau khi lưu**, kiểm tra `GET /ai-routing/tasks` và thử đúng nghiệp vụ cần dùng. [AiGateway](../backend-java/src/main/java/com/aistudyhub/service/AiGateway.java) chuyển yêu cầu đến [FastAPI](../backend-python/src/api/routed_routes.py) qua `/internal/v2/ai/{task}`, chẳng hạn `summary`, `chat`, `quiz` hoặc `moderation`. Thử kết nối thành công chưa xác nhận rằng tác vụ đã được gán đúng mô hình.

**Lịch sử hội thoại** — Tại `/admin/ai-config/chat`, `AdminConversationHistoryPage` gọi `GET /conversations` rồi `GET /conversations/{sessionId}`. `AdminController` đọc `chat_session` và `chat_message`. Màn hình này phục vụ tra cứu ở chế độ chỉ đọc.

<a id="settings"></a>
## 7. Kho lưu trữ, cấu hình hệ thống và thông báo

```mermaid
flowchart TD
    A[AdminStoragePage] --> B["GET hoặc PUT /storage-settings"]
    B --> C[StorageSettingsController → StorageSettingsService]
    C --> D[(storage_settings)]
    C --> E[(document để tính dung lượng)]
    F[AdminSettingsPage] --> G["PUT /system-settings/{category}"]
    G --> H[AdminSystemSettingsController → SystemConfigService]
    H --> I[(system_config hoặc prompt)]
    F --> J["POST /notifications"]
    J --> K[NotificationController]
    K --> L[(announcement)]
    K --> M[(user_announcement)]
```

### Chọn nơi ghi tệp

`getStorageSettings` và `saveStorageSettings` đi qua [StorageSettingsService](../backend-java/src/main/java/com/aistudyhub/service/StorageSettingsService.java). Trường `provider` xác định kho mặc định. `converted_provider` dùng cho tệp chuyển đổi và có thể lấy giá trị mặc định khi chưa đặt riêng. `GET /storage-settings/usage` trả số liệu sử dụng. Đổi cấu hình ảnh hưởng đến lựa chọn kho khi tải lên, không tự di chuyển các tệp cũ.

### Thử kết nối và lưu cấu hình

| Mục đích | API | Điểm cần kiểm tra |
| --- | --- | --- |
| Đọc cấu hình | `GET /system-settings/{category}` | Đúng nhóm cần sửa |
| Thử dịch vụ | `POST /system-settings/{category}/test` | Có các endpoint cho email, payos, supabase, cloudflare và prompts |
| Lưu | `PUT /system-settings/{category}` | [SystemConfigService](../backend-java/src/main/java/com/aistudyhub/service/SystemConfigService.java) ghi cấu hình chung vào `system_config`, nội dung hướng dẫn AI vào `prompt` |
| Đặt lại | `POST /system-settings/{category}/reset` | Kiểm tra phạm vi nhóm trước khi thay thế cấu hình tùy chỉnh |

### Phát thông báo

1. `AdminSettingsPage → sendNotification → POST /notifications`. [NotificationController](../backend-java/src/main/java/com/aistudyhub/controller/NotificationController.java) lưu nội dung vào `announcement`, xác định nhóm nhận và tạo liên kết trong `user_announcement`.
2. Admin xem danh sách bằng `GET /notifications`, sửa bằng `PUT /notifications/{announcementId}` hoặc xóa bằng `DELETE /notifications/{announcementId}`.
3. Người nhận gọi **`GET /api/notifications`** ở phía sinh viên. `PATCH /api/notifications/{announcementId}/read` đánh dấu đã đọc cho người nhận, còn `PATCH /api/notifications/read-all` xử lý toàn bộ thông báo của họ.

## 8. Kịch bản kiểm tra nghiệp vụ

Các tình huống sau là kết quả mong đợi khi kiểm thử trên dữ liệu mẫu.

| Tình huống | Kết quả cần đối chiếu |
| --- | --- |
| Sinh viên gọi API dashboard | Yêu cầu bị từ chối trước khi trả số liệu quản trị. |
| Sửa tên người dùng và giữ nguyên vai trò, gói | Đọc lại tài khoản thấy tên mới, vai trò và thuê bao giữ nguyên. |
| Xóa môn có tài liệu với tùy chọn mặc định | Yêu cầu bị chặn và tài liệu vẫn còn. |
| Từ chối tài liệu đang chờ | Tài liệu về PRIVATE và nhật ký phản ánh quyết định. |
| Chỉ sửa báo cáo câu hỏi | Báo cáo chuyển Edited, đáp án gốc giữ nguyên. |
| Lên lịch đổi gói khi hết hạn | Phiên bản hiện tại vẫn có hiệu lực, phiên bản kế tiếp và ngày chuyển đã được lưu. |
| Hai admin cùng sửa một phiên bản cấu hình AI | Sau khi người thứ nhất lưu, bản nháp cũ của người thứ hai bị từ chối. |
| Đổi nơi lưu tệp chuyển đổi | Tệp Office mới sau chuyển đổi dùng kho đã chọn, tài liệu cũ vẫn mở được. |
| Hai tài khoản cùng nhận một thông báo | Một người đánh dấu đã đọc không làm thay đổi trạng thái của người kia. |
