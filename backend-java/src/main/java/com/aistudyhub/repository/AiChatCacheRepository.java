package com.aistudyhub.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class AiChatCacheRepository {

    private final JdbcTemplate jdbc;

    public AiChatCacheRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<CacheEntry> find(String cacheKey) {
        List<CacheEntry> rows = jdbc.query("""
            SELECT answer, sources_json
            FROM AI_CHAT_CACHE
            WHERE cache_key = ? LIMIT 1
            """, (rs, rowNum) -> new CacheEntry(
                rs.getString("answer"),
                rs.getString("sources_json")
            ), cacheKey);

        if (!rows.isEmpty()) {
            jdbc.update("""
                UPDATE AI_CHAT_CACHE
                SET hit_count = hit_count + 1, last_used_at = ?
                WHERE cache_key = ?
                """, LocalDateTime.now(), cacheKey);
        }
        return rows.stream().findFirst();
    }

    public void save(String cacheKey, Integer userId, String answer, String sourcesJson) {
        jdbc.update("""
            INSERT INTO AI_CHAT_CACHE (cache_key, user_id, answer, sources_json, created_at)
                VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (cache_key) DO UPDATE SET answer=excluded.answer, sources_json=excluded.sources_json, last_used_at=excluded.created_at
            """,
            cacheKey, userId, answer, sourcesJson, LocalDateTime.now());
    }

    public record CacheEntry(String answer, String sourcesJson) {}
}
