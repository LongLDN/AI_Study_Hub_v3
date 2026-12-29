package com.aistudyhub.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {
    private final NamedParameterJdbcTemplate jdbc;
    private final com.aistudyhub.security.CurrentUser currentUser;

    @GetMapping("/dashboard")
    public Map<String, Object> dashboard() {
        Map<String, Object> users = one("""
            SELECT COUNT(*) AS \"totalUsers\",
                   COALESCE(SUM(CASE WHEN created_at >= (LOCALTIMESTAMP - interval '30 days') THEN 1 ELSE 0 END), 0) AS \"newUsersThisMonth\"
            FROM \"user\"
            """, Map.of());
        Map<String, Object> revenue = one("""
            SELECT COALESCE(SUM(CASE WHEN ph.payment_status = 'Success' THEN ph.amount ELSE 0 END), 0) AS \"totalRevenue\",
                   COALESCE(SUM(CASE WHEN ph.payment_status = 'Success' AND UPPER(sp.plan_name) = 'PLUS' THEN ph.amount ELSE 0 END), 0) AS \"plusRevenue\",
                   COALESCE(SUM(CASE WHEN ph.payment_status = 'Success' AND UPPER(sp.plan_name) = 'PRO' THEN ph.amount ELSE 0 END), 0) AS \"proRevenue\"
            FROM PAYMENT_HISTORY ph
            JOIN USER_SUBSCRIPTION us ON us.subscription_id = ph.subscription_id
            JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = us.plan_id
            """, Map.of());
        Map<String, Object> documents = one("""
            SELECT COUNT(*) AS \"totalDocuments\",
                   COALESCE(SUM(CAST(document_size AS DECIMAL(18,2)) / 1048576), 0) AS \"totalSizeMb\",
                   COALESCE(SUM(CASE WHEN visibility_status = 'PUBLIC' THEN 1 ELSE 0 END), 0) AS \"approvedDocuments\",
                   COALESCE(SUM(CASE WHEN visibility_status = 'PENDING_REVIEW' THEN 1 ELSE 0 END), 0) AS \"pendingDocuments\"
            FROM DOCUMENT
            """, Map.of());
        Map<String, Object> tests = one("SELECT COUNT(*) AS \"totalPracticeTests\" FROM AI_QUESTION", Map.of());
        Map<String, Object> reviews = one("SELECT COUNT(*) AS \"pendingReviews\" FROM REPORT WHERE status IN ('Pending', 'Edited')", Map.of());

        List<Map<String, Object>> planDistribution = jdbc.queryForList("""
            WITH latest_subscription AS (
              SELECT us.user_id, sp.plan_name,
                     ROW_NUMBER() OVER (PARTITION BY us.user_id ORDER BY us.end_date DESC, us.subscription_id DESC) AS rn
              FROM USER_SUBSCRIPTION us
              JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = us.plan_id
              WHERE us.status = 'Active' AND us.start_date <= CAST(LOCALTIMESTAMP AS DATE)
                AND (us.end_date IS NULL OR us.end_date >= CAST(LOCALTIMESTAMP AS DATE))
            )
            SELECT COALESCE(ls.plan_name, 'Basic') AS \"plan\", COUNT(*) AS total
            FROM \"user\" u
            LEFT JOIN latest_subscription ls ON ls.user_id = u.user_id AND ls.rn = 1
            GROUP BY COALESCE(ls.plan_name, 'Basic')
            """, Map.of()).stream().map(row -> {
            long totalUsers = number(users.get("totalUsers")).longValue();
            long total = number(row.get("total")).longValue();
            Map<String, Object> mapped = new LinkedHashMap<>();
            mapped.put("plan", row.get("plan"));
            mapped.put("total", total);
            mapped.put("percent", totalUsers == 0 ? 0 : Math.round((total * 100.0) / totalUsers));
            return mapped;
        }).toList();

        List<Map<String, Object>> recentDocuments = jdbc.queryForList("""
            SELECT d.title, u.full_name AS \"user\", to_char(d.uploaded_at, 'YYYY-MM-DD HH24:MI:SS') AS \"time\", d.status
            FROM DOCUMENT d
            JOIN \"user\" u ON u.user_id = d.user_id
            ORDER BY d.document_id DESC LIMIT 5
            """, Map.of());
        List<Map<String, Object>> uploadActivity = jdbc.queryForList("""
            WITH RECURSIVE days AS (
                SELECT CAST((CURRENT_DATE - 29) AS date) AS upload_date
                UNION ALL
                SELECT upload_date + 1
                FROM days
                WHERE upload_date < CAST(LOCALTIMESTAMP AS date)
            ),
            daily_uploads AS (
                SELECT
                    CAST(uploaded_at AS date) AS upload_date,
                    COUNT(*) AS uploads,
                    COALESCE(SUM(CAST(COALESCE(document_size, 0) AS BIGINT)), 0) AS \"totalBytes\"
                FROM DOCUMENT
                WHERE uploaded_at >= (CURRENT_DATE - 29)
                GROUP BY CAST(uploaded_at AS date)
            )
            SELECT
                to_char(d.upload_date, 'YYYY-MM-DD') AS \"date\",
                to_char(d.upload_date, 'DD/MM') AS \"label\",
                COALESCE(u.uploads, 0) AS uploads,
                COALESCE(u.\"totalBytes\", 0) AS \"totalBytes\"
            FROM days d
            LEFT JOIN daily_uploads u ON u.upload_date = d.upload_date
            ORDER BY d.upload_date

            """, Map.of());

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.putAll(users);
        stats.putAll(revenue);
        stats.putAll(documents);
        stats.putAll(tests);
        stats.putAll(reviews);
        return Map.of(
                "stats", stats,
                "planDistribution", planDistribution,
                "recentDocuments", recentDocuments,
                "uploadActivity", uploadActivity
        );
    }

    @GetMapping("/conversations")
    public List<Map<String, Object>> conversations() {
        return jdbc.queryForList("""
            SELECT
                   cs.session_id AS id,
                   cs.session_title AS title,
                   cs.user_id AS \"userId\",
                   u.full_name AS \"userName\",
                   u.email AS \"userEmail\",
                   COUNT(cm.message_id) AS \"messageCount\",
                   COALESCE(MAX(cm.created_at), cs.updated_at, cs.created_at) AS \"updatedAt\",
                   COALESCE(NULLIF(last_msg.message_content, ''), cs.session_title) AS preview
            FROM CHAT_SESSION cs
            JOIN \"user\" u ON u.user_id = cs.user_id
            LEFT JOIN CHAT_MESSAGE cm ON cm.session_id = cs.session_id
            LEFT JOIN LATERAL (
                SELECT message_content
                FROM CHAT_MESSAGE
                WHERE session_id = cs.session_id
                ORDER BY created_at DESC, message_id DESC LIMIT 1
            ) last_msg ON TRUE
            GROUP BY cs.session_id, cs.session_title, cs.user_id, u.full_name, u.email,
                     cs.updated_at, cs.created_at, last_msg.message_content
            ORDER BY COALESCE(MAX(cm.created_at), cs.updated_at, cs.created_at) DESC,
                     cs.session_id DESC LIMIT 200
            """, Map.of());
    }

    @GetMapping("/conversations/{sessionId}")
    public Map<String, Object> conversation(@PathVariable Integer sessionId) {
        List<Map<String, Object>> sessions = jdbc.queryForList("""
            SELECT cs.session_id AS id,
                   cs.session_title AS title,
                   cs.user_id AS \"userId\",
                   u.full_name AS \"userName\",
                   u.email AS \"userEmail\",
                   cs.created_at AS \"createdAt\",
                   cs.updated_at AS \"updatedAt\"
            FROM CHAT_SESSION cs
            JOIN \"user\" u ON u.user_id = cs.user_id
            WHERE cs.session_id = :sessionId
            """, Map.of("sessionId", sessionId));
        if (sessions.isEmpty()) throw notFound("Conversation not found");

        List<Map<String, Object>> messages = jdbc.queryForList("""
            SELECT message_id AS id,
                   session_type AS \"role\",
                   message_content AS content,
                   created_at AS \"createdAt\",
                   sources_json AS sources
            FROM CHAT_MESSAGE
            WHERE session_id = :sessionId
            ORDER BY created_at, message_id
            """, Map.of("sessionId", sessionId));

        Map<String, Object> result = new LinkedHashMap<>(sessions.get(0));
        result.put("messages", messages);
        result.put("readOnly", true);
        return result;
    }

    @GetMapping("/users")
    public List<Map<String, Object>> users(@RequestParam(required = false, defaultValue = "") String q) {
        MapSqlParameterSource params = new MapSqlParameterSource("search", "%" + q.toLowerCase() + "%");
        String where = q.isBlank() ? "" : "WHERE LOWER(u.full_name) LIKE :search OR LOWER(u.email) LIKE :search OR LOWER(r.role_name) LIKE :search OR LOWER(COALESCE(ls.plan_name, 'Basic')) LIKE :search";
        return jdbc.queryForList("""
            WITH latest_subscription AS (
              SELECT us.user_id, sp.plan_name,
                     ROW_NUMBER() OVER (PARTITION BY us.user_id ORDER BY us.end_date DESC, us.subscription_id DESC) AS rn
              FROM USER_SUBSCRIPTION us
              JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = us.plan_id
            )
            SELECT u.user_id AS id, u.full_name AS name, u.email, r.role_name AS role,
                   COALESCE(ls.plan_name, 'Basic') AS \"plan\",
                   (SELECT COUNT(*) FROM USER_SUBJECT usj WHERE usj.user_id = u.user_id) AS folders,
                   (SELECT COUNT(*) FROM TEST_ATTEMPT ta WHERE ta.user_id = u.user_id) AS tests,
                   CASE WHEN u.avatar_url IS NULL OR u.avatar_url = '' THEN 'initials' ELSE 'logo' END AS type,
                   UPPER(LEFT(REPLACE(u.full_name, ' ', ''), 2)) AS initials,
                   '#DBEAFE' AS color, '#1D4ED8' AS \"textColor\", 'Not set' AS location,
                   COALESCE(to_char(u.last_login, 'YYYY-MM-DD HH24:MI:SS'), 'Never') AS \"lastLogin\",
                   'No activity yet.' AS \"latestAction\", 'Just now' AS \"actionTime\", u.status
            FROM \"user\" u
            JOIN ROLE r ON r.role_id = u.role_id
            LEFT JOIN latest_subscription ls ON ls.user_id = u.user_id AND ls.rn = 1
            """ + where + " ORDER BY u.user_id DESC", params);
    }

    @PostMapping("/users")
    public ResponseEntity<Map<String, Object>> createUser(@RequestBody Map<String, Object> body) {
        String name = required(body, "name");
        String email = required(body, "email").toLowerCase();
        String role = str(body, "role", "Student");
        String plan = str(body, "plan", "");
        if (plan.isBlank()) {
            plan = jdbc.queryForObject("SELECT sp.plan_name FROM SIGNUP_PLAN cfg JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id=cfg.plan_id",
                    Map.of(), String.class);
        }
        ensureRole(role);
        ensurePlan(plan);
        Integer id = jdbc.queryForObject("""
            INSERT INTO \"user\" (role_id, full_name, email, password_hash, avatar_url, status, created_at, updated_at)
            VALUES ((SELECT role_id FROM ROLE WHERE role_name = :role), :name, :email, 'admin-created-user', NULL, :status, LOCALTIMESTAMP, NULL) RETURNING user_id
            """, params("role", role).addValue("name", name).addValue("email", email).addValue("status", str(body, "status", "Active")), Integer.class);
        upsertSubscription(id, plan);
        return ResponseEntity.status(HttpStatus.CREATED).body(userById(id));
    }

    @PutMapping("/users/{id}")
    public Map<String, Object> updateUser(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        String role = str(body, "role", "Student");
        String plan = str(body, "plan", "Basic");
        ensureRole(role);
        ensurePlan(plan);
        int rows = jdbc.update("""
            UPDATE \"user\"
            SET role_id = (SELECT role_id FROM ROLE WHERE role_name = :role),
                full_name = :name,
                email = :email,
                status = :status,
                updated_at = LOCALTIMESTAMP
            WHERE user_id = :id
            """, params("id", id).addValue("role", role).addValue("name", required(body, "name")).addValue("email", required(body, "email")).addValue("status", str(body, "status", "Active")));
        if (rows == 0) throw notFound("User not found.");
        upsertSubscription(id, plan);
        return userById(id);
    }

    @DeleteMapping("/users/{id}")
    @Transactional
    public ResponseEntity<Void> deleteUser(@PathVariable Integer id) {
        MapSqlParameterSource p = new MapSqlParameterSource("id", id);
        Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM \"user\" WHERE user_id = :id", p, Integer.class);
        if (exists == null || exists == 0) throw notFound("User not found.");

        deleteByUser("""
            DELETE FROM CHAT_MESSAGE
            WHERE session_id IN (SELECT session_id FROM CHAT_SESSION WHERE user_id = :id)
            """, p);
        deleteByUser("""
            DELETE FROM STUDY_ACTIVITY
            WHERE user_id = :id
               OR session_id IN (SELECT session_id FROM CHAT_SESSION WHERE user_id = :id)
               OR document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)
               OR summary_id IN (SELECT summary_id FROM AI_SUMMARY WHERE user_id = :id OR document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id))
            """, p);
        deleteByUser("DELETE FROM CHAT_SESSION WHERE user_id = :id OR document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)", p);

        deleteByUser("""
            DELETE FROM USER_ANSWER
            WHERE attempt_id IN (SELECT attempt_id FROM TEST_ATTEMPT WHERE user_id = :id)
            """, p);
        deleteByUser("""
            DELETE FROM TEST_RESULT
            WHERE attempt_id IN (SELECT attempt_id FROM TEST_ATTEMPT WHERE user_id = :id)
            """, p);
        deleteByUser("DELETE FROM TEST_ATTEMPT WHERE user_id = :id", p);

        deleteByUser("""
            DELETE FROM QUIZ_TEST
            WHERE question_id IN (SELECT question_id FROM AI_QUESTION WHERE document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id))
            """, p);
        deleteByUser("DELETE FROM AI_QUESTION WHERE document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)", p);
        deleteByUser("DELETE FROM AI_SUGGESTION WHERE document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)", p);
        deleteByUser("DELETE FROM COMMENT WHERE user_id = :id OR document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)", p);
        deleteByUser("DELETE FROM REPORT WHERE user_id = :id OR document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)", p);
        deleteByUser("DELETE FROM DOCUMENT_SHARE WHERE user_id = :id OR document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)", p);
        deleteByUser("DELETE FROM AI_SUMMARY WHERE user_id = :id OR document_id IN (SELECT document_id FROM DOCUMENT WHERE user_id = :id)", p);
        deleteByUser("DELETE FROM DOCUMENT WHERE user_id = :id", p);

        deleteByUser("""
            DELETE FROM PAYMENT_HISTORY
            WHERE subscription_id IN (SELECT subscription_id FROM USER_SUBSCRIPTION WHERE user_id = :id)
            """, p);
        deleteByUser("DELETE FROM USER_SUBSCRIPTION WHERE user_id = :id", p);
        deleteByUser("DELETE FROM PAYMENT WHERE user_id = :id", p);
        deleteByUser("DELETE FROM USER_ANNOUNCEMENT WHERE user_id = :id OR announcement_id IN (SELECT announcement_id FROM ANNOUNCEMENT WHERE user_id = :id)", p);
        deleteByUser("DELETE FROM ANNOUNCEMENT WHERE user_id = :id", p);
        deleteByUser("DELETE FROM USER_SUBJECT WHERE user_id = :id", p);
        deleteByUser("DELETE FROM STUDY_STREAK WHERE user_id = :id", p);
        deleteByUser("DELETE FROM login_session WHERE user_id = :id", p);
        deleteByUser("DELETE FROM verify WHERE user_id = :id", p);

        jdbc.update("DELETE FROM \"user\" WHERE user_id = :id", p);
        return ResponseEntity.noContent().build();
    }

    // ── Major Management ────────────────────────────────────────────────

    @GetMapping("/majors")
    public List<Map<String, Object>> majors() {
        return jdbc.queryForList("""
            SELECT m.major_id AS id, m.major_name AS name, m.description,
                   to_char(m.created_at, 'YYYY-MM-DD HH24:MI:SS') AS \"createdAt\",
                   to_char(m.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS \"updatedAt\",
                   COUNT(DISTINCT s.semester_id) AS semesters,
                   COUNT(DISTINCT sub.subject_id) AS subjects,
                   COUNT(DISTINCT d.document_id) AS docs
            FROM MAJOR m
            LEFT JOIN SEMESTER s ON s.major_id = m.major_id
            LEFT JOIN (SELECT subject_id, semester_id FROM SUBJECT UNION SELECT subject_id, semester_id FROM SEMESTER_SUBJECT) sub ON sub.semester_id = s.semester_id
            LEFT JOIN DOCUMENT d ON d.subject_id = sub.subject_id
            GROUP BY m.major_id, m.major_name, m.description, m.created_at, m.updated_at
            ORDER BY m.major_id DESC
            """, Map.of());
    }

    @PostMapping("/majors")
    public ResponseEntity<Map<String, Object>> createMajor(@RequestBody Map<String, Object> body) {
        Integer id = jdbc.queryForObject(
            "INSERT INTO MAJOR (major_name, description, created_at) VALUES (:name, :description, LOCALTIMESTAMP) RETURNING major_id",
            params("name", required(body, "name")).addValue("description", str(body, "description", null)),
            Integer.class);
        return ResponseEntity.status(HttpStatus.CREATED).body(majorById(id));
    }

    @PutMapping("/majors/{id}")
    public Map<String, Object> updateMajor(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        int rows = jdbc.update(
            "UPDATE MAJOR SET major_name = :name, description = :description, updated_at = LOCALTIMESTAMP WHERE major_id = :id",
            params("id", id).addValue("name", required(body, "name")).addValue("description", str(body, "description", null)));
        if (rows == 0) throw notFound("Major not found.");
        return majorById(id);
    }

    @Transactional
    @DeleteMapping("/majors/{id}")
    public ResponseEntity<Void> deleteMajor(@PathVariable Integer id) {
        guardCurriculum("CURRICULUM WHERE major_id=:id", id);
        String sql = """
                CREATE TEMP TABLE TempSem AS SELECT semester_id FROM SEMESTER WHERE major_id = :id;
                CREATE TEMP TABLE TempSub AS SELECT subject_id FROM SUBJECT  WHERE semester_id IN (SELECT semester_id FROM TempSem);
                CREATE TEMP TABLE TempDoc AS SELECT document_id FROM DOCUMENT WHERE subject_id  IN (SELECT subject_id  FROM TempSub);
                CREATE TEMP TABLE TempQ AS SELECT question_id   FROM AI_QUESTION WHERE document_id IN (SELECT document_id FROM TempDoc);
                CREATE TEMP TABLE TempQuiz AS SELECT quiz_id FROM QUIZ_TEST    WHERE question_id IN (SELECT question_id FROM TempQ);

                DELETE FROM USER_ANSWER    WHERE attempt_id IN (SELECT attempt_id FROM TEST_ATTEMPT WHERE test_id IN (SELECT quiz_id FROM TempQuiz) OR question_id IN (SELECT question_id FROM TempQ));
                DELETE FROM TEST_RESULT    WHERE attempt_id IN (SELECT attempt_id FROM TEST_ATTEMPT WHERE test_id IN (SELECT quiz_id FROM TempQuiz) OR question_id IN (SELECT question_id FROM TempQ));
                DELETE FROM TEST_ATTEMPT   WHERE test_id IN (SELECT quiz_id FROM TempQuiz) OR question_id IN (SELECT question_id FROM TempQ);
                DELETE FROM ANSWER_OPTION  WHERE question_id IN (SELECT quiz_id FROM TempQuiz);
                DELETE FROM QUIZ_TEST      WHERE quiz_id IN (SELECT quiz_id FROM TempQuiz);
                DELETE FROM AI_QUESTION    WHERE question_id IN (SELECT question_id FROM TempQ);

                DELETE FROM STUDY_ACTIVITY WHERE document_id IN (SELECT document_id FROM TempDoc);
                DELETE FROM COMMENT         WHERE document_id IN (SELECT document_id FROM TempDoc);
                DELETE FROM REPORT          WHERE document_id IN (SELECT document_id FROM TempDoc);
                DELETE FROM AI_SUMMARY      WHERE document_id IN (SELECT document_id FROM TempDoc);
                DELETE FROM AI_USAGE_LOG    WHERE document_id IN (SELECT document_id FROM TempDoc);
                DELETE FROM DOCUMENT_SHARE  WHERE document_id IN (SELECT document_id FROM TempDoc);
                DELETE FROM CHAT_MESSAGE    WHERE session_id IN (SELECT session_id FROM CHAT_SESSION WHERE document_id IN (SELECT document_id FROM TempDoc));
                DELETE FROM CHAT_SESSION    WHERE document_id IN (SELECT document_id FROM TempDoc);
                -- AI_SUGGESTION is not created by any migration yet; guard so the cascade
                -- still runs on databases where the table is absent (SQL error 208).
                DELETE FROM AI_SUGGESTION WHERE document_id IN (SELECT document_id FROM TempDoc) OR subject_id IN (SELECT subject_id FROM TempSub) OR semester_id IN (SELECT semester_id FROM TempSem);

                DELETE FROM DOCUMENT        WHERE document_id IN (SELECT document_id FROM TempDoc);
                DELETE FROM USER_SUBJECT    WHERE subject_id IN (SELECT subject_id FROM TempSub);
                -- Shared-subject links: drop every row pointing at a semester or a subject
                -- that is about to go, including links owned by other majors.
                DELETE FROM SEMESTER_SUBJECT WHERE semester_id IN (SELECT semester_id FROM TempSem)
                                                    OR subject_id  IN (SELECT subject_id  FROM TempSub);
                DELETE FROM SUBJECT_REPORT  WHERE major_id = :id OR semester_id IN (SELECT semester_id FROM TempSem);
                DELETE FROM SUBJECT         WHERE subject_id IN (SELECT subject_id FROM TempSub);
                DELETE FROM SEMESTER        WHERE semester_id IN (SELECT semester_id FROM TempSem);
                -- Students who picked this major keep their account; onboarding asks again.
                UPDATE \"user\" SET major_id = NULL WHERE major_id = :id;
                DELETE FROM MAJOR           WHERE major_id = :id;

                DROP TABLE TempSem; DROP TABLE TempSub; DROP TABLE TempDoc; DROP TABLE TempQ; DROP TABLE TempQuiz;

            """;
        // jdbc.update returns the row count of the FIRST statement in the batch
        // (CREATE TEMP TABLE TempSem AS SELECT ...), which is 0 for a major that has no semesters.
        // Deriving 404 from it wrongly rolled back the delete of every empty major,
        // so check existence up front instead.
        Integer found = jdbc.queryForObject(
                "SELECT COUNT(*) FROM MAJOR WHERE major_id = :id", Map.of("id", id), Integer.class);
        if (found == null || found == 0) throw notFound("Major not found.");
        jdbc.update(sql, Map.of("id", id));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/majors/{id}/semesters")
    public List<Map<String, Object>> semestersByMajor(@PathVariable Integer id) {
        return jdbc.queryForList("""
            SELECT s.semester_id AS id, s.semester_name AS name,
                   to_char(s.created_at, 'YYYY-MM-DD HH24:MI:SS') AS \"createdAt\",
                   to_char(s.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS \"updatedAt\",
                   COUNT(DISTINCT sub.subject_id) AS subjects,
                   COUNT(DISTINCT d.document_id) AS docs
            FROM SEMESTER s
            LEFT JOIN (SELECT subject_id, semester_id FROM SUBJECT UNION SELECT subject_id, semester_id FROM SEMESTER_SUBJECT) sub ON sub.semester_id = s.semester_id
            LEFT JOIN DOCUMENT d ON d.subject_id = sub.subject_id
            WHERE s.major_id = :majorId
            GROUP BY s.semester_id, s.semester_name, s.created_at, s.updated_at
            ORDER BY s.semester_id
            """, Map.of("majorId", id));
    }

    // ── Library Management ──────────────────────────────────────────────

    @GetMapping("/library/semesters")
    public List<Map<String, Object>> semesters() {
        return jdbc.queryForList("""
            SELECT s.semester_id AS id, s.semester_name AS name, m.major_name AS \"majorName\",
                   to_char(s.created_at, 'YYYY-MM-DD HH24:MI:SS') AS \"createdAt\",
                   to_char(s.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS \"updatedAt\",
                   CONCAT(CAST(COALESCE(SUM(CAST(d.document_size AS DECIMAL(18,2))) / 1048576, 0) AS DECIMAL(10,1)), ' MB') AS storage,
                   COUNT(DISTINCT sub.subject_id) AS courses, COUNT(DISTINCT d.document_id) AS docs
            FROM SEMESTER s
            LEFT JOIN MAJOR m ON m.major_id = s.major_id
            LEFT JOIN (SELECT subject_id, semester_id FROM SUBJECT UNION SELECT subject_id, semester_id FROM SEMESTER_SUBJECT) sub ON sub.semester_id = s.semester_id
            LEFT JOIN DOCUMENT d ON d.subject_id = sub.subject_id
            GROUP BY s.semester_id, s.semester_name, s.created_at, s.updated_at, m.major_name
            ORDER BY s.semester_id DESC
            """, Map.of());
    }

    @PostMapping("/library/semesters")
    public ResponseEntity<Map<String, Object>> createSemester(@RequestBody Map<String, Object> body) {
        Integer id = jdbc.queryForObject("INSERT INTO SEMESTER (semester_name, major_id, created_at, updated_at) VALUES (:name, :majorId, LOCALTIMESTAMP, NULL) RETURNING semester_id", params("name", required(body, "name")).addValue("majorId", body.get("majorId") instanceof Number n ? n.intValue() : null), Integer.class);
        return ResponseEntity.status(HttpStatus.CREATED).body(semesterById(id));
    }

    @PutMapping("/library/semesters/{id}")
    public Map<String, Object> updateSemester(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        guardCurriculum("CURRICULUM_SUBJECT WHERE semester_id=:id", id);
        guardCurriculum("STUDY_ADJUSTMENT WHERE semester_id=:id", id);
        int rows = jdbc.update("UPDATE SEMESTER SET semester_name = :name, updated_at = LOCALTIMESTAMP WHERE semester_id = :id", params("id", id).addValue("name", required(body, "name")));
        if (rows == 0) throw notFound("Semester not found.");
        return semesterById(id);
    }

    @DeleteMapping("/library/semesters/{id}")
    public ResponseEntity<Void> deleteSemester(@PathVariable Integer id) {
        guardCurriculum("CURRICULUM_SUBJECT cs JOIN SUBJECT s ON s.subject_id=cs.subject_id WHERE cs.semester_id=:id OR s.semester_id=:id", id);
        guardCurriculum("STUDY_ADJUSTMENT a LEFT JOIN SUBJECT s ON s.subject_id=a.replacement_id WHERE a.semester_id=:id OR s.semester_id=:id", id);
        // Bước 1: Chuyển "nhà" cho các subject dùng chung (có link phụ sang semester khác)
        String transferSql = """
            UPDATE SUBJECT sub SET semester_id = (
                SELECT ss2.semester_id
                FROM SEMESTER_SUBJECT ss2
                WHERE ss2.subject_id = sub.subject_id AND ss2.semester_id != :id LIMIT 1
            )
            WHERE sub.semester_id = :id
              AND EXISTS (
                  SELECT 1 FROM SEMESTER_SUBJECT ss
                  WHERE ss.subject_id = sub.subject_id AND ss.semester_id != :id
              )
            """;
        jdbc.update(transferSql, Map.of("id", id));

        // Xóa link phụ của các subject vừa được chuyển "nhà"
        jdbc.update("""
            DELETE FROM SEMESTER_SUBJECT
            WHERE semester_id = :id
              AND subject_id IN (
                  SELECT subject_id FROM SUBJECT WHERE semester_id != :id
              )
            """, Map.of("id", id));

        // Bước 2: Xóa toàn bộ link phụ còn lại
        jdbc.update("DELETE FROM SEMESTER_SUBJECT WHERE semester_id = :id", Map.of("id", id));

        // Bước 3: Cascade delete các subject chỉ còn "nhà" ở semester này
        String cascadeSql = """
                CREATE TEMP TABLE TempSubjects AS SELECT s.subject_id
                FROM SUBJECT s
                WHERE s.semester_id = :id
                  AND NOT EXISTS (
                      SELECT 1 FROM SEMESTER_SUBJECT ss WHERE ss.subject_id = s.subject_id
                  );

                CREATE TEMP TABLE TempDocs AS SELECT document_id FROM DOCUMENT WHERE subject_id IN (SELECT subject_id FROM TempSubjects);
                CREATE TEMP TABLE TempQuestions AS SELECT question_id FROM AI_QUESTION WHERE document_id IN (SELECT document_id FROM TempDocs);
                CREATE TEMP TABLE TempQuizzes AS SELECT quiz_id FROM QUIZ_TEST WHERE question_id IN (SELECT question_id FROM TempQuestions);

                DELETE FROM USER_ANSWER WHERE attempt_id IN (SELECT attempt_id FROM TEST_ATTEMPT WHERE test_id IN (SELECT quiz_id FROM TempQuizzes) OR question_id IN (SELECT question_id FROM TempQuestions));
                DELETE FROM TEST_RESULT WHERE attempt_id IN (SELECT attempt_id FROM TEST_ATTEMPT WHERE test_id IN (SELECT quiz_id FROM TempQuizzes) OR question_id IN (SELECT question_id FROM TempQuestions));
                DELETE FROM TEST_ATTEMPT WHERE test_id IN (SELECT quiz_id FROM TempQuizzes) OR question_id IN (SELECT question_id FROM TempQuestions);
                DELETE FROM ANSWER_OPTION WHERE question_id IN (SELECT quiz_id FROM TempQuizzes);
                DELETE FROM QUIZ_TEST WHERE quiz_id IN (SELECT quiz_id FROM TempQuizzes);
                DELETE FROM AI_QUESTION WHERE question_id IN (SELECT question_id FROM TempQuestions);

                DELETE FROM STUDY_ACTIVITY WHERE document_id IN (SELECT document_id FROM TempDocs);
                DELETE FROM COMMENT WHERE document_id IN (SELECT document_id FROM TempDocs);
                DELETE FROM REPORT WHERE document_id IN (SELECT document_id FROM TempDocs);
                DELETE FROM AI_SUMMARY WHERE document_id IN (SELECT document_id FROM TempDocs);

                DELETE FROM CHAT_MESSAGE WHERE session_id IN (SELECT session_id FROM CHAT_SESSION WHERE document_id IN (SELECT document_id FROM TempDocs));
                DELETE FROM CHAT_SESSION WHERE document_id IN (SELECT document_id FROM TempDocs);

                DELETE FROM AI_SUGGESTION WHERE document_id IN (SELECT document_id FROM TempDocs) OR subject_id IN (SELECT subject_id FROM TempSubjects) OR semester_id = :id;

                DELETE FROM DOCUMENT_SHARE WHERE document_id IN (SELECT document_id FROM TempDocs);
                DELETE FROM DOCUMENT WHERE subject_id IN (SELECT subject_id FROM TempSubjects);

                DELETE FROM USER_SUBJECT WHERE subject_id IN (SELECT subject_id FROM TempSubjects);
                DELETE FROM SUBJECT WHERE semester_id = :id;

                DELETE FROM SEMESTER WHERE semester_id = :id;

                DROP TABLE TempSubjects;
                DROP TABLE TempDocs;
                DROP TABLE TempQuestions;
                DROP TABLE TempQuizzes;


            """;
        jdbc.update(cascadeSql, Map.of("id", id));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/library/semesters/{id}/courses")
    public List<Map<String, Object>> courses(@PathVariable Integer id) {
        return jdbc.queryForList("""
            SELECT sub.subject_id AS id, sub.subject_name AS name, COALESCE(NULLIF(sub.subject_code, ''), CONCAT('SUB-', sub.subject_id)) AS code,
                   COALESCE(sub.description, '') AS description, COUNT(d.document_id) AS docs,
                   COALESCE(to_char(sub.updated_at, 'YYYY-MM-DD HH24:MI:SS'), to_char(sub.created_at, 'YYYY-MM-DD HH24:MI:SS')) AS updated,
                   'Active' AS status, 'book' AS icon, '#d1fae5' AS color, '#059669' AS \"iconColor\",
                   CASE WHEN sub.semester_id = :id THEN 'home' ELSE 'linked' END AS \"linkType\"
            FROM SUBJECT sub
            LEFT JOIN DOCUMENT d ON d.subject_id = sub.subject_id
            WHERE sub.subject_id IN (
                SELECT subject_id FROM SUBJECT WHERE semester_id = :id
                UNION
                SELECT subject_id FROM SEMESTER_SUBJECT WHERE semester_id = :id
            )
            GROUP BY sub.subject_id, sub.subject_name, sub.subject_code, sub.description, sub.created_at, sub.updated_at, sub.semester_id
            ORDER BY sub.subject_id DESC
            """, Map.of("id", id));
    }

    @PostMapping("/library/semesters/{id}/courses")
    public ResponseEntity<Map<String, Object>> createCourse(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        Integer courseId = jdbc.queryForObject("""
            INSERT INTO SUBJECT (semester_id, subject_name, subject_code, description, created_at, updated_at)
            VALUES (:semesterId, :name, :code, :description, LOCALTIMESTAMP, NULL) RETURNING subject_id
            """, params("semesterId", id).addValue("name", required(body, "name")).addValue("code", str(body, "code", "")).addValue("description", str(body, "description", "")), Integer.class);
        return ResponseEntity.status(HttpStatus.CREATED).body(courseById(courseId));
    }

    @PutMapping("/library/courses/{id}")
    public Map<String, Object> updateCourse(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        int rows = jdbc.update("""
            UPDATE SUBJECT
            SET subject_name = :name,
                subject_code = :code,
                description = :description,
                updated_at = LOCALTIMESTAMP
            WHERE subject_id = :id
            """, params("id", id)
                .addValue("name", required(body, "name"))
                .addValue("code", str(body, "code", ""))
                .addValue("description", str(body, "description", "")));
        if (rows == 0) throw notFound("Course not found.");
        return courseById(id);
    }

    @GetMapping("/library/courses/{id}/documents")
    public List<Map<String, Object>> courseDocuments(@PathVariable Integer id) {
        return jdbc.queryForList(documentSql("WHERE d.subject_id = :id ORDER BY d.document_id DESC"), Map.of("id", id))
                .stream()
                .map(this::documentShape)
                .toList();
    }

    private void guardCurriculum(String source, int id) {
        if (jdbc.queryForObject("SELECT COUNT(*) FROM " + source, Map.of("id",id),Integer.class)>0)
            throw new ResponseStatusException(HttpStatus.CONFLICT,"This record is used in a curriculum or student plan.");
    }

    @DeleteMapping("/library/courses/{id}")
    @Transactional
    public ResponseEntity<Void> deleteCourse(@PathVariable Integer id,
                                             @RequestParam(defaultValue = "false") boolean deleteDocuments) {
        guardCurriculum("CURRICULUM_SUBJECT WHERE subject_id=:id", id);
        guardCurriculum("STUDY_ADJUSTMENT WHERE replacement_id=:id", id);
        Integer docCount = jdbc.queryForObject("SELECT COUNT(*) FROM DOCUMENT WHERE subject_id = :id", Map.of("id", id), Integer.class);
        if (docCount != null && docCount > 0 && !deleteDocuments) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Course contains documents. Confirm deleting the course with its documents first.");
        }

        MapSqlParameterSource p = params("id", id);
        if (docCount != null && docCount > 0) {
            deleteDocumentDependencies("SELECT document_id FROM DOCUMENT WHERE subject_id = :id", p);
            jdbc.update("DELETE FROM DOCUMENT WHERE subject_id = :id", p);
        }

        jdbc.update("DELETE FROM SEMESTER_SUBJECT WHERE subject_id = :id", p);
        jdbc.update("DELETE FROM USER_SUBJECT WHERE subject_id = :id", p);
        jdbc.update("DELETE FROM AI_SUGGESTION WHERE subject_id = :id", p);

        int rows = jdbc.update("DELETE FROM SUBJECT WHERE subject_id = :id", p);
        if (rows == 0) throw notFound("Course not found.");
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/document-management")
    public List<Map<String, Object>> documents() {
        return jdbc.queryForList(documentSql("ORDER BY d.document_id DESC"), Map.of()).stream().map(this::documentShape).toList();
    }

    @Transactional
    @PutMapping("/document-management/{id}")
    public Map<String, Object> updateDocument(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        String status = str(body, "status", "");
        String visibilityStatus = switch (status) {
            case "Approved" -> "PUBLIC";
            case "Rejected" -> "PRIVATE";
            case "Pending" -> "PENDING_REVIEW";
            case "" -> null;
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown review status");
        };
        int rows = jdbc.update("""
            UPDATE DOCUMENT
            SET title = :title,
                subject_id = :subjectId,
                document_type = :type,
                visibility_status = COALESCE(:visibilityStatus, visibility_status),
                updated_at = LOCALTIMESTAMP
            WHERE document_id = :id
            """, params("id", id)
                .addValue("title", required(body, "title"))
                .addValue("subjectId", number(body.get("subjectId")).intValue())
                .addValue("type", str(body, "type", "PDF"))
                .addValue("visibilityStatus", visibilityStatus));
        if (rows == 0) throw notFound("Document not found.");
        if ("Rejected".equals(status) || "Approved".equals(status)) {
            recordDecision(id, status);
        }
        return documentShape(one(documentSql("WHERE d.document_id = :id"), Map.of("id", id)));
    }

    @Transactional
    @PutMapping("/document-management/{id}/status")
    public Map<String, Object> updateDocumentStatus(@PathVariable Integer id, @RequestBody Map<String, Object> body) {
        String status = str(body, "status", "");
        String visibilityStatus = switch (status) {
            case "Approved" -> "PUBLIC";
            case "Rejected" -> "PRIVATE";
            case "Pending" -> "PENDING_REVIEW";
            case "" -> null;
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown review status");
        };
        int rows = jdbc.update(
                "UPDATE DOCUMENT SET visibility_status = COALESCE(:visibilityStatus, visibility_status), updated_at = LOCALTIMESTAMP WHERE document_id = :id",
                params("id", id).addValue("visibilityStatus", visibilityStatus));
        if (rows == 0) throw notFound("Document not found.");
        if ("Rejected".equals(status) || "Approved".equals(status)) {
            recordDecision(id, status);
        }
        return documentShape(one(documentSql("WHERE d.document_id = :id"), Map.of("id", id)));
    }


    private void recordDecision(Integer id, String status) {
        String decision = "Rejected".equals(status) ? "ADMIN_REJECTED" : "ADMIN_APPROVED";
        jdbc.update("""
            INSERT INTO public_review_log(document_id, user_id, relevance_score, ai_reasoning, ai_summary,
                                          review_status, reviewed_by, reviewed_at)
            SELECT d.document_id, d.user_id, last_review.relevance_score, last_review.ai_reasoning,
                   last_review.ai_summary, :decision, :admin, LOCALTIMESTAMP
            FROM document d
            LEFT JOIN LATERAL (
                SELECT * FROM public_review_log WHERE document_id = d.document_id
                ORDER BY created_at DESC, log_id DESC LIMIT 1
            ) last_review ON TRUE
            WHERE d.document_id = :id AND last_review.review_status IS DISTINCT FROM :decision
            """, params("id", id).addValue("decision", decision).addValue("admin", currentUser.id()));
    }

    @Transactional
    @DeleteMapping("/document-management/{id}")
    public ResponseEntity<Void> deleteDocument(@PathVariable Integer id) {
        List<Map<String, Object>> documents = jdbc.queryForList("""
            SELECT d.document_id AS id, d.user_id AS \"userId\", d.title, d.document_name AS \"documentName\"
            FROM DOCUMENT d
            WHERE d.document_id = :id AND d.deleted_at IS NULL
            """, Map.of("id", id));
        if (documents.isEmpty()) return ResponseEntity.notFound().build();
        Map<String, Object> document = documents.get(0);

        Integer userId = ((Number) document.get("userId")).intValue();
        String title = String.valueOf(document.get("title"));
        Integer announcementId = jdbc.queryForObject("""
            INSERT INTO ANNOUNCEMENT (user_id, title, content, type, created_at)
            VALUES (:userId, :title, :content, :type, LOCALTIMESTAMP) RETURNING announcement_id
            """, params("userId", userId)
                .addValue("title", "Document deleted")
                .addValue("content", "Your document \"" + title + "\" was deleted by an administrator.")
                .addValue("type", "document"), Integer.class);
        jdbc.update("""
            INSERT INTO USER_ANNOUNCEMENT (user_id, announcement_id, is_read, read_at)
            VALUES (:userId, :announcementId, FALSE, NULL)
            """, params("userId", userId).addValue("announcementId", announcementId));

        MapSqlParameterSource p = params("id", id)
                .addValue("adminId", currentUser.id());
        int rows = jdbc.update("""
            UPDATE DOCUMENT
            SET deleted_at = LOCALTIMESTAMP,
                deleted_by_user_id = :adminId,
                deleted_by_role = 'ADMIN'
            WHERE document_id = :id AND deleted_at IS NULL
            """, p);
        if (rows == 0) throw notFound("Document not found.");
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/payments")
    public Map<String, Object> payments() {
        ensureDefaultPaymentPlans();
        List<Map<String, Object>> members = jdbc.queryForList("""
            SELECT us.subscription_id AS id, u.full_name AS name, u.email, COALESCE(u.avatar_url, '') AS avatar,
                   UPPER(LEFT(REPLACE(u.full_name, ' ', ''), 2)) AS initials,
                   '#dbeafe' AS \"avatarBg\", '#1d4ed8' AS \"avatarColor\", UPPER(sp.plan_name) AS \"plan\", us.status,
                    CASE WHEN pv.duration_month >= 12 THEN 'Yearly' ELSE 'Monthly' END AS billing,
                   COALESCE(to_char(ph.payment_date, 'YYYY-MM-DD HH24:MI:SS'), to_char(us.start_date, 'YYYY-MM-DD')) AS \"paymentDate\",
                    COALESCE(ph.amount, pv.price) AS amount, pv.version_no AS \"versionNo\", us.renewal_policy AS \"renewalPolicy\"
            FROM USER_SUBSCRIPTION us
            JOIN \"user\" u ON u.user_id = us.user_id
            JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = us.plan_id
            JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.version_id = us.version_id
            LEFT JOIN LATERAL (SELECT amount, payment_date FROM PAYMENT_HISTORY ph WHERE ph.subscription_id = us.subscription_id ORDER BY ph.payment_date DESC, ph.payment_id DESC LIMIT 1) ph ON TRUE
            ORDER BY us.subscription_id DESC
            """, Map.of());
        List<Map<String, Object>> plans = jdbc.queryForList("""
            SELECT UPPER(sp.plan_name) AS \"plan\", pv.price, pv.version_no AS \"versionNo\",
                   CASE WHEN pv.duration_month >= 12 THEN 'Yearly' ELSE 'Monthly' END AS billing,
                   pv.max_storage AS \"maxStorage\", pv.max_quiz_per_month AS \"maxQuiz\",
                   COALESCE(pv.features_json, '[]') AS description
            FROM SUBSCRIPTION_PLAN sp JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.plan_id=sp.plan_id AND pv.is_active = TRUE
            ORDER BY CASE UPPER(sp.plan_name) WHEN 'BASIC' THEN 1 ELSE 2 END,
                     pv.price ASC,
                     UPPER(sp.plan_name)
            """, Map.of());
        BigDecimal totalRevenue = jdbc.queryForObject("""
            SELECT COALESCE(SUM(amount), 0) FROM PAYMENT_HISTORY WHERE payment_status = 'Success'
            """, Map.of(), BigDecimal.class);
        long active = members.stream().filter(m -> "Active".equals(m.get("status"))).count();
        Long pending = jdbc.queryForObject("SELECT COUNT(*) FROM PAYMENT WHERE status = 'PENDING'", Map.of(), Long.class);
        return Map.of("members", members, "plans", plans, "stats", Map.of("totalRevenue", totalRevenue, "activeSubscriptions", active, "pendingInvoices", pending));
    }

    @PutMapping("/payments/plans/{plan}")
    public Map<String, Object> updatePlan(@PathVariable String plan, @RequestBody Map<String, Object> body) {
        throw new ResponseStatusException(HttpStatus.GONE, "Plans are immutable. Create a new version via /api/admin/plans/{plan}/versions.");
    }

    @GetMapping("/practice-tests")
    public List<Map<String, Object>> practiceTests() {
        return jdbc.queryForList("""
            SELECT aq.question_id AS id, aq.title AS name, COUNT(DISTINCT aq.document_id) AS docs,
                   aq.total_question AS questions, sub.subject_name AS subject,
                   UPPER(LEFT(REPLACE(u.full_name, ' ', ''), 2)) AS creator_initials,
                   u.full_name AS creator_name, '#DBEAFE' AS creator_color, '#1D4ED8' AS creator_text,
                   COUNT(DISTINCT ta.attempt_id) AS attempts, CAST(COALESCE(AVG(ta.score), 0) AS INT) AS avg,
                   'Published' AS status, 'AI Generated' AS created_type
            FROM AI_QUESTION aq
            JOIN DOCUMENT d ON d.document_id = aq.document_id
            JOIN SUBJECT sub ON sub.subject_id = d.subject_id
            JOIN \"user\" u ON u.user_id = d.user_id
            LEFT JOIN TEST_ATTEMPT ta ON ta.question_id = aq.question_id
            GROUP BY aq.question_id, aq.title, aq.total_question, sub.subject_name, u.full_name
            ORDER BY aq.question_id DESC
            """, Map.of()).stream().map(this::practiceTestShape).toList();
    }

    @GetMapping("/practice-tests/{id}/questions")
    public List<Map<String, Object>> practiceQuestions(@PathVariable Integer id) {
        return jdbc.queryForList("""
            SELECT quiz_id AS id, question_content AS question, question_type AS type,
                   difficulty_level AS difficulty,
                   correct_answer AS answer
            FROM QUIZ_TEST
            WHERE question_id = :id
            ORDER BY quiz_id
            """, Map.of("id", id)).stream().map(row -> {
                Map<String, Object> shaped = new LinkedHashMap<>(row);
                shaped.put("options", jdbc.queryForList("""
                    SELECT option_id AS id, option_content AS content, is_correct AS \"isCorrect\"
                    FROM ANSWER_OPTION
                    WHERE question_id = :quizId
                    ORDER BY option_id
                    """, Map.of("quizId", row.get("id"))));
                return shaped;
            }).toList();
    }

    @PutMapping("/practice-tests/{testId}/questions/{quizId}")
    @Transactional
    public Map<String, Object> updatePracticeQuestion(
            @PathVariable Integer testId,
            @PathVariable Integer quizId,
            @RequestBody Map<String, Object> body) {
        String question = required(body, "question");
        Object rawOptions = body.get("options");
        if (!(rawOptions instanceof List<?> options) || options.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Answer options are required.");
        }

        int correctIndex = body.get("correctIndex") instanceof Number number ? number.intValue() : -1;
        if (correctIndex < 0 || correctIndex >= options.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose one correct answer.");
        }

        Object correctItem = options.get(correctIndex);
        if (!(correctItem instanceof Map<?, ?> correctMap)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid answer option.");
        }
        Object correctContent = correctMap.get("content");
        String correctAnswer = correctContent == null ? "" : String.valueOf(correctContent).trim();
        if (correctAnswer.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Correct answer must not be empty.");
        }

        int updated = jdbc.update("""
            UPDATE QUIZ_TEST
            SET question_content = :question,
                question_type = :type,
                difficulty_level = :difficulty,
                correct_answer = :correctAnswer
            WHERE quiz_id = :quizId AND question_id = :testId
            """, params("quizId", quizId)
                .addValue("testId", testId)
                .addValue("question", question)
                .addValue("type", str(body, "type", "Multiple Choice"))
                .addValue("difficulty", str(body, "difficulty", "Medium"))
                .addValue("correctAnswer", correctAnswer));
        if (updated == 0) throw notFound("Practice question not found.");

        for (int index = 0; index < options.size(); index++) {
            Object item = options.get(index);
            if (!(item instanceof Map<?, ?> option)) continue;
            Object optionContent = option.get("content");
            String content = optionContent == null ? "" : String.valueOf(optionContent).trim();
            if (content.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Answer options must not be empty.");
            }
            Object idValue = option.get("id");
            Integer optionId = idValue instanceof Number number ? number.intValue() : null;
            boolean isCorrect = index == correctIndex;
            int optionUpdated = optionId == null ? 0 : jdbc.update("""
                UPDATE ANSWER_OPTION
                SET option_content = :content, is_correct = :isCorrect
                WHERE option_id = :optionId AND question_id = :quizId
                """, params("optionId", optionId)
                    .addValue("quizId", quizId)
                    .addValue("content", content)
                    .addValue("isCorrect", isCorrect));
            if (optionUpdated == 0) {
                jdbc.update("""
                    INSERT INTO ANSWER_OPTION (question_id, option_content, is_correct)
                    VALUES (:quizId, :content, :isCorrect)
                    """, params("quizId", quizId)
                        .addValue("content", content)
                        .addValue("isCorrect", isCorrect));
            }
        }

        return practiceQuestions(testId).stream()
                .filter(item -> number(item.get("id")).intValue() == quizId)
                .findFirst()
                .orElseThrow(() -> notFound("Practice question not found."));
    }

    @DeleteMapping("/practice-tests/{id}")
    public ResponseEntity<Void> deletePracticeTest(@PathVariable Integer id) {
        jdbc.update("DELETE FROM QUIZ_TEST WHERE question_id = :id", Map.of("id", id));
        int rows = jdbc.update("DELETE FROM AI_QUESTION WHERE question_id = :id", Map.of("id", id));
        if (rows == 0) throw notFound("Practice test not found.");
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/practice-review-queue")
    public List<Map<String, Object>> reviewQueue() {
        return jdbc.queryForList(reviewSql("WHERE r.status IN ('Pending', 'Edited') ORDER BY r.report_id DESC"), Map.of()).stream().map(this::reviewShape).toList();
    }

    @PutMapping("/practice-review-queue/{queueId}")
    public Map<String, Object> updateReview(@PathVariable String queueId, @RequestBody Map<String, Object> body) {
        int id = queueIdNumber(queueId);
        int rows = jdbc.update("UPDATE REPORT SET reason = COALESCE(NULLIF(:question, ''), reason), description = COALESCE(NULLIF(:flagNote, ''), description), status = 'Edited' WHERE report_id = :id",
                params("id", id).addValue("question", str(body, "question", "")).addValue("flagNote", str(body, "flagNote", str(body, "question", ""))));
        if (rows == 0) throw notFound("Review queue item not found.");
        return reviewShape(one(reviewSql("WHERE r.report_id = :id"), Map.of("id", id)));
    }

    @PutMapping("/practice-review-queue/{queueId}/resolve")
    public ResponseEntity<Void> resolveReview(@PathVariable String queueId, @RequestBody Map<String, Object> body) {
        int rows = jdbc.update("UPDATE REPORT SET status = :status WHERE report_id = :id", params("id", queueIdNumber(queueId)).addValue("status", str(body, "status", "Approved")));
        if (rows == 0) throw notFound("Review queue item not found.");
        return ResponseEntity.noContent().build();
    }

    private String documentSql(String suffix) {
        String baseWhere = "WHERE d.deleted_at IS NULL ";
        if (suffix != null && suffix.trim().toUpperCase().startsWith("WHERE ")) {
            suffix = "AND " + suffix.trim().substring(6);
        } else if (suffix == null) {
            suffix = "";
        }
        return """
            SELECT d.document_id AS id, d.title, d.document_type AS type,
                   CONCAT(CAST(CAST(d.document_size AS DECIMAL(18,2)) / 1048576 AS DECIMAL(10,1)), ' MB') AS size,
                   CAST(d.document_size AS DECIMAL(18,2)) / 1048576 AS \"sizeMb\",
                   sub.subject_name AS course, sem.semester_name AS semester, d.subject_id AS "subjectId",
                   COALESCE(NULLIF(TRIM(sub.subject_code), ''), CONCAT('SUB-', d.subject_id)) AS "subjectCode",
                   u.full_name AS uploader_name,
                   UPPER(LEFT(REPLACE(u.full_name, ' ', ''), 2)) AS uploader_initials,
                   '#DBEAFE' AS uploader_color, '#1D4ED8' AS uploader_text,
                   to_char(d.uploaded_at, 'YYYY-MM-DD HH24:MI:SS') AS \"uploadedAt\",
                   d.visibility_status AS \"visibilityStatus\",
                   CASE d.visibility_status
                       WHEN 'PENDING_REVIEW' THEN 'Pending'
                       WHEN 'PUBLIC' THEN 'Approved'
                       WHEN 'PRIVATE' THEN CASE WHEN prl.review_status IN ('REJECTED','ADMIN_REJECTED') THEN 'Rejected' END
                   END AS status,
                   d.document_name AS description, '' AS \"rejectReason\",
                   prl.relevance_score AS \"aiScore\",
                   prl.ai_reasoning AS \"aiReasoning\",
                   prl.review_status AS \"aiReviewStatus\"
            FROM DOCUMENT d
            JOIN SUBJECT sub ON sub.subject_id = d.subject_id
            JOIN SEMESTER sem ON sem.semester_id = sub.semester_id
            JOIN \"user\" u ON u.user_id = d.user_id
            LEFT JOIN (
                SELECT document_id, relevance_score, ai_reasoning, review_status,
                       ROW_NUMBER() OVER (PARTITION BY document_id ORDER BY created_at DESC, log_id DESC) AS rn
                FROM PUBLIC_REVIEW_LOG
            ) prl ON prl.document_id = d.document_id AND prl.rn = 1
            """ + baseWhere + suffix;
    }

    private void deleteDocumentDependencies(String documentIdSql, MapSqlParameterSource params) {
        String questionIds = "SELECT question_id FROM AI_QUESTION WHERE document_id IN (" + documentIdSql + ")";
        String quizIds = "SELECT quiz_id FROM QUIZ_TEST WHERE question_id IN (" + questionIds + ")";
        String attemptIds = """
            SELECT attempt_id FROM TEST_ATTEMPT
            WHERE test_id IN (%s)
               OR question_id IN (%s)
            """.formatted(quizIds, questionIds);

        jdbc.update("DELETE FROM USER_ANSWER WHERE attempt_id IN (" + attemptIds + ")", params);
        jdbc.update("DELETE FROM TEST_RESULT WHERE attempt_id IN (" + attemptIds + ")", params);
        jdbc.update("DELETE FROM TEST_ATTEMPT WHERE attempt_id IN (" + attemptIds + ")", params);
        jdbc.update("DELETE FROM ANSWER_OPTION WHERE question_id IN (" + quizIds + ")", params);
        jdbc.update("DELETE FROM QUIZ_TEST WHERE question_id IN (" + questionIds + ")", params);
        jdbc.update("""
            DELETE FROM STUDY_ACTIVITY
            WHERE document_id IN (%s)
               OR summary_id IN (SELECT summary_id FROM AI_SUMMARY WHERE document_id IN (%s))
               OR session_id IN (SELECT session_id FROM CHAT_SESSION WHERE document_id IN (%s))
               OR question_id IN (%s)
            """.formatted(documentIdSql, documentIdSql, documentIdSql, questionIds), params);
        jdbc.update("DELETE FROM REPORT WHERE document_id IN (" + documentIdSql + ")", params);
        jdbc.update("DELETE FROM COMMENT WHERE document_id IN (" + documentIdSql + ")", params);
        jdbc.update("DELETE FROM CHAT_MESSAGE WHERE session_id IN (SELECT session_id FROM CHAT_SESSION WHERE document_id IN (" + documentIdSql + "))", params);
        jdbc.update("DELETE FROM CHAT_SESSION WHERE document_id IN (" + documentIdSql + ")", params);
        jdbc.update("DELETE FROM AI_SUGGESTION WHERE document_id IN (" + documentIdSql + ")", params);
        jdbc.update("DELETE FROM AI_SUMMARY WHERE document_id IN (" + documentIdSql + ")", params);
        jdbc.update("DELETE FROM AI_QUESTION WHERE question_id IN (" + questionIds + ")", params);
        jdbc.update("DELETE FROM DOCUMENT_SHARE WHERE document_id IN (" + documentIdSql + ")", params);
    }

    private String reviewSql(String suffix) {
        return """
            SELECT CONCAT('R-', r.report_id) AS id, UPPER(CONCAT(sub.subject_name, ' - ', d.title)) AS course,
                   to_char(r.created_at, 'YYYY-MM-DD HH24:MI:SS') AS time, r.reason AS flag, NULL AS \"flagScore\",
                   COALESCE(r.description, d.title) AS question, '' AS \"aiAnswer\", '' AS \"currentAnswer\",
                   COALESCE(r.description, '') AS \"flagNote\", u.email AS \"userReportStudent\",
                   COALESCE(r.description, '') AS \"userReportText\", 'reported' AS type, r.status
            FROM REPORT r
            JOIN DOCUMENT d ON d.document_id = r.document_id
            JOIN SUBJECT sub ON sub.subject_id = d.subject_id
            JOIN \"user\" u ON u.user_id = r.user_id
            """ + suffix;
    }

    private Map<String, Object> userById(Integer id) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
            WITH latest_subscription AS (
              SELECT us.user_id, sp.plan_name,
                     ROW_NUMBER() OVER (PARTITION BY us.user_id ORDER BY us.end_date DESC, us.subscription_id DESC) AS rn
              FROM USER_SUBSCRIPTION us JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = us.plan_id
            )
            SELECT u.user_id AS id, u.full_name AS name, u.email, r.role_name AS role, COALESCE(ls.plan_name, 'Basic') AS \"plan\",
                   0 AS folders, 0 AS tests, CASE WHEN u.avatar_url IS NULL OR u.avatar_url = '' THEN 'initials' ELSE 'logo' END AS type,
                   UPPER(LEFT(REPLACE(u.full_name, ' ', ''), 2)) AS initials, '#DBEAFE' AS color, '#1D4ED8' AS \"textColor\",
                   'Not set' AS location, COALESCE(to_char(u.last_login, 'YYYY-MM-DD HH24:MI:SS'), 'Never') AS \"lastLogin\",
                   'No activity yet.' AS \"latestAction\", 'Just now' AS \"actionTime\", u.status
            FROM \"user\" u JOIN ROLE r ON r.role_id = u.role_id
            LEFT JOIN latest_subscription ls ON ls.user_id = u.user_id AND ls.rn = 1
            WHERE u.user_id = :id
            """, Map.of("id", id));
        if (rows.isEmpty()) throw notFound("User not found.");
        return rows.get(0);
    }

    private Map<String, Object> semesterById(Integer id) {
        return one("""
            SELECT s.semester_id AS id, s.semester_name AS name,
                   to_char(s.created_at, 'YYYY-MM-DD HH24:MI:SS') AS \"createdAt\",
                   to_char(s.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS \"updatedAt\",
                   CONCAT(CAST(COALESCE(SUM(CAST(d.document_size AS DECIMAL(18,2))) / 1048576, 0) AS DECIMAL(10,1)), ' MB') AS storage,
                   COUNT(DISTINCT sub.subject_id) AS courses, COUNT(DISTINCT d.document_id) AS docs
            FROM SEMESTER s
            LEFT JOIN (SELECT subject_id, semester_id FROM SUBJECT UNION SELECT subject_id, semester_id FROM SEMESTER_SUBJECT) sub ON sub.semester_id = s.semester_id
            LEFT JOIN DOCUMENT d ON d.subject_id = sub.subject_id
            WHERE s.semester_id = :id
            GROUP BY s.semester_id, s.semester_name, s.created_at, s.updated_at
            """, Map.of("id", id));
    }

    private Map<String, Object> courseById(Integer id) {
        return one("""
            SELECT subject_id AS id, subject_name AS name, COALESCE(NULLIF(subject_code, ''), CONCAT('SUB-', subject_id)) AS code,
                   COALESCE(description, '') AS description, 0 AS docs, 'Just now' AS updated,
                   'Active' AS status, 'book' AS icon, '#d1fae5' AS color, '#059669' AS \"iconColor\"
            FROM SUBJECT WHERE subject_id = :id
            """, Map.of("id", id));
    }

    private Map<String, Object> one(String sql, Map<String, ?> params) {
        List<Map<String, Object>> rows = jdbc.queryForList(sql, params);
        if (rows.isEmpty()) throw notFound("Resource not found.");
        return rows.get(0);
    }

    private MapSqlParameterSource params(String key, Object value) {
        return new MapSqlParameterSource(key, value);
    }

    private String required(Map<String, Object> body, String key) {
        String value = str(body, key, "").trim();
        if (value.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, key + " is required.");
        return value;
    }

    private String str(Map<String, Object> body, String key, String fallback) {
        Object value = body.get(key);
        return value == null ? fallback : String.valueOf(value);
    }

    private BigDecimal number(Object value) {
        if (value instanceof BigDecimal bd) return bd;
        if (value instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        if (value == null) return BigDecimal.ZERO;
        try { return new BigDecimal(String.valueOf(value)); } catch (NumberFormatException ex) { return BigDecimal.ZERO; }
    }

    private void ensureRole(String role) {
        jdbc.update("""
            INSERT INTO ROLE (role_name, description, created_at) SELECT :role, :role, LOCALTIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM ROLE WHERE role_name = :role)
            """, Map.of("role", role));
    }

    private void ensurePlan(String plan) {
        jdbc.update("""
            INSERT INTO SUBSCRIPTION_PLAN (plan_name) SELECT :plan WHERE NOT EXISTS (SELECT 1 FROM SUBSCRIPTION_PLAN WHERE UPPER(plan_name) = UPPER(:plan))
            """, Map.of("plan", plan));
        jdbc.update("""
            INSERT INTO SUBSCRIPTION_PLAN_VERSION(plan_id,version_no,price,duration_month,max_storage,max_quiz_per_month,features_json,effective_from,is_active,created_at)
            SELECT plan_id,1,0,1,1024,10,'[]',LOCALTIMESTAMP,TRUE,LOCALTIMESTAMP FROM SUBSCRIPTION_PLAN WHERE UPPER(plan_name)=UPPER(:plan) AND NOT EXISTS (SELECT 1 FROM SUBSCRIPTION_PLAN_VERSION pv JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id=pv.plan_id WHERE UPPER(sp.plan_name)=UPPER(:plan))
            """, Map.of("plan", plan));
    }

    private void ensureDefaultPaymentPlans() {
        jdbc.update("""
            INSERT INTO SUBSCRIPTION_PLAN (plan_name) SELECT 'PLUS' WHERE NOT EXISTS (SELECT 1 FROM SUBSCRIPTION_PLAN WHERE UPPER(plan_name) = 'PLUS')
            """, Map.of());
        jdbc.update("""
            INSERT INTO SUBSCRIPTION_PLAN (plan_name) SELECT 'PRO' WHERE NOT EXISTS (SELECT 1 FROM SUBSCRIPTION_PLAN WHERE UPPER(plan_name) = 'PRO')
            """, Map.of());
    }

    private void upsertSubscription(Integer userId, String plan) {
        Map<String, Object> row = one("SELECT sp.plan_id AS \"planId\",pv.version_id AS \"versionId\",pv.duration_month AS months, CASE WHEN pv.price=0 AND (UPPER(sp.plan_name)='BASIC' OR sp.plan_id=(SELECT plan_id FROM SIGNUP_PLAN)) THEN 1 ELSE 0 END AS lifetime FROM SUBSCRIPTION_PLAN sp JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.plan_id=sp.plan_id AND pv.is_active = TRUE WHERE UPPER(sp.plan_name)=UPPER(:plan) ORDER BY pv.version_no DESC LIMIT 1", Map.of("plan", plan));
        List<Map<String, Object>> existing = jdbc.queryForList("SELECT subscription_id AS id,plan_id AS \"planId\",version_id AS \"versionId\",end_date AS \"endDate\" FROM USER_SUBSCRIPTION WHERE user_id=:userId ORDER BY end_date DESC,subscription_id DESC LIMIT 1", Map.of("userId", userId));
        if (!existing.isEmpty() && row.get("planId").equals(existing.get(0).get("planId"))
                && "9999-12-31".equals(String.valueOf(existing.get(0).get("endDate")))) return;
        LocalDate end = number(row.get("lifetime")).intValue() == 1
                ? LocalDate.of(9999, 12, 31) : LocalDate.now().plusMonths(number(row.get("months")).longValue());
        MapSqlParameterSource p = params("userId", userId).addValue("planId", row.get("planId"))
                .addValue("versionId", row.get("versionId")).addValue("endDate", end);
        if (existing.isEmpty()) {
            jdbc.update("INSERT INTO USER_SUBSCRIPTION (user_id,plan_id,version_id,start_date,end_date,status,renewal_policy) VALUES (:userId,:planId,:versionId,CAST(LOCALTIMESTAMP AS DATE),:endDate,'Active','KEEP_VERSION')",p);
        } else {
            Map<String,Object> old=existing.get(0); p.addValue("id",old.get("id"));
            jdbc.update("UPDATE USER_SUBSCRIPTION SET next_version_id=NULL,version_switch_on=NULL,version_admin_id=NULL,plan_id=:planId,version_id=:versionId,end_date=:endDate,status='Active' WHERE subscription_id=:id",p);
            jdbc.update("INSERT INTO SUBSCRIPTION_HISTORY(subscription_id,user_id,old_plan_id,old_version_id,new_plan_id,new_version_id,change_type,notes,changed_at) VALUES(:id,:userId,:oldPlan,:oldVersion,:planId,:versionId,'ADMIN_CHANGE','Changed by admin',LOCALTIMESTAMP)",p.addValue("oldPlan",old.get("planId")).addValue("oldVersion",old.get("versionId")));
        }
    }

    private Map<String, Object> documentShape(Map<String, Object> row) {
        Map<String, Object> shaped = new LinkedHashMap<>(row);
        shaped.put("documentId", row.get("id"));
        shaped.put("documentType", row.get("type"));
        shaped.put("documentName", row.get("description"));
        shaped.put("documentSize", number(row.get("sizeMb")).multiply(BigDecimal.valueOf(1048576)).longValue());
        Map<String, Object> uploader = new LinkedHashMap<>();
        uploader.put("name", row.get("uploader_name"));
        uploader.put("initials", row.get("uploader_initials"));
        uploader.put("color", row.get("uploader_color"));
        uploader.put("text", row.get("uploader_text"));
        shaped.put("uploader", uploader);

        // AI Moderation data
        Map<String, Object> aiModeration = new LinkedHashMap<>();
        aiModeration.put("score", row.get("aiScore"));
        aiModeration.put("reasoning", row.get("aiReasoning"));
        aiModeration.put("reviewStatus", row.get("aiReviewStatus"));
        shaped.put("aiModeration", aiModeration);

        return shaped;
    }

    private Map<String, Object> practiceTestShape(Map<String, Object> row) {
        Map<String, Object> shaped = new LinkedHashMap<>(row);
        Map<String, Object> creator = new LinkedHashMap<>();
        creator.put("initials", row.get("creator_initials"));
        creator.put("name", row.get("creator_name"));
        creator.put("color", row.get("creator_color"));
        creator.put("text", row.get("creator_text"));
        shaped.put("creator", creator);
        shaped.put("createdType", row.get("created_type"));
        return shaped;
    }

    private Map<String, Object> reviewShape(Map<String, Object> row) {
        Map<String, Object> shaped = new LinkedHashMap<>(row);
        Map<String, Object> userReport = new LinkedHashMap<>();
        userReport.put("student", row.get("userReportStudent"));
        userReport.put("text", row.get("userReportText"));
        shaped.put("userReport", userReport);
        return shaped;
    }
    private int queueIdNumber(String queueId) {
        return Integer.parseInt(queueId.replaceFirst("(?i)^R-", ""));
    }

    private int deleteByUser(String sql, MapSqlParameterSource params) {
        return jdbc.update(sql, params);
    }

    private Map<String, Object> majorById(Integer id) {
        return one("SELECT m.major_id AS id, m.major_name AS name, m.description, to_char(m.created_at, 'YYYY-MM-DD HH24:MI:SS') AS \"createdAt\", to_char(m.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS \"updatedAt\" FROM MAJOR m WHERE m.major_id = :id", Map.of("id", id));
    }

    private Map<String, Object> semesterByMajorId(Integer semesterId, Integer majorId) {
        return one("SELECT s.semester_id AS id, s.semester_name AS name, s.major_id AS \"majorId\", to_char(s.created_at, 'YYYY-MM-DD HH24:MI:SS') AS \"createdAt\", to_char(s.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS \"updatedAt\" FROM SEMESTER s WHERE s.semester_id = :id AND s.major_id = :majorId", Map.of("id", semesterId, "majorId", majorId));
    }

        private ResponseStatusException notFound(String message) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
    }
}
