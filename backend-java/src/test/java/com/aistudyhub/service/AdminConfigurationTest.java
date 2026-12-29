package com.aistudyhub.service;

import com.aistudyhub.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.reactive.function.client.WebClient;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AdminConfigurationTest {
    @Test void protectsVariablesAndAllowsRewording() {
        String saved = "Question {question} for {subject_name} using {context}";
        PromptVariables.validate("prompt.ai_tutor", saved, "Explain {question} in {subject_name} from {context}");
        PromptVariables.validate("prompt.ai_tutor", "{question}", saved);
        for (String draft : new String[]{saved.replace("{question}", ""), saved + "{question}",
                saved + "{unknown}", saved.replace("{context}", "{user}"), "{subject_name} {question} {context}"}) {
            assertThrows(BadRequestException.class, () -> PromptVariables.validate("prompt.ai_tutor", saved, draft));
        }
        PromptVariables.validate("prompt.connection_test", "ok", "Reply in one word");
        PromptVariables.validate("prompt.summary", "{document_text}", "Return {\"title\":\"...\"} for {document_text}");
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable(named = "AI_ROUTING_SQL_TEST", matches = "true")
    void localDashboardAndStorageMigrationRollBack() throws Exception {
        var env = new java.util.Properties();
        try (var reader = java.nio.file.Files.newBufferedReader(java.nio.file.Path.of(".env"))) { env.load(reader); }
        String url = env.getProperty("DB_URL");
        assertTrue(url.startsWith("jdbc:sqlserver://localhost:"));
        var ds = new org.springframework.jdbc.datasource.DriverManagerDataSource(
                url, env.getProperty("DB_USERNAME"), env.getProperty("DB_PASSWORD"));
        var jdbc = new JdbcTemplate(ds);
        var admin = new com.aistudyhub.controller.AdminController(
                new org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate(ds), null);
        var dashboard = admin.dashboard();
        assertFalse(dashboard.containsKey("recentConversations"));
        assertEquals(30, ((java.util.List<?>) dashboard.get("uploadActivity")).size());
        var service = spy(new StorageSettingsService(jdbc, mock(CloudflareR2StorageService.class), WebClient.create()));
        doReturn(true).when(service).isSupabaseConfigured();
        doReturn(true).when(service).isR2Configured();
        var transaction = new org.springframework.transaction.support.TransactionTemplate(
                new org.springframework.jdbc.datasource.DataSourceTransactionManager(ds));
        transaction.executeWithoutResult(tx -> {
            tx.setRollbackOnly();
            service.ensureSchema();
            service.ensureSchema();
            service.save("supabase", "r2", null);
            assertEquals("SUPABASE", service.providerForUpload("sample.pdf"));
            assertEquals("R2", service.providerForUpload("sample.docx"));
            assertEquals("r2", service.publicSettings().get("convertedProvider"));
        });
    }

    @Test void destinationsAreBasedOnOriginalFileBeforeConversion() {
        var db = mock(JdbcTemplate.class);
        var r2 = mock(CloudflareR2StorageService.class);
        when(db.queryForObject(startsWith("SELECT provider"), eq(String.class))).thenReturn("SUPABASE");
        when(db.queryForObject(startsWith("SELECT COALESCE"), eq(String.class))).thenReturn("R2");
        var service = new StorageSettingsService(db, r2, WebClient.create());
        assertEquals("SUPABASE", service.providerForUpload("lecture.PDF"));
        assertEquals("R2", service.providerForUpload("lecture.docx"));
        assertEquals("R2", service.providerForUpload("lecture.pptx"));
        assertThrows(IllegalArgumentException.class, () -> service.save("r2", "supabase", 1));
        when(r2.isConfigured()).thenReturn(true);
        assertThrows(IllegalArgumentException.class, () -> service.save("r2", "unknown", 1));
        service.save("r2", null, 1);
        verify(db).update(contains("converted_provider = ?"), eq("R2"), eq("R2"), eq(1));
    }
}
