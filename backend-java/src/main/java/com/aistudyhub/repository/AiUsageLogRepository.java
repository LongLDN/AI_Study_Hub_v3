package com.aistudyhub.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Map;

@Repository
public class AiUsageLogRepository {

    private final JdbcTemplate jdbc;

    public AiUsageLogRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void save(
            Integer userId,
            String feature,
            Map<String, Object> usage,
            Integer documentId,
            Integer sessionId,
            Integer contextCount,
            Integer contextChars,
            boolean cacheHit,
            boolean success,
            String errorMessage
    ) {
        jdbc.update("""
            INSERT INTO AI_USAGE_LOG (
                user_id, feature, provider, model_name, prompt_tokens, completion_tokens, total_tokens,
                estimated, document_id, session_id, context_count, context_chars, cache_hit, success,
                error_message, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            userId,
            feature,
            string(usage, "provider"),
            string(usage, "model_name"),
            integer(usage, "prompt_tokens"),
            integer(usage, "completion_tokens"),
            integer(usage, "total_tokens"),
            bool(usage, "estimated"),
            documentId,
            sessionId,
            contextCount,
            contextChars,
            cacheHit,
            success,
            clip(errorMessage),
            LocalDateTime.now());
    }

    private String string(Map<String, Object> usage, String key) {
        if (usage == null || usage.get(key) == null) return null;
        String value = String.valueOf(usage.get(key));
        return value.isBlank() ? null : value;
    }

    private Integer integer(Map<String, Object> usage, String key) {
        if (usage == null) return null;
        Object value = usage.get(key);
        if (value instanceof Number number) return number.intValue();
        try {
            return value == null ? null : Integer.parseInt(String.valueOf(value));
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private boolean bool(Map<String, Object> usage, String key) {
        if (usage == null) return false;
        Object value = usage.get(key);
        if (value instanceof Boolean bool) return bool;
        return "true".equalsIgnoreCase(String.valueOf(value));
    }

    private String clip(String value) {
        if (value == null || value.isBlank()) return null;
        return value.length() > 500 ? value.substring(0, 500) : value;
    }
}
