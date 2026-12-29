package com.aistudyhub.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class AiQueryTranslationCacheRepository {

    private final JdbcTemplate jdbc;

    public AiQueryTranslationCacheRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<String> find(String cacheKey) {
        List<String> rows = jdbc.query("""
            SELECT translated_query
            FROM AI_QUERY_TRANSLATION_CACHE
            WHERE cache_key = ? LIMIT 1
            """, (rs, rowNum) -> rs.getString("translated_query"), cacheKey);

        if (!rows.isEmpty()) {
            jdbc.update("""
                UPDATE AI_QUERY_TRANSLATION_CACHE
                SET hit_count = hit_count + 1, last_used_at = ?
                WHERE cache_key = ?
                """, LocalDateTime.now(), cacheKey);
        }
        return rows.stream().findFirst();
    }

    public void save(String cacheKey, String originalQuery, String translatedQuery) {
        jdbc.update("""
            INSERT INTO AI_QUERY_TRANSLATION_CACHE (cache_key, original_query, translated_query, created_at)
                VALUES (?, ?, ?, ?)
            ON CONFLICT (cache_key) DO UPDATE SET translated_query=excluded.translated_query, last_used_at=excluded.created_at
            """,
            cacheKey, clip(originalQuery), clip(translatedQuery), LocalDateTime.now());
    }

    private String clip(String value) {
        String normalized = value == null ? "" : value;
        return normalized.length() > 1000 ? normalized.substring(0, 1000) : normalized;
    }
}
