package com.aistudyhub.controller;

import com.aistudyhub.security.CurrentUser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/plans")
@Slf4j
@RequiredArgsConstructor
public class PlanVersionController {
    private final NamedParameterJdbcTemplate jdbc;
    private final CurrentUser currentUser;

    @PutMapping("/starter/{planId}")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void setStarter(@PathVariable Integer planId) {
        int changed = jdbc.update("""
            UPDATE signup_plan cfg SET plan_id=sp.plan_id
            FROM SUBSCRIPTION_PLAN sp
            JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.plan_id=sp.plan_id
            WHERE sp.plan_id=:planId AND cfg.setting_id=1 AND pv.is_active = TRUE AND pv.price=0
            """, Map.of("planId", planId));
        if (changed != 1) throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Choose an active free plan for new accounts.");
    }

    @GetMapping
    public List<Map<String, Object>> plans() {
        return jdbc.queryForList("""
            SELECT sp.plan_id AS \"planId\", UPPER(sp.plan_name) AS \"plan\",
                   CAST(CASE WHEN sp.plan_id=(SELECT plan_id FROM SIGNUP_PLAN) THEN 1 ELSE 0 END AS BOOLEAN) AS \"isStarter\",
                   pv.version_id AS \"versionId\", pv.version_no AS \"versionNo\",
                   pv.price, pv.monthly_discount_percent AS \"monthlyDiscount\",
                   pv.yearly_discount_percent AS \"yearlyDiscount\", pv.duration_month AS \"durationMonth\",
                   pv.max_storage AS \"maxStorage\", pv.max_quiz_per_month AS \"maxQuiz\",
                   COALESCE(pv.features_json, '[]') AS \"featuresJson\",
                   to_char(pv.effective_from, 'YYYY-MM-DD HH24:MI:SS') AS \"effectiveFrom\",
                   to_char(pv.effective_to, 'YYYY-MM-DD HH24:MI:SS') AS \"effectiveTo\",
                   (SELECT STRING_AGG(policy.apply_when, ',') FROM PLAN_VERSION_POLICY policy
                    WHERE policy.version_id=pv.version_id) AS \"policyActions\",
                   (SELECT COUNT(*) FROM USER_SUBSCRIPTION pending WHERE pending.next_version_id=pv.version_id) AS \"pendingCount\",
                   pv.audience, pv.is_active AS \"isActive\", pv.created_at AS \"createdAt\",
                   (SELECT COUNT(*) FROM USER_SUBSCRIPTION us WHERE us.version_id = pv.version_id) AS \"subscriberCount\"
            FROM SUBSCRIPTION_PLAN sp
            LEFT JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.plan_id = sp.plan_id
            ORDER BY CASE UPPER(sp.plan_name) WHEN 'BASIC' THEN 1 ELSE 2 END,
                     pv.price ASC,
                     UPPER(sp.plan_name),
                     pv.version_no DESC
            """, Map.of());
    }

    @PostMapping
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> createPlan(@RequestBody Map<String, Object> body) {
        String planName = normalizePlanName(body.get("planName"));
        if (planName.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Plan name is required.");

        List<Map<String, Object>> existing = jdbc.queryForList("""
            SELECT plan_id AS \"planId\" FROM SUBSCRIPTION_PLAN
            WHERE UPPER(plan_name) = UPPER(:plan)
            """, Map.of("plan", planName));
        if (!existing.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan already exists.");
        }

        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("versionNo", 1)
                .addValue("price", decimal(body.getOrDefault("price", 0)))
                .addValue("monthlyDiscount", discount(body.getOrDefault("monthlyDiscount", 0)))
                .addValue("yearlyDiscount", discount(body.getOrDefault("yearlyDiscount", 0)))
                .addValue("durationMonth", integer(body.get("durationMonth"), 1))
                .addValue("maxStorage", integer(body.get("maxStorage"), 1024))
                .addValue("maxQuiz", integer(body.get("maxQuiz"), 10))
                .addValue("featuresJson", String.valueOf(body.getOrDefault("featuresJson", "[]")));
        Integer planId = insertPlan(planName, p);
        p.addValue("planId", planId);

        Integer versionId = jdbc.queryForObject("""
            INSERT INTO SUBSCRIPTION_PLAN_VERSION
                (plan_id, version_no, price, monthly_discount_percent, yearly_discount_percent,
                 duration_month, max_storage, max_quiz_per_month,
                 features_json, effective_from, effective_to, is_active, created_at)
            VALUES (:planId, :versionNo, :price, :monthlyDiscount, :yearlyDiscount,
                    :durationMonth, :maxStorage, :maxQuiz,
                    :featuresJson, LOCALTIMESTAMP, NULL, TRUE, LOCALTIMESTAMP) RETURNING version_id
            """, p, Integer.class);

        recordPolicy(versionId, List.of("SIGNUP"), currentUser.id());
        return jdbc.queryForMap("""
            SELECT sp.plan_id AS \"planId\", UPPER(sp.plan_name) AS \"plan\",
                   pv.version_id AS \"versionId\", pv.version_no AS \"versionNo\",
                   pv.price, pv.monthly_discount_percent AS \"monthlyDiscount\",
                   pv.yearly_discount_percent AS \"yearlyDiscount\",
                   pv.duration_month AS \"durationMonth\", pv.max_storage AS \"maxStorage\",
                   pv.max_quiz_per_month AS \"maxQuiz\", COALESCE(pv.features_json, '[]') AS \"featuresJson\",
                   pv.is_active AS \"isActive\"
            FROM SUBSCRIPTION_PLAN sp
            JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.plan_id = sp.plan_id
            WHERE pv.version_id = :versionId
            """, Map.of("versionId", versionId));
    }

    /**
     * Subscribers eligible for a renewal policy. Basic is excluded because it is the free plan and
     * is never grandfathered, so keeping vs. moving version on renewal has no meaning for it.
     */
    @GetMapping("/subscriptions")
    public List<Map<String, Object>> subscriptions() {
        return jdbc.queryForList("""
            SELECT us.subscription_id AS id,
                   u.full_name AS name, u.email,
                   UPPER(sp.plan_name) AS \"plan\",
                   pv.version_no AS \"versionNo\",
                   us.status,
                   COALESCE(us.renewal_policy, 'KEEP_VERSION') AS \"renewalPolicy\",
                   CASE WHEN us.end_date='99991231' THEN 'Lifetime' ELSE to_char(us.end_date, 'YYYY-MM-DD') END AS \"endDate\"
            FROM USER_SUBSCRIPTION us
            JOIN \"user\" u ON u.user_id = us.user_id
            JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = us.plan_id
            LEFT JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.version_id = us.version_id
            WHERE us.end_date<'99991231' AND UPPER(sp.plan_name) <> 'BASIC' AND u.status = 'Active'
            ORDER BY sp.plan_name, u.full_name
            """, Map.of());
    }

    private static final String AUDIENCES = """
            SELECT sub.subscription_id, u.user_id AS id,
                   pending.version_no AS \"pendingVersion\",
                   to_char(sub.version_switch_on, 'YYYY-MM-DD') AS \"switchDate\", u.full_name AS name, u.email, pv.version_no AS \"versionNo\",
                   CASE WHEN sub.plan_id=:planId AND sub.end_date='99991231' THEN 'Lifetime' ELSE to_char(CASE WHEN sub.plan_id=:planId THEN sub.end_date END, 'YYYY-MM-DD') END AS \"endDate\",
                   CASE WHEN sub.subscription_id IS NULL OR sub.plan_id <> :planId THEN 'PROSPECT'
                        WHEN sub.status = 'Active' AND (sub.end_date >= CAST(LOCALTIMESTAMP AS DATE) OR UPPER(sp.plan_name)='BASIC') THEN 'CURRENT'
                        ELSE 'EXPIRED' END AS audience
            FROM \"user\" u
            JOIN ROLE r ON r.role_id = u.role_id
            LEFT JOIN LATERAL (
                SELECT us.* FROM USER_SUBSCRIPTION us WHERE us.user_id = u.user_id
                ORDER BY us.end_date DESC, us.subscription_id DESC LIMIT 1
            ) sub ON TRUE
            LEFT JOIN SUBSCRIPTION_PLAN_VERSION pending ON pending.version_id=sub.next_version_id AND pending.plan_id=:planId
            LEFT JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id=sub.plan_id
            LEFT JOIN SUBSCRIPTION_PLAN_VERSION pv ON pv.version_id = sub.version_id AND sub.plan_id = :planId
            WHERE u.status = 'Active' AND LOWER(r.role_name) = 'student'
            """;

    @GetMapping("/{planId}/audiences")
    public List<Map<String, Object>> audiences(@PathVariable Integer planId) {
        return jdbc.queryForList(AUDIENCES + " ORDER BY u.full_name, u.user_id", Map.of("planId", planId));
    }

    private static final Map<String, String> GROUPS = Map.of(
        "SIGNUP", "NEW", "RENEWAL", "EXPIRED", "NOW", "CURRENT", "AFTER_EXPIRY", "CURRENT");

    private List<String> actions(Map<String, Object> body, boolean basic) {
        if (!body.containsKey("actions")) {
            return switch (String.valueOf(body.getOrDefault("audience", basic ? "ALL" : "NEW_ONLY"))) {
                case "ALL" -> List.of("SIGNUP", "RENEWAL", "NOW");
                case "NEW_ONLY" -> List.of("SIGNUP");
                case "AFTER_EXPIRY" -> List.of("SIGNUP", "RENEWAL", "AFTER_EXPIRY");
                default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid audience");
            };
        }
        if (!(body.get("actions") instanceof List<?> values) || values.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least one audience.");
        }
        List<String> selected = values.stream().map(String::valueOf).distinct().toList();
        if ((basic && (selected.contains("RENEWAL") || selected.contains("AFTER_EXPIRY"))) ||
                !GROUPS.keySet().containsAll(selected) ||
                (selected.contains("NOW") && selected.contains("AFTER_EXPIRY"))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid audience selection.");
        }
        return selected;
    }

    private void recordPolicy(int versionId, List<String> actions, int adminId) {
        for (String action : actions) {
            jdbc.update("""
                INSERT INTO PLAN_VERSION_POLICY(version_id, audience, apply_when, admin_id)
                VALUES (:version, :groupName, :action, :admin)
                """, Map.of("version", versionId, "groupName", GROUPS.get(action), "action", action, "admin", adminId));
        }
    }

    private void applyPolicy(int planId, int versionId, List<String> actions, int adminId) {
        recordPolicy(versionId, actions, adminId);
        var params = new MapSqlParameterSource("planId", planId)
                .addValue("version", versionId).addValue("admin", adminId);
        if (actions.contains("NOW")) {
            jdbc.update("""
                WITH moved AS (UPDATE user_subscription us SET version_id=:version, next_version_id=NULL, version_switch_on=NULL,
                    version_admin_id=NULL, renewal_policy='KEEP_VERSION'
                FROM (""" + AUDIENCES + ") members WHERE members.subscription_id=us.subscription_id AND members.audience='CURRENT' RETURNING new.subscription_id,new.user_id,old.version_id,new.version_id,CAST(:admin AS integer), 'NOW') INSERT INTO plan_version_migration_log(subscription_id,user_id,old_version_id,new_version_id,admin_id,reason) SELECT * FROM moved", params);
        }
        for (String action : List.of("RENEWAL", "AFTER_EXPIRY")) {
            if (!actions.contains(action)) continue;
            params.addValue("targetGroup", GROUPS.get(action));
            jdbc.update("""
                UPDATE user_subscription us SET next_version_id=:version, version_admin_id=:admin, renewal_policy='KEEP_VERSION',
                    version_switch_on=CASE WHEN :targetGroup='CURRENT' THEN us.end_date + 1 END
                FROM (""" + AUDIENCES + ") members WHERE members.subscription_id=us.subscription_id AND members.audience=:targetGroup AND us.end_date<'99991231'", params);
        }
    }

    @GetMapping("/versions/{versionId}/subscribers")
    public List<Map<String, Object>> versionSubscribers(@PathVariable Integer versionId) {
        return jdbc.queryForList("""
            SELECT us.subscription_id AS \"subscriptionId\",
                   u.user_id AS \"userId\",
                   u.full_name AS name,
                   u.email,
                   us.status,
                   to_char(us.start_date, 'YYYY-MM-DD') AS \"startDate\",
                   CASE WHEN us.end_date='99991231' THEN 'Lifetime' ELSE to_char(us.end_date, 'YYYY-MM-DD') END AS \"endDate\",
                   COALESCE(us.renewal_policy, 'KEEP_VERSION') AS \"renewalPolicy\",
                   -- Current usage lets the admin see who would be over quota before migrating.
                   CAST(COALESCE(used.bytes, 0) / 1048576 AS INT) AS \"usedStorageMb\"
            FROM USER_SUBSCRIPTION us
            JOIN \"user\" u ON u.user_id = us.user_id
            LEFT JOIN LATERAL (
                SELECT SUM(CAST(d.document_size AS BIGINT)) AS bytes
                FROM DOCUMENT d
                WHERE d.user_id = us.user_id AND d.status = 'Active'
            ) used ON TRUE
            WHERE us.version_id = :versionId
            ORDER BY us.end_date DESC, us.subscription_id DESC
            """, Map.of("versionId", versionId));
    }

    /**
     * Moves subscriptions off {@code versionId} and onto the plan's active version.
     *
     * <p>Paid plans are grandfathered by default, so this is the deliberate way an admin passes an
     * improved version on to existing customers. Subscribers whose stored documents exceed the new
     * quota are skipped rather than migrated: silently shrinking their allowance would block
     * uploads for people who did nothing wrong.
     */
    @PostMapping("/versions/{versionId}/migrate")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> migrateVersion(@PathVariable Integer versionId,
                                              @RequestBody(required = false) Map<String, Object> body) {
        Map<String, Object> request = body == null ? Map.of() : body;

        List<Map<String, Object>> sourceRows = jdbc.queryForList("""
            SELECT pv.plan_id AS \"planId\", sp.plan_name AS \"planName\", pv.version_no AS \"versionNo\"
            FROM SUBSCRIPTION_PLAN_VERSION pv
            JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = pv.plan_id
            WHERE pv.version_id = :versionId
            """, Map.of("versionId", versionId));
        if (sourceRows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Version not found.");
        int planId = ((Number) sourceRows.get(0).get("planId")).intValue();
        String planName = String.valueOf(sourceRows.get(0).get("planName"));

        List<Map<String, Object>> targetRows = jdbc.queryForList("""
            SELECT version_id AS \"versionId\", version_no AS \"versionNo\",
                   max_storage AS \"maxStorage\", max_quiz_per_month AS \"maxQuiz\"
            FROM SUBSCRIPTION_PLAN_VERSION
            WHERE plan_id = :planId AND is_active = TRUE
            ORDER BY version_no DESC LIMIT 1
            """, Map.of("planId", planId));
        if (targetRows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This plan has no active version to migrate to.");
        }
        Map<String, Object> target = targetRows.get(0);
        int targetVersionId = ((Number) target.get("versionId")).intValue();
        int targetStorageMb = integer(target.get("maxStorage"), 0);
        if (integer(target.get("versionNo"), 0) <= integer(sourceRows.get(0).get("versionNo"), 0)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only earlier versions can migrate to the public offer.");
        }

        // An explicit id list migrates just those rows; omitting it migrates everyone on the version.
        List<Integer> requestedIds = new ArrayList<>();
        if (request.get("subscriptionIds") instanceof List<?> ids) {
            for (Object id : ids) {
                if (id instanceof Number n) requestedIds.add(n.intValue());
                else try { requestedIds.add(Integer.parseInt(String.valueOf(id))); } catch (Exception ignored) { }
            }
            if (requestedIds.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No subscriptions selected.");
            }
        }

        MapSqlParameterSource candidateParams = new MapSqlParameterSource("versionId", versionId)
                .addValue("targetStorageMb", targetStorageMb);
        String idFilter = "";
        if (!requestedIds.isEmpty()) {
            idFilter = " AND us.subscription_id IN (:ids)";
            candidateParams.addValue("ids", requestedIds);
        }
        List<Map<String, Object>> candidates = jdbc.queryForList("""
            SELECT us.subscription_id AS \"subscriptionId\", us.user_id AS \"userId\",
                   u.full_name AS name, u.email,
                   CAST(COALESCE(used.bytes, 0) / 1048576 AS INT) AS \"usedStorageMb\",
                   CASE WHEN COALESCE(used.bytes, 0) > CAST(:targetStorageMb AS BIGINT) * 1048576
                        THEN CAST(1 AS BOOLEAN) ELSE CAST(0 AS BOOLEAN) END AS \"overQuota\"
            FROM USER_SUBSCRIPTION us
            JOIN \"user\" u ON u.user_id = us.user_id
            LEFT JOIN LATERAL (
                SELECT SUM(CAST(d.document_size AS BIGINT)) AS bytes
                FROM DOCUMENT d
                WHERE d.user_id = us.user_id AND d.status = 'Active'
            ) used ON TRUE
            WHERE us.version_id = :versionId
            """ + idFilter, candidateParams);

        List<Integer> migratableIds = new ArrayList<>();
        List<Map<String, Object>> skipped = new ArrayList<>();
        for (Map<String, Object> candidate : candidates) {
            if (Boolean.TRUE.equals(candidate.get("overQuota"))) {
                skipped.add(Map.of(
                        "subscriptionId", candidate.get("subscriptionId"),
                        "name", candidate.get("name") == null ? "" : candidate.get("name"),
                        "email", candidate.get("email") == null ? "" : candidate.get("email"),
                        "usedStorageMb", candidate.get("usedStorageMb"),
                        "reason", "Uses more storage than the new version allows."));
            } else {
                migratableIds.add(((Number) candidate.get("subscriptionId")).intValue());
            }
        }

        int migrated = 0;
        if (!migratableIds.isEmpty()) {
            migrated = jdbc.update("""
                WITH moved AS (UPDATE USER_SUBSCRIPTION
                SET version_id = :targetVersionId, next_version_id = NULL, version_switch_on = NULL, version_admin_id=NULL
                WHERE subscription_id IN (:ids) AND version_id = :versionId
                RETURNING new.subscription_id,new.user_id,old.version_id,new.version_id,CAST(:admin AS integer), 'MANUAL')
                INSERT INTO plan_version_migration_log(subscription_id,user_id,old_version_id,new_version_id,admin_id,reason) SELECT * FROM moved
                """, new MapSqlParameterSource("targetVersionId", targetVersionId)
                    .addValue("admin", currentUser.id()).addValue("ids", migratableIds)
                    .addValue("versionId", versionId));
            announceMigration(planName, target, migratableIds);
        }

        return Map.of(
                "plan", planName.toUpperCase(),
                "fromVersionNo", sourceRows.get(0).get("versionNo"),
                "toVersionNo", target.get("versionNo"),
                "migrated", migrated,
                "skipped", skipped);
    }

    /** Tells the migrated users what changed, since their limits moved without them asking. */
    private void announceMigration(String planName, Map<String, Object> target, List<Integer> subscriptionIds) {
        try {
            String plan = planName.trim().toUpperCase();
            String content = "Your " + plan + " plan has been moved to the latest version. Storage is now "
                    + storageText(integer(target.get("maxStorage"), 0)) + " and quizzes are now "
                    + quizText(integer(target.get("maxQuiz"), 0)) + " per month.";

            Integer announcementId = jdbc.queryForObject("""
                INSERT INTO ANNOUNCEMENT (user_id, title, content, type, recipient_group, created_at)
                VALUES (:senderId, :title, :content, 'info', :recipients, LOCALTIMESTAMP) RETURNING announcement_id
                """, new MapSqlParameterSource("senderId", currentUser.id())
                    .addValue("title", plan + " plan updated")
                    .addValue("content", content)
                    .addValue("recipients", plan + " PLAN"), Integer.class);

            jdbc.update("""
                INSERT INTO USER_ANNOUNCEMENT (user_id, announcement_id, is_read, read_at)
                SELECT us.user_id, :announcementId, FALSE, NULL
                FROM USER_SUBSCRIPTION us
                JOIN \"user\" u ON u.user_id = us.user_id
                LEFT JOIN USER_SETTINGS settings ON settings.user_id = us.user_id
                WHERE us.subscription_id IN (:ids)
                  AND u.status = 'Active'
                  AND COALESCE(settings.push_notifications, TRUE)
                """, new MapSqlParameterSource("announcementId", announcementId).addValue("ids", subscriptionIds));
        } catch (Exception e) {
            log.error("Migrated {} subscriptions but could not notify them: {}", subscriptionIds.size(), e.getMessage());
        }
    }

    @PostMapping("/{plan}/versions")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> createVersion(@PathVariable String plan, @RequestBody Map<String, Object> body) {
        List<Map<String, Object>> plans = jdbc.queryForList("""
            SELECT plan_id AS \"planId\", CAST(CASE WHEN plan_id=(SELECT plan_id FROM SIGNUP_PLAN) THEN 1 ELSE 0 END AS BOOLEAN) AS \"isStarter\" FROM SUBSCRIPTION_PLAN
            WHERE UPPER(plan_name) = UPPER(:plan)
            """, Map.of("plan", plan));
        if (plans.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan not found.");
        int planId = ((Number) plans.get(0).get("planId")).intValue();
        List<Map<String, Object>> currentRows = jdbc.queryForList("""
            SELECT price, monthly_discount_percent AS \"monthlyDiscount\",
                         yearly_discount_percent AS \"yearlyDiscount\",
                         duration_month AS \"durationMonth\", max_storage AS \"maxStorage\",
                         max_quiz_per_month AS \"maxQuiz\", COALESCE(features_json, '[]') AS \"featuresJson\"
            FROM SUBSCRIPTION_PLAN_VERSION
            WHERE plan_id=:planId AND is_active = TRUE ORDER BY version_no DESC LIMIT 1
            """, Map.of("planId", planId));
        Map<String, Object> current = currentRows.isEmpty() ? Map.of() : currentRows.get(0);
        Integer versionNo = jdbc.queryForObject("""
            SELECT COALESCE(MAX(version_no), 0) + 1 FROM SUBSCRIPTION_PLAN_VERSION
            WHERE plan_id = :planId
            """, Map.of("planId", planId), Integer.class);

        boolean starter = Boolean.TRUE.equals(plans.get(0).get("isStarter"));
        if (starter && decimal(body.getOrDefault("price", current.get("price"))).signum() != 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Choose another starter plan before changing the price.");
        }
        List<String> selected = actions(body, starter || isFreePlan(plan));
        boolean publicVersion = selected.contains("SIGNUP");
        if (body.containsKey("expectedVersion") && integer(body.get("expectedVersion"), -1) != versionNo - 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan changed. Reload before publishing.");
        }
        if (body.containsKey("expectedCount")) {
            int count = 0;
            for (var member : audiences(planId)) {
                String group = String.valueOf(member.get("audience"));
                if (selected.stream().anyMatch(action -> GROUPS.get(action).equals(group))) count++;
            }
            if (count != integer(body.get("expectedCount"), -1)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Audience changed. Reload to review the new count.");
            }
        }
        if (publicVersion) {
            jdbc.update("""
                UPDATE user_subscription us SET version_id=COALESCE(us.version_id,pv.version_id), renewal_policy='KEEP_VERSION'
                FROM subscription_plan_version pv WHERE pv.plan_id=us.plan_id AND pv.is_active AND us.plan_id=:planId AND (us.version_id IS NULL OR us.renewal_policy='LATEST_VERSION')
                """, Map.of("planId", planId));
            jdbc.update("""
                UPDATE SUBSCRIPTION_PLAN_VERSION SET is_active = FALSE, effective_to=LOCALTIMESTAMP
                WHERE plan_id=:planId AND is_active = TRUE
                """, Map.of("planId", planId));
        }

        MapSqlParameterSource p = new MapSqlParameterSource("planId", planId)
                .addValue("versionNo", versionNo).addValue("publicVersion", publicVersion)
                .addValue("price", decimal(body.getOrDefault("price", current.getOrDefault("price", 0))))
                .addValue("monthlyDiscount", discount(body.getOrDefault("monthlyDiscount", current.getOrDefault("monthlyDiscount", 0))))
                .addValue("yearlyDiscount", discount(body.getOrDefault("yearlyDiscount", current.getOrDefault("yearlyDiscount", 0))))
                .addValue("durationMonth", body.containsKey("durationMonth")
                        ? integer(body.get("durationMonth"), 1)
                        : ("Yearly".equalsIgnoreCase(String.valueOf(body.get("billing"))) ? 12
                           : integer(current.get("durationMonth"), 1)))
                .addValue("maxStorage", integer(body.getOrDefault("maxStorage", current.get("maxStorage")), 1024))
                .addValue("maxQuiz", integer(body.getOrDefault("maxQuiz", current.get("maxQuiz")), 10))
                .addValue("featuresJson", String.valueOf(body.getOrDefault("featuresJson",
                        body.getOrDefault("description", current.getOrDefault("featuresJson", "[]")))));
        Integer versionId = jdbc.queryForObject("""
            INSERT INTO SUBSCRIPTION_PLAN_VERSION
                (plan_id, version_no, price, monthly_discount_percent, yearly_discount_percent,
                 duration_month, max_storage, max_quiz_per_month,
                 features_json, effective_from, effective_to, is_active, created_at)
            VALUES (:planId, :versionNo, :price, :monthlyDiscount, :yearlyDiscount,
                    :durationMonth, :maxStorage, :maxQuiz,
                    :featuresJson, LOCALTIMESTAMP, NULL, :publicVersion, LOCALTIMESTAMP) RETURNING version_id
            """, p, Integer.class);

        applyPolicy(planId, versionId, selected, currentUser.id());
        if (isFreePlan(plan) && selected.contains("NOW")) announceFreePlanChange(plan, current, p);

        return jdbc.queryForMap("""
            SELECT UPPER(sp.plan_name) AS \"plan\", pv.version_id AS \"versionId\", pv.version_no AS \"versionNo\",
                   pv.price, pv.monthly_discount_percent AS \"monthlyDiscount\",
                   pv.yearly_discount_percent AS \"yearlyDiscount\",
                   CASE WHEN pv.duration_month >= 12 THEN 'Yearly' ELSE 'Monthly' END AS billing,
                   pv.duration_month AS \"durationMonth\", pv.max_storage AS \"maxStorage\",
                   pv.max_quiz_per_month AS \"maxQuiz\", COALESCE(pv.features_json, '[]') AS \"featuresJson\",
                   CAST(1 AS BOOLEAN) AS grandfathered
            FROM SUBSCRIPTION_PLAN_VERSION pv
            JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id=pv.plan_id
            WHERE pv.version_id=:versionId
            """, Map.of("versionId", versionId));
    }

    @DeleteMapping("/{planId:[0-9]+}")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void deletePlan(@PathVariable Integer planId) {
        List<Map<String, Object>> plans = jdbc.queryForList("""
            SELECT plan_id AS \"planId\" FROM SUBSCRIPTION_PLAN
            WHERE plan_id = :planId
            """, Map.of("planId", planId));
        if (plans.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan not found.");

        if (jdbc.queryForObject("SELECT COUNT(*) FROM SIGNUP_PLAN WHERE plan_id=:planId",
                Map.of("planId", planId), Integer.class) > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Choose another starter plan before deleting this one.");
        }

        // Check if there are any subscribers for any version of this plan
        Integer subscribersCount = jdbc.queryForObject("""
            SELECT COUNT(*) FROM USER_SUBSCRIPTION us
            WHERE us.plan_id = :planId
            """, Map.of("planId", planId), Integer.class);

        if (subscribersCount != null && subscribersCount > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot delete plan because it has active or past subscribers.");
        }

        // Delete plan versions
        jdbc.update("DELETE FROM SUBSCRIPTION_PLAN_VERSION WHERE plan_id = :planId", Map.of("planId", planId));

        // Delete plan
        jdbc.update("DELETE FROM SUBSCRIPTION_PLAN WHERE plan_id = :planId", Map.of("planId", planId));
    }

    @PatchMapping("/subscriptions/{subscriptionId}/renewal-policy")
    public void renewalPolicy(@PathVariable Integer subscriptionId, @RequestBody Map<String, Object> body) {
        String policy = String.valueOf(body.getOrDefault("policy", "KEEP_VERSION")).toUpperCase();
        if (!List.of("KEEP_VERSION", "LATEST_VERSION").contains(policy)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid renewal policy.");
        }
        int rows = jdbc.update("UPDATE USER_SUBSCRIPTION SET renewal_policy=:policy WHERE subscription_id=:id",
                new MapSqlParameterSource("policy", policy).addValue("id", subscriptionId));
        if (rows == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Subscription not found.");
    }

    /**
     * Basic is handed to every new account for free, so there is no purchase to grandfather and
     * {@code PlanQuotaService} resolves its quota from the active version for all accounts.
     */
    private boolean isFreePlan(String planName) {
        return "BASIC".equalsIgnoreCase(String.valueOf(planName).trim());
    }

    /**
     * Notifies the users a free-plan version change actually reaches: active subscribers who have
     * not turned push notifications off. Failures are swallowed so a notification problem can
     * never roll back the version the admin just created.
     */
    private void announceFreePlanChange(String planName, Map<String, Object> previous,
                                        MapSqlParameterSource created) {
        try {
            String plan = planName.trim().toUpperCase();
            int newStorage = integer(created.getValue("maxStorage"), 0);
            int newQuiz = integer(created.getValue("maxQuiz"), 0);
            int oldStorage = integer(previous.get("maxStorage"), newStorage);
            int oldQuiz = integer(previous.get("maxQuiz"), newQuiz);
            boolean reduced = newStorage < oldStorage || (newQuiz != -1 && oldQuiz != -1 && newQuiz < oldQuiz);

            StringBuilder content = new StringBuilder("Your ").append(plan).append(" plan has been updated. ");
            if (oldStorage == newStorage && oldQuiz == newQuiz) {
                content.append("Storage stays at ").append(storageText(newStorage))
                       .append(" and quizzes stay at ").append(quizText(newQuiz)).append(" per month.");
            } else {
                if (oldStorage != newStorage) {
                    content.append("Storage: ").append(storageText(oldStorage))
                           .append(" -> ").append(storageText(newStorage)).append(". ");
                }
                if (oldQuiz != newQuiz) {
                    content.append("Quizzes per month: ").append(quizText(oldQuiz))
                           .append(" -> ").append(quizText(newQuiz)).append(". ");
                }
                if (reduced) content.append("Please review your usage so uploads are not blocked.");
            }

            Integer announcementId = jdbc.queryForObject("""
                INSERT INTO ANNOUNCEMENT (user_id, title, content, type, recipient_group, created_at)
                VALUES (:senderId, :title, :content, :type, :recipients, LOCALTIMESTAMP) RETURNING announcement_id
                """, new MapSqlParameterSource("senderId", currentUser.id())
                    .addValue("title", plan + " plan limits updated")
                    .addValue("content", content.toString().trim())
                    .addValue("type", reduced ? "warning" : "info")
                    .addValue("recipients", "FREE PLAN"), Integer.class);

            // Mirrors NotificationController's fan-out: only active accounts on this plan, and
            // only those who still accept push notifications.
            jdbc.update("""
                WITH latest_subscription AS (
                    SELECT us.user_id, sp.plan_name,
                           ROW_NUMBER() OVER (PARTITION BY us.user_id ORDER BY us.end_date DESC, us.subscription_id DESC) rn
                    FROM USER_SUBSCRIPTION us
                    JOIN SUBSCRIPTION_PLAN sp ON sp.plan_id = us.plan_id
                    WHERE us.status = 'Active'
                )
                INSERT INTO USER_ANNOUNCEMENT (user_id, announcement_id, is_read, read_at)
                SELECT u.user_id, :announcementId, FALSE, NULL
                FROM \"user\" u
                JOIN latest_subscription ls ON ls.user_id = u.user_id AND ls.rn = 1
                LEFT JOIN USER_SETTINGS settings ON settings.user_id = u.user_id
                WHERE u.status = 'Active'
                  AND UPPER(ls.plan_name) = :plan
                  AND COALESCE(settings.push_notifications, TRUE)
                """, new MapSqlParameterSource("announcementId", announcementId).addValue("plan", plan));
        } catch (Exception e) {
            log.error("Created a new {} version but could not notify its subscribers: {}",
                    planName, e.getMessage());
        }
    }

    /** Mirrors the frontend formatStorage helper: MB below a gigabyte, GB above. */
    private String storageText(int megabytes) {
        if (megabytes <= 0) return "0 MB";
        if (megabytes < 1024) return megabytes + " MB";
        double gigabytes = megabytes / 1024.0;
        return (gigabytes == Math.floor(gigabytes)
                ? String.valueOf((int) gigabytes)
                : new BigDecimal(gigabytes).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString())
                + " GB";
    }

    private String quizText(int quizzes) {
        return quizzes == -1 ? "unlimited" : String.valueOf(quizzes);
    }

    private int integer(Object value, int fallback) {
        if (value instanceof Number n) return n.intValue();
        try { return Integer.parseInt(String.valueOf(value)); } catch (Exception ignored) { return fallback; }
    }

    private BigDecimal decimal(Object value) {
        try { return new BigDecimal(String.valueOf(value)); } catch (Exception ignored) { return BigDecimal.ZERO; }
    }

    private BigDecimal discount(Object value) {
        BigDecimal result = decimal(value);
        if (result.compareTo(BigDecimal.ZERO) < 0 || result.compareTo(new BigDecimal("100")) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Discount must be between 0 and 100 percent.");
        }
        return result;
    }

    private String normalizePlanName(Object value) {
        String name = String.valueOf(value == null ? "" : value).trim();
        if (name.length() > 100) name = name.substring(0, 100);
        return name;
    }

    private Integer insertPlan(String planName, MapSqlParameterSource values) {
        List<String> columns = new ArrayList<>();
        List<String> placeholders = new ArrayList<>();
        MapSqlParameterSource params = new MapSqlParameterSource("plan", planName);

        columns.add("plan_name");
        placeholders.add(":plan");

        if (columnExists("SUBSCRIPTION_PLAN", "price")) {
            columns.add("price");
            placeholders.add(":price");
            params.addValue("price", values.getValue("price"));
        }
        if (columnExists("SUBSCRIPTION_PLAN", "duration_month")) {
            columns.add("duration_month");
            placeholders.add(":durationMonth");
            params.addValue("durationMonth", values.getValue("durationMonth"));
        }
        if (columnExists("SUBSCRIPTION_PLAN", "max_storage")) {
            columns.add("max_storage");
            placeholders.add(":maxStorage");
            params.addValue("maxStorage", values.getValue("maxStorage"));
        }
        if (columnExists("SUBSCRIPTION_PLAN", "max_quiz_per_month")) {
            columns.add("max_quiz_per_month");
            placeholders.add(":maxQuiz");
            params.addValue("maxQuiz", values.getValue("maxQuiz"));
        }
        if (columnExists("SUBSCRIPTION_PLAN", "description")) {
            columns.add("description");
            placeholders.add(":featuresJson");
            params.addValue("featuresJson", values.getValue("featuresJson"));
        }
        if (columnExists("SUBSCRIPTION_PLAN", "created_at")) {
            columns.add("created_at");
            placeholders.add("LOCALTIMESTAMP");
        }

        String sql = """
                INSERT INTO SUBSCRIPTION_PLAN (%s)
                VALUES (%s) RETURNING plan_id
                """.formatted(String.join(", ", columns), String.join(", ", placeholders));
        return jdbc.queryForObject(sql, params, Integer.class);
    }

    private boolean columnExists(String table, String column) {
        Boolean exists = jdbc.queryForObject("""
                SELECT CASE WHEN EXISTS (
                    SELECT 1
                    FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=lower(:table) AND column_name=lower(:column)
                ) THEN CAST(1 AS BOOLEAN) ELSE CAST(0 AS BOOLEAN) END
                """, Map.of("table", table, "column", column), Boolean.class);
        return Boolean.TRUE.equals(exists);
    }
}
