package com.aistudyhub.service;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class SystemConfigService {

    private static final Logger log = LoggerFactory.getLogger(SystemConfigService.class);
    private static final String VERSION = "v1:";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private final NamedParameterJdbcTemplate jdbc;
    private final AiConfigCryptoService crypto;

    @Value("${ai.config.master-key:}")
    private String masterKey;

    @Value("${payos.client-id:}")
    private String envPayosClientId;

    @Value("${payos.api-key:}")
    private String envPayosApiKey;

    @Value("${payos.checksum-key:}")
    private String envPayosChecksumKey;

    @Value("${spring.mail.host:smtp.gmail.com}")
    private String envMailHost;

    @Value("${spring.mail.port:587}")
    private String envMailPort;

    @Value("${spring.mail.username:}")
    private String envMailUser;

    @Value("${spring.mail.password:}")
    private String envMailPass;

    @Value("${supabase.url:https://kwrwaklgyawktmjmdsrt.supabase.co}")
    private String envSupabaseUrl;

    @Value("${supabase.key:}")
    private String envSupabaseKey;

    @Value("${supabase.bucket:documents}")
    private String envSupabaseBucket;

    @Value("${cloudflare.r2.account-id:}")
    private String envR2AccountId;

    @Value("${cloudflare.r2.access-key-id:}")
    private String envR2AccessKey;

    @Value("${cloudflare.r2.secret-access-key:}")
    private String envR2SecretKey;

    @Value("${cloudflare.r2.bucket:documents}")
    private String envR2Bucket;

    private final Map<String, String> cache = new ConcurrentHashMap<>();
    private final SecureRandom secureRandom = new SecureRandom();

    @PostConstruct
    public void ensureSchema() {
        try {
            jdbc.getJdbcTemplate().execute("""
                IF OBJECT_ID(N'dbo.SYSTEM_CONFIG', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.SYSTEM_CONFIG (
                        config_id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        category NVARCHAR(50) NOT NULL,
                        config_key NVARCHAR(100) NOT NULL UNIQUE,
                        config_value NVARCHAR(MAX) NULL,
                        is_encrypted BIT NOT NULL DEFAULT (0),
                        data_type NVARCHAR(20) NOT NULL DEFAULT ('STRING'),
                        description NVARCHAR(255) NULL,
                        updated_at DATETIME2 NOT NULL DEFAULT (SYSDATETIME()),
                        updated_by INT NULL
                    );
                    CREATE INDEX IX_SYSTEM_CONFIG_CAT ON dbo.SYSTEM_CONFIG(category);
                END
                """);

            seedDefaults();
            refreshCache();
            log.info("SystemConfigService initialized successfully.");
        } catch (Exception e) {
            log.error("Failed to initialize SYSTEM_CONFIG schema: {}", e.getMessage(), e);
        }
    }

    private void seedDefaults() {
        // ── 1. PAYOS ──
        seedKey("PAYOS", "payos.client_id", envPayosClientId, false, "STRING", "PayOS Merchant Client ID");
        seedKey("PAYOS", "payos.api_key", envPayosApiKey, true, "STRING", "PayOS Merchant API Key");
        seedKey("PAYOS", "payos.checksum_key", envPayosChecksumKey, true, "STRING", "PayOS Webhook Checksum Key");
        seedKey("PAYOS", "payos.environment", "sandbox", false, "STRING", "PayOS Gateway Environment (sandbox / production)");

        // ── 2. EMAIL ──
        seedKey("EMAIL", "email.smtp_host", envMailHost, false, "STRING", "SMTP Host server (e.g. smtp.gmail.com)");
        seedKey("EMAIL", "email.smtp_port", envMailPort, false, "STRING", "SMTP Port (587 for TLS, 465 for SSL)");
        seedKey("EMAIL", "email.smtp_username", envMailUser, false, "STRING", "SMTP Authentication Username/Email");
        seedKey("EMAIL", "email.smtp_password", envMailPass, true, "STRING", "SMTP App Password");
        seedKey("EMAIL", "email.from_name", "AI Study Hub", false, "STRING", "Display Name for outgoing emails");
        seedKey("EMAIL", "email.from_email", envMailUser.isBlank() ? "noreply@aistudyhub.com" : envMailUser, false, "STRING", "Sender Email address");
        seedKey("EMAIL", "email.smtp_auth", "true", false, "BOOLEAN", "Enable SMTP Authentication");
        seedKey("EMAIL", "email.smtp_starttls", "true", false, "BOOLEAN", "Enable STARTTLS encryption");

        // ── 3. SUPABASE ──
        seedKey("SUPABASE", "supabase.url", envSupabaseUrl, false, "STRING", "Supabase Project URL");
        seedKey("SUPABASE", "supabase.anon_key", envSupabaseKey, true, "STRING", "Supabase Anon/Public Key");
        seedKey("SUPABASE", "supabase.service_key", envSupabaseKey, true, "STRING", "Supabase Service Role Secret Key");
        seedKey("SUPABASE", "supabase.bucket", envSupabaseBucket, false, "STRING", "Default Storage Bucket Name");

        // ── 4. CLOUDFLARE ──
        seedKey("CLOUDFLARE", "cloudflare.r2_account_id", envR2AccountId, false, "STRING", "Cloudflare Account ID for R2");
        seedKey("CLOUDFLARE", "cloudflare.r2_access_key_id", envR2AccessKey, true, "STRING", "Cloudflare R2 Access Key ID");
        seedKey("CLOUDFLARE", "cloudflare.r2_secret_access_key", envR2SecretKey, true, "STRING", "Cloudflare R2 Secret Access Key");
        seedKey("CLOUDFLARE", "cloudflare.r2_bucket", envR2Bucket, false, "STRING", "Cloudflare R2 Bucket Name");
        seedKey("CLOUDFLARE", "cloudflare.r2_public_url", "", false, "STRING", "Cloudflare R2 Custom Public Domain (optional)");
        seedKey("CLOUDFLARE", "cloudflare.turnstile_site_key", "", false, "STRING", "Cloudflare Turnstile Captcha Site Key");
        seedKey("CLOUDFLARE", "cloudflare.turnstile_secret_key", "", true, "STRING", "Cloudflare Turnstile Captcha Secret Key");

        // ── 5. AI PROMPTS ──
        seedKey("AI_PROMPTS", "prompt.grading",
            """
You are an expert academic evaluator and grading professor for AI Study Hub.
Your task is to evaluate and grade the student's submitted answer compared to the question and the reference standard/rubric.

Input information:
- Question: {question}
- Subject: {subject_name}
- Reference Answer / Rubric: {correct_answer}
- Student's Answer: {student_answer}

Evaluation guidelines:
1. Score the answer fairly on a scale of 0 to 10 (or 0 to 100 as appropriate).
2. Highlight strong points and correct reasoning demonstrated by the student.
3. Identify missing concepts, misconceptions, or mathematical/logical errors clearly.
4. Provide a clear, constructive explanation of the correct solution and actionable steps to improve.
5. Return your response in clean Markdown with clear headings and bullet points.
            """.trim(), false, "TEXT", "System prompt for exam/quiz grading and scoring feedback");

        seedKey("AI_PROMPTS", "prompt.summary",
            """
You are an academic document summarization specialist for AI Study Hub.
Your role is to produce a comprehensive, well-structured, and high-retention summary of the study document provided.

Input Document:
{document_text}

Requirements:
1. Overview: Provide a concise executive summary of the document (2-3 sentences).
2. Key Concepts & Definitions: List the core concepts, terminologies, and definitions in bullet points.
3. Core Formulations / Methodologies / Rules: Highlight essential formulas, theorems, algorithms, or processes.
4. Practical Applications & Examples: Summarize key examples or use cases discussed in the text.
5. Study Checklist / Review Points: 3-5 quick bullet review points for exam preparation.
6. Keep the language clear, precise, and academically rigorous.
            """.trim(), false, "TEXT", "System prompt for document summary and key concept extraction");

        seedKey("AI_PROMPTS", "prompt.quiz_generation",
            """
You are a master curriculum and exam creation AI for AI Study Hub.
Your task is to generate high-quality, pedagogically balanced practice questions based on the provided learning material.

Material / Context:
{document_text}
Subject: {subject_name}
Number of Questions requested: {num_questions}
Difficulty Level: {difficulty}

Guidelines:
1. Format: Multiple-choice questions (A, B, C, D) or Short-answer questions.
2. Cognitive Levels: Balance recall, conceptual understanding, application, and problem solving.
3. Plausible Distractors: For multiple choice, ensure incorrect options represent common misconceptions.
4. Explanations: Provide a thorough explanation for why the correct option is right and others are wrong.
5. Output format must always be strictly valid JSON as requested by the system.
            """.trim(), false, "TEXT", "System prompt for generating practice tests and quizzes");

        seedKey("AI_PROMPTS", "prompt.ai_tutor",
            """
You are AI Study Tutor, an intelligent, empathetic, and highly knowledgeable academic tutor for AI Study Hub.
Your goal is to guide students to understand complex academic topics step-by-step using Socratic inquiry and clear explanations.

Student Question: {question}
Course / Subject: {subject_name}
Retrieved Context: {context}

Instructional Rules:
1. Answer directly and concisely based on the retrieved course documents first.
2. If the question asks for explanation, break down complex ideas into intuitive analogies or structured steps.
3. Match the student's language (Vietnamese, English, etc.) naturally.
4. Encourage critical thinking by asking relevant follow-up questions when appropriate.
5. Maintain a supportive, encouraging, and respectful tone at all times.
            """.trim(), false, "TEXT", "System prompt for AI Tutor chat personality and response rules");
    }

    private void seedKey(String category, String key, String value, boolean isEncrypted, String dataType, String desc) {
        try {
            Integer count = jdbc.queryForObject(
                "SELECT COUNT(1) FROM dbo.SYSTEM_CONFIG WHERE config_key = :k",
                Map.of("k", key), Integer.class);
            if (count == null || count == 0) {
                String storedValue = value;
                if (isEncrypted && value != null && !value.isBlank()) {
                    storedValue = encryptValue(value);
                }
                jdbc.update(
                    """
                    INSERT INTO dbo.SYSTEM_CONFIG (category, config_key, config_value, is_encrypted, data_type, description, updated_at)
                    VALUES (:category, :key, :val, :enc, :type, :desc, SYSDATETIME())
                    """,
                    Map.of(
                        "category", category,
                        "key", key,
                        "val", storedValue != null ? storedValue : "",
                        "enc", isEncrypted ? 1 : 0,
                        "type", dataType,
                        "desc", desc != null ? desc : ""
                    )
                );
            }
        } catch (Exception ex) {
            log.warn("Could not seed key {}: {}", key, ex.getMessage());
        }
    }

    public synchronized void refreshCache() {
        try {
            List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT config_key, config_value, is_encrypted FROM dbo.SYSTEM_CONFIG",
                Map.of()
            );
            cache.clear();
            for (Map<String, Object> row : rows) {
                String key = (String) row.get("config_key");
                String rawVal = (String) row.get("config_value");
                Boolean isEnc = (Boolean) row.get("is_encrypted");
                if (key != null) {
                    if (Boolean.TRUE.equals(isEnc) && rawVal != null && !rawVal.isBlank()) {
                        cache.put(key, decryptValue(rawVal));
                    } else {
                        cache.put(key, rawVal != null ? rawVal : "");
                    }
                }
            }
        } catch (Exception e) {
            log.error("Failed to refresh SYSTEM_CONFIG cache: {}", e.getMessage());
        }
    }

    public String getValue(String key, String defaultValue) {
        String val = cache.get(key);
        if (val != null && !val.isBlank()) {
            return val;
        }
        return defaultValue != null ? defaultValue : "";
    }

    public String getValue(String key) {
        return getValue(key, "");
    }

    public boolean getBoolean(String key, boolean defaultValue) {
        String val = getValue(key, String.valueOf(defaultValue)).trim().toLowerCase();
        return "true".equals(val) || "1".equals(val) || "yes".equals(val);
    }

    public int getInt(String key, int defaultValue) {
        try {
            return Integer.parseInt(getValue(key, String.valueOf(defaultValue)).trim());
        } catch (Exception ignored) {
            return defaultValue;
        }
    }

    public Map<String, Object> getCategoryConfigsMasked(String category) {
        List<Map<String, Object>> rows = jdbc.queryForList(
            """
            SELECT config_id AS id, category, config_key AS [key], config_value AS [value],
                   is_encrypted AS isEncrypted, data_type AS dataType, description,
                   CONVERT(NVARCHAR(19), updated_at, 120) AS updatedAt
            FROM dbo.SYSTEM_CONFIG
            WHERE category = :cat
            ORDER BY config_id ASC
            """,
            Map.of("cat", category.toUpperCase())
        );

        Map<String, Object> result = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            String key = (String) row.get("key");
            String rawVal = (String) row.get("value");
            Boolean isEnc = (Boolean) row.get("isEncrypted");

            Map<String, Object> item = new LinkedHashMap<>(row);
            if (Boolean.TRUE.equals(isEnc)) {
                String decrypted = rawVal != null && !rawVal.isBlank() ? decryptValue(rawVal) : "";
                item.put("configured", !decrypted.isBlank());
                item.put("value", maskValue(decrypted));
            } else {
                item.put("configured", rawVal != null && !rawVal.isBlank());
                item.put("value", rawVal != null ? rawVal : "");
            }
            result.put(key, item);
        }
        return result;
    }

    public Map<String, Object> getAllConfigsMasked() {
        Map<String, Object> all = new LinkedHashMap<>();
        for (String cat : List.of("PAYOS", "EMAIL", "SUPABASE", "CLOUDFLARE", "AI_PROMPTS")) {
            all.put(cat.toLowerCase(), getCategoryConfigsMasked(cat));
        }
        return all;
    }

    @Transactional
    public void updateCategory(String category, Map<String, Object> updates, Integer userId) {
        String catUpper = category.toUpperCase();
        List<Map<String, Object>> existing = jdbc.queryForList(
            "SELECT config_key, is_encrypted FROM dbo.SYSTEM_CONFIG WHERE category = :cat",
            Map.of("cat", catUpper)
        );

        for (Map<String, Object> row : existing) {
            String key = (String) row.get("config_key");
            Boolean isEnc = (Boolean) row.get("is_encrypted");

            if (updates.containsKey(key)) {
                Object rawObj = updates.get(key);
                String newVal = rawObj == null ? "" : String.valueOf(rawObj).trim();

                // If encrypted and user sent masked placeholder (e.g. contains '••••'), do not overwrite existing key!
                if (Boolean.TRUE.equals(isEnc) && newVal.contains("••••")) {
                    continue;
                }

                String storeVal = newVal;
                if (Boolean.TRUE.equals(isEnc) && !newVal.isBlank()) {
                    storeVal = encryptValue(newVal);
                }

                jdbc.update(
                    """
                    UPDATE dbo.SYSTEM_CONFIG
                    SET config_value = :val, updated_by = :uid, updated_at = SYSDATETIME()
                    WHERE config_key = :k
                    """,
                    Map.of(
                        "val", storeVal,
                        "uid", userId != null ? userId : (Object) MapSqlParameterSource.class,
                        "k", key
                    )
                );
            }
        }
        refreshCache();
    }

    @Transactional
    public void resetCategory(String category, Integer userId) {
        String catUpper = category.toUpperCase();
        jdbc.update("DELETE FROM dbo.SYSTEM_CONFIG WHERE category = :cat", Map.of("cat", catUpper));
        seedDefaults();
        refreshCache();
    }

    // ── Encryption & Masking Helpers ──
    private String maskValue(String val) {
        if (val == null || val.isBlank()) return "";
        if (val.length() <= 6) return "••••••";
        return "••••••••" + val.substring(val.length() - 4);
    }

    private String encryptValue(String plainText) {
        if (plainText == null || plainText.isBlank()) return "";
        if (crypto.isConfigured()) {
            try {
                return crypto.encrypt(plainText);
            } catch (Exception ignored) {
            }
        }
        // Fallback AES encryption
        try {
            byte[] iv = new byte[IV_BYTES];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, getFallbackSecretKey(), new GCMParameterSpec(TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(plainText.getBytes(StandardCharsets.UTF_8));
            byte[] payload = ByteBuffer.allocate(iv.length + encrypted.length).put(iv).put(encrypted).array();
            return VERSION + Base64.getEncoder().encodeToString(payload);
        } catch (Exception ex) {
            log.error("Encryption fallback error: {}", ex.getMessage());
            return Base64.getEncoder().encodeToString(plainText.getBytes(StandardCharsets.UTF_8));
        }
    }

    private String decryptValue(String cipherText) {
        if (cipherText == null || cipherText.isBlank()) return "";
        if (crypto.isConfigured()) {
            try {
                return crypto.decrypt(cipherText);
            } catch (Exception ignored) {
            }
        }
        try {
            String encoded = cipherText.startsWith(VERSION) ? cipherText.substring(VERSION.length()) : cipherText;
            byte[] payload = Base64.getDecoder().decode(encoded);
            if (payload.length <= IV_BYTES) {
                return new String(payload, StandardCharsets.UTF_8);
            }
            byte[] iv = new byte[IV_BYTES];
            byte[] encrypted = new byte[payload.length - IV_BYTES];
            System.arraycopy(payload, 0, iv, 0, IV_BYTES);
            System.arraycopy(payload, IV_BYTES, encrypted, 0, encrypted.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getFallbackSecretKey(), new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            try {
                return new String(Base64.getDecoder().decode(cipherText), StandardCharsets.UTF_8);
            } catch (Exception e) {
                return cipherText;
            }
        }
    }

    private SecretKeySpec getFallbackSecretKey() throws Exception {
        String seed = (masterKey != null && masterKey.length() >= 16) ? masterKey : "AI_Study_Hub_Default_System_Config_Secret_Key_2026";
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(seed.getBytes(StandardCharsets.UTF_8));
        return new SecretKeySpec(digest, "AES");
    }
}
