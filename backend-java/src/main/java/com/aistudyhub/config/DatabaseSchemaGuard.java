package com.aistudyhub.config;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DatabaseSchemaGuard {
    private final JdbcTemplate jdbcTemplate;

    @PostConstruct
    public void verifySchema() {
        jdbcTemplate.execute("SELECT current_semester_id FROM \"user\" LIMIT 0");
        if (!Boolean.TRUE.equals(jdbcTemplate.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM pg_attribute
                    WHERE attrelid = 'user_subject'::regclass AND attname = 'library_semester_id' AND NOT attisdropped)
                """, Boolean.class))) {
            jdbcTemplate.execute("""
                ALTER TABLE user_subject ADD COLUMN IF NOT EXISTS library_semester_id INTEGER
                REFERENCES semester(semester_id) ON DELETE SET NULL
                """);
        }
        jdbcTemplate.execute("SELECT plan_id FROM signup_plan LIMIT 0");
    }
}
