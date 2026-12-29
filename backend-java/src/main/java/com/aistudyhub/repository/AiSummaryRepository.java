package com.aistudyhub.repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import com.aistudyhub.model.SummaryHit;

/**
 * Repository for managing AI summary data in the database, used for providing context to the RAG chat (ChatService) and storing summarize results.
 */
@Repository
public class AiSummaryRepository {

    private static final @NonNull RowMapper<SummaryHit> SUMMARY_HIT_ROW_MAPPER = (rs, rowNum) -> new SummaryHit(
            rs.getInt("document_id"),
            rs.getString("document_name"),
            rs.getString("title"),
            rs.getObject("subject_id", Integer.class),
            rs.getString("subject_code"),
            rs.getString("subject_name"),
            rs.getString("summary_content"),
            rs.getString("summary_status"),
            rs.getString("summary_error"),
            rs.getString("visibility_status"),
            0.0
    );

    private final JdbcTemplate jdbcTemplate;

    public AiSummaryRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void deleteByDocumentId(Integer documentId) {
        jdbcTemplate.update("DELETE FROM AI_SUMMARY WHERE document_id = ?", documentId);
    }

    public void save(Integer documentId, Integer userId, String summaryContent, String modelName) {
        jdbcTemplate.update("""
                INSERT INTO AI_SUMMARY (document_id, user_id, summary_content, model_name, created_at)
                VALUES (?, ?, ?, ?, ?)
                """, documentId, userId, summaryContent, modelName, LocalDateTime.now());
    }

    public Optional<String> findLatestSummary(Integer documentId, Integer userId) {
        List<String> summaries = jdbcTemplate.queryForList("""
                SELECT summary_content
                FROM AI_SUMMARY
                WHERE document_id = ? AND user_id = ?
                ORDER BY created_at DESC, summary_id DESC LIMIT 1
                """, String.class, documentId, userId);
        return summaries.stream().findFirst();
    }

    public Optional<String> findLatestFullFileSummary(Integer documentId, Integer userId) {
        List<String> summaries = jdbcTemplate.queryForList("""
                SELECT summary_content
                FROM AI_SUMMARY
                WHERE document_id = ?
                  AND model_name = 'python-ai-service-full'
                ORDER BY
                    CASE WHEN user_id = ? THEN 0 ELSE 1 END,
                    created_at DESC,
                    summary_id DESC LIMIT 1
                """, String.class, documentId, userId);
        return summaries.stream().findFirst();
    }

    public Optional<String> findLatestFullFileSummary(Integer documentId) {
        List<String> summaries = jdbcTemplate.queryForList("""
                SELECT summary_content
                FROM AI_SUMMARY
                WHERE document_id = ?
                  AND model_name = 'python-ai-service-full'
                ORDER BY created_at DESC, summary_id DESC LIMIT 1
                """, String.class, documentId);
        return summaries.stream().findFirst();
    }

    public List<SummaryHit> findForChatContext(Integer userId, List<Integer> subjectIds, List<Integer> documentIds) {
        StringBuilder sql = new StringBuilder("""
                WITH readable_documents AS (
                    SELECT d.*
                    FROM DOCUMENT d
                    WHERE d.deleted_at IS NULL
                      AND (
                       d.user_id = ?
                       OR UPPER(COALESCE(d.visibility_status, '')) = 'PUBLIC'
                       OR EXISTS (
                           SELECT 1
                           FROM DOCUMENT_SHARE ds
                           WHERE ds.document_id = d.document_id
                             AND ds.shared_to_user_id = ?
                             AND ds.share_type = 'USER'
                             AND ds.status = 'ACTIVE'
                       ))
                ),
                latest_summary AS (
                    SELECT
                        s.*,
                        ROW_NUMBER() OVER (
                            PARTITION BY s.document_id
                            ORDER BY s.created_at DESC, s.summary_id DESC
                        ) AS rn
                    FROM AI_SUMMARY s
                    JOIN readable_documents rd ON rd.document_id = s.document_id
                    WHERE s.model_name = 'python-ai-service-full'
                      AND s.summary_content NOT LIKE 'AI quota/rate limit has been reached.%'
                      AND s.summary_content NOT LIKE 'Mock mode is active%'
                      AND s.summary_content NOT LIKE 'Demo mode is active%'
                )
                SELECT
                    d.document_id,
                    d.document_name,
                    d.title,
                    sub.subject_id,
                    sub.subject_code,
                    sub.subject_name,
                    s.summary_content,
                    d.summary_status,
                    d.summary_error,
                    d.visibility_status
                FROM readable_documents d
                LEFT JOIN latest_summary s ON s.document_id = d.document_id AND s.rn = 1
                LEFT JOIN SUBJECT sub ON d.subject_id = sub.subject_id
                WHERE 1 = 1
                """);
        List<Object> params = new ArrayList<>();
        params.add(userId);
        params.add(userId);

        if (subjectIds != null && !subjectIds.isEmpty()) {
            sql.append(" AND d.subject_id IN (");
            sql.append(String.join(",", subjectIds.stream().map(id -> "?").toList()));
            sql.append(")");
            params.addAll(subjectIds);
        }

        if (documentIds != null && !documentIds.isEmpty()) {
            sql.append(" AND d.document_id IN (");
            sql.append(String.join(",", documentIds.stream().map(id -> "?").toList()));
            sql.append(")");
            params.addAll(documentIds);
        }

        return jdbcTemplate.query(sql.toString(), SUMMARY_HIT_ROW_MAPPER, params.toArray());
    }
}


